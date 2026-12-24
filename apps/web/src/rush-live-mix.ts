// Playback/presentation only: the simulation never reads from the mixer.
import { audioTarget } from "./rush-audio-target";
import { gearbox, tunnelMix } from "./rush-driving-feedback";
import { createEngineVoice, loadEngineBank } from "./rush-engine-bank";
import {
	createRaceReflections,
	createVehicleSpace,
	spatialMix,
	vehicleVoicing,
} from "./rush-spatial-profiles";
import { createRushSfx, loadRushSfx } from "./rush-sfx";
import {
	channelGain,
	mixChannels,
	type MixChannel,
	type MixSettings,
} from "./rush-mix-levels";
import type { MotorTeam, Sounds } from "./rush-sound-design";
export type SoundCar = Sounds & {
	team: MotorTeam;
	x: number;
	longAccel: number;
	lap: number;
	lastBarrier?: number;
	barrierEntrySpeed?: number;
	barrierHitAt?: number;
	lastPad?: number;
	focus: boolean;
 won?: boolean;
};
export type SoundFrame = { mode: "solo" | "event"; cars: SoundCar[] };
export async function loadRaceMix(ctx: BaseAudioContext) {
	const [engine, sfx] = await Promise.all([
		loadEngineBank(ctx),
		loadRushSfx(ctx),
	]);
	return { engine, sfx };
}
type Banks = Awaited<ReturnType<typeof loadRaceMix>>;
export function createRaceMix(
	ctx: BaseAudioContext,
	banks: Banks,
	initial: MixSettings,
) {
	const buss = Object.fromEntries(
		mixChannels.map((k) => [k, ctx.createGain()]),
	) as Record<MixChannel, GainNode>;
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -6;
	limiter.knee.value = 2;
	limiter.ratio.value = 16;
	limiter.attack.value = 0.003;
	limiter.release.value = 0.095;
	for (const k of mixChannels) {
		buss[k].gain.value = channelGain(initial[k]);
		if (k !== "master") buss[k].connect(buss.master);
	}
	buss.master.connect(limiter);
	limiter.connect(ctx.destination);
	const reflections = {
		self: createRaceReflections(ctx, buss.engine),
		others: createRaceReflections(ctx, buss.opponents),
	};
	const effectNames = [
		"collisions",
		"environment",
		"nitro",
		"interface",
	] as const;
	const initCar = (car: SoundCar) => {
		const focused = car.focus,
			dry = focused ? buss.engine : buss.opponents;
		const space = createVehicleSpace(
			ctx,
			dry,
			focused ? reflections.self : reflections.others,
		);
		const engine = createEngineVoice(ctx, space.input, banks.engine, car.team);
		// Spatialize each FX category *before* its own bus. Muting Collisions must
		// silence even an opponent's crash without also killing its engine.
		const routed = Object.fromEntries(
			effectNames.map((k) => {
				const gain = ctx.createGain(),
					pan = ctx.createStereoPanner();
				gain.connect(pan);
				pan.connect(buss[k]);
				return [k, { gain, pan, setGain: audioTarget(gain.gain, 0.04), setPan: audioTarget(pan.pan, 0.04) }];
			}),
		) as Record<
			(typeof effectNames)[number],
			{ gain: GainNode; pan: StereoPannerNode; setGain: ReturnType<typeof audioTarget>; setPan: ReturnType<typeof audioTarget> }
		>;
		const sfx = createRushSfx(
			ctx,
			{
				collisions: routed.collisions.gain,
				environment: routed.environment.gain,
				nitro: routed.nitro.gain,
				interface: routed.interface.gain,
			},
			banks.sfx,
		);
		let gear = 0,
			waking = true,
			finished = false,
			lastSeconds = -1,
			lastCountdown = -1,
			lastRace = false;
		return {
			focused,
			update(car: SoundCar, listener: SoundCar, mode: SoundFrame["mode"]) {
				if (
					car.seconds === lastSeconds &&
					(car.countdown ?? 0) === lastCountdown &&
					car.racing === lastRace &&
					!!car.finished === finished
				)
					return;
				const spaceState = spatialMix(listener, car, mode);
				space.apply(spaceState);
				const at = ctx.currentTime;
				for (const k of effectNames) {
					routed[k].setGain(spaceState.gain, at);
					routed[k].setPan(spaceState.pan, at);
				}
				if (car.racing || car.countdown) {
					const box = gearbox(car.racing ? car.speed : 0, gear);
					gear = box.gear;
					engine.update({
						rpm01: Math.max(0, Math.min(1, (box.rpm - 850) / 6750)),
						load01: Math.min(
							1,
							Math.max(
								0,
								0.32 + car.longAccel * 0.14 + (car.turbo > 0 ? 0.28 : 0),
							),
						),
						boost01: Math.min(1, Math.max(0, car.turbo)),
						gear,
						pitchScale:
							vehicleVoicing[car.team].pitchScale * spaceState.doppler,
					});
					waking = false;
				} else if (!waking) {
					engine.quiet();
					waking = true;
				}
				// Never replay a pre-suspend/cross-focus collision on resumption or restart.
				if (lastSeconds > car.seconds + 0.01 || (finished && !car.finished))
					sfx.quiet();
				sfx.drive({
					...car,
					surface: tunnelMix(car.distance) > 0.5 ? "tunnel" : "asphalt",
				});
				finished = !!car.finished;
				lastSeconds = car.seconds;
				lastCountdown = car.countdown ?? 0;
				lastRace = car.racing;
			},
			quiet() {
				engine.quiet();
				sfx.quiet();
				lastSeconds = -1;
				waking = true;
			},
			dispose() {
				engine.dispose();
				sfx.dispose();
				space.dispose();
				for (const { gain, pan } of Object.values(routed)) {
					gain.disconnect();
					pan.disconnect();
				}
			},
		};
	};
	const cars = new Map<MotorTeam, ReturnType<typeof initCar>>();
	let subscribed = true,
		settled = false,
		tail: ReturnType<typeof setTimeout> | null = null;
	const cancelTail = () => {
		if (tail !== null) clearTimeout(tail);
		tail = null;
	};
	function drop(team: MotorTeam) {
		cars.get(team)?.dispose();
		cars.delete(team);
	}
	return {
		levels(settings: MixSettings) {
			for (const k of mixChannels)
				buss[k].gain.setTargetAtTime(
					channelGain(settings[k]),
					ctx.currentTime,
					0.012,
				);
		},
		drive(frame: SoundFrame) {
			if (!subscribed) return;
			const ended =
				frame.cars.length > 0 && frame.cars.every((c) => c.finished);
			if (ended && (settled || cars.size === 0)) return;
			if (!frame.cars.some((c) => c.racing || c.countdown || c.finished)) {
				cancelTail();
				for (const t of cars.keys()) drop(t);
				settled = false;
				return;
			}
			if (!ended) {
				settled = false;
				cancelTail();
			}
			const listener = frame.cars.find((c) => c.focus);
			if (!listener) return;
			for (const [team, voice] of cars) {
				const next = frame.cars.find((c) => c.team === team);
				if (!next || next.focus !== voice.focused) drop(team);
			}
			for (const car of frame.cars) {
				let voice = cars.get(car.team);
				if (!voice) {
					voice = initCar(car);
					cars.set(car.team, voice);
				}
				voice.update(car, listener, frame.mode);
			}
			if (ended && tail === null)
				tail = setTimeout(() => {
					for (const t of cars.keys()) drop(t);
					settled = true;
					tail = null;
				}, 2200);
		},
		quiet() {
			for (const voice of cars.values()) voice.quiet();
		},
		dispose() {
			if (!subscribed) return;
			subscribed = false;
			cancelTail();
			for (const team of cars.keys()) drop(team);
			reflections.self.dispose();
			reflections.others.dispose();
			for (const node of Object.values(buss)) node.disconnect();
			limiter.disconnect();
		},
	};
}
