import { describe, expect, it } from "vitest";
import { rocketRushGame } from "./index";

const players = [
  { id: "pilot", team: "blue" },
  { id: "mira", team: "red" },
  { id: "sam", team: "red" },
  { id: "sun", team: "yellow" },
  { id: "leaf", team: "green" },
] as const;
const start = () => rocketRushGame.create([...players], 0);
const thrust = { type: "thrust" };

describe("Rocket Rush", () => {
  it("begins on four pads and accepts only one real pilot press, not arbitrary client power", () => {
    const r = start();
    expect(r.view().state.rockets.map(x => x.stage)).toEqual(Array(4).fill("pad"));
    expect(r.input("outsider", thrust, 0)).toBe("not_in_round");
    expect(r.input("pilot", { ...thrust, team: "red", power: 999 }, 0)).toBe("invalid_input");
    expect(r.input("pilot", thrust, 0)).toBeNull();
    expect(r.input("pilot", thrust, 1)).toBe("rate_limit");
    expect(r.input("pilot", thrust, Number.NaN)).toBe("invalid_input");
    r.tick(500);
    expect(r.view().scores.blue).toBeGreaterThan(0);
    expect(r.view().scores.red).toBe(0);
    expect(r.input("pilot", thrust, 200)).not.toBeNull();
  });

  it("is identical at different host tick rates, with fair thrust for unequal team sizes", () => {
    const a = start();
    const b = start();
    for (let t = 0; t < 3200; t += 50) {
      a.tick(t);
      if (t % 400) continue;
      for (const id of ["pilot", "mira", "sam"]) {
        a.input(id, thrust, t);
        b.input(id, thrust, t);
      }
    }
    a.tick(3200); b.tick(3200);
    expect(a.view()).toEqual(b.view());
    expect(a.view().scores.blue).toBe(a.view().scores.red);
    expect(a.view().state.rockets[0].rank).toBe(1);
    expect(a.view().state.rockets[1].rank).toBe(1);
  });

  it("launches, crosses every stage, and freezes the winning server result", () => {
    const r = start();
    const stages = new Set<string>();
    for (let t = 0; t <= rocketRushGame.durationMs + 250; t += 250) {
      r.input("sun", thrust, t);
      r.tick(t);
      stages.add(r.view().state.rockets[2].stage);
    }
    expect(stages).toEqual(new Set(["pad", "liftoff", "clouds", "upper", "space"]));
    expect(r.done()).toBe(true);
    const result = r.view();
    expect(result.state.winners).toEqual(["yellow"]);
    expect(result.scores.yellow).toBe(result.state.finishHeight);
    expect(r.input("sun", thrust, 120000)).toBe("round_finished");
    r.tick(120000);
    expect(r.view()).toEqual(result);
  });

  it("finishes idle rooms at the deadline without awarding phantom teams", () => {
    const r = start();
    r.tick(Number.POSITIVE_INFINITY);
    expect(r.done()).toBe(false);
    r.tick(rocketRushGame.durationMs + 99_000);
    expect(r.done()).toBe(true);
    expect(r.view().state.winners).toEqual([]);
    expect(r.view().state.elapsedMs).toBe(rocketRushGame.durationMs);
  });

  it("allows tied finishes and returns snapshots independent of subsequent consumers", () => {
    const r = start();
    r.input("sun", thrust, 0);
    r.input("leaf", thrust, 0);
    r.view().state.rockets[0].altitude = 123;
    r.tick(rocketRushGame.durationMs);
    expect(r.view().scores.blue).toBe(0);
    expect(r.view().state.winners).toEqual(["yellow", "green"]);
  });
});
