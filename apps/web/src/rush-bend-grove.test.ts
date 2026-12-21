import { lapLength } from "../../../games/almaty-rush/src/race";
import { readFileSync } from "node:fs";
import * as T from "three";
import { expect, it } from "vitest";
import { circuit } from "./rush-circuit";
import { bendPlanting, groveSites } from "./rush-bend-grove";
import { walkPose, walkRoutes } from "./rush-city-walkers";
function place(o: T.Object3D, m: number, x: number, h = 0) {
	const p = circuit.getPointAt(m / lapLength),
		t = circuit.getTangentAt(m / lapLength);
	const yaw = Math.atan2(-t.x, -t.z);
	o.position.set(p.x + x * Math.cos(yaw), p.y + h, p.z - x * Math.sin(yaw));
}
it("roots the bend grove in the lower city, outside all racing lanes, and clears the 7–8 s sector", () => {
	const all = groveSites(place),
		bend = all.slice(-bendPlanting.length),
		track = circuit.getSpacedPoints(1200);
	expect(all).toHaveLength(23);
	expect(
		bend.filter(
			(_, i) => bendPlanting[i][0] >= 201 && bendPlanting[i][0] <= 228,
		).length,
	).toBeGreaterThanOrEqual(5);
	for (const t of bend) {
		expect(t.root.y).toBeCloseTo(-12.075, 5);
		const radii = track.map((p) => Math.hypot(p.x - t.root.x, p.z - t.root.z));
		expect(Math.min(...radii) - t.width * 1.1).toBeGreaterThan(7.2);
		expect(t.crown.y + t.height).toBeGreaterThan(3.5);
	}
	expect(
		Math.max(...bend.map((t) => t.width / t.height)) -
			Math.min(...bend.map((t) => t.width / t.height)),
	).toBeGreaterThan(0.3);
});
it("ships just one compact photographic cluster tile from the original elm", () => {
	const p = readFileSync(
		new URL("../public/rush-art/elm-canopy.webp", import.meta.url),
	);
	expect(p.toString("ascii", 8, 12)).toBe("WEBP");
	expect(p.length).toBeLessThan(130000);
});
it("varies individual cadence without moonwalking or a discontinuity at a turn", () => {
	for (const route of walkRoutes) {
		const velocity: number[] = [];
		for (let t = 0; t < 84; t += 0.13) {
			const p = walkPose(route, t),
				q = walkPose(route, t + 0.01);
			velocity.push(
				(T.MathUtils.euclideanModulo(q.gait - p.gait, 1) * 1.18) / 0.01,
			);
			expect(Math.abs(p.lean)).toBeLessThan(0.029);
		}
		expect(Math.min(...velocity)).toBeGreaterThan(0.65);
		expect(Math.max(...velocity) - Math.min(...velocity)).toBeGreaterThan(0.2);
	}
});
