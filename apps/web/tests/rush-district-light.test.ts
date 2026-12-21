import { lapLength } from "../../../games/almaty-rush/src/race";
import { expect, it } from "vitest";
import * as T from "three";
import { districtLightMix, installDistrictLight } from "../src/rush-district-light";

it("lights the start and its wrap, fading out without changing the far district", () => {
	for (const m of [-7, 0, 30, 149 - 1, lapLength, 2 * lapLength]) expect(districtLightMix(m)).toBe(1);
	for (const m of [161, 185, 220, -18, 222, 2 * lapLength - 19]) expect(districtLightMix(m)).toBe(0);
	for (const m of [-14, 155]) {
		expect(districtLightMix(m)).toBeGreaterThan(0);
		expect(districtLightMix(m)).toBeLessThan(1);
		expect(districtLightMix(m + lapLength)).toBeCloseTo(districtLightMix(m));
	}
});

it("keeps the static depth map cached across real camera motion and omits PCF at the lowest tier", () => {
	const scene = new T.Scene();
	const shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false };
	const light = installDistrictLight(scene, { shadowMap } as T.WebGLRenderer);
	const sun = scene.children.find((o): o is T.DirectionalLight => o instanceof T.DirectionalLight)!;
	expect(shadowMap.autoUpdate).toBe(false);
	light.update(10);
	expect(shadowMap.needsUpdate).toBe(true);
	shadowMap.needsUpdate = false;
	light.update(20);
	expect(shadowMap.needsUpdate).toBe(false);
	light.quality(0.67);
	light.assetsChanged();
	light.update(35);
	expect(sun.castShadow || shadowMap.enabled || shadowMap.needsUpdate).toBe(false);
	light.quality(0.83);
	light.update(220);
	expect(shadowMap.needsUpdate).toBe(false);
	expect(sun.shadow.intensity).toBe(0);
	light.update(8);
	expect(shadowMap.enabled && sun.castShadow && shadowMap.needsUpdate).toBe(true);
	light.dispose();
});

it("keeps the sun at the world-space bearing baked into both road charts", () => {
	const scene = new T.Scene();
	const shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false };
	const light = installDistrictLight(scene, { shadowMap } as T.WebGLRenderer);
	const sun = scene.children.find((node): node is T.DirectionalLight => node instanceof T.DirectionalLight)!;
	for (const metres of [8, 154, 161, 207, 229, 246]) {
		light.update(metres);
		expect(sun.position.clone().sub(sun.target.position).toArray()).toEqual([82, 30, -110]);
	}
	light.dispose();
});
