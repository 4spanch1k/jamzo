import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, expect, it, vi } from "vitest";
import { installRushCarModels } from "./rush-cars";
import { coupeInputs } from "./rush-coupe-optics";
import * as diagnostics from "./rush-diagnostics";
import { addRushHeroCity } from "./rush-hero-city";

afterEach(() => vi.restoreAllMocks());

it.each([true, false])(
	"glass=%s changes only transparent panes in the loaded game assets",
	async (glass) => {
		vi.spyOn(diagnostics, "rushDiagnosticEnabled").mockImplementation(
			(name) => name !== "glass" || glass,
		);
		vi.spyOn(T.TextureLoader.prototype, "load").mockImplementation(
			() => new T.Texture(),
		);
		const gltf = new GLTFLoader();
		async function supply(asset: string) {
			const bytes = readFileSync(
				new URL(`../public/rush-art/${asset}.glb`, import.meta.url),
			);
			const model = await gltf.parseAsync(
				bytes.buffer.slice(
					bytes.byteOffset,
					bytes.byteOffset + bytes.byteLength,
				) as ArrayBuffer,
				"",
			);
			vi.spyOn(GLTFLoader.prototype, "load").mockImplementationOnce(
				(_url, onLoad) => onLoad(model),
			);
		}
		const city = new T.Scene();
		await supply("hero-city");
		addRushHeroCity(
			city,
			() => {},
			() => {},
		);
		const panes = city.children.filter((part) =>
			part.name.endsWith(":Low iron shopfront"),
		);
		expect(panes).toHaveLength(glass ? 2 : 0);
		expect(
			city.getObjectByName("ArqaAtrium:Lit retail interior"),
		).toBeDefined();
		expect(city.getObjectByName("ArbatArcade:Mineral and oak")).toBeDefined();
		await supply("coupe");
		const racer = {
			chassis: new T.Group(),
			wheels: new T.Group(),
			flame: new T.Group(),
			inputs: coupeInputs(),
		};
		const release = installRushCarModels([racer], () => {});
		try {
			const coupe = racer.chassis.getObjectByName("rush-coupe");
			if (!coupe) throw new Error("The authored coupe did not load");
			const finishes = coupe.children
				.filter((part) => part instanceof T.Mesh)
				.map((mesh) => mesh.material as T.Material);
			expect(finishes.filter((m) => m.transparent)).toHaveLength(glass ? 1 : 0);
			expect(
				finishes.some(
					(m) => m instanceof T.MeshPhysicalMaterial && m.clearcoat === 1,
				),
			).toBe(true);
			expect(racer.wheels.children[0].children.length).toBeGreaterThan(0);
		} finally {
			release();
		}
	},
);
