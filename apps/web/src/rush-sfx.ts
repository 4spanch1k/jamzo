import { lapCount, lapLength } from "../../../games/almaty-rush/src/race";
import { scrapeLevel } from "./rush-contact-feel";
import { newCues, type Sounds } from "./rush-sound-design";

const sampleNames = [
	"body-a",
	"body-b",
	"body-c",
	"barrier-a",
	"barrier-b",
	"barrier-c",
	"plastic-a",
	"plastic-b",
	"rattle",
	"rail-hit",
	"scrape",
	"rail",
	"tyres",
	"air",
	"nitro",
	"nitro-bed",
	"nitro-tail",
	"pad",
	"pickup",
	"tick",
	"go",
	"checkpoint",
	"final-lap",
	"finish",
	"crowd",
] as const;
type Sample = (typeof sampleNames)[number];
export type SfxBank = Record<Sample, AudioBuffer>;
export type SfxBuses = Record<
	"collisions" | "environment" | "nitro" | "interface",
	AudioNode
>;
export type SfxCar = Sounds & {
	focus?: boolean;
	won?: boolean;
	lap?: number;
	lastPad?: number;
	barrierEntrySpeed?: number;
	lastBarrier?: number;
	barrierHitAt?: number;
	surface?: "asphalt" | "tunnel";
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const url = "/assets/almaty-v7/sfx/";
const cache = new WeakMap<BaseAudioContext, Promise<SfxBank>>();
export function loadRushSfx(ctx: BaseAudioContext): Promise<SfxBank> {
	let pending = cache.get(ctx);
	if (!pending) {
		pending = Promise.all(
			sampleNames.map(async (name) => {
				const response = await fetch(`${url}${name}.mp3`);
				if (!response.ok)
					throw Error(`Race sound ${name}: HTTP ${response.status}`);
				return [
					name,
					await ctx.decodeAudioData(await response.arrayBuffer()),
				] as const;
			}),
		)
			.then((rows) => Object.fromEntries(rows) as SfxBank)
			.catch((error) => {
				cache.delete(ctx);
				throw error;
			});
		cache.set(ctx, pending);
	}
	return pending;
}

type Hit = {
	sample: Sample;
	bus: keyof SfxBuses;
	level: number;
	rate: number;
	delay: number;
};
const body = ["body-a", "body-b", "body-c"] as const;
const barrier = ["barrier-a", "barrier-b", "barrier-c"] as const;

// Stateless edge extraction: reconnect, seeking and changing spectators must not replay old hits.
export function rushSfxEvents(prev: SfxCar | null, car: SfxCar): Hit[] {
	const out: Hit[] = [];
	const add = (
		sample: Sample,
		bus: keyof SfxBuses,
		level: number,
		rate = 1,
		delay = 0,
	) => out.push({ sample, bus, level, rate, delay });
	const focus = car.focus !== false;
	const continuous =
		!!prev &&
		car.subject === prev.subject &&
		car.team === prev.team &&
		car.seconds > prev.seconds &&
		car.seconds - prev.seconds < 0.8;
	const pad =
		continuous &&
		car.racing &&
		prev.racing &&
		car.lastPad !== undefined &&
		car.lastPad >= 0 &&
		prev.lastPad !== undefined &&
		car.lastPad !== prev.lastPad;
	for (const cue of newCues(prev, car)) {
		if (cue === "barrier") {
			const v = clamp((car.barrierEntrySpeed ?? prev?.speed ?? car.speed) / 42);
			const n = Math.abs(car.hits + (car.subject ?? 0));
			add(
				n % 2 ? "plastic-b" : "plastic-a",
				"collisions",
				0.18 + 0.45 * v,
				1.13 - 0.24 * v,
			);
			if (v > 0.48)
				add("rattle", "collisions", 0.16 + 0.13 * v, 1.07 - 0.12 * v, 0.045);
			if (v > 0.76) add(barrier[n % 3], "collisions", 0.2 * v, 0.88, 0.018);
		} else if (cue === "rear" || cue === "side" || cue === "rail") {
			const s = clamp(car.contact?.strength ?? 0);
			const n = Math.abs(
				Math.round((car.contact?.seconds ?? car.seconds) * 60),
			);
			add(
				cue === "rail" && s > 0.45
					? "rail-hit"
					: (s > 0.68 ? barrier : body)[n % 3],
				"collisions",
				0.07 + 0.43 * s,
				1.12 - s * 0.23 + (n % 5) * 0.013,
			);
		} else if (cue === "launch") {
			if (!pad) add("nitro", "nitro", 0.3);
		} else if (focus) {
			if (cue === "countdown") add("tick", "interface", 0.31);
			if (cue === "go") add("go", "interface", 0.4);
			if (cue === "pickup") add("pickup", "interface", 0.32);
			if (cue === "finish") {
				add("finish", "interface", 0.38);
				if (car.won) add("crowd", "environment", 0.19);
			}
		}
	}
	if (pad) add("pad", "nitro", 0.35);
	if (
		continuous &&
		car.racing &&
		prev.racing &&
		prev.turbo > 0 &&
		car.turbo <= 0
	)
		add("nitro-tail", "nitro", 0.16);
	if (focus && continuous && car.racing && prev.racing && !car.finished) {
		const half = Math.floor((2 * Math.max(0, car.distance)) / lapLength);
		const before = Math.floor((2 * Math.max(0, prev.distance)) / lapLength);
		if (half > before && half < lapCount * 2)
			add(
				half === (lapCount - 1) * 2 ? "final-lap" : "checkpoint",
				"interface",
				0.24,
			);
	}
	return out;
}

type Voice = { node: AudioBufferSourceNode; gain: GainNode };
const shotCount = new WeakMap<
	BaseAudioContext,
	{ active: number; impacts: Map<string, number> }
>();
export function createRushSfx(
	ctx: BaseAudioContext,
	buses: SfxBuses,
	samples: SfxBank,
) {
	const count = shotCount.get(ctx) ?? {
		active: 0,
		impacts: new Map<string, number>(),
	};
	shotCount.set(ctx, count);
	const shots = new Set<Voice>();
	const loops = new Map<Sample, Voice>();
	let prev: SfxCar | null = null;
	let lastContact = -Infinity;
	let sequence = 0;
	let disposed = false;
	function voice(name: Sample, bus: keyof SfxBuses, looped: boolean) {
		const node = ctx.createBufferSource(),
			gain = ctx.createGain();
		node.buffer = samples[name];
		node.loop = looped;
		node.connect(gain).connect(buses[bus]);
		return { node, gain };
	}
	function stop(v: Voice) {
		const t = ctx.currentTime;
		v.gain.gain.cancelScheduledValues(t);
		v.gain.gain.setTargetAtTime(0, t, 0.007);
		v.node.stop(t + 0.035);
	}
	function loop(
		name: Sample,
		bus: keyof SfxBuses,
		level: number,
		rate: number,
	) {
		let v = loops.get(name);
		if (!v && level <= 0.0005) return;
		if (v && level <= 0.0005) {
			loops.delete(name);
			stop(v);
			return;
		}
		if (!v) {
			v = voice(name, bus, true);
			v.gain.gain.value = 0;
			const { node, gain } = v;
			node.onended = () => {
				node.disconnect();
				gain.disconnect();
			};
			node.start(
				0,
				Math.min(0.4, samples[name].duration * 0.13) * ((sequence++ % 4) / 4),
			);
			loops.set(name, v);
		}
		const t = ctx.currentTime;
		v.gain.gain.cancelScheduledValues(t);
		v.gain.gain.setTargetAtTime(level, t, 0.043);
		// Avoid a frozen packet leaving a car grinding the rail indefinitely.
		v.gain.gain.setTargetAtTime(0, t + 0.32, 0.06);
		v.node.playbackRate.setTargetAtTime(rate, t, 0.07);
	}
	function quiet() {
		for (const v of loops.values()) stop(v);
		for (const v of shots) stop(v);
		loops.clear();
		prev = null;
		lastContact = -Infinity;
	}
	return {
		drive(car: SfxCar) {
			if (disposed) return;
			if (
				prev &&
				(prev.subject !== car.subject ||
					prev.team !== car.team ||
					car.seconds < prev.seconds)
			)
				quiet();
			let skipGroup = false;
			for (const e of rushSfxEvents(prev, car)) {
				const impact = e.bus === "collisions" && e.delay === 0;
				if (impact) {
					const plastic = e.sample === "plastic-a" || e.sample === "plastic-b";
					const id = plastic
						? `barrier:${car.team}:${car.subject}:${car.lastBarrier ?? car.hits}`
						: car.contact?.id;
					const now = ctx.currentTime;
					for (const [key, time] of count.impacts)
						if (now - time > 0.65) count.impacts.delete(key);
					skipGroup =
						(!!id && count.impacts.has(id)) ||
						(!plastic && now - lastContact < 0.075);
					if (!skipGroup && id) count.impacts.set(id, now);
				}
				if (e.bus === "collisions" && skipGroup) continue;
				const reserved = e.bus === "interface" ? 16 : 12;
				if (count.active >= reserved) continue;
				if (impact) lastContact = ctx.currentTime;
				const v = voice(e.sample, e.bus, false);
				v.gain.gain.value = e.level;
				v.node.playbackRate.value = e.rate;
				shots.add(v);
				count.active++;
				v.node.onended = () => {
					v.node.disconnect();
					v.gain.disconnect();
					shots.delete(v);
					count.active--;
				};
				v.node.start(ctx.currentTime + e.delay);
			}
			const moving = car.racing && !car.finished;
			const speed = moving ? clamp(car.speed / 44) : 0;
			const focus = car.focus !== false;
			loop(
				"nitro-bed",
				"nitro",
				moving ? 0.12 * clamp(car.turbo / 0.2) : 0,
				0.94 + 0.12 * speed,
			);
			const rub = moving ? scrapeLevel(car.contact, car.seconds) : 0;
			loop(
				"scrape",
				"collisions",
				car.contact?.kind === "rail" ? 0 : 0.22 * rub,
				0.79 + 0.34 * speed,
			);
			loop(
				"rail",
				"collisions",
				car.contact?.kind === "rail" ? 0.23 * rub : 0,
				0.86 + 0.27 * speed,
			);
			loop(
				"tyres",
				"environment",
				moving ? 0.135 * clamp(car.scrub) * speed : 0,
				0.81 + 0.3 * speed,
			);
			loop(
				"air",
				"environment",
				focus && speed > 0.12 ? 0.105 * speed * speed : 0,
				0.84 + 0.37 * speed,
			);
			prev = car;
		},
		quiet,
		dispose() {
			if (!disposed) quiet();
			disposed = true;
		},
	};
}
