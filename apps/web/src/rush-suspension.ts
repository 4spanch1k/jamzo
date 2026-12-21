import { MathUtils } from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

type AxleInput = {
	distance: number;
	x: number;
	velocity: number;
	sideSpeed: number;
};
const clamp = MathUtils.clamp;
const neutral = () => ({ p: 0, v: 0 });

// Damped sprung mass in metres/radians. Small substeps keep the rebound stable
// both on a 120 Hz host and when the host skips network presentation frames.
function spring(
	axis: ReturnType<typeof neutral>,
	target: number,
	dt: number,
	frequency: number,
) {
	const n = Math.ceil(dt * 120);
	const step = dt / n;
	for (let i = 0; i < n; i++) {
		axis.v +=
			((target - axis.p) * frequency * frequency - 1.42 * frequency * axis.v) *
			step;
		axis.p += axis.v * step;
	}
}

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

export function createSuspension() {
	const heave = neutral(),
		pitch = neutral(),
		roll = neutral();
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
	return (driver: AxleInput, t: number, facing: number, impact = 0) => {
		const { distance: s, x: lane, velocity } = driver,
			lateral = lane * 4.3;
		const dt = t - lastTime;
		pose.fl = roadContact(s + 1.4, lateral - 0.805);
		pose.fr = roadContact(s + 1.4, lateral + 0.805);
		pose.rl = roadContact(s - 1.44, lateral - 0.805);
		pose.rr = roadContact(s - 1.44, lateral + 0.805);
		pose.spin = (-s / 0.311) % (Math.PI * 2);
		const front = (pose.fl + pose.fr) / 2,
			rear = (pose.rl + pose.rr) / 2;
		const height = (front + rear) / 2;
		const groundRoll = (pose.fr + pose.rr - pose.fl - pose.rl) / 3.22;
		const groundPitch = (front - rear) / 2.84;
		if (
			lastTime < 0 ||
			dt < 0 ||
			dt > 0.85 ||
			Math.abs(s - previousDistance) >
				Math.max(12, dt * Math.max(speed, velocity) * 1.6 + 1)
		) {
			heave.p = height;
			pitch.p = groundPitch;
			roll.p = groundRoll;
			heave.v = pitch.v = roll.v = vx = pose.steer = 0;
		} else if (dt > 0.0001) {
			const inertial = 1 - Math.exp(-dt * 9);
			const lateralSpeed =
				vx + (clamp((lateral - x) / dt, -15, 15) - vx) * inertial;
			const yawRate =
				Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw)) / dt;
			const sideLoad = (lateralSpeed - vx) / dt - velocity * yawRate;
			const accel = clamp((velocity - speed) / dt, -28, 28);
			spring(heave, height, dt, 11);
			spring(
				roll,
				groundRoll + clamp(sideLoad * 0.0055, -0.095, 0.095),
				dt,
				11,
			);
			spring(
				pitch,
				groundPitch + clamp(accel * 0.0037, -0.074, 0.074),
				dt,
				9.5,
			);
			pose.steer +=
				(clamp(-Math.atan2(lateralSpeed, Math.max(8, velocity)), -0.32, 0.32) -
					pose.steer) *
				inertial;
			vx = lateralSpeed;
		}
		// Short sprung-body kick. Wheel contact and authoritative motion are unchanged.
		const contactAge = clamp((0.82 - impact) / 0.34, 0, 1);
		const bump = Math.sin(Math.PI * contactAge) * (1 - contactAge);
		pose.heave = heave.p + 0.14 * bump;
		pose.roll = roll.p;
		pose.pitch = pitch.p;
		x = lateral;
		speed = velocity;
		yaw = facing;
		previousDistance = s;
		lastTime = t;
		return pose;
	};
}
