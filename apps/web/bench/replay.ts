import {
	boost,
	lapLength,
	type Race,
	startRace,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";

function advance(race: Race, tickNo: number) {
	if (tickNo === 36) steer(race, -1);
	if (tickNo === 48) boost(race);
	if (tickNo === 115 || tickNo === 145) steer(race, 1);
	if (tickNo === 215) steer(race, -1);
	tick(race);
}

function ticksForOneLap() {
	const probe = startRace();
	for (let t = 0; t < 60 * 120; t++) {
		advance(probe, t);
		if (probe.distance >= lapLength) return t + 1;
	}
	throw new Error("Benchmark input tape did not complete one circuit");
}

// Fixed input tape drives production 60 Hz physics, including its traffic AI.
// A slow GPU presents fewer frames per wall second, not different race poses.
export function createTape(
	warmupFrames: number,
	sampleFrames: number,
	throughLap = false,
) {
	const race = startRace();
	const measuredTicks = throughLap ? ticksForOneLap() - 30 : 240;
	let tickNo = 0;
	return (frame: number) => {
		const target =
			frame < warmupFrames
				? Math.floor((30 * frame) / warmupFrames)
				: 30 +
					Math.round(
						(measuredTicks * (frame - warmupFrames)) /
							Math.max(1, sampleFrames - 1),
					);
		while (tickNo < target) {
			advance(race, tickNo++);
		}
		return { now: 1000 + (target * 1000) / 60, race: { ...race } };
	};
}
