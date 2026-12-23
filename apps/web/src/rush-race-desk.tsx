import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { RushContact } from "../../../games/almaty-rush/src/contact";
import type { Language } from "./locale";
import { trackOrder, type OrderHistory } from "./rush-position-feedback";
import { impactFloor } from "./rush-contact-feel";
import { gearbox } from "./rush-driving-feedback";

const copy = {
	en: {
		gap: "To leader",
		lead: "Leader",
		you: "You",
		watch: "On board",
		order: "Race order",
		m: "m",
		s: "s",

		speed: "Speed",
		km: "km/h",
		gear: "Gear",
		rpm: "RPM",
		stock: "Boosts left",
		hits: "Hits",
		time: "Time",
		go: "GO",
		last: "Final lap",
		pass: "Overtake",
		contact: "Contact",
		rear: "Rear contact",
		rail: "Barrier contact",
		finish: "Classification",

		active: "Nitro active",

		teams: ["Blue", "Red", "Yellow", "Green"],
	},
	ru: {
		gap: "От лидера",
		lead: "Лидер",
		you: "Вы",
		watch: "В кадре",
		order: "Позиции",
		m: "м",
		s: "с",

		speed: "Скорость",
		km: "км/ч",
		gear: "Передача",
		rpm: "об/мин",
		stock: "Ускорения",
		hits: "Удары",
		time: "Время",
		go: "СТАРТ",
		last: "Последний круг",
		pass: "Обгон",
		contact: "Контакт",
		rear: "Удар сзади",
		rail: "Отбойник",
		finish: "Итоги заезда",

		active: "Нитро активно",

		teams: ["Синие", "Красные", "Жёлтые", "Зелёные"],
	},
	kk: {
		gap: "Көшбасшыдан",
		lead: "Көшбасшы",
		you: "Сіз",
		watch: "Кадрда",
		order: "Жарыс реті",
		m: "м",
		s: "с",

		speed: "Жылдамдық",
		km: "км/сағ",
		gear: "Беріліс",
		rpm: "айн/мин",
		stock: "Үдеу қоры",
		hits: "Соққы",
		time: "Уақыт",
		go: "АЛҒА",
		last: "Соңғы айналым",
		pass: "Басып озу",
		contact: "Жанасу",
		rear: "Арттан соғылу",
		rail: "Қоршау",
		finish: "Жарыс нәтижесі",

		active: "Нитро қосулы",

		teams: ["Көктер", "Қызылдар", "Сарылар", "Жасылдар"],
	},
};
export type TimingCar = {
	id: number;
	distance: number;
	finishTime: number | null;
	turbo?: number;
};
const shiftThresholds = Array.from({ length: 12 }, (_, i) =>
	Math.round(((i + 0.4) * 7600) / 12),
);
const paint = ["#65ceff", "#ff675e", "#ffcd4b", "#87dc69"];
export function gapLabel(leader: TimingCar, car: TimingCar, lang: Language) {
	const t = copy[lang];
	if (car.id === leader.id) return t.lead;
	if (car.finishTime !== null && leader.finishTime !== null)
		return `+${Math.max(0, car.finishTime - leader.finishTime).toFixed(2)} ${t.s}`;
	return `+${Math.max(0, Math.round(leader.distance - car.distance))} ${t.m}`;
}
export function formatRaceTime(s: number) {
	const ms = Math.max(0, Math.floor(s * 1000 + 1e-6));
	return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}
export function TimingTower({
	cars,
	focus,
	language,
	venue = false,
	seconds,
	active,
}: {
	cars: TimingCar[];
	focus: number;
	language: Language;
	venue?: boolean;
	seconds: number;
	active: boolean;
}) {
	const t = copy[language];
	const leader = cars[0];
	const last = useRef<OrderHistory | undefined>(undefined);
	const order = cars.map(car=>car.id).join(",");
	const history = trackOrder(last.current,order,seconds,active);
	useEffect(()=>{ last.current=history; },[history]);
	const change = (id:number) => {
		const entry=history.changes.get(id);
		return entry && seconds-entry.at < 1.8 ? entry.delta : 0;
	};
	return (
		<div className="rush-timing">
			<div className="rush-timing-head">
				<span>{t.order}</span>
				<span>{t.gap}</span>
			</div>
			<ol
				aria-label={t.order}
				className="rush-leaderboard"
				style={{ "--rows": cars.length } as CSSProperties}
			>
				{cars.map((car, i) => (
					<li
						key={car.id}
						data-driver={car.id}
						data-leading={i === 0 || undefined}
						data-distance={car.distance}
						data-rank-delta={change(car.id) || undefined}
						aria-current={car.id === focus ? "true" : undefined}
						style={
							{
								transform: `translateY(${i * 100}%)`,
								"--driver": paint[car.id],
							} as CSSProperties
						}
					>
						<span className="rush-place">{String(i + 1).padStart(2, "0")}</span>
						<span className="rush-driver-dot" aria-hidden="true" />
						<span className="rush-driver-name">{t.teams[car.id]}{change(car.id)!==0 && (
							<small className="rush-moved" aria-label={`${t.order}: ${change(car.id)>0?"+":""}${change(car.id)}`}>
								{change(car.id)>0 ? "▴" : "▾"}{Math.abs(change(car.id))}
							</small>
						)}</span>
						<span className="rush-stamps">
							{car.id === focus && (
								<span className="rush-you">{venue ? t.watch : t.you}</span>
							)}
							{active && car.finishTime === null && (car.turbo ?? 0) > 0 && (
								<i
									className="rush-nitro-stamp"
									role="img"
									aria-label={t.active}
								>
									N₂O
								</i>
							)}
						</span>
						<b>{gapLabel(leader, car, language)}</b>
					</li>
				))}
			</ol>
		</div>
	);
}
export function DashTelemetry({
	language,
	velocity,
	enabled,
	turbo,
	hits,
	impact,
	charges,
	seconds,
	subject = 0,
}: {
	language: Language;
	velocity: number;
	enabled: boolean;
	turbo: number;
	hits: number;
	impact: number;
	charges: number;
	seconds: number;
	subject?: number;
}) {
	const t = copy[language];
	const gear = useRef({ n: 0, subject });
	const engine = gearbox(
		enabled ? velocity : 0,
		gear.current.subject === subject ? gear.current.n : 0,
	);
	useEffect(() => {
		gear.current = { n: engine.gear, subject };
	}, [engine.gear, subject]);
	const rpm = enabled ? Math.round(engine.rpm) : 0;
	return (
		<div
			className="rush-metrics"
			data-boosting={turbo > 0 || undefined}
			style={{ "--driver": paint[subject] } as CSSProperties}
		>
			<meter
				className="rush-sr-only"
				aria-label={t.rpm}
				min={0}
				max={7600}
				value={rpm}
			/>
			<div className="rush-shift" aria-hidden="true">
				{shiftThresholds.map((limit) => (
					<i
						key={limit}
						data-lit={rpm > limit || undefined}
						data-red={limit >= 6500 || undefined}
					/>
				))}
			</div>
			<div className="rush-instruments">
				<div className="rush-speed">
					<span className="rush-sr-only">{t.speed}</span>
					<b>{enabled ? Math.round(velocity * 3.6) : 0}</b>
					<span>{t.km}</span>
				</div>
				<div className="rush-gear">
					<span>{t.gear}</span>
					<b>{enabled ? engine.gear + 1 : "N"}</b>
				</div>
			</div>
			<div className="rush-hud">
				<span>
					{t.time}
					<b>{formatRaceTime(seconds).slice(0, -2)}</b>
				</span>
				<span data-danger={impact > 0 || undefined}>
					{t.hits}
					<b>{hits}</b>
				</span>
				<span data-turbo={turbo > 0 || undefined}>
					{t.stock}
					<b>{charges}/3</b>
					<i className="rush-reserve" aria-hidden="true">
						{[1, 2, 3].map((n) => (
							<em key={n} data-lit={n <= charges || undefined} />
						))}
					</i>
				</span>
			</div>
		</div>
	);
}
// Notices follow simulation time: pausing cannot advance an overtake banner, and
// reconnecting to an old event cannot cause a new contact notification.
export function RaceNotices({
	language,
	seconds,
	lap,
	laps,
	position,
	subject,
	contact,
	active,
	countdown,
}: {
	language: Language;
	seconds: number;
	lap: number;
	laps: number;
	position: number;
	subject: number;
	contact?: RushContact;
	active: boolean;
	countdown?: number | null;
}) {
	const t = copy[language];
	const prev = useRef<{
		lap: number;
		pos: number;
		sec: number;
		owner: number;
		id?: string;
	} | null>(null);
	const [notice, setNotice] = useState<{
		title: string;
		end: number;
		stamp: number;
	} | null>(null);
	useEffect(() => {
		const p = prev.current;
		prev.current = {
			lap,
			pos: position,
			sec: seconds,
			owner: subject,
			id: contact?.id,
		};
		if (!active || !p || p.owner !== subject || seconds < p.sec) {
			setNotice(null);
			return;
		}
		let title = "";
		if (lap === laps && lap > p.lap) title = t.last;
		else if (contact && contact.strength >= impactFloor && contact.id !== p.id && seconds >= contact.seconds && seconds - contact.seconds < 1.2)
			title =
				contact.kind === "rail"
					? t.rail
					: contact.kind === "rear"
						? t.rear
						: t.contact;
		else if (position > 0 && p.pos > position)
			title = `${t.pass} · P${position}`;
		if (title) setNotice({ title, end: seconds + 1.8, stamp: seconds });
	}, [active, seconds, lap, laps, position, subject, contact, t]);
	const step =
		countdown != null && countdown > 0
			? String(countdown)
			: active && seconds < 0.9
				? t.go
				: null;
	if (step)
		return (
			<div
				className="rush-start-signal"
				role="status"
				key={step}
				data-go={step === t.go || undefined}
			>
				<div aria-hidden="true">
					{[3, 2, 1].map((n) => (
						<i
							key={n}
							data-on={
								step === t.go || (!!countdown && n >= countdown) || undefined
							}
						/>
					))}
				</div>
				<strong>{step}</strong>
			</div>
		);
	return notice && active && seconds < notice.end ? (
		<output className="rush-race-notice" key={notice.stamp}>
			{notice.title}
		</output>
	) : null;
}
const podiumBodies = ["gt", "red", "yellow", "green"] as const;
function PodiumCar({ slot }: { slot: number }) {
	// Transparent turntable renders exported from the actual production bodies.
	return (
		<img
			className="rush-podium-car"
			src={`/rush-art/fleet-v5/podium-${podiumBodies[slot]}.webp`}
			width={360}
			height={144}
			alt=""
		/>
	);
}
export function RushPodium({
	cars,
	language,
}: {
	cars: TimingCar[];
	language: Language;
}) {
	const t = copy[language];
	return (
		<section aria-label={t.finish} className="rush-podium">
			<div className="rush-podium-head">
				<span>JAMZO / ALMATY RUSH</span>
				<h2>{t.finish}</h2>
			</div>
			<ol>
				{cars.slice(0, 3).map((c, i) => (
					<li
						key={c.id}
						data-place={i + 1}
						style={{ "--driver": paint[c.id] } as CSSProperties}
					>
						<PodiumCar slot={c.id} />
						<b className="rush-podium-place">
							{String(i + 1).padStart(2, "0")}
						</b>
						<strong>{t.teams[c.id]}</strong>
						<small>
							{c.finishTime != null
								? formatRaceTime(c.finishTime)
								: `${Math.floor(c.distance)} ${t.m}`}
						</small>
					</li>
				))}
			</ol>
			{cars[3] && (
				<div className="rush-fourth">
					04　{t.teams[cars[3].id]}
					<span>
						{cars[3].finishTime != null
							? formatRaceTime(cars[3].finishTime)
							: `${Math.floor(cars[3].distance)} ${t.m}`}
					</span>
				</div>
			)}
		</section>
	);
}
