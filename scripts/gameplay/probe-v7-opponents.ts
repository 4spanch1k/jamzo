// Deterministic, real 60 Hz solo race. The only player inputs are steer/boost.
// Changing the seed varies observation timing, never vehicle physics or placement.
import {
	boost,
	finish,
	gates,
	startRace,
	steer,
	tick,
} from "../../games/almaty-rush/src/race";

const starts = Number(process.argv[2] ?? 32);
const exampleSeed = Number(process.argv[3] ?? 0);
const stats = Array.from({ length: 3 }, () => ({
	hits: 0,
	paid: 0,
	completed: 0,
	approaches: 0,
	recoveriesPassedByPlayer: 0,
}));
let sample: object | undefined;
for (let seed = exampleSeed; seed < exampleSeed + starts; seed++) {
	const race = startRace();
	for (const rival of race.rivals)
		rival.seed = (rival.seed + Math.imul(seed, 2654435761)) >>> 0;
	const incidents = race.rivals.map(() => ({
		tick: -999,
		gate: -1,
		gap: 0,
		entry: 0,
		exit: 0,
		paid: false,
		contact: false,
	}));
	for (let frame = 0; race.distance < finish && frame < 60 * 130; frame++) {
		const obstacle = gates.find((g) => g.distance >= race.distance);
		if (obstacle && obstacle.distance - race.distance < 40) {
			const safe = obstacle.lane === -1 ? 0 : -1;
			if (race.lane !== safe) steer(race, race.lane < safe ? 1 : -1);
		}
		if (frame % 112 === 25) boost(race);
		const blueD = race.distance,
			blueQ = race.charges,
			blueHit = race.hits;
		const before = race.rivals.map((r) => ({
			d: r.distance,
			q: r.charges,
			v: r.velocity,
			hits: r.hits,
		}));
		tick(race);
		race.rivals.forEach((r, i) => {
			const prev = before[i],
				statsFor = stats[i],
				incident = incidents[i];
			statsFor.paid += Math.max(0, prev.q - r.charges);
			if (r.hits > prev.hits) {
				statsFor.hits++;
				incident.tick = frame;
				incident.gate = r.lastBarrier;
				incident.entry = prev.v;
				incident.exit = r.velocity;
				incident.gap = prev.d - blueD;
				incident.paid = race.turbo > 0 || blueQ > race.charges;
				incident.contact = false;
			}
			if (frame - incident.tick <= 108 && incident.tick >= 0) {
				incident.paid ||= race.turbo > 0;
				incident.contact ||=
					race.hits !== blueHit ||
					Boolean(
						race.lastContact && race.seconds - race.lastContact.seconds < 0.02,
					);
				if (
					incident.gap > 0 &&
					prev.d > blueD &&
					race.distance >= r.distance &&
					incident.exit < incident.entry * 0.8
				) {
					statsFor.recoveriesPassedByPlayer++;
					if (!sample && !incident.paid && !incident.contact)
						sample = {
							seed,
							bot: r.profile,
							gateIndex: incident.gate,
							gateMetres: gates[incident.gate].distance,
							hitTick: incident.tick,
							passTick: frame,
							priorGapMetres: incident.gap,
							speedBefore: incident.entry,
							speedAfter: incident.exit,
							blueSpeedAtPass: race.velocity,
							noPlayerBoostOrContactDuringPass: true,
						};
					incident.tick = -999;
				}
			}
		});
	}
	race.rivals.forEach((r, i) => {
		stats[i].completed += Number(r.distance >= finish);
		stats[i].approaches += gates.filter((g) => g.distance <= r.distance).length;
	});
}
console.log(JSON.stringify({ starts, exampleSeed, stats, sample }, null, 2));
