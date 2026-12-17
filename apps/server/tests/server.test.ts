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
