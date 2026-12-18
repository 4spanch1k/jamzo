import { describe, expect, it } from "vitest";
import { createBombPartyRound } from "./index";

const people = [
  { id: "ana", team: "blue" },
  { id: "boris", team: "red" },
  { id: "cora", team: "blue" },
  { id: "dan", team: "red" },
] as const;
const setup = () => createBombPartyRound([...people], 0, () => 0);
const pass = (targetId: string) => ({ type: "pass", targetId });

describe("Bomb Party authoritative round", () => {
  it("allows a handoff only from the holder to a different living participant", () => {
    const round = setup();
    expect(round.input("ana", pass("ana"), 100)).toBe("invalid_target");
    expect(round.input("ana", pass("ghost"), 100)).toBe("invalid_target");
    expect(round.input("ghost", pass("cora"), 100)).toBe("not_in_round");
    expect(round.input("boris", pass("cora"), 100)).toBe("not_holder");
    expect(round.input("ana", { ...pass("boris"), scores: { blue: 999 } }, 100)).toBe("invalid_input");
    expect(round.input("ana", pass("boris"), 100)).toBeNull();
    expect(round.input("ana", pass("dan"), 105)).toBe("not_holder");
    expect(round.input("boris", pass("dan"), 150)).toBe("rate_limit");
    expect(round.input("boris", pass("dan"), 700)).toBeNull();
    expect(round.view().state).toMatchObject({
      holderId: "dan",
      passCount: 2,
      lastEvent: { kind: "pass", fromId: "boris", toId: "dan" },
    });
  });

  it("processes the hidden pop before a simultaneous late pass and awards the other team", () => {
    const round = createBombPartyRound(people.slice(0, 2), 0, () => 0);
    expect(round.input("ana", pass("boris"), 4500)).not.toBeNull();
    expect(round.view().state).toMatchObject({
      phase: "pop",
      holderId: null,
      lastEvent: { kind: "pop", playerId: "ana" },
    });
    round.tick(6500);
    expect(round.done()).toBe(true);
    expect(round.view().state.winningTeams).toEqual(["red"]);
    expect(round.view().scores.red).toBeGreaterThan(round.view().scores.blue);
  });

  it("never serializes the sampled expiry and restores current state on re-observation", () => {
    let draw = 0;
    const make = (fuse: number) => createBombPartyRound([...people], 0, () => (draw++ % 2 === 0 ? 0 : fuse));
    const early = make(0),
      late = make(0.95);
    early.tick(4000);
    late.tick(4000);
    expect(early.view()).toEqual(late.view());
    early.tick(4500);
    late.tick(4500);
    expect(early.view().state.phase).toBe("pop");
    expect(late.view().state.phase).toBe("live");
    const snap = late.view();
    snap.state.players[0].alive = false;
    expect(late.view().state.players[0].alive).toBe(true);
  });

  it("does not send reconnect tokens or socket handles from real room members", () => {
    const member = { ...people[0], token: "sensitive-resume", socketId: "sensitive-socket" };
    const round = createBombPartyRound([member, people[1]], 50_000, () => 0);
    expect(round.view().state.players).toEqual([
      { id: "ana", team: "blue", alive: true },
      { id: "boris", team: "red", alive: true },
    ]);
    expect(round.tick(54_000)).toBe(false);
    expect(round.tick(54_500)).toBe(true);
  });

  it("advances past a lost holder without a client, does not reselect eliminated players and closes a full lobby", () => {
    const party = Array.from({ length: 48 }, (_, i) => ({ id: String(i), team: people[i % 2].team }));
    const round = createBombPartyRound(party, 0, () => 0.9999);
    round.tick(10_000);
    round.tick(12_000);
    const { state } = round.view();
    const eliminated = state.players.find((p) => !p.alive);
    expect(eliminated).toBeDefined();
    expect(state.phase).toBe("live");
    if (!state.holderId || !eliminated) throw new Error("Expected next holder and a spectator");
    expect(round.input(state.holderId, pass(eliminated.id), 12_000)).toBe("invalid_target");
    round.tick(60_000);
    expect(round.done()).toBe(true);
    expect(round.view().state.phase).toBe("finished");
    expect(round.view().state.players.filter((p) => !p.alive)).toHaveLength(3);
  });
});
