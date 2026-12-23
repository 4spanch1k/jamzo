import { bodyNudge, type SurfaceContact } from "./rush-contact-feel";
import {
	MathUtils,
	Matrix4,
	Object3D,
	type PerspectiveCamera,
	Vector3,
} from "three";
import type { Race } from "../../../games/almaty-rush/src/race";

type Place = (
	object: Object3D,
	distance: number,
	lateral: number,
	height: number,
) => void;

export function cameraFov(aspect: number) {
	return Math.max(
		45,
		MathUtils.radToDeg(
			2 * Math.atan(Math.tan(MathUtils.degToRad(36)) / aspect),
		),
	);
}

// Exact critically damped response to a target moving linearly between samples.
// Keeping both velocity and position avoids a frame-rate-dependent lerp cascade.
class CameraSpring {
	value = 0;
	target = 0;
	private velocity = 0;
	follow(target: number, dt: number, omega: number, cut: boolean) {
		if (cut) {
			this.velocity = 0;
			this.value = target;
		} else if (dt > 0) {
			const speed = (target - this.target) / dt;
			const lag = (2 * speed) / omega;
			const offset = this.value - this.target + lag;
			const relativeSpeed = this.velocity - speed;
			const slope = relativeSpeed + omega * offset;
			const decay = Math.exp(-omega * dt);
			this.value = target - lag + (offset + slope * dt) * decay;
			this.velocity = speed + (relativeSpeed - omega * slope * dt) * decay;
		}
		this.target = target;
		return this.value;
	}
}

// Smoothly limit angular lag on tight turns without a hard stop in pan speed.
function boundedAim(smoothed: number, target: number, maxLag: number) {
	return target + maxLag * Math.tanh((smoothed - target) / maxLag);
}

// All scratch vectors belong to one circuit instance; no allocation on moving frames.
export function createRaceCamera(place: Place) {
	const line = new Object3D(),
		next = new Object3D(),
		foot = new Object3D();
	const forward = new Vector3(),
		look = new Vector3(),
		corner = new Vector3();
	const localToCamera = new Matrix4();
	let lastTime = NaN,
		lastRaceSeconds = 0,
		lastDistance = 0;
	const railSpring = new CameraSpring(),
		laneSpring = new CameraSpring(),
		boomSpring = new CameraSpring(),
		yawSpring = new CameraSpring(),
		pitchSpring = new CameraSpring(),
		packSpring = new CameraSpring();
	let thrustArm = 0,
		framingOffset = 0,
		lens = 0,
		packArm = 0,
		bumperArm = 0;
	return (
		camera: PerspectiveCamera,
		race: Race,
		focus: number,
		present?: readonly boolean[],
		now = 0,
		boosting = focus === 0 && race.turbo > 0,
		reducedMotion = false,
		impact = focus === 0 ? race.impact : 0,
		contact?: SurfaceContact,
	) => {
		const subject = race.rivals[focus - 1] ?? race;
		const dt = (now - lastTime) / 1000;
		// Cut cleanly on a restart, a long tab suspension or a far-away spectator switch.
		// Normal lane changes and nearby hand-offs keep their camera momentum.
		const cut =
			!Number.isFinite(dt) ||
			dt < 0 ||
			dt > 1 ||
			race.seconds < lastRaceSeconds ||
			Math.abs(subject.distance - lastDistance) > 30;
		// A player's view stays with the chassis. On the venue screen pan gently
		// toward the pack, fading out distant cars rather than zooming across the map.
		let packOffset = 0,
			packLane = 0,
			weight = 1;
		if (present) {
			for (let i = 0; i <= race.rivals.length; i++) {
				const car = i === 0 ? race : race.rivals[i - 1];
				if (car === subject || !present[i]) continue;
				const gap = car.distance - subject.distance;
				const proximity = 1 - MathUtils.smoothstep(Math.abs(gap), 18, 52);
				packOffset += gap * proximity;
				packLane += (car.x - subject.x) * proximity;
				weight += proximity;
			}
		}
		const bias = MathUtils.clamp((packOffset / weight) * 0.45, -5, 5);
		const lateral = subject.x + (packLane / weight) * 0.65;
		const snap = cut || reducedMotion;
		// Bound rail lag when a host gets a delayed snapshot. Never move any car to frame it.
		const anchor = subject.distance + bias;
		const rail =
			MathUtils.clamp(
				railSpring.follow(subject.distance, dt, 30, snap),
				subject.distance - 0.75,
				subject.distance + 0.75,
			) + packSpring.follow(bias, dt, 10, snap);
		const lane = laneSpring.follow(lateral, dt, 15, snap);
		const speedFov = 3.2 * MathUtils.smoothstep(subject.velocity, 20, 41);
		const armGoal = boosting && !reducedMotion ? .48 : 0;
		thrustArm = snap ? armGoal : MathUtils.damp(thrustArm, armGoal, boosting ? 4.9 : 3.6, dt);
		const goal = reducedMotion ? 0 : speedFov + (boosting ? 6.5 : 0);
		lens = snap ? goal : MathUtils.damp(lens, goal, boosting ? 5 : 3.4, dt);
		lastTime = now;
		lastRaceSeconds = race.seconds;
		lastDistance = subject.distance;
		const fov = cameraFov(camera.aspect) + lens * Math.min(1, camera.aspect);
		if (Math.abs(fov - camera.fov) > 0.005) {
			camera.fov = fov;
			camera.updateProjectionMatrix();
		}
		let settling =
			!reducedMotion &&
			(Math.abs(goal - lens) > 0.015 || Math.abs(thrustArm - armGoal) > .012 ||
				Math.abs(rail - anchor) > 0.015 ||
				Math.abs(lane - lateral) > 0.003);
		let pullback = 0;
		for (let i = 0; i <= race.rivals.length; i++) {
			if (present && !present[i]) continue;
			const trailer = i === 0 ? race : race.rivals[i - 1];
			const gap = subject.distance - trailer.distance;
			// Frame the second row at launch, not a retired car half a lap behind.
			if (gap > 0 && gap < 32)
				pullback = Math.max(
					pullback,
					Math.min(12, gap * 1.4) * (1 - MathUtils.smoothstep(gap, 12, 32)),
				);
		}
		// Keep a newly-visible car in frame immediately. When a trailer exits or
		// disconnects, ease the crane back inward instead of jolting closer.
		packArm =
			cut || reducedMotion
				? pullback
				: Math.max(pullback, MathUtils.damp(packArm, pullback, 5, dt));
		settling ||= packArm - pullback > 0.015;
		place(foot, rail, lane * 4.3, 0);
		place(line, rail, 0, 0);
		place(next, rail + 13, 0, 0);
		forward.subVectors(next.position, line.position);
		forward.y = 0;
		forward.normalize();
		// Aim slightly into the bend, not directly at an offset on the far lane.
		look.set(-Math.sin(line.rotation.y), 0, -Math.cos(line.rotation.y));
		forward.lerp(look, 0.35).normalize();
		// Filter the direction of the boom itself as the road changes curvature.
		// A yaw-only filter fights the road pivot, whereas rotating the short
		// boom by at most 1.7 degrees retains the lens clearance and stable aim.
		const roadYaw = Math.atan2(-forward.x, -forward.z);
		const boomTarget = snap
			? roadYaw
			: boomSpring.target +
				Math.atan2(
					Math.sin(roadYaw - boomSpring.target),
					Math.cos(roadYaw - boomSpring.target),
				);
		const boom = boundedAim(
			boomSpring.follow(boomTarget, dt, 24, snap),
			boomTarget,
			0.03,
		);
		forward.set(-Math.sin(boom), 0, -Math.cos(boom));
		camera.position
			.copy(foot.position)
			.addScaledVector(forward, -(13.7 + packArm + thrustArm));
		camera.position.y += 5.2 + packArm * 0.25;
		look.copy(foot.position).addScaledVector(forward, 15);
		look.y += 2.35 + next.position.y - line.position.y;
		// The crane stays on the tested sightline. Only its aim looks deeper
		// into a fast bend, so the lens never swings outside the clearance zone.
		const lead = reducedMotion
			? 0
			: MathUtils.smoothstep(subject.velocity, 20, 37);
		if (lead > 0) {
			place(next, rail + 13 + lead * 7, 0, 0);
			corner.subVectors(next.position, line.position);
			corner.addScaledVector(forward, -corner.dot(forward));
			look.addScaledVector(corner, 0.24 * lead);
		}
		// Filter the aim separately from the dolly. Unwrap yaw so crossing north
		// never turns the camera through 360°, and keep world up even as the car banks.
		look.sub(camera.position);
		const rawYaw = Math.atan2(-look.x, -look.z);
		const yaw = snap
			? rawYaw
			: yawSpring.target +
				Math.atan2(
					Math.sin(rawYaw - yawSpring.target),
					Math.cos(rawYaw - yawSpring.target),
				);
		const pitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
		const smoothYaw = yawSpring.follow(yaw, dt, 20, snap);
		const smoothPitch = pitchSpring.follow(pitch, dt, 15, snap);
		// Keep a neutral lane stable in screen space, not just at a fixed bearing:
		// grade, field of view and chase-arm movement all affect perspective.
		// This follows the filtered rail, never the authoritative chassis.
		place(next, anchor, lane * 4.3, 0.8);
		const px = next.position.x - camera.position.x,
			pz = next.position.z - camera.position.z;
		const bearing = Math.atan2(-px, -pz);
		const inclination =
			(next.position.y - camera.position.y) / Math.max(1, Math.hypot(px, pz));
		const aim = boundedAim(smoothYaw, yaw, 0.075);
		const pitchOut = boundedAim(smoothPitch, pitch, 0.025);
		const delta = aim - bearing,
			cp = Math.cos(pitchOut),
			zs = inclination * Math.sin(pitchOut);
		const tanH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
		const ideal = Math.sin(delta) / ((Math.cos(delta) * cp + zs) * tanH);
		// An underway bend must not pan across the first millimetres of a tyre
		// response. The neutral target is independent of whether the driver taps.
		if (snap) framingOffset = ideal;
		else
			framingOffset += MathUtils.clamp(
				ideal - framingOffset,
				-0.001 * dt,
				0.001 * dt,
			);
		const u = framingOffset * tanH;
		const pan =
			Math.atan(u * cp) +
			Math.asin(MathUtils.clamp((u * zs) / Math.hypot(1, u * cp), -1, 1));
		camera.rotation.set(pitchOut, bearing + pan, 0, "YXZ");
		settling ||= Math.abs(smoothPitch - pitch) + Math.abs(aim - yaw) > 0.0003;
		// A brief, level-horizon recoil from the server's impact timer.
		const age = MathUtils.clamp((0.82 - impact) / 0.32, 0, 1);
		const recoil =
			reducedMotion || age >= 1
				? 0
				: Math.sin(age * Math.PI * 2) * (1 - age) ** 2 * 0.12;
		// Impact and contact can coincide; one bounded translation, never two shakes.
		const bump = reducedMotion ? 0 : .078 * bodyNudge(contact, race.seconds);
		const reaction = Math.abs(recoil) >= bump ? recoil : bump;
		if (pullback === 0 && !present && bumperArm < 0.001) {
			if (reaction) camera.translateY(reaction);
			return settling;
		}

		// A visible marker can sit inside the screen while its coupe's rear bumper
		// is below it. Dolly on the optical axis until nearby bodies fit as well.
		camera.updateMatrixWorld();
		const halfY = Math.tan(MathUtils.degToRad(camera.fov / 2));
		const halfX = halfY * camera.aspect;
		let retreat = 0;
		for (let i = 0; i <= race.rivals.length; i++) {
			if (present && !present[i]) continue;
			const car = i === 0 ? race : race.rivals[i - 1];
			const gap = subject.distance - car.distance;
			if (car === subject || Math.abs(gap) >= 32 || (!present && gap <= 0))
				continue;
			place(foot, car.distance, car.x * 4.3, 0);
			foot.updateMatrix();
			localToCamera.multiplyMatrices(camera.matrixWorldInverse, foot.matrix);
			const weight = 1 - MathUtils.smoothstep(Math.abs(gap), 18, 32);
			// Four bumper corners at floor and roof, including modest body roll.
			for (let j = 0; j < 8; j++) {
				corner
					.set(j & 1 ? 1.3 : -1.3, j & 2 ? 1.8 : 0, j & 4 ? 2.5 : -2.5)
					.applyMatrix4(localToCamera);
				const depth = Math.max(
					Math.abs(corner.x) / (0.92 * halfX),
					Math.abs(corner.y) / (0.88 * halfY),
				);
				retreat = Math.max(retreat, (depth + corner.z) * weight);
			}
		}
		bumperArm =
			cut || reducedMotion
				? retreat
				: Math.max(retreat, MathUtils.damp(bumperArm, retreat, 5, dt));
		camera.translateZ(bumperArm);
		if (reaction) camera.translateY(reaction);
		return settling || bumperArm - retreat > 0.015;
	};
}
