import { samples } from "./contact-road-bake";
import { routeLength } from "./route";
const size = samples.length / 4,
	step = routeLength / size;
export const roadFrame = () => ({ x: 0, z: 0, tx: 0, tz: 0, metric: 1 });
export type RoadFrame = ReturnType<typeof roadFrame>;
// Cubic Hermite reconstruction over a ~2m survey. Includes compression of the
// inside lane on bends, absent from a straight, track-relative collision strip.
export function sampleRoadFrame(s: number, offset: number, out: RoadFrame) {
	const f = s / step,
		base = Math.floor(f),
		t = f - base;
	const i = (((base % size) + size) % size) * 4,
		j = (i + 4) % samples.length;
	const t2 = t * t,
		t3 = t2 * t,
		h = 3 * t2 - 2 * t3,
		a = t - 2 * t2 + t3,
		b = t3 - t2;
	const dx = (samples[j] - samples[i]) * 0.001,
		dz = (samples[j + 1] - samples[i + 1]) * 0.001;
	const ax = samples[i + 2] * 0.0001,
		az = samples[i + 3] * 0.0001,
		bx = samples[j + 2] * 0.0001,
		bz = samples[j + 3] * 0.0001;
	const x = samples[i] * 0.001 + dx * h + step * (a * ax + b * bx);
	const z = samples[i + 1] * 0.001 + dz * h + step * (a * az + b * bz);
	const tx =
		(dx * (6 * t - 6 * t2)) / step +
		(1 - 4 * t + 3 * t2) * ax +
		(3 * t2 - 2 * t) * bx;
	const tz =
		(dz * (6 * t - 6 * t2)) / step +
		(1 - 4 * t + 3 * t2) * az +
		(3 * t2 - 2 * t) * bz;
	const speed = Math.hypot(tx, tz);
	const ddx =
		(dx * (6 - 12 * t)) / (step * step) +
		((-4 + 6 * t) * ax + (6 * t - 2) * bx) / step;
	const ddz =
		(dz * (6 - 12 * t)) / (step * step) +
		((-4 + 6 * t) * az + (6 * t - 2) * bz) / step;
	const angular = (tx * ddz - tz * ddx) / (speed * speed);
	out.tx = tx / speed;
	out.tz = tz / speed;
	out.x = x - offset * out.tz;
	out.z = z + offset * out.tx;
	out.metric = Math.max(0.35, speed - offset * angular);
}
