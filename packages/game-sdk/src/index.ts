export type Team = "blue" | "red";

export interface Participant {
  id: string;
  team: Team;
}

export interface GameView {
  scores: Record<Team, number>;
}

export interface GameRound {
  input(playerId: string, input: unknown, now: number): string | null;
  view(): GameView;
}

export interface Game {
  id: string;
  durationMs: number;
  create(players: Participant[]): GameRound;
}
