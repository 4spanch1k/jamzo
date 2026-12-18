import { finish, lapCount } from "../../../games/almaty-rush/src/race";

export function RushMark() {
	return (
		<div className="rush-mark" role="img" aria-label="Almaty Rush">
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
