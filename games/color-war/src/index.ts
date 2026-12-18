import type { Game } from "../../../packages/game-sdk/src/index";

const teams = ["blue", "red", "yellow", "green"] as const;
export type ColorTeam = (typeof teams)[number];
export type ColorWarInput = { type: "move"; x: number; y: number };
export interface ColorWarPlayer {
  id: string;
  team: ColorTeam;
  x: number;
  y: number;
  boosted: boolean;
}
export interface ColorWarState {
  kind: "color-war";
  width: number;
  height: number;
  tiles: string;
  players: ColorWarPlayer[];
  bonus: { x: number; y: number; active: boolean };
  elapsedMs: number;
  finished: boolean;
  winners: ColorTeam[];
}

const width = 24,
  height = 16,
  durationMs = 60_000,
  stepMs = 50,
  speed = 5;
const boostMs = 3_000,
  respawnMs = 8_000;
const spawn = [
  [3.5, 3.5],
  [20.5, 12.5],
  [20.5, 3.5],
  [3.5, 12.5],
];
const pickups = [
  [11.5, 7.5],
  [7.5, 10.5],
  [16.5, 5.5],
  [14.5, 11.5],
];

function isMove(value: unknown): value is ColorWarInput {
  if (!value || typeof value !== "object" || !("type" in value) || value.type !== "move") return false;
  return (
    "x" in value &&
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    Math.abs(value.x) <= 1 &&
    "y" in value &&
    typeof value.y === "number" &&
    Number.isFinite(value.y) &&
    Math.abs(value.y) <= 1
  );
}

function create(players: ReadonlyArray<{ id: string; team: ColorTeam }>, start = Date.now()) {
  const tiles = new Uint8Array(width * height);
  const scores = { blue: 0, red: 0, yellow: 0, green: 0 };
  const counts = { ...scores };
  const runners = new Map(
    players.map(({ id, team }) => {
      const color = teams.indexOf(team) + 1;
      const [cx, cy] = spawn[color - 1];
      const seat = counts[team]++;
      // Distribute teammates around the same launch pad rather than stacking their models.
      const x = cx + Math.sin(seat * 2.4) * Math.min(1.6, 0.34 * Math.sqrt(seat));
      const y = cy + Math.cos(seat * 2.4) * Math.min(1.6, 0.34 * Math.sqrt(seat));
      return [id, { id, team, color, x, y, dx: 0, dy: 0, lastInput: -Infinity, boostUntil: -Infinity }];
    }),
  );
  let simTime = start,
    lastNow = start,
    bonusIndex = 0,
    bonusReady = start;
  const claims = new Map<number, number>();
  function paint(x: number, y: number, color: number) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const cell = y * width + x;
    const claimed = claims.get(cell);
    claims.set(cell, claimed === undefined || claimed === color ? color : 0);
  }

  function tick(now: number) {
    if (!Number.isFinite(now) || now < lastNow) return;
    lastNow = Math.min(now, start + durationMs);
    while (simTime + stepMs <= lastNow) {
      simTime += stepMs;
      claims.clear();
      const [bx, by] = pickups[bonusIndex];
      let nearest: { id: string; distance: number } | undefined;
      for (const r of runners.values()) {
        if (simTime - r.lastInput > 650 || (!r.dx && !r.dy)) continue;
        const distance = (speed * stepMs) / 1000;
        r.x = Math.min(width - 0.25, Math.max(0.25, r.x + r.dx * distance));
        r.y = Math.min(height - 0.25, Math.max(0.25, r.y + r.dy * distance));
        const x = Math.floor(r.x),
          y = Math.floor(r.y);
        paint(x, y, r.color);
        if (simTime < r.boostUntil) {
          paint(x - 1, y, r.color);
          paint(x + 1, y, r.color);
          paint(x, y - 1, r.color);
          paint(x, y + 1, r.color);
        }
        if (simTime >= bonusReady) {
          const distance = (r.x - bx) ** 2 + (r.y - by) ** 2;
          if (
            distance <= 0.64 &&
            (!nearest || distance < nearest.distance || (distance === nearest.distance && r.id < nearest.id))
          ) {
            nearest = { id: r.id, distance };
          }
        }
      }
      if (nearest) {
        const winner = runners.get(nearest.id);
        if (winner) winner.boostUntil = simTime + boostMs;
        bonusReady = simTime + respawnMs;
        bonusIndex = (bonusIndex + 1) % pickups.length;
      }
      for (const [cell, color] of claims) {
        const previous = tiles[cell];
        // Simultaneous rival claims leave the existing paint in place.
        if (!color || color === previous) continue;
        if (previous) scores[teams[previous - 1]]--;
        tiles[cell] = color;
        scores[teams[color - 1]]++;
      }
    }
  }
  function done() {
    return simTime >= start + durationMs;
  }
  return {
    tick,
    done,
    input(playerId: string, input: unknown, now: number): string | null {
      const runner = runners.get(playerId);
      if (!runner) return "not_in_round";
      if (!isMove(input) || !Number.isFinite(now) || now < lastNow) return "invalid_input";
      tick(now);
      if (done()) return "round_finished";
      const length = Math.hypot(input.x, input.y);
      if (now - runner.lastInput < 50 && (length > 0 || (!runner.dx && !runner.dy))) return "rate_limit";
      runner.lastInput = now;
      runner.dx = input.x / Math.max(1, length);
      runner.dy = input.y / Math.max(1, length);
      return null;
    },
    view(): { scores: Record<ColorTeam, number>; state: ColorWarState } {
      const [x, y] = pickups[bonusIndex];
      const max = Math.max(...Object.values(scores));
      return {
        scores: { ...scores },
        state: {
          kind: "color-war",
          width,
          height,
          tiles: tiles.join(""),
          players: Array.from(runners.values(), (r) => ({
            id: r.id,
            team: r.team,
            x: Math.round(r.x * 100) / 100,
            y: Math.round(r.y * 100) / 100,
            boosted: simTime < r.boostUntil,
          })),
          bonus: { x, y, active: simTime >= bonusReady },
          elapsedMs: simTime - start,
          finished: done(),
          winners: done() && max > 0 ? teams.filter((t) => scores[t] === max) : [],
        },
      };
    },
  };
}

export const colorWar = { id: "color-war", teamCount: 4, durationMs, create } satisfies Game & {
  teamCount: 4;
};
