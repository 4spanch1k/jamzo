import { lapLength } from "../../../games/almaty-rush/src/race";
import { circuit } from "./rush-circuit";

const samples = 512;
const line = circuit.getSpacedPoints(samples);
const x = line.map((p) => p.x),
	z = line.map((p) => p.z);
const xmin = Math.min(...x),
	xmax = Math.max(...x),
	zmin = Math.min(...z),
	zmax = Math.max(...z);
const scale = Math.min(180 / (xmax - xmin), 100 / (zmax - zmin));
export const mapProjection = {
	x: 108 - ((xmin + xmax) * scale) / 2,
	y: 66 - ((zmin + zmax) * scale) / 2,
	scale,
};
const trace = line.map((p) => ({
	x: mapProjection.x + p.x * scale,
	y: mapProjection.y + p.z * scale,
}));
export const routePath =
	`${trace
		.slice(0, -1)
		.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
		.join("")}Z`;

export function mapPose(distance: number, lateral: number) {
	const fraction =
		((((distance % lapLength) + lapLength) % lapLength) / lapLength) * samples;
	const index = Math.floor(fraction),
		a = trace[index],
		b = trace[index + 1];
	const dx = b.x - a.x,
		dy = b.y - a.y,
		length = Math.hypot(dx, dy);
	const lane = lateral * 4.3 * scale;
	return {
		x: a.x + dx * (fraction - index) - (dy / length) * lane,
		y: a.y + dy * (fraction - index) + (dx / length) * lane,
		heading: (Math.atan2(dx, -dy) * 180) / Math.PI,
	};
}

// Keep close cars individually legible. Leader lines point back to the exact
// projected positions; this separation never feeds back into race state.
export function separateMarkers<T extends { x: number; y: number }>(
	anchors: T[],
): T[] {
	const marks = anchors.map((p) => ({ ...p }));
	for (let n = 0; n < 10; n++) {
		let crowded = false;
		for (let i = 0; i < marks.length; i++)
			for (let j = i + 1; j < marks.length; j++) {
				const a = marks[i],
					b = marks[j],
					dx = b.x - a.x,
					dy = b.y - a.y,
					gap = Math.hypot(dx, dy);
				if (gap >= 10.5) continue;
				crowded = true;
				const angle = gap > 0.001 ? Math.atan2(dy, dx) : (i + j) * 2.4;
				const push = (10.5 - gap) * 0.5;
				a.x -= Math.cos(angle) * push;
				b.x += Math.cos(angle) * push;
				a.y -= Math.sin(angle) * push;
				b.y += Math.sin(angle) * push;
			}
		if (!crowded) break;
	}
	return marks;
}
