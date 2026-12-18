import { useEffect, useRef, useState } from "react";
import {
	boost,
	finish,
	lap,
	lapCount,
	speed,
	startRace,
	status,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";
import "./rush.css";
import { Circuit } from "./rush-scene";

const copy = {
	ru: {
		standings: "Позиции в гонке",
		colors: ["Синий", "Красный", "Жёлтый", "Зелёный"],
		cars: "машины",
		player: "ВЫ",
		lap: "Круг",
		pickup: "Бонус взят",
		speed: "Скорость",
		unit: "км/ч",
		opponents: "Три соперника под управлением игры",
		back: "В лобби",
		solo: "Одиночный заезд",
		start: "Начать заезд",
		again: "Ещё заезд",
		help: "Объезжай барьеры: третий удар завершит заезд. В запасе три ускорения.",
		keys: "Стрелки или кнопки под трассой. Пробел — ускорение.",
		left: "Налево",
		right: "Направо",
		boost: "Ускорение",
		boosts: "Ускорения",
		damage: "Удары",
		lane: "Полоса",
		time: "Время",
		track: "Трасса Алматы",
		finish: "Финиш!",
		wrecked: "Заезд окончен",
		meters: "м",
		sec: "с",
		distance: "Дистанция",
	},
	kk: {
		standings: "Жарыстағы орындар",
		colors: ["Көк", "Қызыл", "Сары", "Жасыл"],
		cars: "көлік",
		player: "СІЗ",
		lap: "Айналым",
		pickup: "Бонус алынды",
		speed: "Жылдамдық",
		unit: "км/сағ",
		opponents: "Үш қарсыласты ойын басқарады",
		back: "Лоббиге оралу",
		solo: "Жеке жарыс",
		start: "Жарысты бастау",
		again: "Қайта жарысу",
		help: "Кедергілерден айналып өт: үшінші соққыдан кейін жарыс аяқталады. Үш рет үдей аласың.",
		keys: "Бағыттау пернелерін немесе төмендегі түймелерді пайдалан. Бос орын — үдеу.",
		left: "Солға",
		right: "Оңға",
		boost: "Үдеу",
		boosts: "Үдеу қоры",
		damage: "Соққы",
		lane: "Жолақ",
		time: "Уақыт",
		track: "Алматы жарыс жолы",
		finish: "Мәре!",
		wrecked: "Жарыс аяқталды",
		meters: "м",
		sec: "с",
		distance: "Қашықтық",
	},
	en: {
		standings: "Race standings",
		colors: ["Blue", "Red", "Yellow", "Green"],
		cars: "cars",
		player: "YOU",
		lap: "Lap",
		pickup: "Bonus collected",
		speed: "Speed",
		unit: "km/h",
		opponents: "Three computer-controlled rivals",
		back: "Back to lobby",
		solo: "Solo time trial",
		start: "Start race",
		again: "Race again",
		help: "Dodge the barriers: three hits end the run. Use your three boosts well.",
		keys: "Use the arrow keys or the controls below. Space to boost.",
		left: "Steer left",
		right: "Steer right",
		boost: "Boost",
		boosts: "Boosts left",
		damage: "Damage",
		lane: "Lane",
		time: "Time",
		track: "Almaty race circuit",
		finish: "Finish!",
		wrecked: "Race over",
		meters: "m",
		sec: "s",
		distance: "Distance",
	},
};

export function RushPage() {
	const lang = new URLSearchParams(location.search).get("lang");
	const t = copy[lang === "en" || lang === "kk" ? lang : "ru"];
	const race = useRef(startRace());
	const [frame, setFrame] = useState(race.current);
	const [run, setRun] = useState(0);
	const [graphicsFailed, setGraphicsFailed] = useState(false);
	const phase = run ? status(frame) : "ready";
	function start() {
		race.current = startRace();
		setFrame({ ...race.current });
		setRun((n) => n + 1);
	}
	useEffect(() => {
		if (!run) return;
		let id = 0,
			prev = 0,
			accumulated = 0;
		function draw(now: number) {
			if (prev) accumulated += Math.min((now - prev) / 1000, 0.1);
			prev = now;
			while (accumulated >= 1 / 60) {
				tick(race.current);
				accumulated -= 1 / 60;
			}
			setFrame({ ...race.current });
			if (status(race.current) === "racing") id = requestAnimationFrame(draw);
		}
		const visibility = () => {
			prev = 0;
			accumulated = 0;
		};
		function onKey(e: KeyboardEvent) {
			if (
				status(race.current) !== "racing" ||
				e.ctrlKey ||
				e.altKey ||
				e.metaKey
			)
				return;
			if (
				e.code !== "ArrowLeft" &&
				e.code !== "ArrowRight" &&
				e.code !== "Space"
			)
				return;
			if (
				e.code === "Space" &&
				e.target instanceof Element &&
				e.target.closest("button, a, input, select, textarea")
			)
				return;
			e.preventDefault();
			if (e.repeat) return;
			if (e.code === "Space") boost(race.current);
			else steer(race.current, e.code === "ArrowLeft" ? -1 : 1);
		}
		id = requestAnimationFrame(draw);
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("keydown", onKey);
		return () => {
			cancelAnimationFrame(id);
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("keydown", onKey);
		};
	}, [run]);
	const standings = [
		{
			id: 0,
			distance: frame.distance,
			finishTime: phase === "finished" ? frame.seconds : null,
		},
		...frame.rivals.map((rival, i) => ({
			id: i + 1,
			distance: Math.min(rival.distance, finish),
			finishTime: rival.finishTime,
		})),
	].sort((a, b) => {
		if (a.finishTime !== null && b.finishTime !== null)
			return a.finishTime - b.finishTime || b.id - a.id;
		return b.distance - a.distance || a.id - b.id;
	});
	return (
		<main className="rush-page" data-phase={phase}>
			<div className="rush-scene">
				<Circuit
					race={frame}
					label={t.track}
					failed={graphicsFailed}
					onFailed={setGraphicsFailed}
					unavailable={
						lang === "en"
							? "3D graphics are unavailable in this browser."
							: lang === "kk"
								? "Бұл браузер 3D графиканы қолдамайды."
								: "Этот браузер не поддерживает 3D-графику."
					}
				/>
				<div className="rush-overlay">
					<div className="rush-grid-leaders">
						<h1 className="rush-mark" aria-label="Almaty Rush">
							<svg viewBox="0 0 242 68" aria-hidden="true" focusable="false">
								<path
									d="M2 65L46 35l18 1 30-26 18 11L143 3l65 35 23 8-39-6-47-32-28 18 13 13-21-9-18-13-32 26-12-4L2 65z"
									fill="currentColor"
								/>
								<path
									d="m74 56 23-30 13 14-14-6zm45-4 25-29 27 17-24-11-12 8 7 2z"
									fill="currentColor"
								/>
							</svg>
							<span aria-hidden="true">
								ALMATY
								<strong>
									RUSH
									<span className="rush-mark-checks">
										▰<br />▰
									</span>
								</strong>
							</span>
						</h1>
						<ol aria-label={t.standings} className="rush-leaderboard">
							{standings.map((driver, i) => (
								<li
									key={driver.id}
									data-driver={driver.id}
									aria-current={driver.id === 0 ? "true" : undefined}
								>
									<span className="rush-place">{i + 1}</span>
									<span className="rush-driver-dot" aria-hidden="true" />
									<span className="rush-driver-name">
										{t.colors[driver.id]}
									</span>
									{driver.id === 0 && (
										<span className="rush-you">{t.player}</span>
									)}
									<b>
										{Math.floor(driver.distance)} {t.meters}
									</b>
								</li>
							))}
						</ol>
					</div>
					<RaceCourse distance={frame.distance} label={t.distance} />
					<div className="rush-badges">
						<div className="rush-stage">
							<span>{t.lap}</span>
							<b>
								{lap(frame)}
								<small>/{lapCount}</small>
							</b>
						</div>
						<div className="rush-field" title={t.opponents}>
							<svg
								viewBox="0 0 26 20"
								width="21"
								height="18"
								aria-hidden="true"
								focusable="false"
							>
								<path
									fill="currentColor"
									d="M9.4 9.4a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4Zm7.2 0a3.7 3.7 0 0 0 0-7.4c-.72 0-1.36.19-1.93.55a5.5 5.5 0 0 1 0 6.29c.57.36 1.21.56 1.93.56ZM2 17a6.8 6.8 0 0 1 13.6 0v1H2v-1Zm16 1v-1a8.19 8.19 0 0 0-2.58-6 6.8 6.8 0 0 1 8.58 6v1h-6Z"
								/>
							</svg>
							<span>
								<b>{standings.length}</b> {t.cars}
							</span>
						</div>
						<a className="rush-back" href="/" aria-label={t.back}>
							<span aria-hidden="true">←</span> {t.back}
						</a>
					</div>
				</div>
			</div>
			<div className="rush-dash">
				<div className="rush-metrics">
					<div className="rush-speed">
						<span className="rush-sr-only">{t.speed}</span>
						<b>{phase === "racing" ? Math.round(speed(frame) * 3.6) : 0}</b>
						<span>{t.unit}</span>
					</div>
					<div className="rush-hud">
						<span>
							{t.time}
							<b>
								{frame.seconds.toFixed(1)} {t.sec}
							</b>
						</span>
						<span data-danger={frame.hits >= 2 || undefined}>
							{t.damage}
							<b>{frame.hits}/3</b>
						</span>
						<span data-turbo={frame.turbo > 0 || undefined}>
							{t.boosts}
							<b>{frame.charges}/3</b>
						</span>
					</div>
				</div>
				{phase === "racing" ? (
					<div className="rush-drive">
						<div className="rush-drive-context">
							<span className="rush-lane">
								{t.lane} {frame.lane + 2}/3
							</span>
							{frame.pickupFlash > 0 && (
								<span className="rush-pickup">{t.pickup}</span>
							)}
							<span className="rush-shortcuts" aria-hidden="true">
								← &nbsp; ␣ &nbsp; →
							</span>
						</div>
						<div className="rush-controls">
							<button
								type="button"
								aria-label={t.left}
								onClick={() => steer(race.current, -1)}
							>
								←
							</button>
							<button
								type="button"
								className="rush-boost"
								disabled={!frame.charges || frame.turbo > 0 || frame.impact > 0}
								onClick={() => boost(race.current)}
							>
								<svg
									viewBox="0 0 12 16"
									width="12"
									height="16"
									aria-hidden="true"
									focusable="false"
								>
									<path
										fill="currentColor"
										d="M6.9 0 0 9.1h5.1L4.6 16 12 6.2H6.9z"
									/>
								</svg>
								{t.boost}
							</button>
							<button
								type="button"
								aria-label={t.right}
								onClick={() => steer(race.current, 1)}
							>
								→
							</button>
						</div>
					</div>
				) : (
					<div className="rush-start">
						{phase === "ready" ? (
							<div className="rush-ready-title">{t.solo}</div>
						) : (
							<h2 aria-live="polite">
								{phase === "finished" ? t.finish : t.wrecked}
							</h2>
						)}
						<p>{t.help}</p>
						<button type="button" disabled={graphicsFailed} onClick={start}>
							{phase === "ready" ? t.start : t.again}
						</button>
					</div>
				)}
				<p className="rush-help">{t.keys}</p>
			</div>
		</main>
	);
}

function RaceCourse({ distance, label }: { distance: number; label: string }) {
	const ratio = Math.max(0, Math.min(1, distance / finish));
	return (
		<div className="rush-course">
			<svg
				className="rush-course-peaks"
				viewBox="0 0 125 56"
				aria-hidden="true"
				focusable="false"
			>
				<path
					fill="currentColor"
					d="M0 56 24 32l10 9L60 9l16 19 11-11 37 39H0zm6-4h108L87 22 76 35 61 17 35 47l-10-9L6 52z"
				/>
			</svg>
			<div className="rush-course-inner">
				<progress
					className="rush-progress"
					aria-label={label}
					value={distance}
					max={finish}
				/>
				{Array.from({ length: lapCount }, (_, i) => i / lapCount).map(
					(point) => (
						<span
							className="rush-checkpoint"
							data-passed={ratio >= point || undefined}
							style={{ left: `${point * 100}%` }}
							key={point}
							aria-hidden="true"
						/>
					),
				)}
				<span
					className="rush-tracker"
					style={{ left: `${ratio * 100}%` }}
					aria-hidden="true"
				/>
			</div>
			<svg
				className="rush-finish-flag"
				viewBox="0 0 56 47"
				aria-hidden="true"
				focusable="false"
			>
				<path fill="currentColor" d="M12 2h44l-8 31H16l-3 12H1L12 2Z" />
				<path
					fill="#f9f5ff"
					d="m16 8 31 1-5 18-30-1 4-18Zm-1 2-8 29h3l8-29h-3Z"
				/>
				<path
					fill="currentColor"
					d="m22 8 6 .2-1.6 6-6-.2L22 8Zm11.9.4 6.1.2-1.7 6-6.1-.2 1.7-6ZM15 13.7l5.4.3-1.5 5.8-5.5-.2 1.6-5.9Zm11.4.5 6 .2-1.8 5.9-6-.2 1.8-5.9Zm11.8.4 6 .2-1.7 5.9-6.1-.1 1.8-6ZM19 19.8l5.6.3-1.5 6.1-5.7-.2 1.6-6.2Zm11.6.5 5.8.3-1.6 6.2-6.1-.3 1.9-6.2Z"
				/>
			</svg>
		</div>
	);
}
