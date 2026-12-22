import { finish, lapCount } from "../../../games/almaty-rush/src/race";

/** The broken A traces a switchback; the terminal cuts repeat the timing ticks below. */
export function RushMark() {
	return (
		<div className="ar-signature" role="img" aria-label="Almaty Rush">
			<svg viewBox="0 0 53 46" aria-hidden="true">
				<path d="M0 40 24 4h11L17 31h12l-6 9z" fill="#f4f0de" />
				<path d="m37 8 15 32H30l5-8h5l-8-16z" fill="#ff664a" />
			</svg>
			<div>
				<small>
					JAMZO <i /> MOTOR SPORT
				</small>
				<strong>
					ALMATY<span>RUSH</span>
				</strong>
			</div>
		</div>
	);
}

export function RaceCourse({
	distance,
	label,
}: {
	distance: number;
	label: string;
}) {
	const ratio = Math.max(0, Math.min(1, distance / finish));
	return (
		<div className="ar-course" aria-label={label}>
			<div className="ar-course-meta">
				<span>{label}</span>
				<b>{Math.floor(ratio * 100)}%</b>
			</div>
			<div className="ar-course-track">
				<progress
					aria-label={label}
					max={finish}
					value={Math.max(0, distance)}
				/>
				{Array.from({ length: lapCount - 1 }, (_, i) => (
					<i key={i} style={{ left: `${(100 * (i + 1)) / lapCount}%` }} />
				))}
			</div>
		</div>
	);
}
