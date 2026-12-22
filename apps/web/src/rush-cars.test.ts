import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { coupeBatches } from "./rush-cars";
async function loadCoupe() {
	const file = readFileSync(
		new URL("../public/rush-art/coupe.glb", import.meta.url),
	);
	return new GLTFLoader().parseAsync(
		file.buffer.slice(
			file.byteOffset,
			file.byteOffset + file.byteLength,
		) as ArrayBuffer,
		"",
	);
}
describe("on-track coupe draw budget", () => {
	it("retains the ten original GLB material draws without welding wheels to interior or trim", async () => {
		const gltf = await loadCoupe();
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
	it("isolates trim without replacing the team-painted body, glass or tire contact geometry", async () => {
		const { scene } = await loadCoupe();
		const normal = coupeBatches(scene),
			core = coupeBatches(scene, false);
		try {
			expect(core.map((b) => b.source).sort()).toEqual([
				"BlackTrim",
				"Glass",
				"Paint_Red",
				"RimDark",
				"Rubber",
			]);
			for (const name of ["Glass", "Paint_Red"]) {
				const pick = (rows: typeof core) =>
					rows.find((row) => row.source === name)?.geometry;
				expect(pick(core)?.getAttribute("position").array).toEqual(
					pick(normal)?.getAttribute("position").array,
				);
			}
			expect(core.find((row) => row.source === "Rubber")?.wheel).toBe(true);
			const triangles = (rows: typeof core) =>
				rows.reduce((n, b) => n + (b.geometry.index?.count ?? 0) / 3, 0);
			expect(triangles(core)).toBeLessThan(triangles(normal));
		} finally {
			for (const { material, geometry } of [...normal, ...core]) {
				material.dispose();
				geometry.dispose();
			}
		}
	});
});

describe("production fictional fleet", () => {
	it("ships truly different body geometry while preserving all four unsprung axle/contact positions", async () => {
		const { scene } = await loadCoupe();
		const shapes = ["gt", "red", "yellow", "green"] as const;
		const paintSignatures = new Set<string>();
		for (const team of shapes) {
			const detailed = coupeBatches(scene, true, team),
				distant = coupeBatches(scene, true, team, true);
			try {
				const shell = detailed.find((b) => b.source === "Paint_Red")?.geometry;
				if (!shell) throw Error(`Missing paint: ${team}`);
				const verts = shell.getAttribute("position");
				shell.computeBoundingBox();
				const bounds = shell.boundingBox;
				if (!bounds) throw Error(`Missing bounds: ${team}`);
				expect(bounds.max.z - bounds.min.z).toBeLessThan(4.75);
				paintSignatures.add([verts.count, bounds.max.y.toFixed(3)].join(":"));
				const tris = (bits: typeof detailed) =>
					bits.reduce((n, b) => n + (b.geometry.index?.count ?? 0) / 3, 0);
				expect(tris(distant)).toBeLessThan(tris(detailed) * 0.9);
				expect(detailed.length).toBeLessThanOrEqual(12);
				const tyre = detailed.find((b) => b.source === "Rubber")?.geometry;
				if (!tyre) throw Error(`Missing tyres: ${team}`);
				const pos = tyre.getAttribute("position"),
					tag = tyre.getAttribute("rushWheel");
				const hubs = new Set<string>();
				for (let v = 0; v < pos.count; v++)
					if (tag.getX(v) === 1)
						hubs.add(
							[Math.sign(pos.getX(v)), Math.sign(pos.getZ(v))].join(":"),
						);
				expect(hubs.size).toBe(4);
				for (const part of ["Glass", "BrakeDisc", "Headlight", "Chrome"])
					expect(detailed.find((b) => b.source === part)).toBeDefined();
				if (team !== "gt")
					expect(detailed.find((b) => b.source === "TailOptic")).toBeDefined();
			} finally {
				for (const b of [...detailed, ...distant]) {
					b.material.dispose();
					b.geometry.dispose();
				}
			}
		}
		expect(paintSignatures.size).toBe(4);
	});
});
