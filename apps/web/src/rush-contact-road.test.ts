import { Vector3 } from "three";
import { expect, it } from "vitest";
import {
	roadFrame,
	sampleRoadFrame,
} from "../../../games/almaty-rush/src/contact-road";
import { routeLength } from "../../../games/almaty-rush/src/route";
import { sampleCircuit } from "./rush-circuit";
it("matches real render-space hull locations on inside/outside bends and across the seam", () => {
	const f = roadFrame(),
		pos = new Vector3(),
		direction = new Vector3(),
		errors: number[] = [];
	let worstHeading = 0;
	for (let s = 0; s < routeLength; s += 0.25) {
		for (const offset of [-6, 0, 6]) {
			sampleRoadFrame(s, offset, f);
			sampleCircuit(s, offset, pos, direction);
			errors.push(Math.hypot(pos.x - f.x, pos.z - f.z));
			worstHeading = Math.max(
				worstHeading,
				Math.abs(f.tx * direction.z - f.tz * direction.x),
			);
			expect(f.metric).toBeGreaterThan(0.35);
		}
	}
	errors.sort((a, b) => a - b);
	expect(errors).toHaveLength(12648);
	expect(errors[Math.floor(errors.length * 0.95)]).toBeLessThan(0.004);
	expect(errors.at(-1)).toBeLessThan(0.03);
	expect(worstHeading).toBeLessThan(0.005);
	const left = roadFrame(),
		right = roadFrame();
	sampleRoadFrame(-0.0001, 6, left);
	sampleRoadFrame(routeLength - 0.0001, 6, right);
	expect(Math.hypot(left.x - right.x, left.z - right.z)).toBeLessThan(0.00001);
});
