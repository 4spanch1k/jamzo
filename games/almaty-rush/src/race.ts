import { advanceDrift, newDrift, type Drift } from "./drift";
import { contactStep, type ContactState } from "./contact";
import { routeLength } from "./route";
import {
	type Motion,
	laneWidth,
	neutralMotion,
	resolveAxle,
	steerAxle,
} from "./vehicle-dynamics";

export const lapLength = routeLength;
export const lapCount = 3;
export const finish = lapLength * lapCount;

type TrackPoint = { lane: number; distance: number };

function everyLap(points: TrackPoint[]) {
	return Array.from({ length: lapCount }, (_, lap) =>
		points.map(({ lane, distance }) => ({
			lane,
			distance: distance + lap * lapLength,
		})),
	).flat();
}

// These props exist at the same physical location on each loop. The scene can use the absolute
// coordinates to decide which copy to draw near the wrap; pickups get one new charge per lap.
const circuitGates = [
	{ lane: 0, distance: 52 },
	{ lane: -1, distance: 98 },
	{ lane: 1, distance: 143 },
	{ lane: 0, distance: 189 },
	{ lane: -1, distance: 276 },
	{ lane: 1, distance: 361 },
	{ lane: 0, distance: 433 },
	{ lane: 1, distance: 536 },
	{ lane: -1, distance: 666 },
	{ lane: 0, distance: 790 },
	{ lane: 1, distance: 890 },
	{ lane: -1, distance: 975 },
];
export const gates = everyLap(circuitGates);
export const pads = everyLap([
	{ lane: -1, distance: 71 },
	{ lane: 1, distance: 157 },
	{ lane: 0, distance: 246 },
	{ lane: -1, distance: 344 },
	{ lane: 1, distance: 488 },
	{ lane: 0, distance: 647 },
	{ lane: -1, distance: 815 },
	{ lane: 1, distance: 931 },
]);
export const pickups = everyLap([
	{ lane: -1, distance: 32 },
	{ lane: 1, distance: 115 },
	{ lane: 0, distance: 176 },
	{ lane: 1, distance: 306 },
	{ lane: 0, distance: 413 },
	{ lane: -1, distance: 515 },
	{ lane: 1, distance: 620 },
	{ lane: 0, distance: 754 },
	{ lane: -1, distance: 873 },
	{ lane: 1, distance: 1004 },
]);

const dt = 1 / 60;
const chargeLimit = 3;
const recoverySeconds = 1.8;
export const impactSeconds = 0.82;
// Lane centers are 4.3 m apart. Each chassis is ~2.25 × 4.5 m. Allow room for
// yaw and for the shorter arc on the inner lane, not just axis-aligned mesh bounds.
export const trafficWidth = 0.69;
export const trafficGap = 6.55;
export const gridRowSpacing = 7.5;
const lanes = [-1, 0, 1] as const;

interface Driver extends Motion, ContactState {
	distance: number;
	x: number;
	lane: number;
	velocity: number;
}
interface Rival extends Driver {
	cruise: number;
	finishTime: number | null;
	nextDecision: number;
}
export interface Race extends Driver {
	drift?: Drift;
	seconds: number;
	hits: number;
	charges: number;
	turbo: number;
	impact: number;
	lastBarrier: number;
	impactSide: -1 | 1;
	recovery: number;
	exitSpeed: number;
	collected: number[];
	pickupFlash: number;
	lapTimes: number[];
	rivals: Rival[];
}

export function startRace(driftEnabled = true): Race {
	const rival = (distance: number, lane: number, cruise: number): Rival => ({
		distance,
		x: lane,
		lane,
		velocity: 20,
		...neutralMotion(),
		cruise,
		finishTime: null,
		nextDecision: 0,
	});
	return {
		distance: 0,
		seconds: 0,
		drift: driftEnabled ? newDrift() : undefined,
		lane: 0,
		x: 0,
		velocity: 16,
		...neutralMotion(),
		hits: 0,
		charges: chargeLimit,
		turbo: 0,
		impact: 0,
		lastBarrier: -1,
		impactSide: 1,
		recovery: 0,
		exitSpeed: 0,
		collected: [],
		pickupFlash: 0,
		lapTimes: [],
		rivals: [
			rival(gridRowSpacing, -1, 27.9),
			rival(gridRowSpacing, 1, 29.2),
			rival(2 * gridRowSpacing, 0, 29.6),
		],
	};
}

export const lap = (race: Race) =>
	Math.min(lapCount, 1 + Math.floor(race.distance / lapLength));
export const lapProgress = (race: Race) =>
	race.distance >= finish ? 1 : (race.distance % lapLength) / lapLength;
export const speed = (race: Race) => race.velocity;

export function rank(race: Race) {
	return (
		1 +
		race.rivals.filter((rival) =>
			race.distance >= finish
				? rival.finishTime !== null && rival.finishTime <= race.seconds
				: rival.distance > race.distance,
		).length
	);
}

export function status(race: Race) {
	return race.distance >= finish ? "finished" : "racing";
}

export function steer(race: Race, direction: -1 | 1) {
	if (status(race) !== "racing") return;
	let target = race.lane + direction;
	// On reversal cancel a queued second lane. A left tap must never target
	// a lane still to the right of the car's *actual* position (or vice versa).
	if ((target - race.x) * direction < 0)
		target = direction < 0 ? Math.floor(race.x) : Math.ceil(race.x);
	race.lane = Math.max(-1, Math.min(1, target));
	if (race.sideSpeed * direction < 0) race.sideSpeed = 0;
}

export function boost(race: Race) {
	if (
		status(race) !== "racing" ||
		!race.charges ||
		race.turbo > 0 ||
		race.impact > 0
	)
		return;
	race.charges--;
	race.turbo = 1.55;
}

const toward = (value: number, target: number, maxStep: number) =>
	Math.abs(target - value) <= maxStep
		? target
		: value + Math.sign(target - value) * maxStep;
const forwardGap = (from: number, to: number) =>
	(((to - from) % lapLength) + lapLength) % lapLength;

function chooseLane(rival: Rival, drivers: Driver[]) {
	let bestLane = rival.lane;
	let bestCost = Infinity;
	for (const lane of lanes) {
		let cost = 7 * Math.abs(rival.x - lane) + (lane === rival.lane ? 0 : 1);
		for (const gate of circuitGates) {
			const ahead = forwardGap(rival.distance, gate.distance);
			if (gate.lane === lane && ahead < 33) cost += 24 + (33 - ahead) * 1.6;
		}
		for (const other of drivers) {
			if (other === rival || Math.abs(other.x - lane) >= 0.69) continue;
			const ahead = forwardGap(rival.distance, other.distance);
			if (ahead < 23) cost += (23 - ahead) * 1.5;
			// Don't turn into a car already alongside or being overtaken.
			else if (forwardGap(other.distance, rival.distance) < 8) cost += 34;
		}
		if (cost < bestCost) {
			bestCost = cost;
			bestLane = lane;
		}
	}
	rival.lane = bestLane;
}

function drive(
	drivers: Driver[],
	requested: number[],
	now: number,
	slots: number[],
) {
	const speeds = drivers.map((car, i) => {
		const slide = car.contactSlide ?? 0;
		if (slide) car.sideSpeed -= slide / laneWidth;
		const oldYaw = car.bodyYaw;
		const intended = steerAxle(car);
		const loss = Math.max(0, (car.contactGripUntil ?? 0) - now);
		const grip = 1 - Math.min(0.76, loss * 3.6);
		resolveAxle(
			car,
			grip === 1 ? intended : car.x + (intended - car.x) * grip,
			intended,
		);
		if (slide) {
			const retained =
				Math.abs(slide) < 0.001
					? 0
					: slide * (0.918 + (0.066 * (1 - grip)) / 0.76);
			car.contactSlide = retained;
			car.x += (retained * dt) / laneWidth;
			car.sideSpeed += retained / laneWidth;
			// While rubbing a neighbour, align with resolved translation, not the rack's
			// counterfactual free merge. No discontinuous angle change on hit or release.
			const yaw = Math.atan2(
				car.sideSpeed * laneWidth,
				Math.max(4, car.velocity),
			);
			const correction =
				(yaw - car.bodyYaw) * Math.min(0.15, Math.abs(retained) * 0.025);
			car.bodyYaw += Math.max(-0.025, Math.min(0.025, correction));
			car.yawRate = (car.bodyYaw - oldYaw) / dt;
		}
		return toward(
			car.velocity,
			requested[i],
			(car.velocity < requested[i] ? 25 : "cruise" in car ? 38 : 65) * dt,
		);
	});
	return contactStep(drivers, speeds, now, slots);
}

function crossed(point: TrackPoint, start: number, end: number, x: number) {
	return (
		start < point.distance &&
		end >= point.distance &&
		Math.abs(x - point.lane) < 0.54
	);
}

const crossingTime = (
	seconds: number,
	from: number,
	distance: number,
	step: number,
) => seconds + (dt * (distance - from)) / step;

function targetSpeed(race: Race) {
	const cruise = race.turbo > 0 ? 43 : 30;
	if (race.recovery <= 0) return cruise;
	const remaining = Math.max(0, race.recovery - dt) / recoverySeconds;
	return cruise + (race.exitSpeed - cruise) * remaining;
}

function hitBarrier(race: Race, gate: TrackPoint, index: number) {
	// A per-car absolute crossing ID also survives replays and snapshots.
	// An adjacent lane or a following crew never inherits this crew's cooldown.
	if (race.lastBarrier === index) return;
	race.lastBarrier = index;
	race.hits++;
	race.turbo = 0;
	race.impact = impactSeconds;
	race.recovery = recoverySeconds;
	race.velocity *= 0.65;
	race.exitSpeed = race.velocity;
	const offset = race.x - gate.lane;
	if (gate.lane !== 0) race.impactSide = gate.lane < 0 ? 1 : -1;
	else if (Math.abs(offset) > 0.03) race.impactSide = offset < 0 ? -1 : 1;
	else race.impactSide = index % 2 === 0 ? 1 : -1;
	// Do not change the chosen lane. The existing tyre/traffic solver damps
	// this short deflection and prevents a push through a neighbour or rail.
	race.sideSpeed = Math.max(
		-4.4,
		Math.min(
			4.4,
			race.sideSpeed + race.impactSide * Math.min(0.65, race.velocity * 0.045),
		),
	);
}

function advanceRace(race: Race, movement: number, resolvedSpeed: number) {
	const previous = race.distance;
	const entrySpeed = race.velocity;
	const next = previous + movement;
	const timeBefore = race.seconds;
	const elapsed =
		next >= finish
			? crossingTime(timeBefore, previous, finish, movement) - timeBefore
			: dt;
	race.distance = Math.min(finish, next);
	race.seconds += elapsed;
	race.velocity = resolvedSpeed;
	race.turbo = Math.max(0, race.turbo - elapsed);
	race.impact = Math.max(0, race.impact - elapsed);
	race.recovery = Math.max(0, race.recovery - elapsed);
	race.pickupFlash = Math.max(0, race.pickupFlash - elapsed);

	const lapLine = (Math.floor(previous / lapLength) + 1) * lapLength;
	// A car staged behind the start line is not completing a lap on its first passage.
	if (lapLine > 0 && race.distance >= lapLine) {
		const completedAt = crossingTime(timeBefore, previous, lapLine, movement);
		const precedingSplits = race.lapTimes.reduce(
			(total, split) => total + split,
			0,
		);
		race.lapTimes.push(completedAt - precedingSplits);
	}
	if (pads.some((p) => crossed(p, previous, race.distance, race.x)))
		race.turbo = Math.max(race.turbo, 1.4);
	for (const [index, item] of pickups.entries()) {
		if (!crossed(item, previous, race.distance, race.x)) continue;
		race.collected.push(index);
		race.pickupFlash = 0.65;
		if (race.charges < chargeLimit) race.charges++;
		else race.turbo = Math.max(0.55, race.turbo);
	}
	const index = gates.findIndex((gate) =>
		crossed(gate, previous, race.distance, race.x),
	);
	if (index >= 0) hitBarrier(race, gates[index], index);
	race.longAccel = (race.velocity - entrySpeed) / dt;
	advanceDrift(race, elapsed);
	return elapsed;
}

// Fixed 60 Hz world updates, independent of renderer refresh rate.
export function tick(race: Race) {
	if (status(race) !== "racing") return;
	const drivers = [race, ...race.rivals];
	for (const bot of race.rivals) {
		if (race.seconds >= bot.nextDecision) {
			chooseLane(bot, drivers);
			bot.nextDecision = race.seconds + 0.25;
		}
	}
	const movement = drive(
		drivers,
		[targetSpeed(race), ...race.rivals.map((bot) => bot.cruise)],
		race.seconds + dt,
		drivers.map((_, i) => i),
	);
	const timeBefore = race.seconds;
	const elapsed = advanceRace(race, movement[0].movement, movement[0].speed);
	race.rivals.forEach((bot, i) => {
		const { movement: step, speed: newSpeed } = movement[i + 1];
		const before = bot.distance;
		bot.longAccel = (newSpeed - bot.velocity) / dt;
		bot.velocity = newSpeed;
		bot.distance += step * (elapsed / dt);
		if (before < finish && bot.distance >= finish) {
			bot.finishTime = crossingTime(timeBefore, before, finish, step);
		}
	});
}

// Human fleet: resolve lane changes and chassis separation once for all crews,
// then let the same V2 gate/bonus/lap logic apply to each actual movement.
export function tickFleet(races: readonly Race[]) {
	const running = races.filter((race) => status(race) === "racing");
	if (!running.length) return;
	const movement = drive(
		running,
		running.map(targetSpeed),
		running[0].seconds + dt,
		running.map((car) => races.indexOf(car)),
	);
	running.forEach((race, i) => {
		advanceRace(race, movement[i].movement, movement[i].speed);
	});
}
