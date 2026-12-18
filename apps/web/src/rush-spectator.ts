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
