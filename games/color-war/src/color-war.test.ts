import { describe, expect, it } from "vitest";
import { colorWar } from "./index";

const roster = [
  { id: "b", team: "blue" },
  { id: "r", team: "red" },
  { id: "y", team: "yellow" },
  { id: "g", team: "green" },
] as const;
const move = (x: number, y: number) => ({ type: "move", x, y });

describe("Color War", () => {
  it("starts four independent runners on a compact neutral grid", () => {
    const game = colorWar.create([...roster], 0).view();
    expect(colorWar.teamCount).toBe(4);
    expect(game.state.players).toHaveLength(4);
    expect(new Set(game.state.players.map((p) => `${p.x}:${p.y}`)).size).toBe(4);
    expect(game.state.tiles).toBe("0".repeat(24 * 16));
    expect(game.scores).toEqual({ blue: 0, red: 0, yellow: 0, green: 0 });
  });

  it("validates axes, identity, timestamps and repeated commands without awarding points", () => {
    const round = colorWar.create([...roster], 100);
    expect(round.input("guest", move(1, 0), 100)).toBe("not_in_round");
    for (const command of [
      move(1.1, 0),
      move(NaN, 0),
      move(0, Infinity),
      null,
      { score: 9999 },
      { x: 1, y: 0 },
    ]) {
      expect(round.input("b", command, 100)).toBe("invalid_input");
    }
    expect(round.input("b", move(1, 0), 99)).toBe("invalid_input");
    expect(round.input("b", move(1, 0), 100)).toBeNull();
    expect(round.input("b", move(-1, 0), 101)).toBe("rate_limit");
    expect(round.input("b", move(0, 0), 102)).toBeNull();
    round.tick(1100);
    expect(round.view().scores.blue).toBe(0);
  });

  it("normalizes diagonals, stops on stale input and caps positions at arena edges", () => {
    const round = colorWar.create([...roster], 0);
    const { x, y } = round.view().state.players[0];
    round.input("b", move(-1, -1), 0);
    round.tick(200);
    const player = round.view().state.players[0];
    expect(Math.hypot(player.x - x, player.y - y)).toBeCloseTo(1, 1);
    round.tick(1500);
    const idle = round.view().state.players[0];
    round.tick(2800);
    expect(round.view().state.players[0]).toEqual(idle);
    for (let t = 2800; t < 5000; t += 100) round.input("b", move(-1, -1), t);
    round.tick(5000);
    expect(round.view().state.players[0].x).toBeGreaterThanOrEqual(0);
    expect(round.view().state.players[0].y).toBeGreaterThanOrEqual(0);
    expect(round.view().state.players[1].x).toBe(round.view().state.players[2].x);
  });

  it("takes over enemy territory, counts only currently owned cells and resolves a timed round", () => {
    const round = colorWar.create([...roster], 0);
    for (let t = 0; t < 2100; t += 100) round.input("b", move(1, 0), t);
    round.input("b", move(0, 0), 2100);
    const before = round.view().scores.blue;
    for (let t = 2100; t < 5200; t += 100) round.input("y", move(-1, 0), t);
    round.tick(5200);
    const { state, scores } = round.view();
    expect(scores.blue).toBeLessThan(before);
    for (const [i, team] of (["blue", "red", "yellow", "green"] as const).entries()) {
      expect(scores[team]).toBe([...state.tiles].filter((tile) => tile === String(i + 1)).length);
    }
    round.tick(60_000);
    expect(round.done()).toBe(true);
    expect(round.view().state.winners).toEqual(["yellow"]);
    const final = round.view();
    expect(round.input("b", move(1, 0), 60_001)).toBe("round_finished");
    round.tick(70_000);
    expect(round.view()).toEqual(final);
  });

  it("resolves a tied round without inventing a winner", () => {
    const round = colorWar.create([...roster], 10);
    round.tick(60010);
    expect(round.view().state.winners).toEqual([]);
  });

  it("produces the same contested paint when runner creation order is reversed", () => {
    function headOn(reversed: boolean) {
      const players = [roster[0], roster[2]];
      const round = colorWar.create(reversed ? players.reverse() : players, 0);
      for (let t = 0; t < 1800; t += 100) {
        round.input("b", move(1, 0), t);
        if (t >= 100) round.input("y", move(-1, 0), t);
      }
      round.tick(1800);
      return round.view();
    }
    const a = headOn(false),
      b = headOn(true);
    expect(a.state.tiles).toBe(b.state.tiles);
    expect(a.scores).toEqual(b.scores);
    // Yellow entered column 12 first; when blue overlaps it the earlier owner is retained.
    expect(a.state.players.map((p) => Math.floor(p.x))).toEqual([12, 12]);
    expect(a.state.tiles[3 * 24 + 12]).toBe("3");
  });

  it("resumes steering on the same participant after their input expires", () => {
    const round = colorWar.create([...roster], 0);
    round.input("b", move(1, 0), 0);
    round.tick(2000);
    const saved = round.view();
    round.tick(4000);
    expect(round.view().state.players).toEqual(saved.state.players);
    expect(round.input("b", move(0, 1), 4000)).toBeNull();
    round.tick(4300);
    expect(round.view().state.players[0].y).toBeGreaterThan(saved.state.players[0].y);
    expect(round.view().state.players).toHaveLength(4);
  });

  it("returns both leading teams when painted areas tie", () => {
    const round = colorWar.create([...roster], 0);
    round.input("b", move(1, 0), 0);
    round.input("g", move(1, 0), 0);
    round.tick(60000);
    expect(round.view().state.winners).toEqual(["blue", "green"]);
  });

  it("awards one timed paint boost for reaching the visible pickup", () => {
    const round = colorWar.create([...roster], 0);
    for (let t = 0; t < 6000; t += 100) {
      const { players, bonus } = round.view().state;
      const dx = bonus.x - players[0].x,
        dy = bonus.y - players[0].y,
        len = Math.hypot(dx, dy) || 1;
      round.input("b", move(dx / len, dy / len), t);
      round.tick(t + 100);
      if (round.view().state.players[0].boosted) break;
    }
    expect(round.view().state.players[0].boosted).toBe(true);
    expect(round.view().state.bonus.active).toBe(false);
    round.tick(15000);
    expect(round.view().state.players[0].boosted).toBe(false);
    expect(round.view().state.bonus.active).toBe(true);
  });
});
