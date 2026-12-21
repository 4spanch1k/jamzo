import * as T from "three";
import { expect, it, vi } from "vitest";
import { rushRoadMaterials, stitchRoadNormals } from "./rush-hero-road";

function recordingLoader() {
	const loader = new T.TextureLoader();
	const load = vi
		.spyOn(loader, "load")
		.mockImplementation(() => new T.Texture());
	return { loader, load };
}

it("keeps the hero bake, normal map and return-leg texture in the default artwork", () => {
	const { loader, load } = recordingLoader();
	const [hero, outside] = rushRoadMaterials(loader, () => {}, true);
	expect(hero).toBeInstanceOf(T.MeshStandardMaterial);
	expect(outside).toBeInstanceOf(T.MeshStandardMaterial);
	if (
		!(
			hero instanceof T.MeshStandardMaterial &&
			outside instanceof T.MeshStandardMaterial
		)
	)
		throw Error("Missing baked road");
	expect(hero.normalMap).toBe(outside.normalMap);
	expect(hero.normalScale).toEqual(outside.normalScale);
	expect(hero.customProgramCacheKey()).not.toBe(outside.customProgramCacheKey());
	expect(load.mock.calls.map(([url]) => url).sort()).toEqual([
		"/rush-art/hero-tarmac-light.webp",
		"/rush-art/hero-tarmac.webp",
		"/rush-art/return-tarmac-light.webp",
		"/rush-art/return-tarmac.webp",
		"/rush-art/road-albedo.webp",
		"/rush-art/road-normal.webp",
	]);
});

it("keeps two opaque lighting-aware pavement slots but requests no road texture in flat mode", () => {
	const { loader, load } = recordingLoader();
	const materials = rushRoadMaterials(loader, () => {}, false);
	expect(materials).toHaveLength(2);
	for (const road of materials) {
		expect(road).toBeInstanceOf(T.MeshLambertMaterial);
		expect(road.transparent).toBe(false);
		expect(road.depthWrite).toBe(true);
	}
	expect(load).not.toHaveBeenCalled();
});

it("welds unit normals at both joins without moving road vertices", () => {
	const [a, b] = [0.02, -0.03].map((x) => {
		const g = new T.BufferGeometry();
		g.setAttribute(
			"normal",
			new T.Float32BufferAttribute([x, 1, 0, x, 1, 0, x, 1, 0, x, 1, 0], 3),
		);
		return g;
	});
	stitchRoadNormals(a, b);
	const av = a.getAttribute("normal"),
		bv = b.getAttribute("normal");
	for (const [i, j] of [
		[2, 0],
		[3, 1],
		[0, 2],
		[1, 3],
	]) {
		const n = new T.Vector3().fromBufferAttribute(av, i);
		expect(n).toEqual(new T.Vector3().fromBufferAttribute(bv, j));
		expect(n.length()).toBeCloseTo(1, 6);
	}
});

it("doesn't suppress physical lane paint or lamps on the 876 m extension", async () => {
	const {hasBakedMarking,hasBakedLamp} = await import("./rush-hero-road");
	for(const station of [221,358,480,585,751,915]){
		expect(hasBakedMarking(station)).toBe(false);
		expect(hasBakedLamp(station)).toBe(false);
	}
	expect(hasBakedMarking(50)).toBe(true);
});
