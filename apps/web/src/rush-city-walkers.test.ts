import { lapLength } from "../../../games/almaty-rush/src/race";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { walkRoutes, walkPose } from "./rush-city-walkers";
import { promenadeSites } from "./rush-promenade";
import { circuit } from "./rush-circuit";
it("keeps four moving people on supported access walks and clear of raised terraces and both directions of the race", () => {
	const road = circuit.getSpacedPoints(900);
	for (const r of walkRoutes) {
		for (let t = 0; t < 90; t += 0.37) {
			const p = walkPose(r, t);
			expect(Math.abs(p.x)).toBeGreaterThan(8.05);
			expect(Math.abs(p.x)).toBeLessThan(12.5);
			for (const [m, x] of promenadeSites)
				if (Math.sign(x) === r[0])
					expect(Math.abs(p.m - m)).toBeGreaterThan(4.05);
			const d = circuit.getTangentAt(p.m / lapLength),
				center = circuit.getPointAt(p.m / lapLength),
				yaw = Math.atan2(-d.x, -d.z);
			expect(
				Math.min(
					...road.map((q) =>
						Math.hypot(
							center.x + p.x * Math.cos(yaw) - q.x,
							center.z - p.x * Math.sin(yaw) - q.z,
						),
					),
				),
			).toBeGreaterThan(7.8);
			const next = walkPose(r, t + 0.001),
				delta = Math.atan2(
					Math.sin(next.yaw - p.yaw),
					Math.cos(next.yaw - p.yaw),
				);
			expect(Math.abs(delta)).toBeLessThan(0.003);
		}
	}
});
it("ships two human meshes, five coherent gait targets each, one vertex-colour material, no textures or per-frame skinning", () => {
	const file = readFileSync(
		new URL("../public/rush-art/promenade-walkers.glb", import.meta.url),
	);
	const glb = JSON.parse(
		file.subarray(20, 20 + file.readUInt32LE(12)).toString(),
	);
	expect(glb.meshes.map((m: { name: string }) => m.name)).toEqual([
		"man",
		"woman",
	]);
	expect(glb.materials).toHaveLength(1);
	expect(glb.skins).toBeUndefined();
	expect(file.length).toBeLessThan(180000);
	for (const m of glb.meshes) {
		const p = m.primitives[0];
		expect(m.primitives).toHaveLength(1);
		expect(glb.accessors[p.indices].count / 3).toBeLessThan(1600);
		expect(p.targets).toHaveLength(5);
		for (const target of p.targets) {
			const a = glb.accessors[target.POSITION];
			expect(a.count).toBe(glb.accessors[p.attributes.POSITION].count);
			expect(Math.max(...a.max)).toBeGreaterThan(0.05);
		}
	}
});
