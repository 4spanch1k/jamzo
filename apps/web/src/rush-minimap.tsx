import type { Language } from "./locale";
import type {
	AlmatyRoomState,
	AlmatyTeam,
} from "../../../games/almaty-rush/src/room-game";
import { almatyTeams } from "../../../games/almaty-rush/src/room-game";
import { finish } from "../../../games/almaty-rush/src/race";
import { mapPose, routePath, separateMarkers } from "./rush-minimap-geometry";
import "./rush-minimap.css";

const names = {
	en: {
		map: "Circuit map",
		line: "Start / finish",
		self: "You",
		teams: ["Blue", "Red", "Yellow", "Green"],
	},
	ru: {
		map: "Карта трассы",
		line: "Старт / финиш",
		self: "Вы",
		teams: ["Синие", "Красные", "Жёлтые", "Зелёные"],
	},
	kk: {
		map: "Трасса картасы",
		line: "Сөре / мәре",
		self: "Сіз",
		teams: ["Көктер", "Қызылдар", "Сарылар", "Жасылдар"],
	},
};
const colors = ["#2bc1ff", "#fb4458", "#ffd24b", "#59dc58"];
const start = mapPose(0, 0);
// Put the flag outside the starting grid so four clustered cars cannot hide it.
const flagX = start.x + (start.x > 108 ? 17 : -23);
type MapCar = { distance: number; x: number; team: AlmatyTeam };

export function RushMinimap({
	cars,
	own,
	language,
	layout,
}: {
	cars: MapCar[];
	own?: string;
	language: Language;
	layout: "venue" | "solo" | "controller";
}) {
	const t = names[language];
	const anchors = cars.map((car) => mapPose(car.distance, car.x));
	const marks = separateMarkers(anchors);
	const focus = cars.find((car) => car.team === own);
	const distance =
		focus?.distance ?? Math.max(0, ...cars.map((car) => car.distance));
	const progress = Math.max(
		0,
		Math.min(100, Math.floor((100 * distance) / finish)),
	);
	return (
		<figure className="rush-minimap" data-layout={layout} aria-label={t.map}>
			<figcaption>
				<span>{t.map}</span>
				<b>{progress}%</b>
			</figcaption>
			<svg viewBox="0 0 216 132" role="img" aria-label={t.map}>
				<path
					d={routePath}
					fill="none"
					stroke="#8fb6e4"
					strokeOpacity=".22"
					strokeWidth="8.5"
					strokeLinejoin="round"
				/>
				<path
					d={routePath}
					fill="none"
					stroke="#d7e6f6"
					strokeWidth="2.3"
					strokeLinejoin="round"
				/>
				<g
					transform={`translate(${start.x} ${start.y}) rotate(${start.heading})`}
					data-start-finish=""
				>
					<title>{t.line}</title>
					<path
						d="M-7 -2h14v4H-7z"
						fill="#11192e"
						stroke="#fff"
						strokeWidth="1"
					/>
					<path d="M-6-2h3v2h3v2h-3V0h-3zm6 0h3v2h3v2H3V0H0z" fill="#fff" />
				</g>
				<g transform={`translate(${flagX} ${start.y})`} aria-hidden="true">
					<path
						d="M0 6V-6h8v6H0"
						fill="#1c283d"
						stroke="#f3f8ff"
						strokeWidth="1.3"
						strokeLinejoin="round"
					/>
					<path d="M0-6h4v3H0zm4 3h4v3H4z" fill="#f3f8ff" />
				</g>
				{cars.map((car, i) => {
					const a = anchors[i],
						p = marks[i],
						color = colors[almatyTeams.indexOf(car.team)];
					const self = car.team === own;
					return (
						<g key={car.team} data-team={car.team} data-own={self || undefined}>
							<title>
								{t.teams[almatyTeams.indexOf(car.team)]}
								{self ? ` · ${t.self}` : ""}
							</title>
							<line
								x1={a.x}
								y1={a.y}
								x2={p.x}
								y2={p.y}
								stroke={color}
								strokeWidth="1.5"
							/>
							<circle cx={a.x} cy={a.y} r="1.35" fill={color} />
							<g
								className="rush-map-marker"
								style={{ transform: `translate(${p.x}px,${p.y}px)` }}
							>
								{self && (
									<circle
										r="6.9"
										fill="none"
										stroke="#fff"
										strokeWidth="1.35"
									/>
								)}
								<path
									transform={`rotate(${a.heading})`}
									d="M0-5.1 3.9 3.6 0 2.2-3.9 3.6Z"
									fill={color}
									stroke="#091322"
									strokeWidth="1.2"
									strokeLinejoin="round"
								/>
							</g>
						</g>
					);
				})}
			</svg>
		</figure>
	);
}

export function ControllerMinimap({
	state,
	own,
	language,
}: {
	state: AlmatyRoomState;
	own?: string;
	language: Language;
}) {
	return (
		<RushMinimap
			cars={state.cars.filter((car) => car.crew > 0)}
			own={own}
			language={language}
			layout="controller"
		/>
	);
}
