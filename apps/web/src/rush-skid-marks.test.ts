import * as T from "three";
import { expect, it } from "vitest";
import { addSkidMarks } from "./rush-skid-marks";

it("paints two correctly wound world-space patches on a sharp change, not a straight, teleport or restart", () => {
	const scene = new T.Scene();
	const trace = addSkidMarks(scene, (o, m, side, h) => o.position.set(side, h + m * .05, -m));
	const draw = (slot: number, distance: number, x: number, slipAngle: number, seconds: number) =>
		trace(slot, { distance, x, velocity: 30, sideSpeed: 0, slipAngle }, seconds);
	const mesh = scene.children[0] as T.Mesh<T.BufferGeometry>;
	draw(0, 10, 0, 0, 1);
	draw(0, 11, 0, 0, 1.1);
	expect(mesh.geometry.drawRange.count).toBe(0);
	draw(0, 12, .13, 0.43, 1.2);
	expect(mesh.geometry.drawRange.count).toBe(12);
	const a = mesh.geometry.getAttribute("position");
	const at = (i: number) => new T.Vector3().fromBufferAttribute(a, i);
	expect(at(1).sub(at(0)).cross(at(2).sub(at(0))).y).toBeGreaterThan(0);
	expect(at(2).y).toBeGreaterThan(at(0).y);
	draw(0, 100, 1, 1, 1.3);
	expect(mesh.geometry.drawRange.count).toBe(12);
	draw(0, 0, 0, 1, 0);
	expect(mesh.geometry.drawRange.count).toBe(0);
});
