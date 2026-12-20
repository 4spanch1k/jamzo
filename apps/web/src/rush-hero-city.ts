import { facadeProbe } from "./rush-facade-probe";
import { rushDiagnosticEnabled } from "./rush-diagnostics";
import * as T from "three";
import { cityBatches, prepareWindowLod } from "./rush-city-lod";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type Place = (
	object: T.Object3D,
	meter: number,
	offset: number,
	height?: number,
) => void;

type Site = readonly [
	model: string,
	meter: number,
	offset: number,
	base: number,
	yaw: number,
	scale: number,
];
// Front of each authored building is local +Z. Keep the skyline below the existing Alatau panorama.
export const heroCitySites: readonly Site[] = [
	["ArqaAtrium", 30, 20.4, -3.25, -1.24, 1],
	["ArbatArcade", 20, -17.4, -3.8, 1.26, 1],
	["BronzeTerraces", 54, -23, -12, 1.26, 0.74],
	["BalconyHouse", 74, -21, -11.7, 1.79, 0.8],
	["ArbatArcade", 96, -18.1, -5.4, 1.48, 0.87],
	["BalconyHouse", 115, -27, -11.6, 1.83, 1.08],
	["BronzeTerraces", 145, -22, -12, 1.29, 0.79],
	["BalconyHouse", 156, 22.4, -11.5, -1.34, 0.65],
	// Set-back court blocks fill the low gap between the promenade and foothills.
	["EsentaiCourt", 56, -35, -11.7, 0.53, 0.95],
	["EsentaiCourt", 68, 33, -11.9, -1.03, 0.81],
	["EsentaiCourt", 80, -44, -11.85, 0.25, 0.98],
	["EsentaiCourt", 94, -44, -11.8, -0.42, 0.89],
	// Detached courtyard blocks stand on the lower city datum, behind the
	// race frontage. Align their hips and street walls with a district grid.
	["AlmalyMews", 6, -28, -12.05, 0.01, 0.9],
	["AlmalyMews", 238, -52, -11.97, -0.06, 1.06],
	["AlmalyMews", 30, -35, -12.43, -0.11, 0.78],
	["AlmalyMews", 38, -46, -12.71, 0.06, 1.15],
	["AlmalyMews", 42, -21, -12.85, 1.76, 1],
	["AlmalyMews", 46, -48, -12.99, 1.79, 0.92],
	["AlmalyMews", 28, -61, -12.36, -0.1, 1.09],
	["AlmalyMews", 4, -69, -12.04, 0.06, 0.85],
	["AlmalyMews", 38, -71, -12.71, 0.06, 0.9],
	["AlmalyMews", 52, -66, -13.21, 0.43, 1.06],
	["AlmalyMews", 62, -51, -13.64, 0.68, 0.78],
	["AlmalyMews", 232, -75, -11.88, -0.21, 1.15],
	["AlmalyMews", 166, -50, -11.92, -2.81, 0.85],
	["AlmalyMews", 126, -45, -13.74, 3.02, 0.9],
	["AlmalyMews", 152, -57, -12.57, 3.27, 1.06],
	["AlmalyMews", 86, -57, -14.81, 1.8, 0.78],
	["AlmalyMews", 100, -57, -14.89, 2.36, 1.15],
	["AlmalyMews", 158, 33, -12.28, -1.45, 1],
	["AlmalyMews", 82, 19, -14.7, 3.16, 0.92],
	["AlmalyMews", 224, -62, -11.74, -0.6, 0.85],
	["SteppeElm", 12, 13.6, -2.7, 2.32, 0.83],
	["SteppeElm", 68, 15.4, -2.5, 0.65, 1.04],
	["SteppeElm", 98, 14.2, -2.9, 1.80, 0.91],
	["SteppeElm", 9, -13.8, -2.8, 0.9, 1.13],
	["SteppeElm", 43, -12.5, -3.1, 1.8, 1.12],
	["SteppeElm", 51, 14.4, -3.0, 3.0, 0.97],
	["SteppeElm", 62, -13.0, -3.2, 0.4, 1.09],
	["SteppeElm", 76, -13, -2.8, 2.1, 1.17],
	["SteppeElm", 87, -13.8, -3.1, 0.8, 1.03],
	["SteppeElm", 109, -11.8, -3.0, 2.9, 0.91],
	["SteppeElm", 130, -14, -2.4, 0.2, 1.02],
	["SteppeElm", 147, -11.8, -3.1, 2.7, 0.95],
];

export function addRushHeroCity(
	scene: T.Scene,
	place: Place,
	redraw: (castersChanged: boolean) => void,
) {
	let cancelled = false;
	const batches = cityBatches();
	new GLTFLoader().load(
		"/rush-art/hero-city.glb",
		({ scene: source }) => {
			const materials = new Set<T.Material>();
			const glass = rushDiagnosticEnabled("glass");
			const origin = new T.Object3D();
			const loader = new T.TextureLoader();
			const loadMap = (url: string, changesDepth = false) => {
				const texture = loader.load(url, () => {
					if (!cancelled) redraw(changesDepth);
				});
				texture.colorSpace = T.SRGBColorSpace;
				texture.flipY = false;
				texture.anisotropy = 4;
				return texture;
			};
			const vegetation = rushDiagnosticEnabled("vegetation");
			const buildings = rushDiagnosticEnabled("buildings");
			const foliage = !cancelled && vegetation ? loadMap("/rush-art/elm-recovered.webp", true) : null;
			// Existing original retail photograph is used *inside* selected
			// rooms, behind GLB stock, handrails, mullions and clear glass.
			const retail = !cancelled && buildings ? loadMap("/rush-art/street-windows.webp") : null;
			source.updateMatrixWorld(true);
			for (const model of source.children) {
				const enabled = model.name === "SteppeElm" ? vegetation : buildings;
				const sites = heroCitySites.filter(([name]) => name === model.name);
				model.traverse((part) => {
					if (!(part instanceof T.Mesh) || Array.isArray(part.material)) return;
					materials.add(part.material);
					if (cancelled || !enabled || !sites.length) {
						part.geometry.dispose();
						return;
					}
					const original = part.material;
					// Glass retains physical speculars. Opaque facades use the offline
					// vertex tones and sun/fill lights; signs need no lighting shader.
					const shopGlass = original.name === "Low iron shopfront";
					if (shopGlass && !glass) {
						part.geometry.dispose();
						return;
					}
					const display = original.name === "Lit retail interior";
					if (display && model.name === "ArqaAtrium") {
						// Lift the occupied lower arcade casts, not the roof glass,
						// sign, or upper windows. Same authored panes and draw call.
						const positions = part.geometry.getAttribute("position");
						const colors = part.geometry.getAttribute("color");
						for (let i = 0; i < colors.count; i++) {
							const gain = 1 + 0.34 * (1 - T.MathUtils.smoothstep(positions.getY(i), 2.7, 4.6));
							colors.setXYZ(i, colors.getX(i) * gain, colors.getY(i) * gain, colors.getZ(i) * gain);
						}
					}

					const court = original.name === "Courtyard masonry and windows";
					const material = court
						? new T.MeshLambertMaterial({ map: retail, vertexColors: true })
						: display
						? new T.MeshBasicMaterial({
								map: retail,
								vertexColors: true,
								color: 0xfff0d8,
							})
						: shopGlass
							? new T.MeshStandardMaterial({
									color: 0xa6c5d3,
									metalness: 0.52,
									roughness: 0.13,
									transparent: true,
									opacity: 0.23,
									depthWrite: false,
									envMapIntensity: 1.1,
								})
							: original.name === "Architectural light"
								? new T.MeshBasicMaterial({
										vertexColors: true,
										toneMapped: false,
									})
								: original.name === "Mineral and oak"
									? new T.MeshLambertMaterial({ vertexColors: true })
									: original.name === "Elm leaf sprays"
										? new T.MeshLambertMaterial({
												map: foliage,
												vertexColors: true,
												alphaTest: 0.35,
												side: T.DoubleSide,
											})
										: new T.MeshStandardMaterial({
												vertexColors: true,
												metalness: 0.46,
												roughness: 0.21,
												envMapIntensity: 1.05,
											});
					// Keep full per-fragment coatings on both hero storefronts.
					if (model.name === "BronzeTerraces" || model.name === "BalconyHouse" || model.name === "EsentaiCourt") {
						if (material instanceof T.MeshLambertMaterial || material instanceof T.MeshStandardMaterial)
							facadeProbe(material, model.name === "EsentaiCourt");
					}
					const batch = new T.InstancedMesh(
						part.geometry,
						material,
						sites.length,
					);
					batch.name = `${model.name}:${original.name}`;
					// The one cached district sun can be refreshed as district assets
					// stream in. Single-surface glass and emissive fixtures don't occlude it.
					if (
						!shopGlass &&
						!display &&
						original.name !== "Architectural light"
					) {
						batch.userData.rushSunCaster = true;
						batch.castShadow = true;
						batch.receiveShadow = true;
					}
					for (const [
						index,
						[, meter, offset, base, yaw, scale],
					] of sites.entries()) {
						place(origin, meter, offset, base);
						origin.rotateY(yaw);
						origin.scale.setScalar(scale);
						origin.updateMatrix();
						batch.setMatrixAt(
							index,
							new T.Matrix4().multiplyMatrices(origin.matrix, part.matrixWorld),
						);
					}
					batch.computeBoundingSphere();
					scene.add(batch);
					if (!shopGlass) {
						const windowLod = original.name === "Glazed ceramic and spandrel" &&
							(model.name === "BronzeTerraces" || model.name === "BalconyHouse");
						batches.add(batch, windowLod ? prepareWindowLod(batch.geometry) : undefined);
					}
				});
			}
			for (const material of materials) material.dispose();
			if (!cancelled) redraw(true);
		},
		undefined,
		(error) => {
			if (!cancelled)
				console.warn("Almaty Rush: hero city could not load", error);
		},
	);
	return { update: batches.frame, dispose: () => { cancelled = true; } };
}
