import { expect, it, vi } from "vitest";
import * as T from "three";
import {
	activeContact,
	activePickup,
	createContactVfx,
} from "./rush-contact-vfx";
import {
	gates,
	pickups,
	startRace,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";

it("emits no near miss or passive collectible and uses only confirmed race events", () => {
	const race = startRace();
	expect(activeContact(race)).toBeUndefined();
	expect(activePickup(race)).toBeUndefined();
	while (race.distance < 52) tick(race);
	expect(race.hits).toBe(1);
	expect(activeContact(race)).toEqual(gates[0]);
	while (race.impact > 0) tick(race);
	expect(activeContact(race)).toBeUndefined();
});
it("retrieves the actual pickup from its per-lap server ID despite presentation lag", () => {
	const race = startRace();
	steer(race, -1);
	while (race.distance < 32) tick(race);
	expect(race.collected).toEqual([0]);
	expect(activePickup(race)).toBe(pickups[0]);
	expect(activePickup({ ...race, collected: [0, 3] })).toBe(pickups[3]);
	expect(activePickup({ ...race, pickupFlash: 0 })).toBeUndefined();
	expect(activeContact({ ...race, impact: 0.8, lastBarrier: 4 })).toBe(
		gates[4],
	);
});

it("draws bounded, world-space barrier fragments only for actual contact; reduced motion suppresses them", () => {
	const load = vi
		.spyOn(T.TextureLoader.prototype, "load")
		.mockReturnValue(new T.Texture());
	try {
		const scene = new T.Scene();
		const effect = createContactVfx(
			scene,
			() => {},
			(o, metre, side, h) => {
				o.position.set(side, h, metre);
				o.quaternion.identity();
			},
		);
		const race = startRace();
		const shards = scene.getObjectByName(
			"rush-barrier-fragments",
		) as T.InstancedMesh;
		const snapshot = {
			...race,
			lastBarrier: 0,
			impact: 0.51,
			impactSide: 1 as const,
		};
		const cam = new T.PerspectiveCamera();
		effect.begin();
		effect.emit(snapshot, gates[0].distance + 9, cam, false);
		effect.end();
		expect(shards.visible).toBe(true);
		expect(shards.count).toBe(4);
		const pose = new T.Matrix4();
		shards.getMatrixAt(1, pose);
		const position = new T.Vector3().setFromMatrixPosition(pose);
		expect(position.y).toBeGreaterThan(0.25);
		expect(Math.abs(position.z - gates[0].distance)).toBeLessThan(3);
		for (const [state, reduced] of [
			[snapshot, true],
			[race, false],
		] as const) {
			effect.begin();
			effect.emit(state, gates[0].distance, cam, reduced);
			effect.end();
			expect(shards.visible).toBe(false);
			expect(shards.count).toBe(0);
		}
		effect.dispose();
	} finally {
		load.mockRestore();
	}
});

it("detaches light smoke from the axle, bounds all four trails and respects reduced motion", () => {
	const load = vi.spyOn(T.TextureLoader.prototype, "load").mockReturnValue(new T.Texture());
	try {
		const scene = new T.Scene(), axle = new T.Object3D(), camera = new T.PerspectiveCamera();
		const effect = createContactVfx(scene, () => {}, () => {});
		const mesh = scene.getObjectByName("rush-contact-bursts") as T.InstancedMesh;
		for (const seconds of [1, 1.1, 1.2]) {
			effect.begin();
			for (let i = 0; i < 4; i++) effect.tyres(i, seconds, .9, axle, camera, false);
			effect.end();
		}
		expect(mesh.count).toBe(12);
		axle.position.z = -40;
		effect.begin();
		effect.tyres(0, 1.201, 0, axle, camera, false);
		effect.end();
		const matrix = new T.Matrix4();
		mesh.getMatrixAt(0, matrix);
		expect(matrix.elements[14]).toBeCloseTo(1.44);
		for (const [at, scrub, reduced] of [[1.6, 0, false], [1.7, 1, true]] as const) {
			effect.begin(); effect.tyres(0, at, scrub, axle, camera, reduced); effect.end();
			expect(mesh.count).toBe(0);
		}
		effect.dispose();
	} finally {
		load.mockRestore();
	}
});
