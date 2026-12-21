import { useCallback, useEffect, useRef, useState } from "react";

import { gearbox, tunnelMix } from "./rush-driving-feedback";

type Telemetry = {
	distance: number;
	scrub: number;
	subject?: number;
	speed: number;
	turbo: number;
	hits: number;
	seconds: number;
	racing: boolean;
};

// An engine and filtered intake, tyre and impact voices. One mix for the focused
// car (not four competing engines); no audio files or per-frame node allocation.
function createRushMixer(ctx: AudioContext) {
	const master = ctx.createGain(),
		engine = ctx.createOscillator(),
		roar = ctx.createGain();
	master.gain.value = 0;
	master.connect(ctx.destination);
	engine.setPeriodicWave(
		ctx.createPeriodicWave(
			new Float32Array(7),
			new Float32Array([0, 0.8, 0.24, 0.35, 0.08, 0.13, 0.06]),
		),
	);
	roar.gain.value = 0.07;
	engine.connect(roar).connect(master);
	engine.start();
	// Only reflected engine energy enters the tunnel return. The silent dry mix,
	// the unmounted mixer and background tabs all retain the existing master gate.
	const earlyReflection = ctx.createDelay(0.1), wall = ctx.createBiquadFilter(), wet = ctx.createGain();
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
	const induction = filter("highpass", 1800),
		tyres = filter("bandpass", 1050);
	const thump = filter("lowpass", 530);
	air.start();
	let previous: Telemetry | null = null;
	let gear = 0;
	function quiet() {
		master.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
		previous = null;
	}
	return {
		quiet,
		drive(car: Telemetry) {
			if (!car.racing) {
				quiet();
				return;
			}
			const at = ctx.currentTime;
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
			engine.frequency.setTargetAtTime(
				next.rpm / 30,
				at,
				0.075,
			);
			induction.setTargetAtTime(car.turbo > 0 ? 0.1 : 0.006, at, 0.1);
			tyres.setTargetAtTime(
				Math.min(0.095, car.scrub * 0.073 + Math.max(0, decel - 2) * 0.003),
				at,
				0.06,
			);
			if (contiguous && previous && car.hits > previous.hits) {
				thump.cancelScheduledValues(at);
				thump.setValueAtTime(0.5, at);
				thump.exponentialRampToValueAtTime(0.0001, at + 0.2);
			}
			previous = car;
		},
	};
}

export function RushAudio({
	language,
	subject,
	distance,
	scrub,
	speed,
	turbo,
	hits,
	seconds,
	racing,
}: Telemetry & { language: string | null }) {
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
		if (enabled && !document.hidden)
			audio.current?.mix.drive({
				subject,
				distance,
				scrub,
				speed,
				turbo,
				hits,
				seconds,
				racing,
			});
	}, [subject, distance, scrub, speed, turbo, hits, seconds, racing, enabled]);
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
