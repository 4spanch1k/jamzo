export const TEAM_ORDER = ["blue", "red", "yellow", "green"] as const;
export type Team = (typeof TEAM_ORDER)[number];

export interface Participant {
  id: string;
  team: Team;
}

export interface GameView {
  scores: Record<"blue" | "red", number> & Partial<Record<"yellow" | "green", number>>;
  state?: unknown;
}

export interface GameRound {
  input(playerId: string, input: unknown, now: number): string | null;
  tick?(now: number): void;
  done?(): boolean;
  view(): GameView;
}

export interface Game {
  id: string;
  durationMs: number;
  teamCount?: 2 | 4;
  create(players: Participant[], now?: number): GameRound;
}
