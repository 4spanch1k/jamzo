import * as T from "three";
import { expect, it } from "vitest";
import { installDistrictLight } from "./rush-district-light";

function fixture(allow: boolean) {
	const scene = new T.Scene();
	const shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false, type: T.PCFShadowMap };
	const light = installDistrictLight(scene, { shadowMap }, allow);
	const sun = scene.children.find((child): child is T.DirectionalLight => child instanceof T.DirectionalLight);
	if (!sun) throw new Error("Missing district sun");
	return { light, sun, shadowMap };
}

it("disables the runtime shadow pass and sampling, not the sunset or baked lighting", () => {
	const on = fixture(true), off = fixture(false);
	for (const ratio of [1, 0.67, 0.83, 1]) {
		off.light.quality(ratio);
		off.light.assetsChanged();
		off.light.update(30);
		on.light.update(30);
		expect(off.shadowMap.enabled).toBe(false);
		expect(off.shadowMap.needsUpdate).toBe(false);
		expect(off.sun.castShadow).toBe(false);
		expect(off.sun.color).toEqual(on.sun.color);
		expect(off.sun.intensity).toBe(on.sun.intensity);
	}
});

it("preserves shipping PCF and only requests the static map again after invalidation", () => {
	const { sun, shadowMap, light } = fixture(true);
	light.update(30);
	expect(sun.castShadow && shadowMap.enabled && shadowMap.needsUpdate).toBe(true);
	expect(shadowMap.autoUpdate).toBe(false);
	expect(shadowMap.type).toBe(T.PCFShadowMap);
	expect(sun.shadow.mapSize.toArray()).toEqual([1024, 1024]);
	shadowMap.needsUpdate = false; // renderer consumed the first upload
	light.update(31);
	expect(shadowMap.needsUpdate).toBe(false);
	light.assetsChanged();
	light.update(32);
	expect(shadowMap.needsUpdate).toBe(true);
	light.quality(0.67);
	expect(shadowMap.enabled || sun.castShadow).toBe(false);
	light.quality(1);
	light.update(33);
	expect(sun.castShadow && shadowMap.enabled && shadowMap.needsUpdate).toBe(true);
});
