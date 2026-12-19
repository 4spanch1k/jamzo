import { describe, it, expect } from "vitest";
import * as T from "three";
import { circuit } from "./rush-circuit";
import { addRushPromenade, promenadeSites } from "./rush-promenade";
import { lapLength } from "../../../games/almaty-rush/src/race";

function place(obj: T.Object3D, m: number, o: number, h = 0) {
	const p = circuit.getPointAt(m / lapLength),
		t = circuit.getTangentAt(m / lapLength);
	const a = Math.atan2(-t.x, -t.z);
	obj.rotation.y = a;
	obj.position.set(p.x + Math.cos(a) * o, p.y + h, p.z - Math.sin(a) * o);
}
describe("hero promenade", () => {
	it("reserves the driving corridor, including corners of each plaza on the returning spline", () => {
		const road = circuit.getSpacedPoints(1600),
			obj = new T.Object3D();
		for (const [m, x] of promenadeSites) {
			expect(m).toBeLessThan(160);
			expect(m).toBeGreaterThan(0);
			place(obj, m, x);
			for (const sx of [-1.85, 0, 1.85])
				for (const sz of [-3.8, 0, 3.8]) {
					const p = obj.localToWorld(new T.Vector3(sx, 0, sz));
					const gap = Math.min(
						...road.map((q) => Math.hypot(p.x - q.x, p.z - q.z)),
					);
					expect(gap).toBeGreaterThan(7.6);
				}
		}
	});
	it("batches furnishings and human silhouettes and culls high-frequency foliage by distance", () => {
		const scene = new T.Scene(),
			update = addRushPromenade(scene, place);
		const walk = scene.getObjectByName("Hero promenade access walks");
		expect(walk).toBeInstanceOf(T.Mesh);
		if (walk instanceof T.Mesh) {
			const xyz = walk.geometry.getAttribute("position");
			expect(xyz.count / 3).toBeLessThan(1600);
			const road = circuit.getSpacedPoints(1200);
			for (let j = 0; j < xyz.count; j += 9) {
				const x = xyz.getX(j),
					z = xyz.getZ(j);
				expect(
					Math.min(...road.map((q) => Math.hypot(q.x - x, q.z - z))),
				).toBeGreaterThan(7.3);
			}
		}
		const batches = scene.children.filter(
			(o): o is T.InstancedMesh => o instanceof T.InstancedMesh,
		);
		expect(batches.length).toBeLessThanOrEqual(4);
		expect(batches.length).toBeGreaterThan(1);
		expect(
			batches.every(
				(b) =>
					b.geometry.getAttribute("color") && b.geometry.getAttribute("normal"),
			),
		).toBe(true);
		expect(
			batches.every(
				(b) => b.geometry.getAttribute("position").count / 3 < 2100,
			),
		).toBe(true);
		const eye = new T.Vector3(0, 4, 20),
			selected = () => batches.filter((b) => b.name.includes("sprays"));
		update(eye);
		expect(selected().reduce((a, b) => a + b.count, 0)).toBeGreaterThan(0);
		expect(batches.reduce((n, b) => n + b.count, 0)).toBe(
			promenadeSites.length,
		);
		update(eye.set(200, 200, 200));
		expect(selected().every((b) => b.count === 0)).toBe(true);
		expect(batches.reduce((n, b) => n + b.count, 0)).toBe(
			promenadeSites.length,
		);
		update(eye.set(0, 4, 20));
		expect(selected().some((b) => b.count > 0)).toBe(true);
	});
	it("omits near and far plant geometry without moving furniture, spectators or changing their LOD", () => {
		function snapshot(vegetation: boolean) {
			const scene = new T.Scene();
			const update = addRushPromenade(scene, place, vegetation);
			update(new T.Vector3(0, 4, 20));
			return scene.children
				.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh)
				.map((b) => ({
					count: b.count,
					name: b.name,
					transforms: Array.from(b.instanceMatrix.array),
					vertices: b.geometry.getAttribute("position").count,
				}));
		}
		const full = snapshot(true),
			bare = snapshot(false);
		expect(full).toHaveLength(4);
		for (const [i, a] of full.entries()) {
			const b = bare[i];
			expect(b.vertices).toBeGreaterThan(0);
			expect(b.vertices).toBeLessThan(a.vertices);
			expect({ ...b, vertices: a.vertices }).toEqual(a);
		}
	});
});
