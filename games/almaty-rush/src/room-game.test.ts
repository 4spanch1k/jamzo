import { describe, expect, it } from "vitest";
import { almatyRush, type AlmatyRoomState } from "./room-game";
import { finish, gates, lapCount, lapLength, trafficGap, trafficWidth } from "./race";

const start = 100_000;
const players = [
	{ id: "blue-one", team: "blue" },
	{ id: "blue-two", team: "blue" },
	{ id: "red-one", team: "red" },
	{ id: "yellow-one", team: "yellow" },
	{ id: "green-one", team: "green" },
] as const;
const round = () => almatyRush.create([...players], start - 3000);
const state = (game: ReturnType<typeof round>): AlmatyRoomState =>
	game.view().state;
const move = (direction: -1 | 1) => ({ type: "steer", direction });

describe("Almaty Rush room authority", () => {
	it("holds the grid for the shared countdown and starts the race clock on green", () => {
		const game = almatyRush.create([...players], start);
		const grid = state(game).cars.map(({ x, distance }) => ({ x, distance }));
		expect(state(game).countdown).toBe(3);
		expect(state(game).cars.every((car) => car.speed === 0)).toBe(true);
		game.tick(start + 1900);
		expect(state(game).countdown).toBe(2);
		expect(game.input("red-one", move(-1), start + 2000)).toBe("round_closed");
		game.tick(start + 2999);
		expect(state(game).countdown).toBe(1);
		expect(state(game).elapsedMs).toBe(0);
		expect(state(game).cars.map(({ x, distance }) => ({ x, distance }))).toEqual(grid);
		game.tick(start + 3000);
		expect(state(game).countdown).toBe(0);
		expect(state(game).elapsedMs).toBe(0);
		expect(game.input("red-one", move(-1), start + 3000)).toBeNull();
		game.tick(start + 3100);
		expect(state(game).elapsedMs).toBe(100);
		expect(state(game).cars[1].distance).toBeGreaterThan(grid[1].distance);
	});
	it("starts with four real team cars and never exposes participant identifiers", () => {
		const game = round();
		const first = game.view();
		expect(almatyRush.teamCount).toBe(4);
		expect(state(game)).toMatchObject({
			lapLength,
			lapCount,
			finish,
			complete: false,
		});
		expect(state(game).cars.map(({ team, crew }) => [team, crew])).toEqual([
			["blue", 2],
			["red", 1],
			["yellow", 1],
			["green", 1],
		]);
		expect(JSON.stringify(first)).not.toContain("blue-one");
		expect(JSON.stringify(first)).not.toContain("red-one");
		expect(Object.keys(first.scores)).toEqual([
			"blue",
			"red",
			"yellow",
			"green",
		]);
	});

	it("aggregates distinct crew steering ballots, no amplification or movement from ties", () => {
		const game = round();
		const original = state(game).cars[0].lane;
		for (let i = 0; i < 12; i++) {
			expect(game.input("blue-one", move(1), start + 5 + i)).toBeNull();
		}
		expect(game.input("blue-two", move(-1), start + 50)).toBeNull();
		game.tick(start + 215);
		expect(state(game).cars[0].lane).toBe(original);
		const direction = original === 1 ? -1 : 1;
		expect(game.input("blue-two", move(direction), start + 230)).toBeNull();
		expect(game.input("blue-one", move(direction), start + 235)).toBeNull();
		game.tick(start + 435);
		expect(state(game).cars[0].lane).toBe(original + direction);
	});

	it("does not accept injected positions or controls from outside the frozen race roster", () => {
		const game = round();
		expect(game.input("unregistered", move(1), start + 20)).toBe(
			"not_in_round",
		);
		expect(
			game.input("blue-one", { type: "steer", direction: 2 }, start + 25),
		).toBe("invalid_input");
		expect(
			game.input("blue-one", { type: "boost", distance: 720 }, start + 30),
		).toBe("invalid_input");
		expect(
			game.input(
				"blue-one",
				{ type: "steer", direction: 1, team: "red" },
				start + 35,
			),
		).toBe("invalid_input");
		expect(state(game).cars.every((car) => car.distance < 20)).toBe(true);
	});

	it("consumes a charge only when separate crew members request nitro", () => {
		const game = round();
		expect(game.input("blue-one", { type: "boost" }, start + 5)).toBeNull();
		expect(game.input("blue-one", { type: "boost" }, start + 25)).toBeNull();
		expect(state(game).cars[0]).toMatchObject({
			charges: 3,
			boostVotes: 1,
			boostNeeded: 2,
		});
		expect(game.input("blue-two", { type: "boost" }, start + 100)).toBeNull();
		expect(state(game).cars[0]).toMatchObject({ charges: 2, boostVotes: 0 });
		expect(state(game).cars[0].turbo).toBeGreaterThan(0);
		expect(state(game).cars[1].charges).toBe(3);
		game.tick(start + 1750);
		expect(state(game).cars[0].turbo).toBe(0);
	});

	it("expires old nitro votes and does not expose mutable race state", () => {
		const game = round();
		game.input("blue-one", { type: "boost" }, start + 5);
		game.tick(start + 910);
		game.input("blue-two", { type: "boost" }, start + 925);
		const view = state(game);
		expect(view.cars[0]).toMatchObject({ charges: 3, boostVotes: 1 });
		view.cars[0].charges = 90;
		view.cars[0].collected.push(999);
		expect(state(game).cars[0].charges).toBe(3);
		expect(state(game).cars[0].collected).not.toContain(999);
	});

	it("advances without phone traffic, is cadence independent, and does not reopen at timeout", () => {
		const a = round();
		const b = round();
		for (let t = 50; t <= 4000; t += 50) a.tick(start + t);
		b.tick(start + 4000);
		expect(b.view()).toEqual(a.view());
		expect(state(a).cars[0].distance).toBeGreaterThan(40);
		a.tick(start + almatyRush.durationMs + 10000);
		expect(a.done()).toBe(true);
		const ended = a.view();
		a.tick(start + almatyRush.durationMs + 30000);
		expect(a.view()).toEqual(ended);
		expect(
			a.input("blue-one", move(1), start + almatyRush.durationMs + 30001),
		).toBe("round_closed");
	});
	it("runs four actual crews to a measured winner on the V2 road without overlapping active cars", () => {
		const game = round();
		const ids = ["blue-one", "red-one", "yellow-one", "green-one"];
		for (
			let offset = 25;
			offset <= almatyRush.durationMs && !game.done();
			offset += 25
		) {
			const now = start + offset;
			game.tick(now);
			const cars = state(game).cars;
			for (let i = 0; i < cars.length; i++) {
				const car = cars[i];
				if (car.status !== "racing") continue;
				const next = gates.find((gate) => gate.distance >= car.distance);
				if (
					next &&
					next.distance - car.distance < 34 &&
					next.lane === car.lane
				) {
					const action = move(car.lane === -1 ? 1 : -1);
					game.input(ids[i], action, now);
					if (i === 0) game.input("blue-two", action, now);
				}
				if (offset === 950 + i * 650) {
					game.input(ids[i], { type: "boost" }, now);
					if (i === 0) game.input("blue-two", { type: "boost" }, now);
				}
				for (const other of cars.slice(i + 1)) {
					if (
						other.status !== "racing" ||
						Math.abs(car.x - other.x) >= trafficWidth - 1e-9
					)
						continue;
					const separation =
						Math.abs(car.distance - other.distance) % lapLength;
					expect(
						Math.min(separation, lapLength - separation),
					).toBeGreaterThanOrEqual(trafficGap - 1e-8);
				}
			}
		}
		const result = state(game);
		const winner = result.cars.find((car) => car.place === 1);
		expect(result.complete).toBe(true);
		expect(winner).toMatchObject({ status: "finished", distance: finish, lap: lapCount });
		expect(winner?.lapTimes).toHaveLength(3);
		expect(winner?.finishTime).toBeGreaterThan(10);
		expect(
			result.cars.filter((car) => car.status === "finished").length,
		).toBeGreaterThan(1);
	});
});
