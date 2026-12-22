// node --import tsx apps/web/evidence/v5-hull-fit.mts
// Signed horizontal near-LOD convex-envelope clearance at the first post-solver
// game snapshot that publishes each contact ID. Negative means penetration.
import {
	startRace,
	tickFleet,
	boost,
} from "../../../games/almaty-rush/src/race.ts";
import { readFile } from "node:fs/promises";
import { Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { coupeBatches, rushCoachwork } from "../src/rush-cars.ts";
import { sampleCircuit } from "../src/rush-circuit.ts";
import { chassisSteering } from "../src/rush-suspension.ts";
import {
	almatyRush,
	almatyTeams,
	type AlmatyCarView,
} from "../../../games/almaty-rush/src/room-game.ts";
import { laneWidth } from "../../../games/almaty-rush/src/vehicle-dynamics.ts";
type Point = [number, number];
const cross = (a: Point, b: Point, c: Point) =>
	(b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function hull(points: Point[]) {
	points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	function half(seq: Point[]) {
		const result: Point[] = [];
		for (const p of seq) {
			while (
				result.length > 1 &&
				cross(result[result.length - 2], result[result.length - 1], p) <= 0
			)
				result.pop();
			result.push(p);
		}
		return result.slice(0, -1);
	}
	return half(points).concat(half(points.reverse()));
}
function clearance(a: Point[], b: Point[]) {
	let separated = false,
		overlap = Infinity,
		distance = Infinity;
	for (const [polygon, other] of [
		[a, b],
		[b, a],
	]) {
		for (const [i, u] of polygon.entries()) {
			const v = polygon[(i + 1) % polygon.length],
				dx = v[0] - u[0],
				dz = v[1] - u[1],
				len = Math.hypot(dx, dz);
			const projection = ([x, z]: Point) => (-dz * x + dx * z) / len;
			const p = polygon.map(projection),
				q = other.map(projection);
			const depth = Math.min(
				Math.max(...p) - Math.min(...q),
				Math.max(...q) - Math.min(...p),
			);
			overlap = Math.min(overlap, depth);
			if (depth < 0) separated = true;
			for (const k of other) {
				const t = Math.min(
					1,
					Math.max(0, ((k[0] - u[0]) * dx + (k[1] - u[1]) * dz) / (len * len)),
				);
				distance = Math.min(
					distance,
					Math.hypot(k[0] - u[0] - t * dx, k[1] - u[1] - t * dz),
				);
			}
		}
	}
	return separated ? distance : -overlap;
}
const buf = await readFile(
	new URL("../public/rush-art/coupe.glb", import.meta.url),
);
const { scene } = await new GLTFLoader().parseAsync(
	buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
	"",
);
const models = rushCoachwork.map((shape) =>
	coupeBatches(scene, true, shape, false).flatMap((batch) => {
		const pos = batch.geometry.getAttribute("position");
		return Array.from({ length: pos.count }, (_, i) =>
			new Vector3().fromBufferAttribute(pos, i),
		);
	}),
);
if (models.some((m) => m.length < 1000))
	throw new Error("Missing near-LOD geometry");
function outline(
	car: Pick<
		AlmatyCarView,
		"distance" | "x" | "sideSpeed" | "bodyYaw" | "speed"
	>,
	slot: number,
) {
	const root = new Object3D(),
		tangent = new Vector3();
	sampleCircuit(car.distance, car.x * laneWidth, root.position, tangent);
	root.rotation.set(
		Math.asin(Math.max(-1, Math.min(1, tangent.y))),
		Math.atan2(-tangent.x, -tangent.z),
		0,
	);
	root.rotateY(chassisSteering({ ...car, velocity: car.speed }));
	root.updateMatrix();
	return hull(
		models[slot].map((v) => {
			const p = v.clone().applyMatrix4(root.matrix);
			return [p.x, p.z];
		}),
	);
}
const result = [];
for (const mode of ["side", "rear", "pack"]) {
	const game = almatyRush.create(
		almatyTeams.map((team) => ({ id: team, team })),
		0,
	);
	let zero = 0;
	while (game.view().state.countdown > 0) game.tick((zero += 10));
	const seen = new Set<string>();
	for (let frame = 0; frame <= 132; frame++) {
		const now = zero + (frame * 1000) / 60;
		if (frame === 6)
			for (const team of mode === "pack"
				? ["yellow", "green"]
				: mode === "rear"
					? ["yellow"]
					: [])
				game.input(team, { type: "boost" }, now);
		if (
			(mode === "side" && frame === 12) ||
			(mode === "pack" && frame === 36)
		) {
			const steeringTeams =
				mode === "side" ? almatyTeams.slice(0, 2) : almatyTeams;
			steeringTeams.forEach((team, i) =>
				game.input(team, { type: "steer", direction: i % 2 ? -1 : 1 }, now),
			);
		}
		game.tick(now);
		const cars = game.view().state.cars;
		cars.forEach((c, i) => {
			const e = c.lastContact;
			if (!e || e.otherSlot === null || seen.has(e.id)) return;
			seen.add(e.id);
			const gap = clearance(
				outline(c, i),
				outline(cars[e.otherSlot], e.otherSlot),
			);
			result.push({
				mode,
				id: e.id,
				kind: e.kind,
				seconds: +e.seconds.toFixed(3),
				envelopeGapM: +gap.toFixed(3),
			});
		});
	}
}
const sectors = [];
// Separate from the stock round above: seeded contacts probe seam and grade
// transforms; they are not additional real multiplayer events.
for (const station of [0, 142, 270, 377, 480, 562, 638, 934, 1053])
	for (const [i, j] of [
		[0, 1],
		[1, 3],
		[2, 0],
		[3, 2],
	]) {
		const car = (dz: number, velocity: number, slot: number) =>
			Object.assign(startRace(), {
				distance: station + dz,
				velocity,
				x: 0,
				lane: 0,
				rivals: [],
				contactSlot: slot,
			});
		const a = car(-3.9, 36, i),
			b = car(0.7, 22, j);
		boost(a);
		for (let f = 0; f < 20 && !a.lastContact; f++) tickFleet([a, b]);
		if (a.lastContact?.kind !== "rear") throw new Error("Missed sector probe");
		const gap = clearance(
			outline({ ...a, speed: a.velocity }, i),
			outline({ ...b, speed: b.velocity }, j),
		);
		sectors.push({ station, pair: [i, j], envelopeGapM: +gap.toFixed(3) });
	}
console.log(
	JSON.stringify({ stock: result, seededSectorContacts: sectors }, null, 2),
);
