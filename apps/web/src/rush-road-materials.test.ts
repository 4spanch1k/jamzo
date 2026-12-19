import * as T from "three";
import { expect, it, vi } from "vitest";
import { rushRoadMaterials } from "./rush-hero-road";

function recordingLoader() {
	const loader = new T.TextureLoader();
	const load = vi.spyOn(loader, "load").mockImplementation(() => new T.Texture());
	return { loader, load };
}

it("keeps the hero bake, normal map and return-leg texture in the default artwork", () => {
	const { loader, load } = recordingLoader();
	const [hero, outside] = rushRoadMaterials(loader, () => {}, true);
	expect(hero).toBeInstanceOf(T.MeshStandardMaterial);
	expect(outside).toBeInstanceOf(T.MeshPhongMaterial);
	expect(load.mock.calls.map(([url]) => url).sort()).toEqual([
		"/rush-art/evening-tarmac.webp", "/rush-art/hero-tarmac-light.webp",
		"/rush-art/hero-tarmac.webp", "/rush-art/road-normal.webp",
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
