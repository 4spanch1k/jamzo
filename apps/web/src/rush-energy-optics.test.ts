import * as T from "three";
import { expect, it } from "vitest";
import { lapLength, pads, pickups } from "../../../games/almaty-rush/src/race";
import { addEnergyOptics } from "./rush-energy-optics";

it("keeps light tied to collected IDs and fits all lap pickups and pads in one depth-tested draw", () => {
	const scene = new T.Scene();
	const fx = addEnergyOptics(
		scene,
		(object, m, x, h) => object.position.set(x, m * 0.11 + h, m),
		null,
	);
	const mesh = scene.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
	expect(scene.children.length).toBe(1);
	expect(mesh.material.depthTest).toBe(true);
	expect(mesh.material.depthWrite).toBe(false);
	expect(mesh.material.forceSinglePass).toBe(true);
	const pickupCount = pickups.filter((p) => p.distance < lapLength).length;
	const padCount = pads.filter((p) => p.distance < lapLength).length;
	expect((mesh.geometry.index?.count ?? 0) / 3).toBe(10 * pickupCount + 16 * padCount);
	fx.pickup(1, false, 0.08);
	fx.pad(1, 1);
	const power = Array.from(mesh.material.uniforms.energy.value as Float32Array);
	expect(power).toHaveLength(pickupCount + padCount);
	for (const [i, value] of power.entries())
		expect(value).toBeCloseTo(i === 1 ? 0 : i === pickupCount + 1 ? 1.45 : 1);
	const tag = mesh.geometry.getAttribute("tag"),
		p = mesh.geometry.getAttribute("position");
	for (let i = 0; i < p.count; i++) {
		if (tag.getX(i) > 0)
			expect(p.getY(i) - p.getZ(i) * 0.11).toBeCloseTo(0.05, 4);
	}
});
