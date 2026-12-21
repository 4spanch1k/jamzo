import * as T from "three";

type Place = (o: T.Object3D, metres: number, side: number, height: number) => void;

// Paint the two rear contact patches on the road, not a sprite glued to the car.
// All four cars share one fixed-size draw buffer; parked cars produce no geometry.
export function addSkidMarks(scene: T.Scene, place: Place) {
	const capacity = 192;
	const positions = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(T.DynamicDrawUsage);
	const index = new Uint16Array(capacity * 6);
	for (let i = 0; i < capacity; i++) {
		const v = i * 4;
		index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
	}
	const geo = new T.BufferGeometry();
	geo.setIndex(new T.BufferAttribute(index, 1));
	geo.setAttribute("position", positions);
	geo.setDrawRange(0, 0);
	const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
		color: 0x18141e, transparent: true, opacity: 0.29, depthWrite: false,
		polygonOffset: true, polygonOffsetFactor: -2, side: T.FrontSide,
	}));
	mesh.frustumCulled = false;
	mesh.name = "rush-tyre-marks";
	scene.add(mesh);
	const probe = new T.Object3D();
	const cars = Array.from({ length: 4 }, () => ({ at: NaN, x: 0 }));
	let cursor = 0, used = 0, lastSecond = 0;
	return (slot: number, distance: number, lane: number, sideSpeed: number, seconds: number) => {
		if (seconds < lastSecond) {
			for (const car of cars) car.at = NaN;
			cursor = used = 0;
			geo.setDrawRange(0, 0);
		}
		lastSecond = seconds;
		const car = cars[slot], step = distance - car.at;
		if (step >= 0 && step < 0.27) return;
		if (step >= 0.27 && step <= 3.5 && Math.abs(sideSpeed) > 1.5) {
			for (const offset of [-0.805, 0.805]) {
				for (let i = 0; i < 4; i++) {
					const m = i >= 2 ? distance : car.at;
					const x = (i >= 2 ? lane : car.x) * 4.3;
					place(probe, m - 1.44, x + offset + (i % 2 ? 0.085 : -0.085), 0.022);
					positions.setXYZ(cursor * 4 + i, probe.position.x, probe.position.y, probe.position.z);
				}
				cursor = (cursor + 1) % capacity;
				used = Math.min(used + 1, capacity);
			}
			positions.needsUpdate = true;
			geo.setDrawRange(0, used * 6);
		}
		car.at = distance;
		car.x = lane;
	};
}
