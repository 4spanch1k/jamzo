import { z } from "zod";
import type { GameView, Team } from "@partyverse/game-sdk";

export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create") }),
  z.object({ type: z.literal("join"), code: z.string().regex(/^[A-Z2-9]{6}$/), name: z.string().trim().min(1).max(24) }),
  z.object({ type: z.literal("resume"), code: z.string().regex(/^[A-Z2-9]{6}$/), token: z.string().uuid() }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("reset") }),
  z.object({ type: z.literal("select-game"), gameId: z.string().min(1).max(64) }),
  z.object({ type: z.literal("input"), input: z.unknown() }),
]);

export type Command = z.infer<typeof commandSchema>;

export interface Player {
  id: string;
  name: string;
  team: Team;
  connected: boolean;
}

export interface RoomView {
  code: string;
  phase: "lobby" | "playing" | "finished";
  players: Player[];
  endsAt: number | null;
  game: GameView | null;
  gameId: string;
  availableGames?: { id: string; teamCount: 2 | 4 }[];
  roundPlayers: string[];
}

export type Reply =
  | { ok: true; code?: string; token?: string; playerId?: string }
  | { ok: false; error: string };

export interface ClientEvents {
  command: (command: Command, acknowledge: (reply: Reply) => void) => void;
}

export interface ServerEvents {
  room: (room: RoomView) => void;
  game: (game: GameView) => void;
}
