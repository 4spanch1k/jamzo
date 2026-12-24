import type { RushContact } from "./contact";
import type { Motion } from "./vehicle-dynamics";
import type { Game, Participant } from "../../../packages/game-sdk/src/index";
import {
	boost,
	finish,
	gridRowSpacing,
	lap,
	lapCount,
	lapLength,
	type Race,
	speed,
	newRacer,
	status,
	steer,
	tickFleet,
} from "./race";

export const almatyTeams = ["blue", "red", "yellow", "green"] as const;
export type AlmatyTeam = (typeof almatyTeams)[number];
export type AlmatyRoomInput =
	{ type: "steer"; direction: -1 | 1 } | { type: "boost" };

type CarStatus = ReturnType<typeof status> | "inactive" | "timeout";
export interface AlmatyCarView extends Motion {
	lastContact?: RushContact;
	team: AlmatyTeam;
	distance: number;
	x: number;
	lane: number;
	speed: number;
	hits: number;
	charges: number;
	turbo: number;
	impact: number;
	lastBarrier: number;
	barrierEntrySpeed: number;
	barrierHitAt: number;
	impactSide: -1 | 1;
	collected: number[];
	lastPad: number;
	pickupFlash: number;
	lapTimes: number[];
	lap: number;
	status: CarStatus;
	place: number | null;
	finishTime: number | null;
	crew: number;
	boostVotes: number;
	boostNeeded: number;
	drifting?: boolean;
	driftRewards?: number;
}
export interface AlmatyRoomState {
	kind: "almaty-rush";
	cars: AlmatyCarView[];
	elapsedMs: number;
	countdown: number;
	lapLength: number;
	lapCount: number;
	finish: number;
	complete: boolean;
}

const stepMs = 1000 / 60;
const steeringWindowFrames = 6;
const nitroWindowMs = 800;
const durationMs = 120_000;
const countdownMs = 3000;

interface Car {
	team: AlmatyTeam;
	race: Race;
	crew: number;
	steering: Map<string, -1 | 1>;
	nitro: Map<string, number>;
}

function command(input: unknown): AlmatyRoomInput | null {
	if (
		!input ||
		typeof input !== "object" ||
		Array.isArray(input) ||
		!("type" in input)
	)
		return null;
	if (input.type === "boost" && Object.keys(input).length === 1)
		return { type: "boost" };
	if (
		input.type === "steer" &&
		Object.keys(input).length === 2 &&
		"direction" in input &&
		(input.direction === 1 || input.direction === -1)
	) {
		return { type: "steer", direction: input.direction };
	}
	return null;
}

function makeCar(team: AlmatyTeam, slot: number, driftEnabled: boolean): Car {
	const race = newRacer(driftEnabled);
	race.contactSlot = slot;
	// All four teams leave on the same server tick. The second row is behind
	// the start line and must cross it before it starts counting completed laps.
	race.distance = slot < 2 ? 0 : -gridRowSpacing;
	race.lane = race.x = slot % 2 === 0 ? -1 : 1;
	return { team, race, crew: 0, steering: new Map(), nitro: new Map() };
}

function standing(a: AlmatyCarView, b: AlmatyCarView) {
	if (a.finishTime !== null)
		return b.finishTime !== null ? a.finishTime - b.finishTime : -1;
	if (b.finishTime !== null) return 1;
	return b.distance - a.distance;
}

function createRound(players: readonly Participant[], startAt = Date.now(), driftEnabled = true) {
	const cars = almatyTeams.map((team, slot) => makeCar(team, slot, driftEnabled));
	const teams = new Map(cars.map((car) => [car.team, car]));
	const crews = new Map<string, Car>();
	for (const player of players) {
		const car = teams.get(player.team);
		if (!car || crews.has(player.id)) continue;
		crews.set(player.id, car);
		car.crew++;
	}
	const running = cars.filter((car) => car.crew > 0);
	const drivers = running.map((car) => car.race);
	const goAt = startAt + countdownMs;
	let frame = 0;
	let clock = startAt;
	let complete = running.length === 0;
	let timeout = false;

	function advance(now: number) {
		if (complete || !Number.isFinite(now)) return;
		clock = Math.max(clock, now);
		const limit = Math.floor(
			(Math.min(durationMs, Math.max(0, clock - goAt)) + 0.000001) / stepMs,
		);
		while (frame < limit && !complete) {
			frame++;
			if (frame % steeringWindowFrames === 0) {
				for (const car of running) {
					let balance = 0;
					for (const vote of car.steering.values()) balance += vote;
					car.steering.clear();
					if (balance !== 0) steer(car.race, balance > 0 ? 1 : -1);
				}
			}
			tickFleet(drivers);
			if (drivers.every((race) => status(race) !== "racing")) complete = true;
		}
		for (const car of running) {
			for (const [id, voteAt] of car.nitro) {
				if (clock - voteAt >= nitroWindowMs || status(car.race) !== "racing")
					car.nitro.delete(id);
			}
		}
		if (!complete && clock - goAt >= durationMs) {
			timeout = true;
			complete = true;
		}
	}

	return {
		tick: advance,
		done: () => complete,
		input(playerId: string, raw: unknown, now: number) {
			const car = crews.get(playerId);
			if (!car) return "not_in_round";
			const action = command(raw);
			if (!action || !Number.isFinite(now)) return "invalid_input";
			advance(now);
			const race = car.race;
			if (complete || clock < goAt || status(race) !== "racing") return "round_closed";
			if (action.type === "steer") {
				// One-person crews need no vote. Preserve each tap and apply it on
				// receipt; multiplayer crews still get one ballot per person/window.
				if (car.crew === 1) steer(race, action.direction);
				else car.steering.set(playerId, action.direction);
			} else {
				if (!race.charges || race.turbo > 0 || race.impact > 0)
					return "boost_unavailable";
				car.nitro.set(playerId, clock);
				if (car.nitro.size >= Math.min(2, car.crew)) {
					boost(race);
					car.nitro.clear();
				}
			}
			return null;
		},
		view() {
			const snapshot: AlmatyRoomState = {
				kind: "almaty-rush",
				elapsedMs: Math.min(durationMs, Math.round(frame * stepMs)),
				countdown: Math.max(0, Math.ceil((goAt - clock) / 1000)),
				lapLength,
				lapCount,
				finish,
				complete,
				cars: cars.map(({ team, race, crew, nitro }) => {
					const phase = status(race);
					return {
						team,
						distance: race.distance,
						x: race.x,
						lane: race.lane,
						sideSpeed: race.sideSpeed,
						drifting: race.drift?.active ?? false,
						driftRewards: race.drift?.rewards ?? 0,
						bodyYaw: race.bodyYaw,
						yawRate: race.yawRate,
						steerAngle: race.steerAngle,
						slipAngle: race.slipAngle,
						longAccel: race.longAccel,
						speed: crew && !complete && clock >= goAt && phase === "racing" ? speed(race) : 0,
						hits: race.hits,
						charges: race.charges,
						turbo: race.turbo,
						impact: race.impact,
						lastBarrier: race.lastBarrier,
						barrierEntrySpeed: race.barrierEntrySpeed,
						barrierHitAt: race.barrierHitAt,
						...(race.lastContact && { lastContact: { ...race.lastContact } }),
						impactSide: race.impactSide,
						collected: [...race.collected],
						lastPad: race.lastPad,
						pickupFlash: race.pickupFlash,
						lapTimes: [...race.lapTimes],
						lap: Math.max(1, lap(race)),
						status: !crew
							? "inactive"
							: timeout && phase === "racing"
								? "timeout"
								: phase,
						place: null,
						finishTime: phase === "finished" ? race.seconds : null,
						crew,
						boostVotes: nitro.size,
						boostNeeded: Math.min(2, crew),
					};
				}),
			};
			const standings = snapshot.cars
				.filter((car) => car.crew > 0)
				.sort(standing);
			for (const [index, entry] of standings.entries()) {
				entry.place =
					index && standing(standings[index - 1], entry) === 0
						? standings[index - 1].place
						: index + 1;
			}
			const score = (index: number) =>
				Math.max(0, Math.floor(snapshot.cars[index].distance));
			return {
				scores: {
					blue: score(0),
					red: score(1),
					yellow: score(2),
					green: score(3),
				},
				state: snapshot,
			};
		},
	};
}

export const almatyRush = {
	id: "almaty-rush",
	durationMs: durationMs + countdownMs,
	teamCount: 4,
	create: createRound,
} satisfies Game;
