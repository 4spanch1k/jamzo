// Track-local, periodic 2-D road physics. SAT.js only supplies convex contact manifolds;
// the existing fixed-step tyre model and the room remain the sole simulation authority.
import SAT from "sat";
import { roadFrame, sampleRoadFrame, type RoadFrame } from "./contact-road";
import { routeLength } from "./route";
import { chassisWidthMeters, gyrationRadiusSq, laneWidth, type Motion } from "./vehicle-dynamics";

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
	touchSeconds?: number; // latest sustained touch; seconds/id always identify onset
	tangentSpeed?: number; // absolute relative slip at the contact patch, metres/sec
	normalImpulse?: number; // onset impulse, N s along recipient normal
	tangentImpulse?: number; // onset impulse, N s along (-normalZ, normalX)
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
export const halfChassisWidth = chassisWidthMeters / 2;
// Right side, rear bumper to front bumper (right/forward metres).
const flank = [
	[0.65, -2.337],
	[0.955, -2.123],
	[halfChassisWidth, -1.757],
	[halfChassisWidth, 1.477],
	[0.835, 2.173],
	[0.741, 2.261],
] as const;
export const contactHullMeters: readonly (readonly [number, number])[] = [
	...flank,
	...flank.map(([x, z]): [number, number] => [-x, z]).reverse(),
];
// Equivalent arcade chassis, not manufacturer measurements. A box approximation
// gives the clockwise yaw moment of inertia about the coachwork's centre.
export const contactMassKg = 1340;
export const contactInertiaKgM2 = contactMassKg * gyrationRadiusSq;
const dt = 1 / 60;
const radius2 = 2 * Math.hypot(-flank[0][1], halfChassisWidth);
const clamp = (v: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, v));
const along = (z: number) => z - Math.round(z / routeLength) * routeLength;

function hull() {
	return new SAT.Polygon(
		new SAT.Vector(),
		contactHullMeters.map(([x, z]) => new SAT.Vector(x, z)),
	);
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
	// Linear velocities live in the predicted, pre-projection road frame.
	basis?: RoadFrame;
	initialX: number;
	initialZ: number;
};
function touch(body: Body, key: number, now: number) {
	body.contactSeen ??= [];
	const seen = body.contactSeen;
	const fresh = now - (seen[key] ?? -Infinity) > 0.22;
	seen[key] = now;
	return fresh;
}
// Normal and tangent coordinates of the support feature. Intersect the two
// projected bumper/door spans rather than pretending the COM is the impact point.
// Section the two convex features at the overlap midplane. At finite time steps
// the first contact may already be several centimetres deep: using just the
// extremal vertex then gives a centred bumper an implausibly long yaw lever.
const contactSkin = 0.012;
const feature = () => ({ n: 0, lo: 0, hi: 0 });
const featureA = feature(),
	featureB = feature();
function support(
	points: SAT.Vector[],
	nx: number,
	nz: number,
	sign: number,
	out: ReturnType<typeof feature>,
	skin = contactSkin,
) {
	let far = -Infinity;
	for (const p of points) far = Math.max(far, sign * (p.x * nx + p.y * nz));
	const cut = far - skin;
	let lo = Infinity,
		hi = -Infinity;
	const prev = points[points.length - 1];
	let pn = sign * (prev.x * nx + prev.y * nz),
		pt = -prev.x * nz + prev.y * nx;
	for (const p of points) {
		const n = sign * (p.x * nx + p.y * nz),
			t = -p.x * nz + p.y * nx;
		if (n >= cut) {
			lo = Math.min(lo, t);
			hi = Math.max(hi, t);
		}
		if (n < cut !== pn < cut) {
			const edgeT = pt + ((t - pt) * (cut - pn)) / (n - pn);
			lo = Math.min(lo, edgeT);
			hi = Math.max(hi, edgeT);
		}
		pn = n;
		pt = t;
	}
	out.n = sign * far;
	out.lo = lo;
	out.hi = hi;
}
const massInv = 1 / contactMassKg,
	inertiaInv = 1 / contactInertiaKgM2;
const impact = { normal: 0, tangent: 0 };
function impulses(
	closing: number,
	slip: number,
	leverN: number,
	leverT: number,
	otherN: number,
	otherT: number,
	dynamicPair: boolean,
	friction: number,
	fresh: boolean,
) {
	const m = (dynamicPair ? 2 : 1) * massInv;
	const kn = m + (leverN * leverN + otherN * otherN) * inertiaInv;
	const kt = m + (leverT * leverT + otherT * otherT) * inertiaInv;
	const knt = (leverN * leverT + otherN * otherT) * inertiaInv;
	// Simultaneous 2x2 solve avoids friction re-introducing penetration or a
	// second bounce at an off-centre contact. Projection uses Coulomb's cone.
	const restitution = fresh && closing > 1.5 ? 0.025 : 0;
	if (closing <= 0) {
		impact.normal = 0;
		impact.tangent = 0;
		return;
	}
	const target = closing * (1 + restitution);
	let t = (slip - (knt * target) / kn) / (kt - (knt * knt) / kn);
	let n = (target - knt * t) / kn;
	if (n < 0 || Math.abs(t) > friction * n) {
		const ratio = friction * Math.sign(t);
		n = target / (kn + ratio * knt);
		t = ratio * n;
	}
	impact.normal = n;
	impact.tangent = t;
}
// A positional correction may move a body around a bend. Never reinterpret
// its metres/second in a different road metric/basis during velocity solving.
// Freezing only on the first real contact costs nothing on empty road.
function basis(s: Step) {
	if (!s.basis) {
		s.basis = roadFrame();
		sampleRoadFrame(s.initialZ, s.initialX, s.basis);
	}
	return s.basis;
}
function velocityAt(
	s: Step,
	frame: RoadFrame,
	nx: number,
	nz: number,
	lever: number,
) {
	const f = basis(s),
		c = frame.tx * f.tx + frame.tz * f.tz,
		k = -frame.tx * f.tz + frame.tz * f.tx;
	return (
		s.vx * (c * nx + k * nz) +
		s.vz * f.metric * (c * nz - k * nx) +
		s.car.yawRate * lever
	);
}
function apply(
	s: Step,
	frame: RoadFrame,
	ix: number,
	iz: number,
	torque: number,
) {
	const f = basis(s),
		c = frame.tx * f.tx + frame.tz * f.tz,
		k = -frame.tx * f.tz + frame.tz * f.tx;
	s.vx += (c * ix + k * iz) * massInv;
	s.vz += ((c * iz - k * ix) * massInv) / f.metric;
	s.car.yawRate += torque * inertiaInv;
}
function tell(
	s: Step,
	now: number,
	fresh: boolean,
	key: string,
	otherSlot: number | null,
	kind: RushContact["kind"],
	nx: number,
	nz: number,
	x: number,
	z: number,
	closing: number,
	slip: number,
	nitro: boolean,
	angularChange: number,
) {
	if (fresh) {
		const strength =
			closing > 0.75 ? clamp(closing / (kind === "rail" ? 12 : 16), 0, 1) : 0;
		// When two neighbours touch on the same tick, retain the stronger onset.
		if (
			s.car.lastContact?.seconds === now &&
			s.car.lastContact.strength > strength
		)
			return;
		s.car.lastContact = {
			id: key,
			kind,
			otherSlot,
			seconds: now,
			touchSeconds: now,
			normalX: nx,
			normalZ: nz,
			x: x / laneWidth,
			distance: z,
			strength,
			nitro,
			tangentSpeed: Math.abs(slip),
			normalImpulse: impact.normal,
			tangentImpulse: impact.tangent,
		};
		if (
			strength > 0 &&
			(Math.abs(nx * impact.normal) * massInv > 0.35 ||
				Math.abs(angularChange) > 0.1)
		) {
			s.car.contactGripUntil = Math.max(
				s.car.contactGripUntil ?? 0,
				now + 0.3 + 0.25 * strength,
			);
		}
	} else {
		const c = s.car.lastContact;
		if (
			c &&
			c.otherSlot === otherSlot &&
			(otherSlot !== null || c.normalX === nx)
		) {
			c.touchSeconds = now;
			c.tangentSpeed = Math.abs(slip);
			c.x = x / laneWidth;
			c.distance = z;
			c.normalX = nx;
			c.normalZ = nz;
		}
	}
}
function pair(a: Step, b: Step, now: number) {
	if (!manifold(a.x, a.z, a.car.bodyYaw, b.x, b.z, b.car.bodyYaw)) return false;
	const nx = response.overlapN.x,
		nz = response.overlapN.y;
	const sep = Math.min(0.5, (response.overlap + 0.00001) * 0.5);
	const dx = shapeB.pos.x,
		dz = shapeB.pos.y;
	const skin = Math.max(contactSkin, response.overlap * 0.5);
	support(shapeA.calcPoints, nx, nz, 1, featureA, skin);
	support(shapeB.calcPoints, nx, nz, -1, featureB, skin);
	const shiftT = -dx * nz + dz * nx;
	const pn = (featureA.n + featureB.n + dx * nx + dz * nz) * 0.5;
	const pt =
		(Math.max(featureA.lo, featureB.lo + shiftT) +
			Math.min(featureA.hi, featureB.hi + shiftT)) *
		0.5;
	const ax = pn * nx - pt * nz,
		az = pn * nz + pt * nx;
	const bx = (ax - dx) * cosRel - (az - dz) * sinRel,
		bz = (ax - dx) * sinRel + (az - dz) * cosRel;
	const nbx = nx * cosRel - nz * sinRel,
		nbz = nx * sinRel + nz * cosRel;
	const an = az * nx - ax * nz,
		bn = bz * nbx - bx * nbz,
		at = -az * nz - ax * nx,
		bt = -bz * nbz - bx * nbx;
	const vn = velocityAt(a, ra, nx, nz, an) - velocityAt(b, rb, nbx, nbz, bn);
	const vt = velocityAt(a, ra, -nz, nx, at) - velocityAt(b, rb, -nbz, nbx, bt);
	const freshA = touch(a.car, b.slot, now),
		freshB = touch(b.car, a.slot, now);
	impulses(vn, vt, an, at, bn, bt, true, 0.3, freshA && freshB);
	const j = impact.normal,
		t = impact.tangent;
	const aw = -(j * an + t * at),
		bw = j * bn + t * bt;
	apply(a, ra, -j * nx + t * nz, -j * nz - t * nx, aw);
	apply(b, rb, j * nbx - t * nbz, j * nbz + t * nbx, bw);
	const nitro = (a.car.turbo ?? 0) > 0 || (b.car.turbo ?? 0) > 0;
	const key = `${Math.round(now * 60)}:${Math.min(a.slot, b.slot)}-${Math.max(a.slot, b.slot)}`;
	const kind = Math.abs(nz) > 0.72 ? "rear" : "side";
	tell(
		a,
		now,
		freshA,
		key,
		b.slot,
		kind,
		-nx,
		-nz,
		a.x + ax,
		a.z + az / ra.metric,
		vn,
		vt,
		nitro,
		aw * inertiaInv,
	);
	tell(
		b,
		now,
		freshB,
		key,
		a.slot,
		kind,
		nbx,
		nbz,
		b.x + bx,
		b.z + bz / rb.metric,
		vn,
		vt,
		nitro,
		bw * inertiaInv,
	);
	// Split positional correction never enters a body's velocity.
	a.x -= nx * sep;
	b.x += nbx * sep;
	// Race progress cannot reverse. Apply that bound inside the iteration so
	// the opposing body takes the unresolved correction on the next pass.
	// Clamping only the returned movement left stationary bumpers interlocked.
	a.z = Math.max(a.car.distance, a.z - (nz * sep) / ra.metric);
	b.z = Math.max(b.car.distance, b.z + (nbz * sep) / rb.metric);
	return true;
}
function rail(a: Step, now: number) {
	if (Math.abs(a.x) < contactRail - radius2 * 0.5) return false;
	const side = Math.sign(a.x);
	if (shapeA.angle !== -a.car.bodyYaw) shapeA.setAngle(-a.car.bodyYaw);
	support(shapeA.calcPoints, side, 0, 1, featureA);
	const limit = contactRail - featureA.n;
	if (Math.abs(a.x) <= limit) return false;
	a.x = side * limit;
	sampleRoadFrame(a.z, a.x, ra);
	const ax = side * featureA.n,
		az = side * (featureA.lo + featureA.hi) * 0.5;
	const an = az * side,
		at = -ax * side;
	const vn = velocityAt(a, ra, side, 0, an),
		vt = velocityAt(a, ra, 0, side, at);
	const fresh = touch(a.car, side < 0 ? 4 : 5, now);
	impulses(vn, vt, an, at, 0, 0, false, 0.22, fresh);
	const j = impact.normal,
		t = impact.tangent,
		torque = -j * an - t * at;
	apply(a, ra, -j * side, -t * side, torque);
	tell(
		a,
		now,
		fresh,
		`${Math.round(now * 60)}:${a.slot}-rail${side}`,
		null,
		"rail",
		-side,
		0,
		side * contactRail,
		a.z + az / ra.metric,
		vn,
		vt,
		(a.car.turbo ?? 0) > 0,
		torque * inertiaInv,
	);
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
		initialX: car.x * laneWidth,
		initialZ: car.distance + speeds[i] * dt,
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
		return {
			movement: Math.max(0, s.z - car.distance),
			speed: Math.max(0, s.vz),
		};
	});
}
