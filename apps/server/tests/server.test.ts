import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { expect, it } from "vitest";
import type { ClientEvents, Command, Reply, RoomView, ServerEvents } from "@partyverse/protocol";
import { createPartyServer } from "../src/server";

type Client = Socket<ServerEvents, ClientEvents>;

async function connect(url: string): Promise<Client> {
  const socket: Client = io(url, { transports: ["websocket"], forceNew: true });
  await new Promise<void>((resolve) => socket.once("connect", resolve));
  return socket;
}

async function send(socket: Client, command: Command): Promise<Reply> {
  return socket.timeout(2000).emitWithAck("command", command);
}

function success(reply: Reply) {
  if (!reply.ok) throw new Error(reply.error);
  return reply;
}

it("runs a real room, rejects player controls and resumes the same player", async () => {
  const server = createPartyServer();
  server.http.listen(0, "127.0.0.1");
  await once(server.http, "listening");
  const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  const clients: Client[] = [];
  try {
    const host = await connect(url);
    clients.push(host);
    const room = success(await send(host, { type: "create" }));
    const code = room.code as string;
    const blue = await connect(url);
    const red = await connect(url);
    clients.push(blue, red);
    const first = success(await send(blue, { type: "join", code, name: "Blue" }));
    success(await send(red, { type: "join", code, name: "Red" }));
    expect(await send(blue, { type: "start" })).toEqual({ ok: false, error: "unauthorized" });
    const playing = new Promise<RoomView>((resolve) => {
      const listener = (view: RoomView) => {
        if (view.phase === "playing") {
          host.off("room", listener);
          resolve(view);
        }
      };
      host.on("room", listener);
    });
    success(await send(host, { type: "start" }));
    expect((await playing).players).toHaveLength(2);
    success(await send(blue, { type: "input", input: { taps: 5 } }));
    const update = new Promise<RoomView["game"]>((resolve) => host.once("game", resolve));
    expect((await update)?.scores.blue).toBe(5);
    blue.disconnect();
    const resumed = await connect(url);
    clients.push(resumed);
    const restored = success(await send(resumed, { type: "resume", code, token: first.token as string }));
    expect(restored.playerId).toBe(first.playerId);
    success(await send(resumed, { type: "input", input: { taps: 12 } }));
    expect(await send(resumed, { type: "input", input: { taps: 12 } })).toEqual({ ok: false, error: "rate_limit" });
    success(await send(host, { type: "reset" }));
    expect(await send(resumed, { type: "input", input: { taps: 1 } })).toEqual({ ok: false, error: "round_closed" });
  } finally {
    for (const client of clients) client.disconnect();
    await server.close();
  }
}, 10_000);

it("selects registered games, broadcasts authoritative ticks, and reuses a room", async () => {
  // Controlled duration for the server lifecycle contract; all connections use real sockets.
  const server = createPartyServer({ games: [{
    id: "contract-race", teamCount: 4, durationMs: 5000,
    create(_players, now = Date.now()) {
      let elapsed = 0;
      return {
        input: () => null,
        tick(time) { elapsed = time - now; },
        done: () => elapsed >= 300,
        view: () => ({ scores: { blue: elapsed, red: 0 }, state: { elapsed } }),
      };
    },
  }] });
  server.http.listen(0, "127.0.0.1");
  await once(server.http, "listening");
  const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  const clients: Client[] = [];
  async function nextClient() { const socket = await connect(url); clients.push(socket); return socket; }
  function roomWhere(socket: Client, accepts: (room: RoomView) => boolean) {
    return new Promise<RoomView>((resolve) => {
      function listener(view: RoomView) {
        if (accepts(view)) { socket.off("room", listener); resolve(view); }
      }
      socket.on("room", listener);
    });
  }
  try {
    const host = await nextClient();
    const { code = "" } = success(await send(host, { type: "create" }));
    const players: Client[] = [];
    for (const name of ["One", "Two", "Three", "Four"]) {
      const player = await nextClient();
      players.push(player);
      success(await send(player, { type: "join", code, name }));
    }
    const selection = { type: "select-game", gameId: "contract-race" } as const;
    expect(await send(players[0], selection)).toEqual({ ok: false, error: "unauthorized" });
    expect(await send(host, { ...selection, gameId: "not-registered" })).toEqual({ ok: false, error: "unknown_game" });
    success(await send(host, selection));
    const lobby = await roomWhere(host, (room) => room.gameId === "contract-race");
    expect(lobby.players.map((p) => p.team)).toEqual(["blue", "red", "yellow", "green"]);
    expect(lobby.availableGames).toContainEqual({ id: "power-battle", teamCount: 2 });
    const result = roomWhere(host, (room) => room.phase === "finished");
    const update = new Promise<RoomView["game"]>((resolve) => host.once("game", resolve));
    success(await send(host, { type: "start" }));
    expect(await send(host, selection)).toEqual({ ok: false, error: "already_playing" });
    expect((await update)?.scores.blue).toBeGreaterThan(0);
    expect((await result).game?.scores.blue).toBeGreaterThanOrEqual(300);
    const restored = roomWhere(host, (room) => room.gameId === "power-battle" && room.phase === "lobby");
    success(await send(host, { ...selection, gameId: "power-battle" }));
    expect((await restored).players.map((p) => p.team)).toEqual(["blue", "red", "blue", "red"]);
    success(await send(host, { type: "start" }));
    success(await send(players[3], { type: "input", input: { taps: 1 } }));
  } finally {
    for (const client of clients) client.disconnect();
    await server.close();
  }
}, 8000);
