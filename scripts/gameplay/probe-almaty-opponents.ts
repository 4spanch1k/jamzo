// Fixed-step gameplay evidence only. Does not estimate rendering or hardware FPS.
import {
	boost,
	finish,
	gates,
	rank,
	startRace,
	steer,
	tick,
} from "../../games/almaty-rush/src/race";

function replay(blue: "idle" | "contested") {
	const r = startRace(),
		fleet = [r, ...r.rivals];
	const counters = r.rivals.map(() => ({
		paid: 0,
		passes: 0,
		laneChanges: 0,
		turboTicks: 0,
		maxVelocity: 0,
		contacts: new Set<string>(),
	}));
	let ticks = 0;
	for (; ticks < 60 * 125 && r.distance < finish; ticks++) {
		if (blue === "contested") {
			const gate = gates.find((g) => g.distance >= r.distance);
			if (gate && gate.distance - r.distance < 40) {
				const safe = gate.lane === -1 ? 0 : -1;
				if (r.lane !== safe) steer(r, r.lane < safe ? 1 : -1);
			}
			if (ticks % 112 === 25) boost(r);
		}
		const before = fleet.map((car) => ({
			distance: car.distance,
			lane: car.lane,
			charges: car.charges,
		}));
		tick(r);
		r.rivals.forEach((car, i) => {
			const prev = before[i + 1],
				stat = counters[i];
			stat.paid += Math.max(0, prev.charges - car.charges);
			stat.laneChanges += Number(prev.lane !== car.lane);
			if (car.distance === prev.distance) return;
			stat.maxVelocity = Math.max(stat.maxVelocity, car.velocity);
			stat.turboTicks += Number(car.turbo > 0);
			if (car.lastContact?.id) stat.contacts.add(car.lastContact.id);
			fleet.forEach((other, j) => {
				if (
					other !== car &&
					before[j].distance > prev.distance &&
					car.distance > other.distance
				)
					stat.passes++;
			});
		});
	}
	return {
		blue,
		ticks,
		blueTime: +r.seconds.toFixed(3),
		bluePlace: rank(r),
		cars: r.rivals.map((car, i) => {
			const c = counters[i];
			return {
				profile: car.profile,
				paidBoosts: c.paid,
				collected: car.collected.length,
				barrierHits: car.hits,
				laneChanges: c.laneChanges,
				passes: c.passes,
				contactEvents: c.contacts.size,
				turboSeconds: +(c.turboTicks / 60).toFixed(2),
				maxVelocity: +c.maxVelocity.toFixed(2),
				completedLaps: car.lapTimes.length,
				finishTime: car.finishTime === null ? null : +car.finishTime.toFixed(3),
			};
		}),
	};
}
console.log(
	JSON.stringify(
		["idle", "contested"].map((s) => replay(s as "idle" | "contested")),
		null,
		2,
	),
);
