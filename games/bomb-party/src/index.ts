import type { Game, Participant } from "../../../packages/game-sdk/src/index";

type Team = "blue" | "red" | "yellow" | "green";
const teams: Team[] = ["blue", "red", "yellow", "green"];
export interface BombPartyState {
  phase: "live" | "pop" | "finished";
  round: number;
  maxRounds: number;
  holderId: string | null;
  players: { id: string; team: Team; alive: boolean }[];
  passCount: number;
  lastEvent: {
    seq: number;
    kind: "start" | "pass" | "pop" | "finish";
    fromId?: string;
    toId?: string;
    playerId?: string;
  };
  winningTeams: Team[];
}

export function createBombPartyRound(participants: Participant[], now = Date.now(), random = Math.random) {
  // Room members also carry secret reconnect tokens. Select only these two public fields.
  const players = participants.map(({ id, team }) => ({ id, team, alive: true }));
  const members = new Map(players.map((player) => [player.id, player]));
  const initial = { blue: 0, red: 0, yellow: 0, green: 0 };
  const alive = { ...initial },
    scores = { ...initial };
  for (const player of players) {
    initial[player.team]++;
    alive[player.team]++;
  }
  const state: BombPartyState = {
    phase: "finished",
    round: 0,
    maxRounds: Math.max(0, Math.min(3, players.length - 1)),
    holderId: null,
    players,
    passCount: 0,
    lastEvent: { seq: 0, kind: "finish" },
    winningTeams: [],
  };
  let nextChangeAt = now;
  let nextPassAt = now;

  function start(at: number) {
    const eligible = players.filter((player) => player.alive);
    const holder = eligible[Math.floor(random() * eligible.length)];
    state.phase = "live";
    state.round++;
    state.holderId = holder.id;
    state.lastEvent = { seq: state.lastEvent.seq + 1, kind: "start", playerId: holder.id };
    nextChangeAt = at + 4500 + Math.floor(random() * 4500);
    nextPassAt = at;
  }

  function finish() {
    const entered = teams.filter((team) => initial[team] > 0);
    const highest = Math.max(...entered.map((team) => scores[team]));
    state.winningTeams = entered.filter((team) => scores[team] === highest);
    state.phase = "finished";
    state.lastEvent = { seq: state.lastEvent.seq + 1, kind: "finish" };
  }

  function tick(time: number) {
    const seq = state.lastEvent.seq;
    // Advance on the server clock, including missed ticks while a holder is disconnected.
    while (state.phase !== "finished" && time >= nextChangeAt) {
      if (state.phase === "live") {
        const holder = state.holderId && members.get(state.holderId);
        if (!holder) throw new Error("Live Bomb Party round lost the holder");
        holder.alive = false;
        alive[holder.team]--;
        state.holderId = null;
        state.phase = "pop";
        state.lastEvent = { seq: state.lastEvent.seq + 1, kind: "pop", playerId: holder.id };
        for (const team of teams) {
          // Rank by the surviving fraction, not how many phones a team started with.
          scores[team] = initial[team] ? Math.round((1000 * alive[team]) / initial[team]) : 0;
        }
        nextChangeAt += 1600;
      } else if (state.round >= state.maxRounds || teams.filter((team) => alive[team] > 0).length <= 1) {
        finish();
      } else {
        start(nextChangeAt);
      }
    }
    return state.lastEvent.seq !== seq;
  }

  if (state.maxRounds > 0) start(now);
  else finish();

  return {
    tick,
    done: () => state.phase === "finished",
    input(playerId: string, input: unknown, time: number): string | null {
      tick(time);
      if (state.phase !== "live") return "round_closed";
      if (!members.has(playerId)) return "not_in_round";
      if (playerId !== state.holderId) return "not_holder";
      if (
        typeof input !== "object" ||
        !input ||
        !("type" in input) ||
        input.type !== "pass" ||
        !("targetId" in input) ||
        typeof input.targetId !== "string" ||
        Object.keys(input).length !== 2
      )
        return "invalid_input";
      const target = members.get(input.targetId);
      if (!target?.alive || target.id === playerId) return "invalid_target";
      if (time < nextPassAt) return "rate_limit";
      state.holderId = target.id;
      state.passCount++;
      state.lastEvent = { seq: state.lastEvent.seq + 1, kind: "pass", fromId: playerId, toId: target.id };
      nextPassAt = time + 400;
      return null;
    },
    view() {
      return {
        scores: { ...scores },
        state: {
          ...state,
          players: players.map((player) => ({ ...player })),
          lastEvent: { ...state.lastEvent },
          winningTeams: [...state.winningTeams],
        },
      };
    },
  };
}

export const bombParty = {
  id: "bomb-party",
  teamCount: 4,
  durationMs: 34_000,
  create: (players: Participant[], now?: number) => createBombPartyRound(players, now),
} satisfies Game & { teamCount: 4 };
