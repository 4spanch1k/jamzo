import * as T from "three";
import { describe, expect, it } from "vitest";
import { cityBatches, prepareWindowLod } from "./rush-city-lod";

const camera = new T.PerspectiveCamera(45, 16 / 9, 0.1, 260);
function testBatch(x: number[]) {
	const geometry = new T.BoxGeometry(2, 2, 2);
	const batch = new T.InstancedMesh(
		geometry,
		new T.MeshBasicMaterial(),
		x.length,
	);
	x.forEach((v, i) =>
		batch.setMatrixAt(i, new T.Matrix4().makeTranslation(v, 0, -10)),
	);
	batch.computeBoundingSphere();
	return batch;
}
describe("city submission", () => {
	it("culls individual instances, preserving original transforms and their order for shadow recaptures", () => {
		const batch = testBatch([-100, 0, 100]);
		const original = Float32Array.from(batch.instanceMatrix.array);
		const update = cityBatches();
		update.add(batch);
		update.frame(camera, 1080, false);
		expect(batch.count).toBe(1);
		expect(batch.instanceMatrix.array[12]).toBe(0);
		const version = batch.instanceMatrix.version;
		update.frame(camera, 1080, false);
		expect(batch.instanceMatrix.version).toBe(version);
		update.frame(camera, 1080, true);
		expect(batch.count).toBe(3);
		expect(batch.instanceMatrix.array).toEqual(original);
	});
	it("never drops a building whose bounds intersect a frustum edge", () => {
		const batch = testBatch([0, 8, 100]);
		const update = cityBatches();
		update.add(batch);
		update.frame(camera, 1080, false);
		expect(batch.count).toBe(2);
	});
	it("strips only subpixel window returns at far LOD and restores full depth for the shadow camera", () => {
		const geometry = new T.BoxGeometry(2, 1, 0.18);
		geometry.translate(0, 0, 4);
		const lod = prepareWindowLod(geometry);
		expect(lod).toBeDefined();
		if (!lod) throw Error("missing lod");
		const batch = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 1);
		batch.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -200));
		batch.computeBoundingSphere();
		const update = cityBatches();
		update.add(batch, lod);
		update.frame(camera, 420, false);
		expect(geometry.drawRange.count).toBe(6);
		update.frame(camera, 720, true);
		expect(geometry.drawRange.count).toBe(36);
		update.frame(camera, 2160, false);
		expect(geometry.drawRange.count).toBe(30);
	});
});
