import { describe, expect, it } from "vitest";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { circuit } from "./rush-circuit";
import {
	mapPose,
	mapProjection,
	routePath,
	separateMarkers,
} from "./rush-minimap-geometry";

describe("Almaty minimap shares the renderer's distance and heading", () => {
	it("projects the real 3D spline in X/Z, with uniform scale and correct heading", () => {
		for (let i = 0; i < 100; i++) {
			const u = i / 100,
				p = circuit.getPointAt(u),
				t = circuit.getTangentAt(u);
			const pose = mapPose(u * lapLength, 0);
			expect(pose.x).toBeCloseTo(
				mapProjection.x + p.x * mapProjection.scale,
				1,
			);
			expect(pose.y).toBeCloseTo(
				mapProjection.y + p.z * mapProjection.scale,
				1,
			);
			const radians = (pose.heading * Math.PI) / 180;
			expect(Math.sin(radians)).toBeCloseTo(t.x / Math.hypot(t.x, t.z), 1);
			expect(-Math.cos(radians)).toBeCloseTo(t.z / Math.hypot(t.x, t.z), 1);
		}
		expect(routePath.endsWith("Z")).toBe(true);
	});
	it("has no teleport at the seam, including the back row behind the start", () => {
		const left = mapPose(-3, -1);
		expect(mapPose(lapLength - 3, -1)).toEqual(left);
		expect(mapPose(0, 0)).toEqual(mapPose(3 * lapLength, 0));
		const a = mapPose(lapLength - 0.1, 1),
			b = mapPose(lapLength + 0.1, 1);
		expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(1);
	});
	it("maps each lane to the correct side of the centre line", () => {
		for (let i = 0; i < 16; i++) {
			const d = (i * lapLength) / 16,
				a = mapPose(d, -1),
				b = mapPose(d, 1);
			const angle = (a.heading * Math.PI) / 180;
			expect(
				(b.x - a.x) * Math.cos(angle) + (b.y - a.y) * Math.sin(angle),
			).toBeCloseTo(8.6 * mapProjection.scale, 3);
		}
	});
	it("keeps four stationary overlapping cars identifiable without moving their ground anchors", () => {
		const point = mapPose(0, 0);
		const markers = separateMarkers([point, point, point, point]);
		for (let i = 0; i < 4; i++)
			for (let j = i + 1; j < 4; j++) {
				expect(
					Math.hypot(markers[i].x - markers[j].x, markers[i].y - markers[j].y),
				).toBeGreaterThan(8);
			}
		expect(point).toEqual(mapPose(0, 0));
		const distant = [mapPose(0, 0), mapPose(lapLength / 2, 1)];
		expect(separateMarkers(distant)).toEqual(distant);
	});
});
