import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, expect, it, vi } from "vitest";
import { addRushHeroCity } from "./rush-hero-city";

afterEach(() => vi.restoreAllMocks());

it("retains stock hero glass and applies only to hard-faced, opaque district geometry", async () => {
	const bytes = readFileSync(
		new URL("../public/rush-art/hero-city.glb", import.meta.url),
	);
	const gltf = await new GLTFLoader().parseAsync(
		bytes.buffer.slice(
			bytes.byteOffset,
			bytes.byteOffset + bytes.byteLength,
		) as ArrayBuffer,
		"",
	);
	vi.spyOn(GLTFLoader.prototype, "load").mockImplementationOnce(
		(_url, onLoad) => onLoad(gltf),
	);
	vi.spyOn(T.TextureLoader.prototype, "load").mockImplementation(
		() => new T.Texture(),
	);
	const scene = new T.Scene();
	addRushHeroCity(
		scene,
		() => {},
		() => {},
	);
	const seen = new Set<string>();
	for (const part of scene.children) {
		if (!(part instanceof T.Mesh)) continue;
		const key = (part.material as T.Material).customProgramCacheKey();
		const [model] = part.name.split(":");
		if (!["BronzeTerraces", "BalconyHouse", "EsentaiCourt"].includes(model)) {
			expect(key).not.toContain("rush-facade-probe");
			continue;
		}
		if (!key.startsWith("rush-facade-probe")) continue;
		seen.add(model);
		const g = part.geometry;
		const n = g.attributes.normal;
		const idx = g.getIndex();
		if (!idx) throw new Error("Expected indexed architectural mesh");
		for (let i = 0; i < idx.count; i += 3) {
			const a = idx.getX(i),
				b = idx.getX(i + 1),
				c = idx.getX(i + 2);
			for (const k of ["getX", "getY", "getZ"] as const)
				if (n[k](a) !== n[k](b) || n[k](a) !== n[k](c))
					throw new Error(
						part.name + " needs per-pixel probe for smoothed normals",
					);
		}
	}
	expect([...seen].sort()).toEqual([
		"BalconyHouse",
		"BronzeTerraces",
		"EsentaiCourt",
	]);
});
