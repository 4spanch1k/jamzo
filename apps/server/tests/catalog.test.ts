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
import { almatyRush, type AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";
import {
	bombParty,
	type BombPartyState,
} from "../../../games/bomb-party/src/index";
import { colorWar } from "../../../games/color-war/src/index";
import { rocketRush } from "../../../games/rocket-rush/src/index";
import { towerRush } from "../../../games/tower-rush/src/index";
import { createPartyServer } from "../src/server";

it("reuses a live host and four controllers across all five game modules", async () => {
	const games = [almatyRush, bombParty, colorWar, rocketRush, towerRush];
	const server = createPartyServer({ games });
	server.http.listen(0, "127.0.0.1");
	await once(server.http, "listening");
	const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
	type Client = Socket<ServerEvents, ClientEvents>;
	const clients: Client[] = [];
	async function connect() {
		const c: Client = io(url, { transports: ["websocket"], forceNew: true });
		clients.push(c);
		await new Promise<void>((resolve) => c.once("connect", resolve));
		return c;
	}
	async function send(c: Client, command: Command) {
		const response = await c.timeout(2000).emitWithAck("command", command);
		if (!response.ok) throw new Error(response.error);
		return response;
	}
	try {
		const host = await connect();
		const { code = "" } = await send(host, { type: "create" });
		const users = new Map<string, Client>();
		for (const name of ["A", "B", "C", "D"]) {
			const c = await connect();
			const { playerId = "" } = await send(c, { type: "join", code, name });
			users.set(playerId, c);
		}
		const controller = clients[1];
		for (const game of games) {
			await send(host, { type: "select-game", gameId: game.id });
			const playing = new Promise<RoomView>((resolve) => {
				function listener(r: RoomView) {
					if (r.phase === "playing" && r.gameId === game.id) {
						host.off("room", listener);
						resolve(r);
					}
				}
				host.on("room", listener);
			});
			await send(host, { type: "start" });
			const view = await playing;
			expect(view.roundPlayers).toHaveLength(4);
			expect(view.game?.state).toBeTruthy();
			if (game.id === "bomb-party") {
				const state = view.game?.state as BombPartyState;
				expect(state).not.toHaveProperty("nextChangeAt");
				const holder = users.get(state.holderId ?? "");
				const target = state.players.find((p) => p.id !== state.holderId);
				if (!holder || !target)
					throw new Error("No valid pass in a four-player round");
				await send(holder, {
					type: "input",
					input: { type: "pass", targetId: target.id },
				});
			} else {
				const inputs = {
					"almaty-rush": { type: "steer", direction: -1 },
					"color-war": { type: "move", x: 1, y: 0 },
					"rocket-rush": { type: "thrust" },
					"tower-rush": { type: "drop" },
				} as const;
				const input = inputs[game.id as keyof typeof inputs];
				if (game.id === "almaty-rush") {
					await new Promise<void>((resolve) => {
						function listener(gameView: NonNullable<RoomView["game"]>) {
							if ((gameView.state as AlmatyRoomState).countdown === 0) {
								host.off("game", listener);
								resolve();
							}
						}
						host.on("game", listener);
					});
				}
				await send(controller, { type: "input", input });
			}
			const updated = await new Promise<NonNullable<RoomView["game"]>>(
				(resolve) => host.once("game", resolve),
			);
			expect(Object.keys(updated.scores).sort()).toEqual([
				"blue",
				"green",
				"red",
				"yellow",
			]);
			if (game.id === "bomb-party")
				expect((updated.state as BombPartyState).passCount).toBe(1);
			await send(host, { type: "reset" });
		}
	} finally {
		for (const c of clients) c.disconnect();
		await server.close();
	}
}, 10_000);
