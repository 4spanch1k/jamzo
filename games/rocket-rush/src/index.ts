import type { Game, GameRound } from "../../../packages/game-sdk/src/index";

export const rocketTeams = ["blue", "red", "yellow", "green"] as const;
export type RocketTeam = (typeof rocketTeams)[number];
export type RocketStage = "pad" | "liftoff" | "clouds" | "upper" | "space";
export type RocketPilot = { id: string; team: RocketTeam };

export interface RocketSnapshot {
  kind: "rocket-rush";
  elapsedMs: number;
  durationMs: number;
  finishHeight: number;
  finished: boolean;
  winners: RocketTeam[];
  rockets: {
    team: RocketTeam;
    altitude: number;
    speed: number;
    energy: number;
    stage: RocketStage;
    rank: number;
    boosted: boolean;
  }[];
}

const stepMs = 50;
const durationMs = 45_000;
const finishHeight = 1400;
const minPressIntervalMs = 160;

function stageAt(height: number): RocketStage {
  if (height === 0) return "pad";
  if (height < finishHeight * 0.18) return "liftoff";
  if (height < finishHeight * 0.52) return "clouds";
  if (height < finishHeight * 0.82) return "upper";
  return "space";
}

function create(players: readonly RocketPilot[], start = Date.now()) {
  const pilots = new Map(players.map(({ id, team }) => [id, team]));
  const lanes = rocketTeams.map(team => ({
    team, altitude: 0, speed: 0, energy: 0,
    crew: [...pilots.values()].filter(t => t === team).length,
  }));
  const presses = new Map<string, number>();
  let elapsedMs = 0;
  let lastClock = start;
  let finished = false;

  function tick(now: number) {
    if (finished || !Number.isFinite(now) || now < lastClock) return;
    lastClock = now;
    const target = Math.min(now - start, durationMs);
    // Fixed game ticks make a late host callback equivalent to many timely callbacks.
    while (elapsedMs + stepMs <= target) {
      elapsedMs += stepMs;
      for (const lane of lanes) {
        const cruiseSpeed = lane.energy > 0 ? 18 + 0.49 * lane.energy : 0;
        lane.speed += (cruiseSpeed - lane.speed) * 0.075;
        if (lane.speed < 0.025) lane.speed = 0;
        lane.altitude = Math.min(finishHeight, lane.altitude + lane.speed * (stepMs / 1000));
        lane.energy = Math.max(0, lane.energy - 24 * (stepMs / 1000));
      }
      if (elapsedMs >= durationMs || lanes.some(l => l.altitude >= finishHeight)) {
        finished = true;
        break;
      }
    }
  }

  function input(playerId: string, action: unknown, now: number) {
    const team = pilots.get(playerId);
    if (!team) return "not_in_round";
    if (!Number.isFinite(now) || now < lastClock || !action || typeof action !== "object"
      || !("type" in action) || action.type !== "thrust" || Object.keys(action).length !== 1) return "invalid_input";
    tick(now);
    if (finished) return "round_finished";
    const previous = presses.get(playerId);
    if (previous !== undefined && now - previous < minPressIntervalMs) return "rate_limit";
    presses.set(playerId, now);
    const lane = lanes[rocketTeams.indexOf(team)];
    // Equal effort per pilot gives equal team power regardless of party size.
    lane.energy = Math.min(100, lane.energy + 10 / lane.crew);
    return null;
  }

  function view(): { scores: Record<RocketTeam, number>; state: RocketSnapshot } {
    const scores = { blue: 0, red: 0, yellow: 0, green: 0 };
    for (const l of lanes) scores[l.team] = Math.floor(l.altitude);
    const best = Math.max(...Object.values(scores));
    const winners = finished && best > 0 ? rocketTeams.filter(t => scores[t] === best) : [];
    return {
      scores,
      state: {
        kind: "rocket-rush", elapsedMs, durationMs, finishHeight, finished, winners,
        rockets: lanes.map(l => ({
          team: l.team, altitude: Math.round(l.altitude * 100) / 100,
          speed: Math.round(l.speed * 100) / 100, energy: Math.round(l.energy * 10) / 10,
          stage: stageAt(l.altitude), rank: 1 + lanes.filter(other => scores[other.team] > scores[l.team]).length,
          boosted: l.energy >= 70,
        })),
      },
    };
  }
  return { input, tick, done: () => finished, view } satisfies GameRound & { tick(now: number): void; done(): boolean };
}

export const rocketRushGame = { id: "rocket-rush", teamCount: 4, durationMs, create } satisfies Game & { teamCount: 4 };
export { rocketRushGame as rocketRush };
