import { MathUtils } from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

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

// Four tire contacts sample the same surveyed-scale, shallow deck irregularities.
// Position-based rather than time noise: stopped cars cannot continue bouncing.
export function roadContact(m: number, lateral: number) {
	const s = MathUtils.euclideanModulo(m + 18, lapLength) - 18;
	const edge =
		MathUtils.smoothstep(s, -18, -10) * (1 - MathUtils.smoothstep(s, 153, 160));
	const seam = (s - 18.5 - lateral * 0.09) % 35.5;
	const d = Math.min(Math.abs(seam), 35.5 - Math.abs(seam));
	return (
		edge *
		(0.006 * Math.sin(s * 0.69 + lateral * 0.52) +
			0.0035 * Math.sin(s * 1.61 - lateral * 0.82) +
			0.024 * Math.exp((-d * d) / 0.39))
	);
}

type Patch = { x: number; y: number; z: number; w: number };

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
		ground?: Patch,
		boosting = false,
	) => {
		const { distance: s, velocity } = driver,
			lateral = driver.x * 4.3;
		const dt = t - lastTime;
		pose.fl = ground?.x ?? roadContact(s + 1.4, lateral - 0.805);
		pose.fr = ground?.y ?? roadContact(s + 1.4, lateral + 0.805);
		pose.rl = ground?.z ?? roadContact(s - 1.442, lateral - 0.805);
		pose.rr = ground?.w ?? roadContact(s - 1.442, lateral + 0.805);
		pose.spin = (-s / 0.3108) % (Math.PI * 2);
		const cut =
			lastTime < 0 ||
			dt < 0 ||
			dt > 0.85 ||
			Math.abs(s - previousDistance) >
				Math.max(12, dt * Math.max(speed, velocity) * 1.6 + 1);
		let pitch = 0,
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
		if (driver.steerAngle !== undefined) pose.steer = -driver.steerAngle;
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
					(i % 2 ? 0.805 : -0.805) * roll +
					(i < 2 ? 1.4 : -1.442) * pitch;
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
			(front * 1.442 + rear * 1.4) / 2.842 +
			0.115 * Math.sin(Math.PI * age) * (1 - age);
		pose.pitch = Math.atan((front - rear) / 2.842);
		pose.roll = Math.atan(
			(springs[1] + springs[3] - springs[0] - springs[2]) / 3.22,
		);
		x = lateral;
		speed = velocity;
		yaw = roadYaw;
		previousDistance = s;
		lastTime = t;
		return pose;
	};
}
