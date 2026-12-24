import { RushPhysicsInspector } from "./rush-physics-inspector";
import { RushSteerButton } from "./rush-steer-button";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	boost,
	finish,
	lap,
	lapCount,
	startRace,
	status,
	steer,
} from "../../../games/almaty-rush/src/race";
import { soloClock } from "../../../games/almaty-rush/src/solo-clock";
import "./rush.css";
import "./rush-race-desk.css";
import { TimingTower, DashTelemetry, RaceNotices, RushPodium } from "./rush-race-desk";
import { RushMinimap } from "./rush-minimap";
import { almatyTeams } from "../../../games/almaty-rush/src/room-game";
import { tyreScrub } from "./rush-driving-feedback";
import { RushAudio } from "./rush-audio";
import { Circuit } from "./rush-scene";
import { RushMark, RaceCourse } from "./rush-broadcast";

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
		help: "Объезжай барьеры, чтобы не терять скорость. В запасе три ускорения.",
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
		help: "Жылдамдықты жоғалтпау үшін кедергілерді айналып өт. Үш рет үдей аласың.",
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
		help: "Dodge the barriers to keep your speed. You start with three boosts.",
		keys: "Use the arrow keys or the controls below. Space to boost.",
		left: "Steer left",
		right: "Steer right",
		boost: "Boost",
		boosts: "Boosts left",
		damage: "Hits",
		lane: "Lane",
		time: "Time",
		track: "Almaty race circuit",
		finish: "Finish!",
		meters: "m",
		sec: "s",
		distance: "Distance",
	},
};

// Keep the same A/B switch on a replay as on the first start.
function createSoloRace() {
 return startRace(new URLSearchParams(location.search).get("drift")!=="off");
}
export function RushPage() {
	const lang = new URLSearchParams(location.search).get("lang");
	const language = lang === "en" || lang === "kk" ? lang : "ru";
	const t = copy[language];
	const [physicsInspector] = useState(() => new URLSearchParams(location.search).get("physics") === "1");
	const [frame, setFrame] = useState(() => createSoloRace());
	const [countdown,setCountdown] = useState<number|null>(null);
	const startGate = useRef(false);
	const race = useRef(frame);
	const liveFrame = useRef(frame);
	const clock = useRef<ReturnType<typeof soloClock> | null>(null);
	const [run, setRun] = useState(0);
	const [graphicsFailed, setGraphicsFailed] = useState(false);
	const phase = countdown!==null ? "countdown" : run ? status(frame) : "ready";
	function start() {
		if(startGate.current) return;
		startGate.current=true;
		race.current=createSoloRace();
		clock.current=null; liveFrame.current=race.current;
		setFrame(race.current); setCountdown(3);
	}
	const counting=countdown!==null;
	useEffect(()=>{
		if(!counting) return;
		let id=0, previous=performance.now(), remaining=3000;
		const tick=(now:number)=>{
			if(!document.hidden) remaining-=now-previous;
			previous=now;
			if(remaining>0){setCountdown(Math.ceil(remaining/1000));id=requestAnimationFrame(tick);return}
			clock.current=soloClock(race.current,now);
			startGate.current=false;setCountdown(null);setRun(n=>n+1);
		};
		const visibility=()=>{previous=performance.now()};
		document.addEventListener("visibilitychange",visibility);id=requestAnimationFrame(tick);
		return ()=>{cancelAnimationFrame(id);document.removeEventListener("visibilitychange",visibility)};
	},[counting]);
	const drive = useCallback((action: "boost" | -1 | 1) => {
		if (document.hidden || !clock.current) return;
		// Do not apply a steering command retroactively to earlier missed frames.
		clock.current.advance(performance.now());
		if (action === "boost") boost(race.current);
		else steer(race.current, action);
		liveFrame.current = clock.current.sample();
		setFrame({ ...race.current });
	}, []);
	useEffect(() => {
		const timeline = clock.current;
		if (!run || !timeline) return;
		let id = 0, lastHud = -Infinity;
		const draw = (now: number) => {
			if (!document.hidden) {
				timeline.advance(now);
				liveFrame.current = timeline.sample();
				// The clock displays tenths; the canvas still receives every physics update.
				if (now - lastHud >= 100 || status(race.current) !== "racing") {
					setFrame({ ...race.current });
					lastHud = now;
				}
			}
			if (status(race.current) === "racing") id = requestAnimationFrame(draw);
		};
		const visibility = () => {
			if (!document.hidden) timeline.resume(performance.now());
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
			drive(e.code === "Space" ? "boost" : e.code === "ArrowLeft" ? -1 : 1);
		}
		id = requestAnimationFrame(draw);
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("keydown", onKey);
		return () => {
			cancelAnimationFrame(id);
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("keydown", onKey);
		};
	}, [run, drive]);
	const standings = [
		{
			id: 0,
			distance: frame.distance,
			finishTime: phase === "finished" ? frame.seconds : null, turbo: frame.turbo,
		},
		...frame.rivals.map((rival, i) => ({
			id: i + 1,
			distance: Math.min(rival.distance, finish),
			finishTime: rival.finishTime, turbo: "turbo" in rival && typeof rival.turbo === "number" ? rival.turbo : 0,
		})),
	].sort((a, b) => {
		if (a.finishTime !== null && b.finishTime !== null)
			return a.finishTime - b.finishTime || b.id - a.id;
		return b.distance - a.distance || a.id - b.id;
	});
	const contact=frame.lastContact;
	const drift=frame.drift;
	return (
		<main className="rush-page" data-phase={phase} data-station={Math.floor(frame.distance)} data-drift={drift?.active?"active":undefined} data-drift-rewards={drift?.rewards??0}>
			<div className="rush-scene">
				{physicsInspector && <RushPhysicsInspector race={frame}/>}
				<Circuit
					race={frame}
					liveRace={liveFrame}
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
					{phase==="finished" ? <RushPodium cars={standings} language={language}/> : <RaceNotices language={language} seconds={frame.seconds} lap={lap(frame)} laps={lapCount} position={standings.findIndex(c=>c.id===0)+1} subject={0} active={phase==="racing"} countdown={countdown} contact={contact}/>}
					<div className="rush-grid-leaders">
						<RushMark />
						<TimingTower cars={standings} focus={0} language={language} seconds={frame.seconds} active={phase==="racing"} />
					</div>
					<RushMinimap layout="solo" language={lang === "en" || lang === "kk" ? lang : "ru"} own="blue"
						cars={[frame,...frame.rivals].map((car,i) => ({ team: almatyTeams[i], distance: car.distance, x: car.x }))} />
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
						<RushAudio language={lang} frame={{mode:"solo",cars:[frame,...frame.rivals].map((car,i)=>({
                            team:almatyTeams[i], x:car.x, distance:car.distance, speed:car.velocity,
                            longAccel:car.longAccel, turbo:car.turbo, scrub:tyreScrub(car), hits:car.hits,
                            lastBarrier:car.lastBarrier, barrierEntrySpeed:"barrierEntrySpeed" in car?Number(car.barrierEntrySpeed):0,
              lastPad:"lastPad" in car?Number(car.lastPad):-1,barrierHitAt:"barrierHitAt" in car?Number(car.barrierHitAt):-1,
                            pickupCount:car.collected.length, contact:car.lastContact, lap:lap(car),
                            seconds:frame.seconds, countdown:countdown??0, focus:i===0, subject:i, won:phase==="finished"&&standings[0]?.id===i,
                            finished:phase==="finished"||car.distance>=finish, racing:phase==="racing"&&car.distance<finish,
                        }))}} />
						<a className="rush-back" href="/" aria-label={t.back}>
							<span aria-hidden="true">←</span> {t.back}
						</a>
					</div>
				</div>
			</div>
			<div className="rush-dash">
				<DashTelemetry language={language} seconds={frame.seconds} velocity={frame.velocity}
					hits={frame.hits} impact={frame.impact} charges={frame.charges} turbo={frame.turbo} enabled={phase==="racing"} />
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
							<RushSteerButton label={t.left} arrow="←" press={() => drive(-1)} />
							<button
								type="button"
								className="rush-boost"
								disabled={!frame.charges || frame.turbo > 0 || frame.impact > 0}
								onClick={() => drive("boost")}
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
							<RushSteerButton label={t.right} arrow="→" press={() => drive(1)} />
						</div>
					</div>
				) : phase==="countdown" ? null : (
					<div className="rush-start">
						{phase === "ready" ? (
							<div className="rush-ready-title">{t.solo}</div>
						) : (
							<h2 aria-live="polite">
								{t.finish}
							</h2>
						)}
						{phase==="ready" && <p>{t.help}</p>}
						<button type="button" disabled={graphicsFailed} onClick={start}>
							{phase === "ready" ? t.start : t.again}
						</button>
					</div>
				)}
				{phase==="ready" && <p className="rush-help">{t.keys}</p>}
			</div>
		</main>
	);
}
