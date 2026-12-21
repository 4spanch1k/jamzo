import {
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Mesh,
	MeshBasicMaterial,
	Object3D,
	Raycaster,
	Vector3,
	Vector4,
} from "three";
import { expect, it } from "vitest";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { roadStart, roadEnd } from "./rush-hero-road";
import { sampleCircuit } from "./rush-circuit";
import { createTyreSampler } from "./rush-road-contact";

function ribbon(from: number, to: number) {
	const n = Math.ceil((to - from) / 1.5);
	const p = new Vector3(),
		positions = [],
		indices = [];
	for (let i = 0; i <= n; i++) {
		for (const side of [-7.2, 7.2])
			positions.push(
				...sampleCircuit(from + ((to - from) * i) / n, side, p).toArray(),
			);
		if (i < n)
			indices.push(
				2 * i,
				2 * i + 1,
				2 * i + 2,
				2 * i + 1,
				2 * i + 3,
				2 * i + 2,
			);
	}
	const geo = new BufferGeometry();
	geo.setAttribute(
		"position",
		new BufferAttribute(new Float32Array(positions), 3),
	);
	geo.setIndex(indices);
	return geo;
}
it("puts each tyre on the rendered triangles through grades, bends and both ribbon seams", () => {
	const ribbons = [
		ribbon(roadStart, roadEnd),
		ribbon(roadEnd, roadStart + lapLength),
	];
	const meshes = ribbons.map(
		(g) => new Mesh(g, new MeshBasicMaterial({ side: DoubleSide })),
	);
	const sample = createTyreSampler(ribbons[0], ribbons[1]);
	const car = new Object3D(),
		tangent = new Vector3(),
		ray = new Raycaster(),
		up = new Vector3(),
		point = new Vector3(),
		contacts = new Vector4();
	car.rotation.order = "YXZ";
	let maxError = 0;
	for (const m of [
		...Array.from({ length: 264 }, (_, i) => i * 4),
		-18,
		0,
		160.48,
		160.52,
		1035.99,
		1054.02,
	])
		for (const lane of [-4.3, 4.3]) {
			sampleCircuit(m, lane, car.position, tangent);
			car.position.y += 0.08; // A flat zero fallback would miss this offset.
			car.rotation.set(
				Math.asin(tangent.y),
				Math.atan2(-tangent.x, -tangent.z) + 0.14 * Math.sin(m),
				0,
				"YXZ",
			);
			car.updateMatrix();
			sample(m, car.matrix, contacts);
			up.set(0, 1, 0).transformDirection(car.matrix);
			for (let i = 0; i < 4; i++) {
				point
					.set(i % 2 ? 0.805 : -0.805, 0.8, i < 2 ? -1.4 : 1442 / 1000)
					.applyMatrix4(car.matrix);
				ray.set(point, up.clone().negate());
				const hit = ray.intersectObjects(meshes, false)[0];
				expect(hit).toBeDefined();
				maxError = Math.max(
					maxError,
					Math.abs(contacts.getComponent(i) - (0.8 - hit.distance)),
				);
			}
		}
	expect(maxError).toBeLessThan(0.0002);
});
