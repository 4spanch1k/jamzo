import * as T from "three";

import { tyreScrub } from "./rush-driving-feedback";

type Tyres = Parameters<typeof tyreScrub>[0] & { distance: number; x: number; bodyYaw?: number };
type Place = (o: T.Object3D, metres: number, side: number, height: number) => void;

// Paint the two rear contact patches on the road, not a sprite glued to the car.
// All four cars share one fixed-size draw buffer; parked cars produce no geometry.
export function addSkidMarks(scene: T.Scene, place: Place) {
	const capacity = 192;
	const positions = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(T.DynamicDrawUsage);
	const colors = new T.BufferAttribute(new Float32Array(capacity * 16), 4).setUsage(T.DynamicDrawUsage);
	const index = new Uint16Array(capacity * 6);
	for (let i = 0; i < capacity; i++) {
		const v = i * 4;
		index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
	}
	const geo = new T.BufferGeometry();
	geo.setIndex(new T.BufferAttribute(index, 1));
	geo.setAttribute("position", positions);
	geo.setAttribute("color", colors);
	geo.setDrawRange(0, 0);
	const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
		color: 0x18141e, vertexColors: true, transparent: true, opacity: 0.29, depthWrite: false,
		polygonOffset: true, polygonOffsetFactor: -2, side: T.FrontSide,
	}));
	mesh.frustumCulled = false;
	mesh.name = "rush-tyre-marks";
	scene.add(mesh);
	const probe = new T.Object3D();
	const cars = Array.from({ length: 4 }, () => ({ at: NaN, x: 0, yaw: 0, strength: 0 }));
	let cursor = 0, used = 0, lastSecond = 0;
	return (slot: number, driver: Tyres, seconds: number) => {
		const { distance, x: lane, bodyYaw = 0 } = driver;
		if (seconds < lastSecond) {
			for (const car of cars) car.at = NaN;
			cursor = used = 0;
			geo.setDrawRange(0, 0);
		}
		lastSecond = seconds;
		const car = cars[slot], step = distance - car.at;
		if (step >= 0 && step < 0.27) return;
		// Fade both ends of the streak as the tyres lose and regain grip.
		const strength = Math.max(0, (tyreScrub(driver) - 0.24) / 0.76);
		if (step >= 0.27 && step <= 3.5 && (strength > 0 || car.strength > 0)) {
			// Trace the yawed rear axle (positive body yaw points toward road-right).
			for (let end = 0; end < 2; end++) {
				const station = end ? distance : car.at, x = (end ? lane : car.x) * 4.3;
				const yaw = end ? bodyYaw : car.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
				for (let tyre = 0; tyre < 2; tyre++) {
					const axleX = tyre ? 0.805 : -0.805;
					place(probe, station - 1.44 * c - axleX * s, x - 1.44 * s + axleX * c, .022);
					const rightX = Math.cos(probe.rotation.y - yaw), rightZ = -Math.sin(probe.rotation.y - yaw);
					for (let edge = 0; edge < 2; edge++) {
						const side = edge ? .085 : -.085;
						const vertex = ((cursor + tyre) % capacity) * 4 + end * 2 + edge;
						colors.setXYZW(vertex, 1, 1, 1, end ? strength : car.strength);
						positions.setXYZ(vertex, probe.position.x + rightX * side, probe.position.y, probe.position.z + rightZ * side);
					}
				}
			}
			cursor = (cursor + 2) % capacity;
			used = Math.min(used + 2, capacity);
			positions.needsUpdate = true;
			colors.needsUpdate = true;
			geo.setDrawRange(0, used * 6);
		}
		car.strength = strength;
		car.at = distance;
		car.x = lane;
		car.yaw = bodyYaw;
	};
}
