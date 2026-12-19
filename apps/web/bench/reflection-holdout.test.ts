import * as T from "three";
import { expect, it } from "vitest";
import { isolateReflectionCategory } from "./reflection-holdout";

it("keeps direct-light and other categories on untouched programs", () => {
	const scene = new T.Scene();
	const car = new T.Mesh(
		undefined,
		new T.MeshPhysicalMaterial({ clearcoat: 1 }),
	);
	const near = new T.Mesh(undefined, new T.MeshStandardMaterial());
	near.name = "ArbatArcade:Low iron shopfront";
	const mid = new T.Mesh(undefined, new T.MeshLambertMaterial());
	mid.name = "BronzeTerraces:Stone";
	const far = new T.Mesh(undefined, new T.MeshStandardMaterial());
	far.name = "EsentaiCourt:Glazed ceramic and spandrel";
	const neon = new T.Mesh(undefined, new T.MeshBasicMaterial());
	neon.name = "ArqaAtrium:Architectural light";
	scene.add(car, near, mid, far, neon);
	for (const [group, part] of [
		["cars", car],
		["near", near],
		["mid", mid],
		["far", far],
	] as const) {
		expect(part.material.customProgramCacheKey()).not.toContain("holdout");
		expect(isolateReflectionCategory(scene, [car], group)).toBe(1);
		expect(part.material.customProgramCacheKey()).toContain(
			"holdout-no-scene-ibl",
		);
		const params = { envMap: true, envMapPMREM: true, envMapMaxLod: 3 };
		part.material.onBeforeCompile(
			params as unknown as Parameters<T.Material["onBeforeCompile"]>[0],
			{} as T.WebGLRenderer,
		);
		expect(params).toEqual({
			envMap: false,
			envMapPMREM: false,
			envMapMaxLod: null,
		});
	}
	expect(neon.material.customProgramCacheKey()).not.toContain("holdout");
	expect(car.material.clearcoat).toBe(1);
});
