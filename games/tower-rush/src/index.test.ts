import { describe, expect, it } from "vitest";
import { towerRush, TOWER_FALL_MS } from "./index";

const players = [
	{ id: "builder", team: "blue" },
	{ id: "buddy", team: "blue" },
	{ id: "rival", team: "red" },
	{ id: "gold", team: "yellow" },
	{ id: "leaf", team: "green" },
] as const;
const round = () => towerRush.create([...players], 0);
const drop = { type: "drop" };

describe("tower rush", () => {
	it("resolves a clean drop on landing, shares its lock and alternates the crane axis", () => {
		const r = round();
		expect(r.input("builder", drop, 600)).toBeNull();
		expect(r.input("buddy", drop, 640)).toBe("drop_in_progress");
		expect(r.view().scores.blue).toBe(0);
		r.tick(1000);
		const blue = r.view().state.towers.blue;
		expect(r.view().scores.blue).toBe(1);
		expect(blue.last?.kind).toBe("perfect");
		expect(blue.floors[1]).toEqual(blue.floors[0]);
		expect(blue.axis).toBe("z");
	});

	it("trims the overhanging edge and conserves the incoming floor area", () => {
		const r = round();
		r.input("gold", drop, 400);
		r.tick(1000);
		const tower = r.view().state.towers.yellow;
		const { last, floors } = tower;
		expect(last?.kind).toBe("trim");
		expect(last?.offcut).toBeTruthy();
		expect(floors[1].width).toBeGreaterThan(0);
		expect(floors[1].width + (last?.offcut?.width ?? 0)).toBeCloseTo(
			floors[0].width,
			5,
		);
		expect(floors[1].x + floors[1].width / 2).toBeLessThanOrEqual(2.00001);
		expect(r.view().scores.yellow).toBe(1);
	});

	it("lets a missed team retry and never trusts the phone to position blocks or award points", () => {
		const r = round();
		expect(r.input("unknown", drop, 0)).toBe("not_in_round");
		expect(r.input("leaf", { ...drop, x: 0, score: 99 }, 0)).toBe(
			"invalid_input",
		);
		expect(r.input("leaf", drop, 0)).toBeNull();
		r.tick(400);
		expect(r.view().state.towers.green.last?.kind).toBe("miss");
		expect(r.view().scores.green).toBe(0);
		expect(r.input("leaf", drop, 940)).toBeNull();
		r.tick(1500);
		expect(r.view().scores.green).toBe(1);
	});

	it("is deterministic across server update frequencies and ends at the deadline", () => {
		const a = round(),
			b = round();
		a.input("builder", drop, 400);
		b.input("builder", drop, 400);
		for (let t = 415; t <= 4990; t += 15) a.tick(t);
		a.tick(5000);
		b.tick(5000);
		expect(a.view()).toEqual(b.view());
		a.tick(60_001);
		expect(a.done()).toBe(true);
		expect(a.view().state.phase).toBe("finished");
		expect(a.input("builder", drop, 60002)).toBe("round_finished");
	});

	it("awards a height win when the floor lands and does not break simultaneous ties by team order", () => {
		const r = round();
		for (let floor = 0; floor < 12; floor++) {
			const crane = r.view().state.towers.blue;
			const align = crane.spawnAt + crane.periodMs / 4;
			expect(r.input("rival", drop, align)).toBeNull();
			expect(r.input("builder", drop, align)).toBeNull();
			expect(r.done()).toBe(false);
			r.tick(align + TOWER_FALL_MS + 100);
		}
		expect(r.view().scores).toEqual({ blue: 12, red: 12, yellow: 0, green: 0 });
		expect(r.done()).toBe(true);
		const end = r.view().state.now;
		r.tick(60000);
		expect(r.view().state.now).toBe(end);
	});

	it("rejects a drop whose impact comes after the horn", () => {
		const r = round();
		expect(r.input("builder", drop, 59990)).toBeNull();
		r.tick(60500);
		expect(r.view().state.now).toBe(60000);
		expect(r.view().state.towers.blue.last).toBeNull();
		expect(r.view().scores.blue).toBe(0);
	});
	it("keeps unassigned teams inactive and snapshots independent of future placements", () => {
		const r = towerRush.create([{ id: "one", team: "blue" }], 0);
		const before = r.view().state.towers.blue;
		expect(r.view().state.towers.yellow.active).toBe(false);
		expect(r.view().state.towers.yellow.moving).toBeNull();
		r.input("one", drop, 600);
		r.tick(1000);
		expect(before.floors.length).toBe(1);
	});
});
