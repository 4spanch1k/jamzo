import type { Game, Participant } from "../../../packages/game-sdk/src/index";

const COLORS = ["blue", "red", "yellow", "green"] as const;
type Color = (typeof COLORS)[number];
type Axis = "x" | "z";
type Builder = Omit<Participant, "team"> & { team: Color };
export interface TowerBlock {
	x: number;
	z: number;
	width: number;
	depth: number;
}
interface Landing {
	kind: "perfect" | "trim" | "miss";
	at: number;
	block: TowerBlock;
	offcut: TowerBlock | null;
}
interface Crane {
	active: boolean;
	floors: TowerBlock[];
	axis: Axis;
	spawnAt: number;
	periodMs: number;
	moving: TowerBlock | null;
	dropAt: number | null;
	last: Landing | null;
}
export interface TowerState {
	kind: "tower-rush";
	now: number;
	endsAt: number;
	targetFloors: number;
	phase: "playing" | "finished";
	towers: Record<Color, Crane>;
}

const DURATION = 60_000,
	TARGET = 12;
export const TOWER_FALL_MS = 340;

function crane(active: boolean, now: number): Crane {
	return {
		active,
		floors: [{ x: 0, z: 0, width: 4, depth: 4 }],
		axis: "x",
		spawnAt: now,
		periodMs: 2400,
		moving: null,
		dropAt: null,
		last: null,
	};
}

// Swing slows naturally at the ends. The renderer can sample this same path between snapshots.
export function towerSwing(
	c: Pick<Crane, "floors" | "axis" | "spawnAt" | "periodMs">,
	now: number,
): TowerBlock {
	const top = c.floors[c.floors.length - 1];
	const span = c.axis === "x" ? top.width : top.depth;
	const phi = (2 * Math.PI * Math.max(0, now - c.spawnAt)) / c.periodMs;
	return { ...top, [c.axis]: top[c.axis] + (span + 0.7) * Math.cos(phi) };
}

function land(c: Crane, at: number) {
	const incoming = c.moving;
	if (!incoming) return;
	const top = c.floors[c.floors.length - 1];
	const axis = c.axis;
	const size = axis === "x" ? "width" : "depth";
	const shift = incoming[axis] - top[axis],
		lost = Math.abs(shift);
	const overlap = top[size] - lost;
	let result: Landing;
	if (lost <= Math.min(0.14, top[size] * 0.08)) {
		c.floors.push({ ...top });
		result = { kind: "perfect", at, block: { ...top }, offcut: null };
	} else if (overlap >= Math.min(0.36, top[size] * 0.15)) {
		const kept = { ...top, [axis]: top[axis] + shift / 2, [size]: overlap };
		const offcut = {
			...top,
			[axis]: top[axis] + (Math.sign(shift) * (top[size] + lost)) / 2,
			[size]: lost,
		};
		c.floors.push(kept);
		result = { kind: "trim", at, block: kept, offcut };
	} else {
		result = { kind: "miss", at, block: incoming, offcut: null };
	}
	c.last = result;
	c.dropAt = null;
	c.moving = null;
	c.spawnAt = at;
	c.axis = (c.floors.length - 1) % 2 === 0 ? "x" : "z";
	c.periodMs = Math.max(1580, 2400 - (c.floors.length - 1) * 70);
}

function create(players: readonly Builder[], startedAt = Date.now()) {
	const teams = new Map(players.map((p) => [p.id, p.team]));
	const active = new Set(teams.values());
	const towers = {
		blue: crane(active.has("blue"), startedAt),
		red: crane(active.has("red"), startedAt),
		yellow: crane(active.has("yellow"), startedAt),
		green: crane(active.has("green"), startedAt),
	};
	let now = startedAt,
		finished = false;
	const endsAt = startedAt + DURATION;

	function tick(time: number) {
		if (finished || !Number.isFinite(time) || time < now) return;
		let cutoff = Math.min(time, endsAt);
		// Process by landing time, not color: a delayed server tick must not change the winner.
		const pending = COLORS.map((color) => towers[color])
			.filter((c) => c.dropAt !== null)
			.sort((a, b) => (a.dropAt ?? 0) - (b.dropAt ?? 0));
		for (const c of pending) {
			const at = (c.dropAt ?? 0) + TOWER_FALL_MS;
			if (at > cutoff) break;
			land(c, at);
			if (c.floors.length - 1 >= TARGET) {
				finished = true;
				cutoff = at;
			}
		}
		now = cutoff;
		finished ||= now >= endsAt;
	}

	function snapshot(c: Crane): Crane {
		return {
			...c,
			floors: c.floors.slice(),
			moving: !c.active || finished ? null : (c.moving ?? towerSwing(c, now)),
		};
	}
	return {
		tick,
		done: () => finished,
		input(id: string, action: unknown, time: number) {
			tick(time);
			if (finished) return "round_finished";
			const team = teams.get(id);
			if (!team) return "not_in_round";
			if (
				typeof action !== "object" ||
				!action ||
				!("type" in action) ||
				action.type !== "drop" ||
				Object.keys(action).length !== 1
			)
				return "invalid_input";
			const c = towers[team];
			if (c.dropAt !== null) return "drop_in_progress";
			c.moving = towerSwing(c, now);
			c.dropAt = now;
			return null;
		},
		view() {
			const scores = {
				blue: towers.blue.floors.length - 1,
				red: towers.red.floors.length - 1,
				yellow: towers.yellow.floors.length - 1,
				green: towers.green.floors.length - 1,
			};
			const state: TowerState = {
				kind: "tower-rush",
				now,
				endsAt,
				targetFloors: TARGET,
				phase: finished ? "finished" : "playing",
				towers: {
					blue: snapshot(towers.blue),
					red: snapshot(towers.red),
					yellow: snapshot(towers.yellow),
					green: snapshot(towers.green),
				},
			};
			return { scores, state };
		},
	};
}

export const towerRush = {
	id: "tower-rush",
	durationMs: DURATION,
	teamCount: 4 as const,
	create,
} satisfies Game & { teamCount: 4 };
