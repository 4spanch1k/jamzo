import { MathUtils, type Object3D, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { startRace, tick } from "../../../games/almaty-rush/src/race";
import { cameraFov, createRaceCamera } from "./rush-camera";

function straight(
	object: Object3D,
	meters: number,
	lateral: number,
	height: number,
) {
	object.position.set(lateral, height, -meters);
	object.rotation.set(0, 0, 0);
}

function snapshot(
	race = startRace(),
	slot = 0,
	aspect = 16 / 9,
	visible?: boolean[],
) {
	const camera = new PerspectiveCamera(cameraFov(aspect), aspect, 0.1, 260);
	const drivers = [race, ...race.rivals];
	createRaceCamera(straight)(camera, race, slot, visible);
	camera.updateMatrixWorld();
	const project = (driver: (typeof drivers)[number], y: number) =>
		new Vector3(driver.x * 4.3, y, -driver.distance).project(camera);
	return { camera, position: camera.position, drivers, project };
}

describe("Almaty chase camera", () => {
	it("centres the moving car, even in an outside lane; shows the chassis in the lower third", () => {
		const race = startRace();
		race.x = 0.8;
		const { project } = snapshot(race);
		expect(Math.abs(project(race, 1).x)).toBeLessThan(0.01);
		expect(project(race, 0.75).y).toBeLessThan(-0.33);
		expect(project(race, 0.75).y).toBeGreaterThan(-0.76);
	});
	it("separates real rivals from the skyline without lifting the hero out of the foreground", () => {
		const race = startRace();
		for (let i = 0; i < 23; i++) tick(race);
		const { project } = snapshot(race);
		const screenY = (v: Vector3) => (1 - v.y) / 2;
		expect(screenY(project(race, 1.95))).toBeGreaterThan(0.63);
		expect(screenY(project(race, 1.95))).toBeLessThan(0.7);
		for (const car of race.rivals)
			expect(screenY(project(car, 1.95))).toBeGreaterThan(0.42);
	});
	for (const aspect of [16 / 9, 9 / 16]) {
		for (const slot of [0, 1, 2, 3]) {
			it(`keeps the genuine four-team start grid in frame with camera on slot ${slot} at ${aspect}`, () => {
				const race = startRace();
				for (const [i, car] of [race, ...race.rivals].entries()) {
					car.distance = i < 2 ? 0 : -7.5;
					car.x = i % 2 === 0 ? -1 : 1;
				}
				const { camera, drivers, project } = snapshot(race, slot, aspect, [
					true,
					true,
					true,
					true,
				]);
				for (const d of drivers) {
					for (const x of [-1.14, 1.14])
						for (const z of [-2.3, 2.3]) {
							const corner = new Vector3(
								d.x * 4.3 + x,
								0.05,
								-d.distance + z,
							).project(camera);
							expect(
								Math.max(Math.abs(corner.x), Math.abs(corner.y)),
							).toBeLessThan(0.95);
						}
				}
				for (const car of drivers) {
					for (const h of [0.18, 1.98]) {
						const v = project(car, h);
						expect(Math.abs(v.x)).toBeLessThan(0.94);
						expect(Math.abs(v.y)).toBeLessThan(0.94);
						expect(v.z).toBeLessThan(1);
					}
				}
			});
		}
	}
	it.each([16 / 9, 9 / 16])(
		"holds entire rear bumpers after blue boosts 15m clear at aspect %s",
		(aspect) => {
			const race = startRace();
			const cars = [race, ...race.rivals];
			cars.forEach((d, i) => {
				d.distance = [42, 35, 27, 27][i];
				d.x = [0, 1, -1, 1][i];
			});
			const { camera } = snapshot(race, 0, aspect, [true, true, true, true]);
			for (const driver of cars) {
				for (const side of [-1.14, 1.14]) {
					for (const z of [-2.3, 2.3]) {
						for (const h of [0.05, 1.55]) {
							const p = new Vector3(
								driver.x * 4.3 + side,
								h,
								-driver.distance + z,
							).project(camera);
							expect(Math.abs(p.x)).toBeLessThan(0.97);
							expect(Math.abs(p.y)).toBeLessThan(0.94);
						}
					}
				}
			}
		},
	);
	it("a distant or retired trailer cannot zoom out the broadcast", () => {
		const race = startRace();
		const baseline = snapshot(race).position;
		race.rivals[2].distance = -7.5;
		expect(snapshot(race).position.distanceTo(baseline)).toBeGreaterThan(2);
		expect(
			snapshot(race, 0, 16 / 9, [true, true, true, false]).position.equals(
				baseline,
			),
		).toBe(true);
		race.rivals[2].distance = -110;
		expect(snapshot(race).position.equals(baseline)).toBe(true);
	});
	it("keeps the horizon level while looking progressively through a bend", () => {
		const race = startRace(),
			camera = new PerspectiveCamera(49, 16 / 9, 0.1, 260);
		const bend = (o: Object3D, m: number, x: number, h: number) => {
			const a = m / 30;
			o.position.set(30 * (1 - Math.cos(a)) + x, h, -30 * Math.sin(a));
			o.rotation.y = -a;
		};
		createRaceCamera(bend)(camera, race, 0);
		const heading = camera.getWorldDirection(new Vector3());
		expect(
			MathUtils.radToDeg(Math.atan2(heading.x, -heading.z)),
		).toBeGreaterThan(2);
		camera.updateMatrixWorld();
		expect(
			Math.abs(
				new Vector3(0, 1, 0).transformDirection(camera.matrixWorldInverse).x,
			),
		).toBeLessThan(0.001);
	});
});

describe("cinematic camera rig", () => {
	it("follows a moving line equally at 30 and 120 Hz without locking the car to the lens", () => {
		function drive(hz: number) {
			const race = startRace();
			const rig = createRaceCamera(straight);
			const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
			for (let t = 0; t <= hz; t++) {
				race.distance = (26 * t) / hz;
				race.x = t / hz;
				race.seconds = t / hz;
				for (const bot of race.rivals) bot.distance = race.distance + 35;
				rig(cam, race, 0, undefined, (1000 * t) / hz);
			}
			return cam.position;
		}
		const slow = drive(30),
			fast = drive(120);
		expect(slow.distanceTo(fast)).toBeLessThan(1e-7);
		expect(fast.x).toBeGreaterThan(3.5);
		expect(fast.x).toBeLessThan(4.25); // The chassis leads its chase camera.
	});

	it("preserves hero screen size when a sparse snapshot advances the whole pack", () => {
		const race = startRace(), rig = createRaceCamera(straight);
		const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
		const imageWidth = () => {
			cam.updateMatrixWorld();
			const left = new Vector3(-1.14, 0.75, -race.distance).project(cam);
			const right = new Vector3(1.14, 0.75, -race.distance).project(cam);
			return right.x - left.x;
		};
		rig(cam, race, 0, undefined, 0);
		const original = imageWidth();
		rig(cam, race, 0, undefined, 360);
		for (const car of [race, ...race.rivals]) car.distance += 7.624;
		race.seconds = 0.367;
		rig(cam, race, 0, undefined, 376);
		expect(imageWidth() / original).toBeGreaterThan(0.94);
		expect(new Vector3(0, 0.75, -race.distance).project(cam).y).toBeLessThan(-0.4);
	});

	it("widens on the selected crew's real nitro and eases back without a cut", () => {
		const race = startRace(),
			rig = createRaceCamera(straight);
		const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
		rig(cam, race, 2, undefined, 0, false);
		rig(cam, race, 2, undefined, 16, true);
		expect(cam.fov).toBeGreaterThan(45);
		expect(cam.fov).toBeLessThan(46);
		rig(cam, race, 2, undefined, 416, true);
		const wide = cam.fov;
		expect(wide).toBeGreaterThan(50);
		rig(cam, race, 2, undefined, 432, false);
		expect(cam.fov).toBeLessThan(wide);
		expect(cam.fov).toBeGreaterThan(49.5);
		rig(cam, race, 2, undefined, 932, false);
		expect(cam.fov).toBeLessThan(46.2);
		rig(cam, race, 2, undefined, 948, true, true);
		expect(cam.fov).toBe(45);
	});

	it("eases inward rather than jumping when the rear crew leaves", () => {
		const race = startRace(), rig = createRaceCamera(straight);
		const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
		race.rivals[2].distance = -7.5;
		rig(cam, race, 0, [true, true, true, true], 0);
		const from = cam.position.clone();
		rig(cam, race, 0, [true, true, true, false], 16);
		expect(cam.position.distanceTo(from)).toBeLessThan(1);
		rig(cam, race, 0, [true, true, true, false], 1000);
		expect(cam.position.distanceTo(from)).toBeGreaterThan(4);
	});

	it("does not drag a previous car or turbo lens through a reset or rejoin", () => {
		const r = startRace(),
			cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
		const rig = createRaceCamera(straight);
		r.distance = 120;
		r.seconds = 4;
		rig(cam, r, 0, undefined, 4040, true);
		const restarted = startRace();
		rig(cam, restarted, 0, undefined, 4080, false);
		const fresh = snapshot(restarted);
		expect(cam.position.distanceTo(fresh.position)).toBeLessThan(1e-8);
		expect(cam.fov).toBe(fresh.camera.fov);
	});
});

it("recoils less than a hand's width without tilting the horizon or shaking reduced-motion users", () => {
	const race = startRace(), rig = createRaceCamera(straight);
	const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 260);
	rig(cam, race, 1, undefined, 0);
	const neutral = cam.position.clone(), level = cam.quaternion.clone();
	rig(cam, race, 1, undefined, 60, false, false, 0.76);
	expect(cam.position.distanceTo(neutral)).toBeGreaterThan(.03);
	expect(cam.position.distanceTo(neutral)).toBeLessThan(.12);
	expect(cam.quaternion.angleTo(level)).toBeLessThan(1e-6);
	rig(cam, race, 1, undefined, 75, false, true, .745);
	expect(cam.position.distanceTo(neutral)).toBeLessThan(1e-9);
	rig(cam, race, 1, undefined, 325, false, false, .495);
	expect(cam.position.distanceTo(neutral)).toBeLessThan(1e-9);
});

it("at higher speed looks farther into a bend without moving the camera eye outside its clearance", () => {
	const race = startRace();
	const view = (speed: number) => {
		const cam = new PerspectiveCamera(45, 16 / 9, .1, 260);
		race.velocity = speed;
		createRaceCamera((o,m,x,h) => {
			const a = m / 52;
			o.position.set(52 * (1 - Math.cos(a)) + x, h, -52 * Math.sin(a));
			o.rotation.y = -a;
		})(cam, race, 0);
		return cam;
	};
	const slow = view(16), fast = view(37);
	expect(fast.position.distanceTo(slow.position)).toBeLessThan(1e-9);
	const slowRay = slow.getWorldDirection(new Vector3()), fastRay = fast.getWorldDirection(new Vector3());
	expect(fastRay.x).toBeGreaterThan(slowRay.x);
	expect(MathUtils.radToDeg(fastRay.angleTo(slowRay))).toBeLessThan(3);
});
