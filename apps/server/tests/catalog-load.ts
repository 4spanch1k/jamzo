// Run against a dedicated built JAMZO server on loopback, not a shared live event.
import { performance } from "node:perf_hooks";
import { io, type Socket } from "socket.io-client";
import type {
	ClientEvents,
	Command,
	RoomView,
	ServerEvents,
} from "@partyverse/protocol";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3001");
if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost")
	throw new Error("Local test server required");
const playersPerGame = 48;
const gameIds = [
	"almaty-rush",
	"rocket-rush",
	"bomb-party",
	"tower-rush",
	"color-war",
] as const;
type Client = Socket<ServerEvents, ClientEvents>;

async function send(client: Client, command: Command) {
	const reply = await client.timeout(6000).emitWithAck("command", command);
	if (!reply.ok) throw new Error(`${command.type}: ${reply.error}`);
	return reply;
}

async function exercise(gameId: (typeof gameIds)[number]) {
	const sockets: Client[] = [];
	const elapsed: number[] = [];
	const delay = (ms: number) =>
		new Promise<void>((resolve) => setTimeout(resolve, ms));
	async function connect() {
		const socket: Client = io(url.origin, {
			transports: ["websocket"],
			forceNew: true,
			reconnection: false,
			timeout: 5000,
		});
		sockets.push(socket);
		await new Promise<void>((resolve, reject) => {
			socket.once("connect", resolve);
			socket.once("connect_error", reject);
		});
		return socket;
	}
	const p95 = (xs: number[]) =>
		Math.round(xs.sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1] ?? 0);
	try {
		const host = await connect();
		let room: RoomView | undefined;
		let snapshot: RoomView["game"] | undefined;
		let ticks = 0;
		host.on("room", (r) => {
			room = r;
			snapshot = r.game;
		});
		host.on("game", (g) => {
			snapshot = g;
			ticks++;
		});
		async function waitForRoom(test: (r: RoomView) => boolean) {
			const until = Date.now() + 5000;
			while (!room || !test(room)) {
				if (Date.now() >= until)
					throw new Error(`${gameId}: timed out waiting for a room update`);
				await delay(25);
			}
			return room;
		}
		const { code = "" } = await send(host, { type: "create" });
		await send(host, { type: "select-game", gameId });
		const players = await Promise.all(
			Array.from({ length: playersPerGame }, async (_, i) => {
				const socket = await connect();
				const user = await send(socket, {
					type: "join",
					name: `QA ${i + 1}`,
					code,
				});
				if (!user.token || !user.playerId)
					throw new Error("Missing session identity");
				return { socket, token: user.token, id: user.playerId };
			}),
		);
		const before = await waitForRoom(
			(r) => r.players.length === playersPerGame && r.gameId === gameId,
		);
		if (new Set(before.players.map((p) => p.team)).size !== 4)
			throw new Error("Incomplete team assignment");
		await send(host, { type: "start" });
		const start = await waitForRoom((r) => r.phase === "playing");
		const begin = performance.now();
		if (
			gameId === "bomb-party" &&
			Object.keys(start.game?.state as object).some((key) =>
				/deadline|fuse|nextChangeAt/i.test(key),
			)
		)
			throw new Error("Hidden fuse exposed");
		for (const p of players.slice(0, 4)) p.socket.disconnect();
		await Promise.all(
			players.slice(0, 4).map(async (p) => {
				p.socket = await connect();
				const resumed = await send(p.socket, {
					type: "resume",
					code,
					token: p.token,
				});
				if (resumed.playerId !== p.id)
					throw new Error("Changed player id on resume");
			}),
		);
		const restored = await waitForRoom(
			(r) =>
				r.phase === "playing" &&
				r.players.length === playersPerGame &&
				r.players.every((p) => p.connected),
		);
		if (restored.roundPlayers.length !== playersPerGame)
			throw new Error("Wrong resume roster");
		const expiry = (start.endsAt ?? Date.now()) + 7500;
		let actions = 0,
			sequence = 0;
		while (room?.phase !== "finished" && Date.now() < expiry) {
			sequence++;
			const holder = (snapshot?.state as { holderId?: string } | undefined)
				?.holderId;
			const turns =
				gameId === "bomb-party"
					? players.filter((p) => p.id === holder)
					: gameId === "tower-rush"
						? [...new Set(restored.players.map((p) => p.team))].map((team) => {
								const members = restored.players.filter((p) => p.team === team);
								const player = players.find(
									(p) => p.id === members[sequence % members.length].id,
								);
								if (!player) throw new Error("Missing tower controller");
								return player;
							})
						: players;
			const alive = (
				snapshot?.state as
					| { players?: { id: string; alive?: boolean }[] }
					| undefined
			)?.players;
			const target = alive?.find((p) => p.alive && p.id !== holder)?.id;
			await Promise.all(
				turns.map(async (p, i) => {
					let input: unknown;
					switch (gameId) {
						case "almaty-rush":
							input =
								sequence % 6
									? {
											type: "steer",
											direction: (sequence + i) % 2 === 0 ? -1 : 1,
										}
									: { type: "boost" };
							break;
						case "rocket-rush":
							input = { type: "thrust" };
							break;
						case "bomb-party":
							if (!target) return;
							input = { type: "pass", targetId: target };
							break;
						case "tower-rush":
							input = { type: "drop" };
							break;
						case "color-war":
							input = {
								type: "move",
								x: Math.cos(sequence / 5 + i),
								y: Math.sin(sequence / 5 + i),
							};
							break;
					}
					const at = performance.now();
					const ack = await p.socket
						.timeout(6000)
						.emitWithAck("command", { type: "input", input });
					elapsed.push(performance.now() - at);
					if (ack.ok) actions++;
					else if (
						![
							"round_closed",
							"round_finished",
							"not_holder",
							"rate_limit",
							"boost_unavailable",
							"drop_in_progress",
						].includes(ack.error)
					)
						throw new Error(`${gameId}: unexpected reply: ${ack.error}`);
				}),
			);
			await delay(620);
		}
		const final = await waitForRoom((r) => r.phase === "finished");
		if (!final.game || !actions || !ticks)
			throw new Error(`${gameId}: no verified gameplay updates`);
		if (!Object.values(final.game.scores).every(Number.isFinite))
			throw new Error("Invalid score");
		const next = gameIds[(gameIds.indexOf(gameId) + 1) % gameIds.length];
		await send(host, { type: "select-game", gameId: "power-battle" });
		const twoTeams = await waitForRoom(
			(r) => r.phase === "lobby" && r.gameId === "power-battle",
		);
		if (new Set(twoTeams.players.map((p) => p.team)).size !== 2)
			throw new Error("Four-to-two rebalance failed");
		await send(host, { type: "select-game", gameId: next });
		const reused = await waitForRoom(
			(r) => r.phase === "lobby" && r.gameId === next,
		);
		if (
			reused.code !== code ||
			reused.players.length !== playersPerGame ||
			new Set(reused.players.map((p) => p.team)).size !== 4
		)
			throw new Error("Failed to reuse room");
		await send(host, { type: "start" });
		await waitForRoom((r) => r.phase === "playing" && r.gameId === next);
		await send(host, { type: "reset" });
		return {
			gameId,
			clients: playersPerGame,
			reconnects: 4,
			actions,
			updates: ticks,
			p95AckMs: p95(elapsed),
			elapsedSeconds: Math.round((performance.now() - begin) / 100) / 10,
			scores: final.game.scores,
			switchedTo: next,
		};
	} finally {
		for (const socket of sockets) socket.disconnect();
	}
}
const results = await Promise.allSettled(gameIds.map(exercise));
console.log(
	JSON.stringify(
		results.map((r, i) =>
			r.status === "fulfilled"
				? r.value
				: { gameId: gameIds[i], error: String(r.reason) },
		),
		null,
		2,
	),
);
if (results.some((r) => r.status !== "fulfilled")) process.exitCode = 1;
