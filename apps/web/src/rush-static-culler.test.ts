import * as T from "three";
import { describe, expect, it } from "vitest";
import { createStaticCuller } from "./rush-static-culler";

function fixture() {
	const culler = createStaticCuller(),
		geo = new T.BoxGeometry(),
		mat = new T.MeshBasicMaterial();
	const mesh = new T.InstancedMesh(geo, mat, 36);
	const anchors = new T.InstancedBufferAttribute(new Float32Array(72), 2);
	geo.setAttribute("fixtureFootprint", anchors);
	for (let i = 0; i < 36; i++) {
		const x = Math.floor(i / 12) * 80 + (i % 12) * 0.1;
		mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -10));
		mesh.setColorAt(i, new T.Color(i / 36, 0, 0));
		anchors.setXY(i, x, -10);
	}
	const camera = new T.PerspectiveCamera(55, 1, 0.1, 200);
	return { culler, geo, mesh, anchors, camera };
}

describe("camera culling of immutable opaque scenery", () => {
	it("preserves instance order, colours and fixture footprints across a lap and return", () => {
		const { culler, mesh, anchors, camera } = fixture();
		const original = Array.from(mesh.instanceMatrix.array);
		culler.add(mesh);
		for (const group of [0, 1, 2, 1, 0]) {
			camera.position.x = 80 * group;
			culler.update(camera);
			expect(mesh.count).toBe(12);
			const first = group * 12;
			expect(Array.from(mesh.instanceMatrix.array.slice(0, 12 * 16))).toEqual(
				original.slice(first * 16, (first + 12) * 16),
			);
			for (let i = 0; i < 12; i++) {
				expect(anchors.getX(i)).toBeCloseTo(80 * group + i * 0.1, 4);
				expect(mesh.instanceColor?.getX(i)).toBeCloseTo((first + i) / 36, 6);
			}
			const version = mesh.instanceMatrix.version;
			culler.update(camera);
			expect(mesh.instanceMatrix.version).toBe(version);
		}
		camera.lookAt(0, 0, 10);
		culler.update(camera);
		expect(mesh.count).toBe(0);
		camera.lookAt(0, 0, -10);
		culler.update(camera);
		expect(mesh.count).toBe(12);
	});

	it("keeps a batch intersecting the frustum by extent, even if every origin is outside", () => {
		const { culler, mesh, camera } = fixture();
		for (let i = 0; i < 12; i++) {
			const m = new T.Matrix4().makeScale(10, 1, 1);
			m.setPosition(9, 0, -10);
			mesh.setMatrixAt(i, m);
		}
		culler.add(mesh);
		culler.update(camera);
		expect(mesh.count).toBe(12);
	});

	it("does not cull a potentially visible shadow with the main camera", () => {
		const { culler, mesh, camera } = fixture();
		mesh.castShadow = true;
		culler.add(mesh);
		culler.update(camera);
		expect(mesh.count).toBe(36);
	});
});
