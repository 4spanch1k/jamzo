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
