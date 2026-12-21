import { lapLength } from "../../../games/almaty-rush/src/race";
import * as T from "three";
import { expect, it } from "vitest";
import { recoveredBedMatrices, addTreeWells } from "./rush-planted-verges";
import { heroCitySites } from "./rush-hero-city";
import { promenadeSites } from "./rush-promenade";
import { circuit } from "./rush-circuit";
function place(o: T.Object3D, m: number, x: number, h = 0) {
	const p = circuit.getPointAt(m / lapLength),
		d = circuit.getTangentAt(m / lapLength);
	o.rotation.y = Math.atan2(-d.x, -d.z);
	o.position.set(
		p.x + x * Math.cos(o.rotation.y),
		p.y + h,
		p.z - x * Math.sin(o.rotation.y),
	);
}
it("roots all 90 folded crowns inside the real raised beds, including curved and reversed sites", () => {
	const result = recoveredBedMatrices(place);
	expect(result).toHaveLength(90);
	for (const [i, matrix] of result.entries()) {
		const [m, x] = promenadeSites[Math.floor(i / 10)],
			f = new T.Object3D();
		place(f, m, x, -0.45);
		if (x > 0) f.rotateY(Math.PI);
		f.updateMatrix();
		const base = new T.Vector3()
			.setFromMatrixPosition(matrix)
			.applyMatrix4(f.matrix.clone().invert());
		expect(base.y).toBeCloseTo(0.468);
		expect(Math.abs(base.x - 0.06)).toBeLessThan(1.08);
		expect(Math.abs(base.z - (i % 10 < 5 ? -2.46 : 2.53))).toBeLessThan(0.645);
	}
});
it("retains elm bases down to the lower city without invading the drivable road", () => {
	const scene = new T.Scene();
	addTreeWells(scene, place, heroCitySites);
	const g = (scene.children[0] as T.Mesh).geometry;
	const a = g.getAttribute("position"),
		lane = circuit.getSpacedPoints(1500);
	expect(a.count / 3).toBeLessThan(750);
	let min = 100;
	for (let i = 0; i < a.count; i += 3)
		for (const p of lane)
			min = Math.min(min, Math.hypot(p.x - a.getX(i), p.z - a.getZ(i)));
	expect(min).toBeGreaterThan(7.4);
});

it("puts the two open shelters over existing benches, not lanes or planted troughs", async () => {
	const { addRushPromenade } = await import("./rush-promenade");
	const scene = new T.Scene();
	addRushPromenade(scene, place, true);
	const g = scene.getObjectByName("Two open tram shelters") as T.Group;
	expect(g.children.length).toBe(1);
	const mesh = g.children[0] as T.InstancedMesh;
	expect(mesh.count).toBe(2);
	mesh.geometry.computeBoundingBox();
	for (const [i, site] of [1, 6].entries()) {
		const [m, x] = promenadeSites[site],
			ref = new T.Object3D();
		place(ref, m, x, -0.45);
		if (x > 0) ref.rotateY(Math.PI);
		ref.updateMatrix();
		const mat = new T.Matrix4();
		mesh.getMatrixAt(i, mat);
		mat.elements.forEach((v, k) => {
			expect(v).toBeCloseTo(ref.matrix.elements[k], 4);
		});
		const b = mesh.geometry.boundingBox as T.Box3;
		expect(b.min.z).toBeGreaterThan(-1.74);
		expect(b.max.z).toBeLessThan(1.76);
		expect(b.max.x).toBeLessThan(0.4);
		expect(b.min.y).toBeCloseTo(0.015, 3);
	}
});
