import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { coupeBatches } from "./rush-cars";
describe("on-track coupe draw budget", () => {
	it("retains the ten original GLB material draws without welding wheels to interior or trim", async () => {
		const file = readFileSync(
			new URL("../public/rush-art/coupe.glb", import.meta.url),
		);
		const gltf = await new GLTFLoader().parseAsync(
			file.buffer.slice(
				file.byteOffset,
				file.byteOffset + file.byteLength,
			) as ArrayBuffer,
			"",
		);
		const b = coupeBatches(gltf.scene);
		try {
			expect(b).toHaveLength(10);
			expect(
				b.reduce((n, g) => n + (g.geometry.index?.count ?? 0) / 3, 0),
			).toBe(9816);
			for (const source of ["Chrome", "Alloy", "Rubber", "RimDark"]) {
				const group = b.find((x) => x.source === source);
				expect(group?.wheel).toBe(true);
				expect(
					new Set(group?.geometry.getAttribute("rushWheel").array),
				).toEqual(new Set([0, 1]));
			}
			expect(
				b
					.find((x) => x.source === "Paint_Red")
					?.geometry.hasAttribute("rushWheel"),
			).toBe(false);
		} finally {
			for (const { geometry, material } of b) {
				geometry.dispose();
				material.dispose();
			}
		}
	});
});
