import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type {
	ClientEvents,
	Command,
	RoomView,
	ServerEvents,
} from "@partyverse/protocol";
import { io, type Socket } from "socket.io-client";
import { expect, it } from "vitest";
import {
	almatyRush,
	type AlmatyRoomState,
} from "../../../games/almaty-rush/src/room-game";
import { createPartyServer } from "../src/server";

// Five genuinely independent loopback WebSocket connections. Observe the actual
// production protocol, not front-end particles, a helper boost flag or a fixture.
it("all four teams can spend one charge independently in a live Almaty room", async () => {
	const server = createPartyServer({ games: [almatyRush] });
	server.http.listen(0, "127.0.0.1");
	await once(server.http, "listening");
	const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
	type Client = Socket<ServerEvents, ClientEvents>;
	const sockets: Client[] = [];
	const latest = new Map<Client, AlmatyRoomState>();
	async function connect() {
		const c: Client = io(url, { transports: ["websocket"], forceNew: true });
		sockets.push(c);
		c.on("game", (g) => {
			const state = g.state as AlmatyRoomState;
			if (state.kind === "almaty-rush") latest.set(c, state);
		});
		await new Promise<void>((resolve) => c.once("connect", resolve));
		return c;
	}
	async function send(c: Client, cmd: Command) {
		const ack = await c.timeout(2000).emitWithAck("command", cmd);
		expect(ack.ok).toBe(true);
		return ack;
	}
	try {
		const host = await connect();
		const { code = "" } = await send(host, { type: "create" });
		const crew: Client[] = [];
		for (const n of ["A", "B", "C", "D"]) {
			const c = await connect();
			await send(c, { type: "join", code, name: n });
			crew.push(c);
		}
		const playing = new Promise<RoomView>((resolve) => {
			function watch(v: RoomView) {
				if (v.phase === "playing") {
					host.off("room", watch);
					resolve(v);
				}
			}
			host.on("room", watch);
		});
		await send(host, { type: "select-game", gameId: "almaty-rush" });
		await send(host, { type: "start" });
		await playing;
		await expect
			.poll(() => latest.get(host)?.countdown, { timeout: 7000, interval: 20 })
			.toBe(0);
		const activated = new Set<string>();
		for (const c of crew) {
			await send(c, { type: "input", input: { type: "boost" } });
			await expect
				.poll(
					() =>
						latest
							.get(host)
							?.cars.filter((car) => car.charges === 2 && car.turbo > 0).length,
					{ timeout: 1000, interval: 10 },
				)
				.toBe(activated.size + 1);
			const cur = latest.get(host);
			if (!cur) throw new Error("Missing authoritative host snapshot");
			for (const car of cur.cars) {
				if (car.turbo > 0) activated.add(car.team);
				else expect(car.charges).toBe(3);
			}
		}
		expect([...activated].sort()).toEqual(["blue", "green", "red", "yellow"]);
		for (const c of [host, ...crew]) {
			await expect
				.poll(
					() =>
						latest
							.get(c)
							?.cars.every((car) => car.charges === 2 && car.turbo > 0),
					{ timeout: 1000, interval: 10 },
				)
				.toBe(true);
		}
	} finally {
		for (const c of sockets) c.disconnect();
		await server.close();
	}
}, 15_000);
