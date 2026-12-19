import {
	boost,
	startRace,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";

// Fixed input tape drives production 60 Hz physics, including its traffic AI.
// A slow GPU presents fewer frames per wall second, not different race poses.
export function createTape(warmupFrames: number, sampleFrames: number) {
	const race = startRace();
	let tickNo = 0;
	return (frame: number) => {
		const target =
			frame < warmupFrames
				? Math.floor((30 * frame) / warmupFrames)
				: 30 +
					Math.round(
						(240 * (frame - warmupFrames)) / Math.max(1, sampleFrames - 1),
					);
		while (tickNo < target) {
			if (tickNo === 36) steer(race, -1);
			if (tickNo === 48) boost(race);
			if (tickNo === 115 || tickNo === 145) steer(race, 1);
			if (tickNo === 215) steer(race, -1);
			tick(race);
			tickNo++;
		}
		return { now: 1000 + (target * 1000) / 60, race: { ...race } };
	};
}
