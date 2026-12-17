import type { Game } from "@partyverse/game-sdk";
import { z } from "zod";

const inputSchema = z.object({ taps: z.number().int().min(1).max(12) });

export const powerBattle: Game = {
  id: "power-battle",
  durationMs: 30_000,
  create(players) {
    const teams = new Map(players.map((player) => [player.id, player.team]));
    const counts = { blue: 0, red: 0 };
    const taps = { blue: 0, red: 0 };
    const credits = new Map<string, { amount: number; at: number }>();
    for (const player of players) counts[player.team]++;

    return {
      input(playerId, input, now) {
        const team = teams.get(playerId);
        if (!team) return "not_in_round";
        const parsed = inputSchema.safeParse(input);
        if (!parsed.success) return "invalid_input";
        const previous = credits.get(playerId);
        const amount = previous ? Math.min(20, previous.amount + Math.max(0, now - previous.at) * 0.016) : 20;
        if (parsed.data.taps > amount) return "rate_limit";
        credits.set(playerId, { amount: amount - parsed.data.taps, at: now });
        taps[team] += parsed.data.taps;
        return null;
      },
      view() {
        return {
          scores: {
            blue: taps.blue / Math.max(1, counts.blue),
            red: taps.red / Math.max(1, counts.red),
          },
        };
      },
    };
  },
};
