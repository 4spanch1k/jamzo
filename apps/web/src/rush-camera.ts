import { MathUtils, Object3D, type PerspectiveCamera, Vector3 } from "three";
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

// All scratch vectors belong to one circuit instance; no allocation on moving frames.
export function createRaceCamera(place: Place) {
	const line = new Object3D(),
		next = new Object3D(),
		foot = new Object3D();
	const forward = new Vector3(),
		look = new Vector3();
	return (
		camera: PerspectiveCamera,
		race: Race,
		focus: number,
		present?: readonly boolean[],
	) => {
		const subject = race.rivals[focus - 1] ?? race;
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
		place(foot, subject.distance, subject.x * 4.3, 0);
		place(line, subject.distance, 0, 0);
		place(next, subject.distance + 13, 0, 0);
		forward.subVectors(next.position, line.position);
		forward.y = 0;
		forward.normalize();
		// Aim slightly into the bend, not directly at an offset on the far lane.
		look.set(-Math.sin(line.rotation.y), 0, -Math.cos(line.rotation.y));
		forward.lerp(look, 0.35).normalize();
		camera.position
			.copy(foot.position)
			.addScaledVector(forward, -(13.7 + pullback));
		camera.position.y += 5.2 + pullback * 0.25;
		look.copy(foot.position).addScaledVector(forward, 15);
		look.y += 2.35 + next.position.y - line.position.y;
		camera.lookAt(look);
	};
}
