import type { Race } from "../../../games/almaty-rush/src/race";
import { tyreScrub } from "./rush-driving-feedback";
// The speaker must hear the same interpolated instant that the projector draws.
// Crew membership, finish and winning order still come from the server snapshot.
export function heardPose(car: Race, seconds: number) {
	return {
		x: car.x,
		distance: car.distance,
		speed: car.velocity,
		longAccel: car.longAccel,
		turbo: car.turbo,
		scrub: tyreScrub(car),
		hits: car.hits,
		lastBarrier: car.lastBarrier,
		barrierEntrySpeed:
			"barrierEntrySpeed" in car ? Number(car.barrierEntrySpeed) : 0,
		lastPad: "lastPad" in car ? Number(car.lastPad) : -1,
		barrierHitAt: "barrierHitAt" in car ? Number(car.barrierHitAt) : -1,
		pickupCount: car.collected.length,
		contact: car.lastContact,
		seconds,
	};
}
