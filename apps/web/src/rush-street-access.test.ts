import { describe, expect, it } from "vitest";
import * as T from "three";
import { circuit } from "./rush-circuit";
import { addAccessWalks } from "./rush-street-access";

describe("Authored street access", () => {
	it("caps all eight terrace cuts below the fixed city plane, tiles actual metres and keeps the racing surface clear", () => {
		const scene = new T.Scene();
		function place(o: T.Object3D, m: number, x: number, height = 0) {
			const p = circuit.getPointAt(m / 240),
				t = circuit.getTangentAt(m / 240);
			const yaw = Math.atan2(-t.x, -t.z);
			o.rotation.y = yaw;
			o.position.set(
				p.x + Math.cos(yaw) * x,
				p.y + height,
				p.z - Math.sin(yaw) * x,
			);
		}
		const tile = new T.Texture();
		addAccessWalks(scene, place, tile);
		const mesh = scene.children[0] as T.Mesh<
			T.BufferGeometry,
			T.MeshLambertMaterial
		>;
		expect(mesh.material.map).toBe(tile);
		expect(scene.children.length).toBe(1);
		const geo = mesh.geometry,
			pts = geo.getAttribute("position"),
			uv = geo.getAttribute("uv");
		expect(uv.count).toBe(pts.count);
		const datum = -12.1,
			p = new T.Vector3();
		const corners = new Set<string>();
		const hash = (n: number) => Math.round(n * 1000);
		const track = circuit.getSpacedPoints(600);
		for (let i = 0; i < pts.count; i++) {
			p.fromBufferAttribute(pts, i);
			expect(Number.isFinite(uv.getX(i))).toBe(true);
			expect(Number.isFinite(uv.getY(i))).toBe(true);
			if (Math.abs(p.y - datum) < 0.0001)
				corners.add(hash(p.x) + ":" + hash(p.z));
			expect(
				Math.min(...track.map((q) => Math.hypot(q.x - p.x, q.z - p.z))),
			).toBeGreaterThan(7.2);
		}
		const end = new T.Object3D();
		for (const [side, m] of [
			[-1, 0],
			[-1, 63],
			[-1, 85],
			[-1, 126],
			[1, 7],
			[1, 76],
			[1, 139],
			[1, 154],
		]) {
			for (const x of [7.56, 12.63]) {
				place(end, m, x * side);
				expect(
					corners.has(hash(end.position.x) + ":" + hash(end.position.z)),
				).toBe(true);
			}
		}
	});
});
