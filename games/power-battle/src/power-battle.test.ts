import { describe, expect, it } from "vitest";
import { powerBattle } from "./index";

describe("Power Battle", () => {
  it("normalizes taps by the starting team size", () => {
    const round = powerBattle.create([
      { id: "a", team: "blue" },
      { id: "b", team: "blue" },
      { id: "c", team: "red" },
    ]);
    expect(round.input("a", { taps: 10 }, 0)).toBeNull();
    expect(round.input("c", { taps: 5 }, 0)).toBeNull();
    expect(round.input("unknown", { taps: 12 }, 0)).toBe("not_in_round");
    expect(round.view().scores).toEqual({ blue: 5, red: 5 });
  });

  it("rejects invalid and excessive input", () => {
    const round = powerBattle.create([{ id: "a", team: "blue" }]);
    expect(round.input("a", { taps: -1 }, 0)).toBe("invalid_input");
    expect(round.input("a", { taps: 12 }, 0)).toBeNull();
    expect(round.input("a", { taps: 12 }, 0)).toBe("rate_limit");
    expect(round.input("a", { taps: 12 }, 1000)).toBeNull();
  });
});
