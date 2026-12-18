import type { AlmatyCarView } from "../../../games/almaty-rush/src/room-game";

type Subject = Pick<AlmatyCarView, "crew" | "status" | "place">;

/** Preserve the familiar blue chase camera until its crew retires. Don't
 * cut back and forth on overtakes; keep the next occupied racing slot instead.
 * At the finish point the broadcast at the authoritative first-place car. */
export function chaseSlot(
	cars: readonly (Subject | undefined)[],
	complete: boolean,
) {
	const active = complete
		? -1
		: cars.findIndex((car) => car && car.crew > 0 && car.status === "racing");
	if (active >= 0) return active;
	const winner = cars.findIndex(
		(car) => car && car.crew > 0 && car.place === 1,
	);
	return winner >= 0
		? winner
		: Math.max(
				0,
				cars.findIndex((car) => car && car.crew > 0),
			);
}

/** The retired cars stop simulating collisions. Dedupe only the final drawing,
 * not the standings, using the footprint of the 2.25 x 4.5 m coupe on our
 * closed track (4.3 m between lane centers). Keep the higher-ranked crew. */
export function finishGrid<T extends Pick<AlmatyCarView, "distance" | "x">>(
	ranked: readonly T[],
	lapLength: number,
): T[] {
	const drawn: T[] = [];
	for (const car of ranked) {
		const overlap = drawn.some((prior) => {
			const delta = Math.abs(prior.distance - car.distance) % lapLength;
			return (
				Math.min(delta, lapLength - delta) < 4.4 &&
				Math.abs(prior.x - car.x) * 4.3 < 2.2
			);
		});
		if (!overlap) drawn.push(car);
	}
	return drawn;
}
