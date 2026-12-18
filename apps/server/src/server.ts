import { randomInt, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import express from "express";
import { Server } from "socket.io";
import { powerBattle } from "@partyverse/power-battle";
import { TEAM_ORDER, type Game, type GameRound } from "@partyverse/game-sdk";
import { commandSchema, type ClientEvents, type Player, type Reply, type RoomView, type ServerEvents } from "@partyverse/protocol";

interface Member extends Player {
  token: string;
  socketId: string | null;
}

interface Room {
  code: string;
  hostToken: string;
  members: Map<string, Member>;
  phase: RoomView["phase"];
  endsAt: number | null;
  game: GameRound | null;
  gameId: string;
  roundPlayers: string[];
  touchedAt: number;
  dirty: boolean;
  gameDirty: boolean;
}

type Session = { room: Room; role: "host" } | { room: Room; role: "player"; member: Member };

export function createPartyServer(options: { games?: readonly Game[] } = {}) {
  const app = express();
  const http = createServer(app);
  const io = new Server<ClientEvents, ServerEvents>(http, { maxHttpBufferSize: 16_384 });
  const rooms = new Map<string, Room>();
  const games = new Map<string, Game>([[powerBattle.id, powerBattle]]);
  for (const game of options.games ?? []) {
    if (games.has(game.id)) throw new Error(`Duplicate game ID: ${game.id}`);
    games.set(game.id, game);
  }
  const availableGames = Array.from(games.values(), (game) => ({ id: game.id, teamCount: game.teamCount ?? (2 as const) }));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  function makeCode() {
    let code: string;
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
    } while (rooms.has(code));
    return code;
  }

  function view(room: Room): RoomView {
    return {
      code: room.code,
      phase: room.phase,
      players: Array.from(room.members.values(), ({ id, name, team, connected }) => ({ id, name, team, connected })),
      endsAt: room.endsAt,
      game: room.game?.view() ?? null,
      gameId: room.gameId,
      availableGames,
      roundPlayers: room.roundPlayers,
    };
  }

  function fail(error: string): Reply {
    return { ok: false, error };
  }

  io.on("connection", (socket) => {
    let session: Session | null = null;
    let requests = 0;
    let windowStart = Date.now();

    function unbind() {
      if (session?.role === "player" && session.member.socketId === socket.id) {
        session.member.connected = false;
        session.member.socketId = null;
        session.room.dirty = true;
      }
      if (session) socket.leave(session.room.code);
      session = null;
    }

    socket.on("command", (raw, acknowledge) => {
      if (typeof acknowledge !== "function") return;
      const now = Date.now();
      if (now - windowStart >= 1000) {
        requests = 0;
        windowStart = now;
      }
      if (++requests > 80) return acknowledge(fail("rate_limit"));
      const parsed = commandSchema.safeParse(raw);
      if (!parsed.success) return acknowledge(fail("invalid_command"));
      const command = parsed.data;

      if (command.type === "create") {
        if (session) return acknowledge(fail("already_connected"));
        if (rooms.size >= 100) return acknowledge(fail("room_limit"));
        const room: Room = {
          code: makeCode(), hostToken: randomUUID(), members: new Map(),
          phase: "lobby", endsAt: null, game: null, gameId: powerBattle.id, roundPlayers: [], touchedAt: now, dirty: true, gameDirty: false,
        };
        rooms.set(room.code, room);
        session = { room, role: "host" };
        socket.join(room.code);
        acknowledge({ ok: true, code: room.code, token: room.hostToken });
        return;
      }

      if (command.type === "join" || command.type === "resume") {
        const room = rooms.get(command.code);
        if (!room) return acknowledge(fail("room_not_found"));
        if (command.type === "resume") {
          if (command.token === room.hostToken) {
            unbind();
            session = { room, role: "host" };
            socket.join(room.code);
            room.touchedAt = now;
            acknowledge({ ok: true, code: room.code });
            room.dirty = true;
            return;
          }
          const member = Array.from(room.members.values()).find((item) => item.token === command.token);
          if (!member) return acknowledge(fail("invalid_token"));
          unbind();
          member.socketId = socket.id;
          member.connected = true;
          session = { room, role: "player", member };
          socket.join(room.code);
          room.touchedAt = now;
          room.dirty = true;
          acknowledge({ ok: true, code: room.code, playerId: member.id });
          return;
        }
        if (session) return acknowledge(fail("already_connected"));
        if (room.members.size >= 300) return acknowledge(fail("room_full"));
        const teams = TEAM_ORDER.slice(0, games.get(room.gameId)?.teamCount ?? 2);
        const counts = { blue: 0, red: 0, yellow: 0, green: 0 };
        for (const player of room.members.values()) counts[player.team]++;
        const team = teams.reduce((best, candidate) => counts[candidate] < counts[best] ? candidate : best);
        const member: Member = {
          id: randomUUID(), token: randomUUID(), name: command.name,
          team, connected: true, socketId: socket.id,
        };
        room.members.set(member.id, member);
        session = { room, role: "player", member };
        socket.join(room.code);
        room.touchedAt = now;
        room.dirty = true;
        acknowledge({ ok: true, code: room.code, token: member.token, playerId: member.id });
        return;
      }

      if (!session) return acknowledge(fail("unauthorized"));
      const { room } = session;
      if (rooms.get(room.code) !== room) return acknowledge(fail("room_expired"));
      if (command.type === "start" || command.type === "reset" || command.type === "select-game") {
        if (session.role !== "host") return acknowledge(fail("unauthorized"));
        if (command.type === "select-game") {
          if (room.phase === "playing") return acknowledge(fail("already_playing"));
          const next = games.get(command.gameId);
          if (!next) return acknowledge(fail("unknown_game"));
          if ((next.teamCount ?? 2) !== (games.get(room.gameId)?.teamCount ?? 2)) {
            const connectedFirst = [...room.members.values()].sort((a, b) => Number(b.connected) - Number(a.connected));
            connectedFirst.forEach((member, index) => { member.team = TEAM_ORDER[index % (next.teamCount ?? 2)]; });
          }
          room.gameId = next.id;
        }
        if (command.type !== "start") {
          room.phase = "lobby";
          room.game = null;
          room.endsAt = null;
          room.roundPlayers = [];
        } else {
          if (room.phase === "playing") return acknowledge(fail("already_playing"));
          const players = Array.from(room.members.values()).filter((member) => member.connected);
          if (new Set(players.map((p) => p.team)).size < 2) {
            return acknowledge(fail("need_two_teams"));
          }
          room.roundPlayers = players.map((player) => player.id);
          const game = games.get(room.gameId);
          if (!game) return acknowledge(fail("unknown_game"));
          room.game = game.create(players.map(({ id, team }) => ({ id, team })), now);
          room.phase = "playing";
          room.endsAt = now + game.durationMs;
        }
      } else if (command.type === "input") {
        if (session.role !== "player" || session.member.socketId !== socket.id) return acknowledge(fail("unauthorized"));
        if (room.phase !== "playing" || !room.game || !room.endsAt || now >= room.endsAt) return acknowledge(fail("round_closed"));
        if (!room.roundPlayers.includes(session.member.id)) return acknowledge(fail("not_in_round"));
        const error = room.game.input(session.member.id, command.input, now);
        if (error) return acknowledge(fail(error));
        room.gameDirty = true;
        if (room.game.done?.()) {
          room.phase = "finished";
          room.endsAt = now;
          room.dirty = true;
        }
      }
      room.touchedAt = now;
      if (command.type !== "input") room.dirty = true;
      acknowledge({ ok: true });
    });
    socket.on("disconnect", unbind);
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (now - room.touchedAt > 7_200_000) {
        rooms.delete(code);
        io.in(code).disconnectSockets(true);
        continue;
      }
      if (room.phase === "playing" && room.game && room.endsAt !== null) {
        if (room.game.tick) {
          room.game.tick(Math.min(now, room.endsAt));
          room.gameDirty = true;
        }
        if (now >= room.endsAt || room.game.done?.()) {
          room.phase = "finished";
          room.endsAt = Math.min(now, room.endsAt);
          room.dirty = true;
        }
      }
      if (room.dirty) {
        io.to(code).emit("room", view(room));
        room.dirty = false;
      } else if (room.gameDirty && room.game) {
        io.to(code).emit("game", room.game.view());
      }
      room.gameDirty = false;
    }
  }, 100);
  timer.unref();
  app.get("/health", (_request, response) => response.json({ status: "ok" }));
  const webDist = resolve(import.meta.dirname, "../../web/dist");
  app.use(express.static(webDist));
  app.get(/.*/, (_request, response) => response.sendFile(resolve(webDist, "index.html")));

  async function close() {
    clearInterval(timer);
    await new Promise<void>((resolveClose) => io.close(() => resolveClose()));
  }

  return { http, close };
}
