import { bodyNudge, type SurfaceContact } from "./rush-contact-feel";
import { MathUtils } from "three";

type AxleInput = {
	distance: number;
	x: number;
	velocity: number;
	sideSpeed: number;
	bodyYaw?: number;
	steerAngle?: number;
	longAccel?: number;
};
const clamp = MathUtils.clamp;
// Coupe faces local -Z. The authority expresses positive yaw/steering to the right.
export const chassisSteering = (driver: AxleInput) => -(driver.bodyYaw ?? 0);

// Wheel hubs measured from the production GLB; metres in the chassis frame.
export const coupeAxles = {
	front: 1.4,
	rear: 1442 / 1000,
	halfTrack: 0.805,
	radius: 0.3108,
};
const wheelbase = coupeAxles.front + coupeAxles.rear;
type Patch = { x: number; y: number; z: number; w: number };
const levelDeck: Patch = { x: 0, y: 0, z: 0, w: 0 };
export function createSuspension() {
	const springs = new Float64Array(4),
		rates = new Float64Array(4);
	const pose = {
		heave: 0,
		pitch: 0,
		roll: 0,
		steer: 0,
		spin: 0,
		fl: 0,
		fr: 0,
		rl: 0,
		rr: 0,
	};
	let lastTime = -1,
		speed = 0,
		x = 0,
		vx = 0,
		yaw = 0,
		previousDistance = 0;
	return (
		driver: AxleInput,
		t: number,
		roadYaw: number,
		impact = 0,
		ground: Patch = levelDeck,
		boosting = false,
		contact?: SurfaceContact,
	) => {
		const { distance: s, velocity } = driver,
			lateral = driver.x * 4.3;
		const dt = t - lastTime;
		pose.fl = ground.x;
		pose.fr = ground.y;
		pose.rl = ground.z;
		pose.rr = ground.w;
		pose.spin = (-s / coupeAxles.radius) % (Math.PI * 2);
		const cut =
			lastTime < 0 ||
			dt < 0 ||
			dt > 0.85 ||
			Math.abs(s - previousDistance) >
				Math.max(12, dt * Math.max(speed, velocity) * 1.6 + 1);
		let trackSteer = 0,
			pitch = 0,
			roll = 0;
		if (cut) {
			vx = driver.sideSpeed * 4.3;
			pose.steer = 0;
		} else if (dt > 0) {
			const filter = -Math.expm1(-dt * 12);
			const lateralSpeed =
				driver.steerAngle !== undefined
					? driver.sideSpeed * 4.3
					: vx + (clamp((lateral - x) / dt, -15, 15) - vx) * filter;
			const trackTurn =
				Math.atan2(Math.sin(roadYaw - yaw), Math.cos(roadYaw - yaw)) / dt;
			// Front tyres also point into the road itself on a steady bend.
			trackSteer = Math.atan((wheelbase * trackTurn) / Math.max(1, velocity));
			const lateralAccel = (lateralSpeed - vx) / dt - velocity * trackTurn;
			const accel = driver.longAccel ?? (velocity - speed) / dt;
			roll = clamp(lateralAccel * 0.005, -0.081, 0.081);
			pitch = clamp(accel * 0.0037 + (boosting ? 0.012 : 0), -0.051, 0.051);
			pose.steer +=
				(clamp(-Math.atan2(lateralSpeed, Math.max(8, velocity)), -0.36, 0.36) -
					pose.steer) *
				filter;
			vx = lateralSpeed;
		}
		if (driver.steerAngle !== undefined && (cut || dt > 0))
			pose.steer = clamp(trackSteer - driver.steerAngle, -0.46, 0.46);
		if (cut || dt > 0) {
			// Four independent dampers; the tyres follow the mesh, the sprung
			// chassis lags. Closed-form underdamped step (omega=13, zeta=.76).
			const h = cut ? 0 : dt,
				decay = Math.exp(-9.88 * h);
			const co = Math.cos(8.449 * h) * decay,
				si = (Math.sin(8.449 * h) * decay) / 8.449;
			for (let i = 0; i < 4; i++) {
				const patch =
					i === 0 ? pose.fl : i === 1 ? pose.fr : i === 2 ? pose.rl : pose.rr;
				const target =
					patch +
					(i % 2 ? coupeAxles.halfTrack : -coupeAxles.halfTrack) * roll +
					(i < 2 ? coupeAxles.front : -coupeAxles.rear) * pitch;
				const error = springs[i] - target,
					v = rates[i];
				springs[i] = cut
					? target
					: target + error * co + (v + 9.88 * error) * si;
				rates[i] = cut ? 0 : v * co - (9.88 * v + 169 * error) * si;
			}
		}
		// A short body-only jounce on the authority's collision clock. No wheel
		// loses its contact point, even when braking and cornering together.
		const age = clamp((0.82 - impact) / 0.34, 0, 1);
		const front = (springs[0] + springs[1]) / 2,
			rear = (springs[2] + springs[3]) / 2;
		pose.heave =
			(front * coupeAxles.rear + rear * coupeAxles.front) / wheelbase +
			Math.max(0.115 * Math.sin(Math.PI * age) * (1 - age), .102 * bodyNudge(contact, t));
		pose.pitch = Math.atan((front - rear) / wheelbase);
		pose.roll = Math.atan(
			(springs[1] + springs[3] - springs[0] - springs[2]) /
				(4 * coupeAxles.halfTrack),
		);
		x = lateral;
		speed = velocity;
		yaw = roadYaw;
		previousDistance = s;
		lastTime = t;
		return pose;
	};
}
