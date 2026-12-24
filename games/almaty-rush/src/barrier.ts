// Same board dimensions for physics and rendering. The side cones are markers.
// A weighted, flexible obstacle stays on course for every crew and every lap.
import { contactHullMeters } from "./contact";
import { laneWidth } from "./vehicle-dynamics";

export const gateWidth = 2.35;
export const gateDepth = 0.52;
const chassisRadius = 2.6; // encloses the calibrated 12-point coachwork hull

// Sweep the actual hull against the board over a 60 Hz server step (road-local
// metres). Both slab axes and every chassis-edge normal must overlap at one
// common time. A rotation bound covers yaw between the two endpoints.
export function barrierSweep(
	gate: { distance: number; lane: number },
	from: number,
	to: number,
	fromX: number,
	toX: number,
	fromYaw: number,
	toYaw: number,
): number | null {
	const z = from - gate.distance;
	if (
		z > chassisRadius + gateDepth / 2 ||
		to - gate.distance < -chassisRadius - gateDepth / 2
	)
		return null;
	const x = (fromX - gate.lane) * laneWidth,
		dx = (toX - fromX) * laneWidth,
		dz = to - from;
	const y = (fromYaw + toYaw) * 0.5,
		c = Math.cos(y),
		s = Math.sin(y);
	const pad = Math.min(2, Math.abs(toYaw - fromYaw) * 0.5) * chassisRadius;
	let enter = 0,
		leave = 1;
	function overlap(nx: number, nz: number) {
		const rx = c * nx - s * nz,
			rz = s * nx + c * nz;
		let lo = Infinity,
			hi = -Infinity;
		for (const [px, pz] of contactHullMeters) {
			const v = rx * px + rz * pz;
			lo = Math.min(lo, v);
			hi = Math.max(hi, v);
		}
		const extent =
			(Math.abs(nx) * gateWidth) / 2 +
			(Math.abs(nz) * gateDepth) / 2 +
			pad * Math.hypot(nx, nz);
		const center = nx * x + nz * z,
			velocity = nx * dx + nz * dz;
		const a = -extent - center - hi,
			b = extent - center - lo;
		if (Math.abs(velocity) < 1e-12) return a <= 0 && b >= 0;
		enter = Math.max(enter, Math.min(a / velocity, b / velocity));
		leave = Math.min(leave, Math.max(a / velocity, b / velocity));
		return enter <= leave;
	}
	if (!overlap(1, 0) || !overlap(0, 1)) return null;
	for (let i = 0; i < contactHullMeters.length; i++) {
		const a = contactHullMeters[i],
			b = contactHullMeters[(i + 1) % contactHullMeters.length];
		const lx = b[1] - a[1],
			lz = a[0] - b[0];
		if (!overlap(c * lx + s * lz, -s * lx + c * lz)) return null;
	}
	return enter;
}
