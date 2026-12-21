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

// First-order follow of a linearly moving target, integrated over real elapsed time.
// A 30 Hz host and a 120 Hz host therefore trail the same steady line by the same distance.
function follow(
	from: number,
	to: number,
	filtered: number,
	dt: number,
	tau: number,
) {
	if (dt <= 0) return filtered;
	const decay = Math.exp(-dt / tau);
	return (
		to +
		(filtered - from) * decay -
		(to - from) * (tau / dt) * -Math.expm1(-dt / tau)
	);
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
		lastDistance = 0,
		lastLane = 0;
	let rail = 0,
		lane = 0,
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
		const goal = boosting && !reducedMotion ? 6.5 : 0;
		if (cut || reducedMotion) {
			rail = subject.distance;
			lane = subject.x;
			lens = goal;
		} else {
			// A low-frequency host/projector can receive a whole simulation step
			// just after a render. Prevent a stale rail from turning a chase
			// shot into a distant wide shot, without moving any actual car.
			const filteredRail = follow(lastDistance, subject.distance, rail, dt, 0.07);
			rail = MathUtils.clamp(filteredRail, subject.distance - 0.75, subject.distance + 0.75);
			lane = follow(lastLane, subject.x, lane, dt, 0.14);
			lens = MathUtils.damp(lens, goal, boosting ? 5 : 3.4, dt);
		}
		lastTime = now;
		lastRaceSeconds = race.seconds;
		lastDistance = subject.distance;
		lastLane = subject.x;
		const fov = cameraFov(camera.aspect) + lens * Math.min(1, camera.aspect);
		if (Math.abs(fov - camera.fov) > 0.005) {
			camera.fov = fov;
			camera.updateProjectionMatrix();
		}
		let settling =
			!reducedMotion &&
			(Math.abs(goal - lens) > 0.015 ||
				Math.abs(rail - subject.distance) > 0.015 ||
				Math.abs(lane - subject.x) > 0.003);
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
		packArm = cut || reducedMotion ? pullback : Math.max(
			pullback, MathUtils.damp(packArm, pullback, 5, dt),
		);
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
		camera.position
			.copy(foot.position)
			.addScaledVector(forward, -(13.7 + packArm));
		camera.position.y += 5.2 + packArm * 0.25;
		look.copy(foot.position).addScaledVector(forward, 15);
		look.y += 2.35 + next.position.y - line.position.y;
		// The crane stays on the tested sightline. Only its aim looks deeper
		// into a fast bend, so the lens never swings outside the clearance zone.
		const lead = reducedMotion ? 0 : MathUtils.smoothstep(subject.velocity, 20, 37);
		if (lead > 0) {
			place(next, rail + 13 + lead * 7, 0, 0);
			corner.subVectors(next.position, line.position);
			corner.addScaledVector(forward, -corner.dot(forward));
			look.addScaledVector(corner, 0.24 * lead);
		}
		camera.lookAt(look);
		// A brief, level-horizon recoil from the server's impact timer.
		const age = MathUtils.clamp((0.82 - impact) / 0.32, 0, 1);
		const recoil = reducedMotion || age >= 1 ? 0 : Math.sin(age * Math.PI * 2) * (1 - age) ** 2 * .12;
		if (pullback === 0 && !present && bumperArm < 0.001) {
			if (recoil) camera.translateY(recoil);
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
		bumperArm = cut || reducedMotion ? retreat : Math.max(
			retreat, MathUtils.damp(bumperArm, retreat, 5, dt),
		);
		camera.translateZ(bumperArm);
		if (recoil) camera.translateY(recoil);
		return settling || bumperArm - retreat > 0.015;
	};
}
