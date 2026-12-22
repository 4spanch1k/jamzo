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

it("ramps the patch opacity up and down with tyre slip", () => {
	const scene = new T.Scene();
	const trace = addSkidMarks(scene, (o, m, x) => o.position.set(x, 0, -m));
	for (const [distance, slipAngle] of [0, 0.1, 0.3, 0, 0].entries())
		trace(0, { distance, velocity: 30, x: 0, sideSpeed: 0, slipAngle }, distance);
	const { geometry } = scene.children[0] as T.Mesh<T.BufferGeometry>;
	expect(geometry.drawRange.count).toBe(36);
	const color = geometry.getAttribute("color");
	expect(color.getW(0)).toBe(0);
	expect(color.getW(2)).toBeGreaterThan(0);
	expect(color.getW(2)).toBeLessThan(1);
	expect(color.getW(8)).toBe(color.getW(2));
	expect(color.getW(10)).toBeCloseTo(1);
	expect(color.getW(18)).toBe(0);
});
