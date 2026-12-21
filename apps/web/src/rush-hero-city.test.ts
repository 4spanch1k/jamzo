import { lapLength } from "../../../games/almaty-rush/src/race";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { circuit } from "./rush-circuit";
import { heroCitySites } from "./rush-hero-city";

// Read the actual shipped mesh bounds. A hand-maintained list would miss an
// artist extending an awning, a balcony or the loading deck into the track.
const glb = readFileSync(
	new URL("../public/rush-art/hero-city.glb", import.meta.url),
);
const scene = JSON.parse(
	glb.subarray(20, 20 + glb.readUInt32LE(12)).toString(),
) as {
	nodes: { name: string; mesh: number }[];
	meshes: {
		primitives: { material: number; attributes: { POSITION: number } }[];
	}[];
	materials: { name: string }[];
	accessors: { min: [number, number, number]; max: [number, number, number] }[];
};
describe("Almaty hero architecture", () => {
	it("leaves the full closed road clear of authored buildings, including on the return leg", () => {
		const points = circuit.getSpacedPoints(1600);
		for (const [name, meter, offset, , yaw, scale] of heroCitySites) {
			if (name === "SteppeElm") continue;
			const node = scene.nodes.find((n) => n.name === name);
			if (!node) throw new Error(`Missing authored mesh: ${name}`);
			const extents = scene.meshes[node.mesh].primitives.map(
				(p) => scene.accessors[p.attributes.POSITION],
			);
			const x0 = Math.min(...extents.map((a) => a.min[0])) * scale;
			const x1 = Math.max(...extents.map((a) => a.max[0])) * scale;
			const z0 = Math.min(...extents.map((a) => a.min[2])) * scale;
			const z1 = Math.max(...extents.map((a) => a.max[2])) * scale;
			const center = circuit.getPointAt(meter / lapLength),
				dir = circuit.getTangentAt(meter / lapLength);
			const angle = Math.atan2(-dir.x, -dir.z),
				cs = Math.cos(angle + yaw),
				sn = Math.sin(angle + yaw);
			const x = center.x + Math.cos(angle) * offset,
				z = center.z - Math.sin(angle) * offset;
			let min = Number.POSITIVE_INFINITY;
			for (const pt of points) {
				const a = (pt.x - x) * cs - (pt.z - z) * sn,
					b = (pt.x - x) * sn + (pt.z - z) * cs;
				const dx = Math.max(0, x0 - a, a - x1),
					dz = Math.max(0, z0 - b, b - z1);
				min = Math.min(min, Math.hypot(dx, dz));
			}
			expect(min, `${name} at ${meter}m`).toBeGreaterThan(7.2);
		}
	});
	it("ships distinct front glazing and recessed lit interiors on both street-facing models", () => {
		for (const name of ["ArqaAtrium", "ArbatArcade"]) {
			const model = scene.nodes.find((n) => n.name === name);
			if (!model) throw new Error(`Missing authored mesh: ${name}`);
			const slots = scene.meshes[model.mesh].primitives.map(
				(p) => scene.materials[p.material].name,
			);
			expect(slots).toEqual(
				expect.arrayContaining([
					"Low iron shopfront",
					"Lit retail interior",
					"Mineral and oak",
				]),
			);
		}
	});
});

it("grounds the return-quarter homes, keeps the mountain sightline, and shares a cheap opaque mesh", () => {
	const siteName = "AlmalyMews";
	const homes = heroCitySites.filter(([name]) => name === siteName);
	const node = scene.nodes.find((n) => n.name === siteName);
	if (!node) throw Error("No lower-city courtyard mesh");
	const primitives = scene.meshes[node.mesh].primitives;
	expect(primitives.map((p) => scene.materials[p.material].name)).toEqual([
		"Courtyard masonry and windows",
	]);
	const apron = scene.accessors[primitives[0].attributes.POSITION];
	expect(homes.length).toBeGreaterThanOrEqual(12);
	for (const [, meter, , base, , scale] of homes) {
		const y = circuit.getPointAt(meter / lapLength).y + base;
		expect(y + apron.min[1] * scale).toBeLessThan(-12.05);
		expect(y + apron.max[1] * scale).toBeLessThan(3.2);
	}
});
