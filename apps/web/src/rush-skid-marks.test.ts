import * as T from "three";
import { expect, it } from "vitest";
import { addSkidMarks } from "./rush-skid-marks";

it("paints two correctly wound world-space patches on a sharp change, not a straight, teleport or restart", () => {
	const scene = new T.Scene();
	const draw = addSkidMarks(scene, (o, m, side, h) => o.position.set(side, h + m * .05, -m));
	const mesh = scene.children[0] as T.Mesh<T.BufferGeometry>;
	draw(0, 10, 0, 0, 1);
	draw(0, 11, 0, 0, 1.1);
	expect(mesh.geometry.drawRange.count).toBe(0);
	draw(0, 12, .13, 2.1, 1.2);
	expect(mesh.geometry.drawRange.count).toBe(12);
	const a = mesh.geometry.getAttribute("position");
	const at = (i: number) => new T.Vector3().fromBufferAttribute(a, i);
	expect(at(1).sub(at(0)).cross(at(2).sub(at(0))).y).toBeGreaterThan(0);
	expect(at(2).y).toBeGreaterThan(at(0).y);
	draw(0, 100, 1, 3, 1.3);
	expect(mesh.geometry.drawRange.count).toBe(12);
	draw(0, 0, 0, 3, 0);
	expect(mesh.geometry.drawRange.count).toBe(0);
});
