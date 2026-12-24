import { audioTarget } from "./rush-audio-target";
import { Vector3 } from "three";
import {
	routeLength,
	routeSectors,
} from "../../../games/almaty-rush/src/route";
import { sampleCircuit } from "./rush-circuit";
import { tunnelMix } from "./rush-driving-feedback";
import type { MotorTeam } from "./rush-sound-design";

export interface AcousticCar {
	team: MotorTeam;
	distance: number; // authoritative, cumulative m along centreline
	x: number; // lane units, positive = driver's right
	speed: number; // m/s
}
export type ListeningMode = "solo" | "event";
export interface CarSpatialFrame {
	gain: number;
	pan: number;
	cutoff: number; // Hz
	doppler: number; // bounded multiplier, not pitch in cents
	city: number;
	tunnel: number;
	distance: number; // metres in the rendered world
}

export const vehicleVoicing = {
	blue: {
		name: "Turbo coupe",
		bankId: "base",
		pitchScale: 1.0,
		presence: 0.97,
	},
	red: {
		name: "High-rev exotic",
		bankId: "red",
		pitchScale: 1.08,
		presence: 1.1,
	},
	yellow: {
		name: "Deep V8",
		bankId: "yellow",
		pitchScale: 0.92,
		presence: 0.82,
	},
	green: {
		name: "Japanese turbo",
		bankId: "green",
		pitchScale: 1.08,
		presence: 1.2,
	},
} as const;

const limit = (x: number, lo: number, hi: number) =>
	Math.max(lo, Math.min(hi, x));
const smooth = (a: number, b: number, x: number) => {
	const t = limit((x - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
const wrap = (m: number) => ((m % routeLength) + routeLength) % routeLength;
const avenueEnd = routeSectors.find((s) => s.id === "viaduct")?.start;
const finishStart = routeSectors.find((s) => s.id === "finish")?.start;
function facadeMix(meters: number) {
	if (avenueEnd === undefined || finishStart === undefined) return 0;
	const m = wrap(meters);
	return (
		1 -
		smooth(avenueEnd - 12, avenueEnd + 12, m) +
		smooth(finishStart - 12, finishStart + 12, m)
	);
}
// Reuse four vectors. This executes on network telemetry, never creates scene nodes,
// never pans by team/leaderboard position and reads no wall clock.
const a = new Vector3(),
	b = new Vector3(),
	at = new Vector3(),
	bt = new Vector3();

export function spatialMix(
	ear: AcousticCar,
	car: AcousticCar,
	mode: ListeningMode = "solo",
): CarSpatialFrame {
	const own = ear.team === car.team;
	const sourceTunnel = tunnelMix(car.distance),
		listenerTunnel = tunnelMix(ear.distance);
	const commonTunnel = Math.min(sourceTunnel, listenerTunnel);
	const city = facadeMix(car.distance) * (1 - commonTunnel) * 0.095;
	if (own) {
		return {
			gain: mode === "solo" ? 0.87 : 0.67,
			pan: 0,
			cutoff: 18100,
			doppler: 1,
			city,
			tunnel: 0.32 * commonTunnel,
			distance: 0,
		};
	}
	sampleCircuit(ear.distance, ear.x * 4.3, a, at);
	sampleCircuit(car.distance, car.x * 4.3, b, bt);
	const dx = b.x - a.x,
		dy = b.y - a.y,
		dz = b.z - a.z;
	const separation = Math.hypot(dx, dy, dz);
	const right =
		(-at.z * dx + at.x * dz) / Math.max(0.001, Math.hypot(at.x, at.z));
	// Across a near-side grid row hard-panning made the far ear 7x quieter.
	// Narrow event listening further for venues whose seats favour one speaker.
	const width = mode === "solo" ? 0.73 : 0.64;
	const pan = limit(
		(1.12 * right) / Math.hypot(separation, 5.25),
		-width,
		width,
	);
	const front = (at.x * dx + at.y * dy + at.z * dz) / Math.max(1, separation);
	const radial =
		((bt.x * car.speed - at.x * ear.speed) * dx +
			(bt.y * car.speed - at.y * ear.speed) * dy +
			(bt.z * car.speed - at.z * ear.speed) * dz) /
		Math.hypot(separation, 3.5);
	// The car on the other side of a tunnel wall must not project through it as
	// if the wall were absent. Portal transitions are continuous for both ears.
	const isolation = Math.abs(listenerTunnel - sourceTunnel);
	const gain =
		((mode === "solo" ? 0.29 : 0.52) / (1 + (separation / 21) ** 1.37)) *
		(1 - 0.68 * isolation) *
		(1 - smooth(140, 195, separation));
	const cutoff =
		(2700 + 13800 / (1 + (separation / 30) ** 1.45)) *
		(1 - 0.56 * isolation) *
		(front < 0 ? 1 + 0.12 * front : 1);
	return {
		gain,
		pan,
		cutoff,
		doppler: 343 / (343 + limit(radial * 0.68, -23, 23)),
		city,
		tunnel: 0.32 * commonTunnel,
		distance: separation,
	};
}

export function createRaceReflections(
	ctx: BaseAudioContext,
	destination: AudioNode,
) {
	// One short, damped early reflection per environment. No feedback, no IR and
	// no moving-delay pitch flutter. Both taps share a return per category bus.
	const tap = (seconds: number, frequency: number) => {
		const input = ctx.createDelay(0.15),
			low = ctx.createBiquadFilter();
		input.delayTime.value = seconds;
		low.type = "lowpass";
		low.Q.value = 0.55;
		low.frequency.value = Math.min(frequency, ctx.sampleRate * 0.45);
		input.connect(low).connect(destination);
		return { input, low };
	};
	const city = tap(0.026, 3100),
		tunnel = tap(0.076, 1900);
	return {
		city: city.input,
		tunnel: tunnel.input,
		dispose() {
			for (const v of [city, tunnel]) {
				v.input.disconnect();
				v.low.disconnect();
			}
		},
	};
}

export function createVehicleSpace(
	ctx: BaseAudioContext,
	dry: AudioNode,
	reflections: Pick<
		ReturnType<typeof createRaceReflections>,
		"city" | "tunnel"
	>,
) {
	const input = ctx.createBiquadFilter(),
		pan = ctx.createStereoPanner(),
		level = ctx.createGain();
	const city = ctx.createGain(),
		tunnel = ctx.createGain();
	input.type = "lowpass";
	input.Q.value = 0.65;
	level.gain.value = 0;
	city.gain.value = 0;
	tunnel.gain.value = 0;
	input.connect(pan).connect(level).connect(dry);
	level.connect(city).connect(reflections.city);
	level.connect(tunnel).connect(reflections.tunnel);
	const setGain = audioTarget(level.gain, 0.032);
	const setPan = audioTarget(pan.pan, 0.045);
	const setCutoff = audioTarget(input.frequency, 0.032);
	const setCity = audioTarget(city.gain, 0.032);
	const setTunnel = audioTarget(tunnel.gain, 0.032);
	let disposed = false;
	return {
		input,
		apply(frame: CarSpatialFrame) {
			if (disposed) return;
			const t = ctx.currentTime;
			setGain(frame.gain, t);
			setPan(frame.pan, t);
			setCutoff(Math.min(frame.cutoff, ctx.sampleRate * 0.45), t);
			setCity(frame.city, t);
			setTunnel(frame.tunnel, t);
		},
		dispose() {
			disposed = true;
			for (const node of [input, pan, level, city, tunnel]) node.disconnect();
		},
	};
}
