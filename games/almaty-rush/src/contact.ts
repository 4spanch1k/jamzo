// Track-local, periodic 2-D road physics. SAT.js only supplies convex contact manifolds;
// the existing fixed-step tyre model and the room remain the sole simulation authority.
import SAT from "sat";
import { roadFrame, sampleRoadFrame } from "./contact-road";
import { routeLength } from "./route";
import { laneWidth, type Motion } from "./vehicle-dynamics";

export interface RushContact {
	id: string;
	seconds: number;
	kind: "side" | "rear" | "rail";
	otherSlot: number | null;
	x: number; // lane widths at point of contact
	distance: number; // cumulative metres, unwrapped relative to this participant
	normalX: number; // recipient's impulse direction: right / forward
	normalZ: number;
	strength: number; // 0..1, proportional to closing speed
	nitro: boolean;
}
export interface ContactState {
	lastContact?: RushContact;
	contactSlot?: number;
	contactGripUntil?: number; // sim-clock expiry, never refreshed by a persistent contact
	contactSlide?: number; // external velocity, metres/sec, separate from rack-controlled slip
	contactSeen?: number[]; // most recent physical touch time for each opposing slot, then L/R rails
}
type Body = ContactState &
	Motion & { x: number; distance: number; turbo?: number };
type Pose = Pick<Body, "x" | "distance" | "bodyYaw">;
export const contactRail = 7.32; // inside face of the track ribbon in rush-scene
// Shared by all teams, fitted to the union of the four near-LOD coachwork outlines.
export const halfChassisWidth = 1.088;
// Right side, rear bumper to front bumper (right/forward metres).
const flank = [
	[0.65, -2.337],
	[0.955, -2.123],
	[halfChassisWidth, -1.757],
	[halfChassisWidth, 1.477],
	[0.835, 2.173],
	[0.741, 2.261],
] as const;
const dt = 1 / 60;
const radius2 = 2 * Math.hypot(-flank[0][1], halfChassisWidth);
const clamp = (v: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, v));
const along = (z: number) => z - Math.round(z / routeLength) * routeLength;

function hull() {
	return new SAT.Polygon(new SAT.Vector(), [
		...flank.map(([x, z]) => new SAT.Vector(x, z)),
		...flank.map(([x, z]) => new SAT.Vector(-x, z)).reverse(),
	]);
}
// Synchronous, sequential scratch buffers. No mutable state is retained across ticks or rooms.
const shapeA = hull(),
	shapeB = hull(),
	response = new SAT.Response();
const ra = roadFrame(),
	rb = roadFrame();
let sinRel = 0,
	cosRel = 1;
function manifold(
	ax: number,
	az: number,
	ay: number,
	bx: number,
	bz: number,
	by: number,
) {
	// Conservative station gate before sampling the actual world-space road.
	if (Math.abs(along(bz - az)) > 15 || Math.abs(bx - ax) > radius2 + 0.5)
		return false;
	sampleRoadFrame(az, ax, ra);
	sampleRoadFrame(bz, bx, rb);
	const wx = rb.x - ra.x,
		wz = rb.z - ra.z;
	const dx = -ra.tz * wx + ra.tx * wz,
		dz = ra.tx * wx + ra.tz * wz;
	if (Math.abs(dx) > radius2 || Math.abs(dz) > radius2) return false;
	sinRel = -rb.tx * ra.tz + rb.tz * ra.tx;
	cosRel = rb.tx * ra.tx + rb.tz * ra.tz;
	const bearingB = by + Math.atan2(sinRel, cosRel);
	shapeA.pos.x = 0;
	shapeA.pos.y = 0;
	shapeB.pos.x = dx;
	shapeB.pos.y = dz;
	if (shapeA.angle !== -ay) shapeA.setAngle(-ay);
	if (shapeB.angle !== -bearingB) shapeB.setAngle(-bearingB);
	response.clear();
	return (
		SAT.testPolygonPolygon(shapeA, shapeB, response) && response.overlap > 0
	);
}

export function chassisPenetration(a: Pose, b: Pose) {
	return manifold(
		a.x * laneWidth,
		a.distance,
		a.bodyYaw,
		b.x * laneWidth,
		b.distance,
		b.bodyYaw,
	)
		? response.overlap
		: 0;
}

type Step = {
	car: Body;
	slot: number;
	x: number;
	z: number;
	vx: number;
	vz: number;
};
function touch(body: Body, key: number, now: number) {
	body.contactSeen ??= [];
	const seen = body.contactSeen;
	const fresh = now - (seen[key] ?? -Infinity) > 0.22;
	seen[key] = now;
	return fresh;
}
function shove(body: Step, dx: number, dz: number) {
	body.vx += dx;
	// A racing car never backs down the course or acquires negative drive speed
	// from a high-angle pileup. Do not accelerate a stopped / launching car to the floor.
	body.vz = Math.max(0, Math.min(4, body.vz), body.vz + dz);
	body.car.contactSlide = (body.car.contactSlide ?? 0) + dx;
	// Bound instantaneous physical speed, not the rack: taps still queue normally.
	body.car.contactSlide = clamp(body.car.contactSlide, -11, 11);
}
function pair(a: Step, b: Step, now: number) {
	if (!manifold(a.x, a.z, a.car.bodyYaw, b.x, b.z, b.car.bodyYaw)) return false;
	const nx = response.overlapN.x,
		nz = response.overlapN.y,
		depth = response.overlap;
	// Large errors are only possible in synthetic invalid spawn states. Resolve incrementally.
	const sep = Math.min(0.5, (depth + 0.00001) * 0.5);
	const dz = along(b.z - a.z);
	const midX = (a.x + b.x) * 0.5;
	const freshA = touch(a.car, b.slot, now),
		freshB = touch(b.car, a.slot, now);
	const nbx = nx * cosRel - nz * sinRel,
		nbz = nx * sinRel + nz * cosRel;
	const closing =
		a.vx * nx + a.vz * ra.metric * nz - b.vx * nbx - b.vz * rb.metric * nbz;
	const nitro = (a.car.turbo ?? 0) > 0 || (b.car.turbo ?? 0) > 0;
	if (closing > 0) {
		const bounce = closing > 1.1 ? (nitro ? 0.52 : 0.19) : 0;
		const j = Math.min(16, (1 + bounce) * closing * 0.5);
		shove(a, -nx * j, (-nz * j) / ra.metric);
		shove(b, nbx * j, (nbz * j) / rb.metric);
		if ((freshA || freshB) && closing > 0.75) {
			const rear = Math.abs(nz) > 0.72;
			const event = {
				id: `${Math.round(now * 60)}:${Math.min(a.slot, b.slot)}-${Math.max(a.slot, b.slot)}`,
				seconds: now,
				kind: rear ? ("rear" as const) : ("side" as const),
				strength: clamp(closing / 16, 0.08, 1),
				nitro,
				x: midX / laneWidth,
			};
			// Midplane height is shared, absolute station remains correct on either side of start/finish.
			a.car.lastContact = {
				...event,
				normalX: -nx,
				normalZ: -nz,
				otherSlot: b.slot,
				distance: a.z + dz * 0.5,
			};
			b.car.lastContact = {
				...event,
				normalX: nbx,
				normalZ: nbz,
				otherSlot: a.slot,
				distance: b.z - dz * 0.5,
			};
			if (!rear) {
				// Short tyre-breakaway window, scaled by the actual impact. Steering is
				// reduced but never locked. Bodies retain mass even with no recent input.
				const gripUntil =
					now + 0.14 + 0.3 * event.strength + (nitro ? 0.12 : 0);
				a.car.contactGripUntil = gripUntil;
				b.car.contactGripUntil = gripUntil;
			}
			const twist = clamp(nx * dz * 0.08, -0.55, 0.55) * event.strength;
			a.car.yawRate += twist;
			b.car.yawRate -= twist;
		}
	}
	a.x -= nx * sep;
	b.x += nbx * sep;
	a.z -= (nz * sep) / ra.metric;
	b.z += (nbz * sep) / rb.metric;
	return true;
}
function rail(a: Step, now: number) {
	const side = Math.sign(a.x);
	if (Math.abs(a.x) < contactRail - radius2 / 2) return false;
	const c = Math.abs(Math.cos(a.car.bodyYaw));
	const s = side * Math.sin(a.car.bodyYaw);
	let support = 0;
	for (const [x, z] of flank) support = Math.max(support, c * x + s * z);
	const limit = contactRail - support;
	if (Math.abs(a.x) <= limit) return false;
	a.x = side * limit;
	const closing = a.vx * side;
	const fresh = touch(a.car, side < 0 ? 4 : 5, now);
	if (closing > 0) {
		const j = closing * 1.3;
		shove(a, -side * j, 0);
		if (fresh && closing > 0.75) {
			a.vz *= 1 - Math.min(0.1, closing * 0.012);
			a.car.lastContact = {
				id: `${Math.round(now * 60)}:${a.slot}-rail${side}`,
				kind: "rail",
				seconds: now,
				otherSlot: null,
				x: (side * contactRail) / laneWidth,
				distance: a.z,
				normalX: -side,
				normalZ: 0,
				strength: clamp(closing / 12, 0.08, 1),
				nitro: (a.car.turbo ?? 0) > 0,
			};
		}
	}
	return true;
}

/** Swept maximum approach at 43m/s/60Hz is smaller than the narrowest hull
 * dimension; both positions are predicted on the same tick before resolution.
 * No headway clamp, remote/AI avoidance or cosmetic vehicle teleporting. */
export function contactStep(
	cars: Body[],
	speeds: number[],
	now: number,
	slots: number[],
) {
	const states: Step[] = cars.map((car, i) => ({
		car,
		slot: car.contactSlot ?? slots[i],
		x: car.x * laneWidth,
		z: car.distance + speeds[i] * dt,
		vx: car.sideSpeed * laneWidth,
		vz: speeds[i],
	}));
	for (let pass = 0; pass < 12; pass++) {
		let moved = false;
		for (let i = 0; i < states.length; i++) {
			for (let j = i + 1; j < states.length; j++)
				if (pair(states[i], states[j], now)) moved = true;
		}
		for (const s of states) if (rail(s, now)) moved = true;
		if (!moved) break;
	}
	return states.map((s) => {
		const car = s.car;
		car.x = s.x / laneWidth;
		car.sideSpeed = s.vx / laneWidth;
		car.slipAngle = Math.atan2(s.vx, Math.max(4, s.vz)) - car.bodyYaw;
		return { movement: Math.max(0, s.z - car.distance), speed: s.vz };
	});
}
