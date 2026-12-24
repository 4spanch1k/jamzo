import { useCallback, useEffect, useRef, useState } from "react";
import { createRaceMix, loadRaceMix, type SoundFrame } from "./rush-live-mix";
import {
	decodeMixSettings,
	mixChannels,
	settingsKey,
	type MixSettings,
} from "./rush-mix-levels";
const words = {
	en: [
		"Race audio",
		"Audio mix",
		"Master",
		"Engine",
		"Opponents",
		"Collisions",
		"Environment",
		"Nitro",
		"Interface",
		"Mute",
		"Audio could not be loaded. Tap to retry.",
	],
	kk: [
		"Жарыс дыбысы",
		"Дыбыс баптаулары",
		"Жалпы",
		"Қозғалтқыш",
		"Қарсыластар",
		"Соқтығыс",
		"Орта",
		"Нитро",
		"Интерфейс",
		"Өшіру",
		"Дыбыс жүктелмеді. Қайта басыңыз.",
	],
	ru: [
		"Звук гонки",
		"Настройки звука",
		"Общая",
		"Двигатель",
		"Соперники",
		"Столкновения",
		"Окружение",
		"Нитро",
		"Интерфейс",
		"Без звука",
		"Не удалось загрузить звук. Нажмите ещё раз.",
	],
};
function read(key: string) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}
function store(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* private browsing/quota */
	}
}
const enabledKey = settingsKey + ".on";
export function RushAudio({
	frame,
	language,
}: {
	frame: SoundFrame;
	language: string | null;
}) {
	const text = words[language === "en" || language === "kk" ? language : "ru"];
	const [inspect] = useState(
		() => new URLSearchParams(location.search).get("audioinspect") === "1",
	);
	const [enabled, setEnabled] = useState(false),
		[panel, setPanel] = useState(false),
		[error, setError] = useState(false);
	const [levels, setLevels] = useState(() =>
		decodeMixSettings(read(settingsKey)),
	);
	const stage = useRef<{
		ctx: AudioContext;
		mix?: ReturnType<typeof createRaceMix>;
	} | null>(null);
	const current = useRef({ frame, levels });
	current.current = { frame, levels };
	const close = useCallback(() => {
		const old = stage.current;
		stage.current = null;
		old?.mix?.dispose();
		if (old && old.ctx.state !== "closed") void old.ctx.close().catch(() => {});
	}, []);
	const open = useCallback(() => {
		if (stage.current) return;
		const Audio =
			window.AudioContext ??
			(window as unknown as { webkitAudioContext?: typeof AudioContext })
				.webkitAudioContext;
		if (!Audio) {
			setError(true);
			return;
		}
		try {
			const ctx = new Audio({ latencyHint: "interactive" }),
				session: { ctx: AudioContext; mix?: ReturnType<typeof createRaceMix> } =
					{ ctx };
			stage.current = session;
			setError(false);
			// Safari requires resume() inside the trusted input handler, before any fetch/await.
			void Promise.all([ctx.resume(), loadRaceMix(ctx)])
				.then(([, banks]) => {
					if (stage.current !== session) return;
					session.mix = createRaceMix(ctx, banks, current.current.levels);
					if (!document.hidden) session.mix.drive(current.current.frame);
					setEnabled(true);
					store(enabledKey, "1");
				})
				.catch(() => {
					if (stage.current === session) {
						close();
						setEnabled(false);
						setError(true);
					}
				});
		} catch {
			close();
			setEnabled(false);
			setError(true);
		}
	}, [close]);
	useEffect(() => {
		const retryGesture = (e: Event) => {
			if (
				!e.isTrusted ||
				(e.target instanceof Element && e.target.closest(".rush-mix-controls"))
			)
				return;
			if (read(enabledKey) === "1") open();
		};
		const visibility = () => {
			const s = stage.current;
			if (!s) return;
			if (document.hidden) {
				s.mix?.quiet();
				void s.ctx.suspend().catch(() => {});
			} else if (s.ctx.state === "suspended")
				void s.ctx.resume().catch(() => {});
		};
		document.addEventListener("pointerdown", retryGesture);
		document.addEventListener("keydown", retryGesture);
		document.addEventListener("visibilitychange", visibility);
		return () => {
			document.removeEventListener("pointerdown", retryGesture);
			document.removeEventListener("keydown", retryGesture);
			document.removeEventListener("visibilitychange", visibility);
			close();
		};
	}, [close, open]);
	useEffect(() => {
		if (document.hidden) return;
		stage.current?.mix?.drive(frame);
		if (inspect)
			window.dispatchEvent(
				new CustomEvent("jamzo-audio-frame", { detail: frame }),
			);
	}, [frame, inspect]);
	useEffect(() => {
		stage.current?.mix?.levels(levels);
		store(settingsKey, JSON.stringify(levels));
	}, [levels]);
	const change = (next: MixSettings) => setLevels(next);
	return (
		<div className="rush-mix-controls">
			<button
				className="rush-audio"
				type="button"
				aria-label={text[0]}
				title={error ? text[10] : text[0]}
				aria-pressed={enabled}
				onClick={() => {
					if (stage.current) {
						store(enabledKey, "0");
						close();
						setEnabled(false);
					} else open();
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
			<button
				className="rush-mix-open"
				type="button"
				aria-label={text[1]}
				title={text[1]}
				aria-expanded={panel}
				onClick={() => setPanel((p) => !p)}
			>
				⋯
			</button>
			{panel && (
				<fieldset className="rush-mix-panel">
					<legend>{text[1]}</legend>
					{mixChannels.map((k, i) => (
						<div key={k}>
							<label>
								{text[2 + i]}
								<input
									aria-label={text[2 + i]}
									type="range"
									min={0}
									max={100}
									step={1}
									value={levels[k].volume}
									onChange={(e) =>
										change({
											...levels,
											[k]: { ...levels[k], volume: Number(e.target.value) },
										})
									}
								/>
							</label>
							<input
								type="checkbox"
								aria-label={text[9] + ": " + text[2 + i]}
								title={text[9]}
								checked={levels[k].muted}
								onChange={(e) =>
									change({
										...levels,
										[k]: { ...levels[k], muted: e.target.checked },
									})
								}
							/>
						</div>
					))}
				</fieldset>
			)}
			{error && <small role="status">{text[10]}</small>}
		</div>
	);
}
