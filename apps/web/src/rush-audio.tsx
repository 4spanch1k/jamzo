import { useCallback, useEffect, useRef, useState } from "react";

import { scrapeLevel } from "./rush-contact-feel";
import { nitroAir } from "./rush-nitro";
import { gearbox, tunnelMix } from "./rush-driving-feedback";

import {
	motors,
	newCues,
	type Cue,
	type Sounds as Telemetry,
	type MotorTeam,
} from "./rush-sound-design";

// An engine and filtered intake, tyre and impact voices. One mix for the focused
// car (not four competing engines); no audio files or per-frame node allocation.
export function createRushMixer(ctx: BaseAudioContext) {
	const master = ctx.createGain(),
		engine = ctx.createOscillator(),
		roar = ctx.createGain();
	master.gain.value = 0;
	master.connect(ctx.destination);
	const waves = new Map<MotorTeam, PeriodicWave>();
	for (const team of Object.keys(motors) as MotorTeam[]) {
		const harmonics = motors[team].partials;
		waves.set(
			team,
			ctx.createPeriodicWave(
				new Float32Array(harmonics.length),
				new Float32Array(harmonics),
			),
		);
	}
	let selected: MotorTeam | undefined;
	roar.gain.value = 0.07;
	engine.connect(roar).connect(master);
	engine.start();
	// Only reflected engine energy enters the tunnel return. The silent dry mix,
	// the unmounted mixer and background tabs all retain the existing master gate.
	const earlyReflection = ctx.createDelay(0.1),
		wall = ctx.createBiquadFilter(),
		wet = ctx.createGain();
	earlyReflection.delayTime.value = 0.057;
	wall.type = "lowpass";
	wall.frequency.value = 1450;
	wet.gain.value = 0;
	roar.connect(earlyReflection).connect(wall).connect(wet).connect(master);
	const samples = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
	const noiseData = samples.getChannelData(0);
	for (let i = 0; i < noiseData.length; i++)
		noiseData[i] = Math.random() * 2 - 1;
	const air = ctx.createBufferSource();
	air.buffer = samples;
	air.loop = true;
	function filter(type: BiquadFilterType, hz: number) {
		const band = ctx.createBiquadFilter(),
			gain = ctx.createGain();
		band.type = type;
		band.frequency.value = hz;
		gain.gain.value = 0;
		air.connect(band).connect(gain).connect(master);
		return gain.gain;
	}
	const wind = filter("bandpass", 810);
	const induction = filter("highpass", 1800),
		tyres = filter("bandpass", 1050);
	const thump = filter("lowpass", 530),
		rasp = filter("bandpass", 2400),
		bodyRub = filter("bandpass", 1300), railRub = filter("highpass", 2700);
	// One transient oscillator, one envelope per channel. No voices allocated per frame.
	const chime = ctx.createOscillator(),
		bell = ctx.createGain();
	bell.gain.value = 0;
	chime.type = "triangle";
	chime.connect(bell).connect(master);
	chime.start();
	function pulse(
		param: AudioParam,
		amp: number,
		start: number,
		length: number,
	) {
		param.cancelScheduledValues(start);
		param.setValueAtTime(0.0001, start);
		param.linearRampToValueAtTime(amp, start + 0.006);
		param.exponentialRampToValueAtTime(0.0001, start + length);
	}
	function notes(at: number, pitches: number[], step: number, amp: number) {
		chime.frequency.cancelScheduledValues(at);
		for (const [i, hz] of pitches.entries()) {
			chime.frequency.setValueAtTime(hz, at + i * step);
			pulse(bell.gain, amp, at + i * step, step * 0.92);
		}
	}
	function play(cue: Cue, at: number, strength: number) {
		switch (cue) {
			case "barrier":
				pulse(thump, 0.48, at, 0.21);
				pulse(rasp, 0.13, at + 0.017, 0.13);
				break;
			case "side":
				pulse(rasp, 0.09 + 0.1 * strength, at, 0.22);
				break;
			case "rail":
				pulse(rasp, 0.08 + 0.12 * strength, at, 0.28);
				notes(at, [725, 538], 0.06, 0.025);
				break;
			case "rear":
				pulse(thump, 0.2 + 0.17 * strength, at, 0.13);
				break;
			case "launch":
				pulse(rasp, 0.065, at, 0.2);
				break;
			case "pickup":
				notes(at, [740, 1110], 0.065, 0.068);
				break;
			case "countdown":
				notes(at, [432], 0.09, 0.08);
				break;
			case "go":
				notes(at, [864], 0.23, 0.08);
				break;
			case "finish":
				notes(at, [554, 698, 831, 1109], 0.11, 0.1);
				break;
		}
	}
	air.start();
	let previous: Telemetry | null = null;
	let gear = 0, lastImpactAt = -Infinity;
	function rubbing(param: AudioParam, level: number, at: number) {
		param.cancelScheduledValues(at);
		param.setTargetAtTime(level, at, level > 0 ? .025 : .035);
		// Silence automatically if the room stalls while a car touches the rail.
		if (level > 0) param.setTargetAtTime(0, at+.18, .035);
	}
	function quiet() {
		master.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
		previous = null;
		lastImpactAt = -Infinity;
		rubbing(bodyRub, 0, ctx.currentTime); rubbing(railRub, 0, ctx.currentTime);
	}
	return {
		quiet,
		drive(car: Telemetry) {
			const at = ctx.currentTime;
			const team = car.team ?? "blue",
				voice = motors[team];
			if (selected !== team) {
				const wave = waves.get(team);
				if (wave) engine.setPeriodicWave(wave);
				selected = team;
			}
			const cues = newCues(previous, car);
			if (!previous || previous.subject !== car.subject || car.seconds < previous.seconds) lastImpactAt=-Infinity;
			for (const cue of cues) {
				if (cue === "side" || cue === "rear" || cue === "rail") {
					if (at-lastImpactAt < .105) continue;
					lastImpactAt=at;
				}
				play(cue, at, car.contact?.strength ?? 0.5);
			}
			const rub = car.racing ? scrapeLevel(car.contact, car.seconds) : 0;
			rubbing(bodyRub, car.contact?.kind === "side" ? rub*.15 : 0, at);
			rubbing(railRub, car.contact?.kind === "rail" ? rub*.19 : 0, at);
			if (!car.racing) {
				roar.gain.setTargetAtTime(0, at, 0.04);
				induction.setTargetAtTime(0, at, 0.02);
				wind.setTargetAtTime(0, at, 0.035);
				tyres.setTargetAtTime(0, at, 0.02);
				if (cues.length) master.gain.setTargetAtTime(0.7, at, 0.015);
				previous = car;
				return;
			}
			if (!previous?.racing) roar.gain.setTargetAtTime(0.07, at, 0.05);
			const speed = Math.max(0, car.speed);
			const dt = previous ? car.seconds - previous.seconds : 0;
			const contiguous =
				previous !== null &&
				previous.subject === car.subject &&
				dt > 0 &&
				dt < 0.8;
			const decel =
				contiguous && previous ? Math.max(0, (previous.speed - speed) / dt) : 0;
			const next = gearbox(speed, contiguous ? gear : 0);
			if (contiguous && gear !== next.gear) {
				roar.gain.cancelScheduledValues(at);
				roar.gain.setValueAtTime(0.041, at);
				roar.gain.linearRampToValueAtTime(0.07, at + 0.09);
			}
			gear = next.gear;
			wet.gain.setTargetAtTime(tunnelMix(car.distance) * 0.42, at, 0.075);
			master.gain.setTargetAtTime(0.74, at, 0.05);
			const airflow = nitroAir(speed, car.turbo > 0);
			wind.setTargetAtTime(airflow.wind, at, .16);
			engine.frequency.setTargetAtTime(
				(next.rpm * voice.pulses * airflow.pitch) / 60,
				at,
				0.075,
			);
			induction.setTargetAtTime(
				airflow.induction * voice.intake,
				at,
				0.1,
			);
			tyres.setTargetAtTime(
				Math.min(0.095, car.scrub * 0.073 + Math.max(0, decel - 2) * 0.003),
				at,
				0.06,
			);
			previous = car;
		},
	};
}

export function RushAudio(telemetry: Telemetry & { language: string | null }) {
	const { language } = telemetry;
	const [enabled, setEnabled] = useState(false);
	const audio = useRef<{
		ctx: AudioContext;
		mix: ReturnType<typeof createRushMixer>;
	} | null>(null);
	const close = useCallback(() => {
		const ctx = audio.current?.ctx;
		audio.current = null;
		if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
	}, []);
	useEffect(() => {
		const hide = () => {
			if (document.hidden) audio.current?.mix.quiet();
		};
		document.addEventListener("visibilitychange", hide);
		return () => {
			document.removeEventListener("visibilitychange", hide);
			close();
		};
	}, [close]);
	useEffect(() => {
		if (enabled && !document.hidden) audio.current?.mix.drive(telemetry);
	}, [enabled, telemetry]);
	const label =
		language === "en"
			? "Race audio"
			: language === "kk"
				? "Жарыс дыбысы"
				: "Звук гонки";
	return (
		<button
			className="rush-audio"
			type="button"
			aria-label={label}
			title={label}
			aria-pressed={enabled}
			onClick={() => {
				if (enabled) {
					close();
					setEnabled(false);
				} else if (window.AudioContext) {
					try {
						const ctx = new AudioContext();
						audio.current = { ctx, mix: createRushMixer(ctx) };
						setEnabled(true);
						void ctx.resume().catch(() => {
							if (audio.current?.ctx === ctx) {
								close();
								setEnabled(false);
							}
						});
					} catch {
						close();
						setEnabled(false);
					}
				}
			}}
		>
			<svg
				aria-hidden="true"
				width="18"
				height="18"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.7"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M4 9h4l5-4v14l-5-4H4z" />
				<path
					d={enabled ? "M16 9q3 3 0 6m2-9q6 6 0 12" : "m17 9 5 6m0-6-5 6"}
				/>
			</svg>
		</button>
	);
}
