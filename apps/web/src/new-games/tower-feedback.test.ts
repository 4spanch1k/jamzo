import { expect, it } from "vitest";
import { landingReadMs, towerFeedback, towerWinners } from "./tower-feedback";

it("never scores a pending placement; a subsequently held input supersedes an older success", () => {
	const tower = {
		active: true,
		floors: [0, 1],
		dropAt: 191,
		last: { kind: "perfect" as const, at: 100 },
	};
	expect(towerFeedback(tower, 200, 12)).toEqual({
		cue: "dropping",
		height: 1,
		progress: 1 / 12,
	});
});
it("makes each server outcome legible without adding floors for a miss", () => {
	for (const kind of ["perfect", "trim", "miss"] as const) {
		const floors = kind === "miss" ? [0] : [0, 1];
		const tower = {
			active: true,
			floors,
			dropAt: null,
			last: { kind, at: 100 },
		};
		expect(towerFeedback(tower, 100 + landingReadMs - 1, 12)).toMatchObject({
			cue: kind,
			height: floors.length - 1,
		});
		expect(towerFeedback(tower, 100 + landingReadMs, 12).cue).toBe("idle");
	}
});
it("keeps empty and disconnected teams distinct; clamps the height ruler", () => {
	expect(towerFeedback(undefined, 0, 12)).toEqual({
		cue: "inactive",
		height: 0,
		progress: 0,
	});
	expect(
		towerFeedback(
			{ active: false, floors: [0, 1, 2], last: null, dropAt: null },
			10,
			1,
		),
	).toEqual({ cue: "inactive", height: 2, progress: 1 });
});

it("awards an explicit final standing only to active sites; tied scores share first place", () => {
	const teams = ["blue", "red", "yellow"] as const;
	const towers = {
		blue: { active: true, floors: [0, 1] },
		red: { active: true, floors: [0, 1] },
		yellow: { active: false, floors: [0, 1, 2] },
	};
	expect([...towerWinners(teams, towers)]).toEqual(["blue", "red"]);
	towers.red.floors.pop();
	expect([...towerWinners(teams, towers)]).toEqual(["blue"]);
});
