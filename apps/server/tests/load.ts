import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { performance } from "node:perf_hooks";
import { io, type Socket } from "socket.io-client";
import type { ClientEvents, Command, ServerEvents } from "@partyverse/protocol";
import { createPartyServer } from "../src/server";

type Client = Socket<ServerEvents, ClientEvents>;
const server = createPartyServer();
server.http.listen(0, "127.0.0.1");
await once(server.http, "listening");
const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
const clients: Client[] = [];
const latencies: number[] = [];

async function connect() {
  const client: Client = io(url, { transports: ["websocket"], forceNew: true });
  clients.push(client);
  await new Promise<void>((resolve) => client.once("connect", resolve));
  return client;
}

async function send(client: Client, command: Command) {
  const reply = await client.timeout(5000).emitWithAck("command", command);
  if (!reply.ok) throw new Error(reply.error);
  return reply;
}

try {
  const host = await connect();
  const room = await send(host, { type: "create" });
  const code = room.code as string;
  const players = await Promise.all(Array.from({ length: 150 }, async (_, index) => {
    const client = await connect();
    const session = await send(client, { type: "join", code, name: `Player ${index}` });
    return { client, token: session.token as string };
  }));
  for (const player of players.slice(0, 30)) player.client.disconnect();
  await Promise.all(players.slice(0, 30).map(async (player) => {
    player.client = await connect();
    await send(player.client, { type: "resume", code, token: player.token });
  }));
  await send(host, { type: "start" });
  await Promise.all(players.map(async ({ client }) => {
    const start = performance.now();
    await send(client, { type: "input", input: { taps: 8 } });
    latencies.push(performance.now() - start);
  }));
  await send(host, { type: "reset" });
  await send(host, { type: "start" });
  latencies.sort((a, b) => a - b);
  console.log(JSON.stringify({
    players: players.length, reconnects: 30, acknowledgedBursts: latencies.length,
    p95AckMs: Math.round(latencies[Math.ceil(latencies.length * 0.95) - 1]),
    rssMiB: Math.round(process.memoryUsage().rss / 1024 / 1024),
  }, null, 2));
} finally {
  for (const client of clients) client.disconnect();
  await server.close();
}
