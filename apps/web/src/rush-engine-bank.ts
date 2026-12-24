import { audioTarget } from "./rush-audio-target";
import type { MotorTeam } from "./rush-sound-design";

type Band = { anchor: number; url: string };
const root = "/rush/audio/v7";
const bands = (team: MotorTeam): Band[] => {
	const alternate = team === "red" || team === "yellow";
	const names = alternate ? ["low", "mid", "high"] : ["idle", "low", "mid", "high"];
	const anchors = alternate ? [0.14, 0.53, 0.88] : [0.03, 0.30, 0.57, 0.90];
	return names.map((name, i) => ({ anchor: anchors[i],
		url: `${root}/${alternate ? "profiles" : "engine"}/${team}-${name}.wav` }));
};
const teams = ["blue", "red", "yellow", "green"] as const;
const accents = ["shift", "overrun", "intake", "turbo"] as const;
type Accent = typeof accents[number];
type EngineBank = {
	loops: Record<MotorTeam, { anchor: number; buffer: AudioBuffer }[]>;
	accents: Record<Accent, AudioBuffer>;
};
const cache = new WeakMap<BaseAudioContext, Promise<EngineBank>>();

async function readSample(ctx: BaseAudioContext, url: string) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`Engine recording ${url}: HTTP ${response.status}`);
	return ctx.decodeAudioData(await response.arrayBuffer());
}

async function readBank(ctx: BaseAudioContext): Promise<EngineBank> {
	const [loops, hits] = await Promise.all([
		Promise.all(teams.map(async team => [team, await Promise.all(bands(team).map(
			async band => ({ anchor: band.anchor, buffer: await readSample(ctx, band.url) }),
		))] as const)),
		Promise.all(accents.map(async id => [id, await readSample(ctx, `${root}/engine/${id}.wav`)] as const)),
	]);
	return { loops: Object.fromEntries(loops) as EngineBank["loops"],
		accents: Object.fromEntries(hits) as EngineBank["accents"] };
}

export function loadEngineBank(ctx: BaseAudioContext): Promise<EngineBank> {
	let bank = cache.get(ctx);
	if (!bank) {
		bank = readBank(ctx).catch((error: unknown) => { cache.delete(ctx); throw error; });
		cache.set(ctx, bank);
	}
	return bank;
}

const unit = (n: number) => Math.min(1, Math.max(0, n));
type EngineFrame = { rpm01: number; load01: number; boost01: number; gear: number; pitchScale?: number };

export function createEngineVoice(ctx: BaseAudioContext, destination: AudioNode, bank: EngineBank, team: MotorTeam) {
	const bus = ctx.createGain();
	bus.gain.value = 0;
	bus.connect(destination);
	const intakeFilter = ctx.createBiquadFilter();
	intakeFilter.type = "lowpass";
	intakeFilter.frequency.value = 3800;
	intakeFilter.Q.value = 0.62;
	intakeFilter.connect(bus);

	const setCutoff = audioTarget(intakeFilter.frequency, .038);
	const setLevel = audioTarget(bus.gain, .032);

	const layers = bank.loops[team].map(({ anchor, buffer }, index) => {
		const source = ctx.createBufferSource(), gain = ctx.createGain();
		source.buffer = buffer;
		source.loop = true;
		gain.gain.value = 0;
		source.connect(gain).connect(intakeFilter);
		source.start(ctx.currentTime, (index * 0.071) % buffer.duration);
		return { anchor, source, gain, setGain: audioTarget(gain.gain, .027) };
	});
	const oneShots = new Map<AudioBufferSourceNode, GainNode>();
	let previous: EngineFrame | undefined;
	let shiftAt = -Infinity, loadSoundAt = -Infinity, valveAt = -Infinity;
	let disposed = false, valveArmed = false;
	function play(accent: Accent, level: number, pitch: number) {
		if (oneShots.size >= 3) return;
		const hit = ctx.createBufferSource(), gain = ctx.createGain();
		hit.buffer = bank.accents[accent]; hit.playbackRate.value = pitch;
		gain.gain.value = level;
		hit.connect(gain).connect(bus);
		oneShots.set(hit, gain);
		hit.onended = () => { hit.disconnect(); gain.disconnect(); oneShots.delete(hit); };
		hit.start();
	}

	function quiet() {
		if (disposed) return;
		setLevel(0, ctx.currentTime, .016);
		previous = undefined;
		valveArmed = false;
		for (const hit of oneShots.keys()) hit.stop();
		shiftAt = loadSoundAt = valveAt = -Infinity;
	}
	return {
		update(frame: EngineFrame) {
			if (disposed) return;
			const rpm = unit(frame.rpm01), load = unit(frame.load01), boost = unit(frame.boost01);
			const at = ctx.currentTime, pitch = Math.min(1.55, Math.max(0.65, frame.pitchScale ?? 1));
			if (previous) {
				const shift = frame.gear !== previous.gear && at - shiftAt > 0.18;
				if (shift) { play("shift", 0.46, pitch); shiftAt = at; }
				if (valveArmed && boost < .08 && at - valveAt > .4) {
					play("turbo", 0.65, pitch); valveAt = at; valveArmed = false;
				} else if (at - loadSoundAt > .52 && rpm > .2) {
					if (previous.load01 <= .60 && load > .60) {
						play("intake", .31, pitch); loadSoundAt = at;
					} else if (!shift && previous.load01 >= .33 && load < .33) {
						play("overrun", .38, pitch); loadSoundAt = at;
					}
				}
			}
			if (boost > .35) valveArmed = true;
			const cutoff = 1450 + 1750*rpm + 3200*load + 1000*boost;
			setCutoff(cutoff, at);
			// Idle should sit behind a moving car, even if both occupy the same stereo position.
			const busLevel = .27 + .16*Math.sqrt(rpm) + .18*load + .06*boost;
			setLevel(busLevel, at, previous ? .032 : .018);
			const shiftCut = .23 * Math.max(0, 1 - (at-shiftAt)/.105);
			for (let i = 0; i < layers.length; i++) {
				const { anchor, setGain, source } = layers[i];
				const neighbor = rpm < anchor ? layers[i - 1] : layers[i + 1];
				// Only two neighboring field recordings are audible. Equal-power blending
				// and modest rate changes retain the recorded timbre through the rev range.
				const weight = neighbor ? unit(1 - Math.abs(rpm-anchor)/Math.abs(neighbor.anchor-anchor)) : 1;
				setGain(Math.sin(weight*Math.PI/2) * (1-shiftCut), at);
				source.playbackRate.setTargetAtTime(pitch * 2 ** ((rpm-anchor)*.82), at, .034);
			}
			previous = frame;
		},
		quiet,
		dispose() {
			if (disposed) return;
			disposed = true;
			for (const { source, gain } of layers) { source.stop(); source.disconnect(); gain.disconnect(); }
			for (const [hit, gain] of oneShots) { hit.stop(); hit.disconnect(); gain.disconnect(); }
			oneShots.clear(); intakeFilter.disconnect(); bus.disconnect();
		},
	};
}
