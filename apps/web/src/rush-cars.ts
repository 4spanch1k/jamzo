import * as T from "three";
import { rushDiagnosticEnabled } from "./rush-diagnostics";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import {
	type coupeInputs,
	exhaustOptics,
	lampSpecular,
	wheelMaterial,
} from "./rush-coupe-optics";

type RacerVisual = {
	chassis: T.Group;
	wheels: T.Group;
	flame: T.Group;
	inputs: ReturnType<typeof coupeInputs>;
};

const palette = [0x1457d3, 0xcf182e, 0xf3aa11, 0x22903d];
const plumeColors = [0x3eabff, 0xff5672, 0xffb62f, 0x50ee7f];
const rotate = new T.Matrix4().makeRotationY(Math.PI);

type CoupeBatch = {
	source: string;
	wheel: boolean;
	geometry: T.BufferGeometry;
	material: T.Material;
};

function destroyScene(scene: T.Object3D) {
	const geometries = new Set<T.BufferGeometry>();
	const materials = new Set<T.Material>();
	scene.traverse((part) => {
		if (!(part instanceof T.Mesh)) return;
		geometries.add(part.geometry);
		for (const material of Array.isArray(part.material)
			? part.material
			: [part.material])
			materials.add(material);
	});
	for (const geometry of geometries) geometry.dispose();
	for (const material of materials) material.dispose();
}

function paint(color: number, striped: boolean) {
	const enamel = new T.MeshPhysicalMaterial({
		color,
		metalness: 0.49,
		roughness: 0.26,
		clearcoat: 1,
		clearcoatRoughness: 0.105,
		envMapIntensity: 1.0,
		ior: 1.52,
	});
	if (striped) {
		// Automotive vinyl follows the actual body and roof surfaces. The dark glass is
		// a separate batch, so the stripes break naturally instead of painting the window.
		enamel.onBeforeCompile = (shader) => {
			shader.vertexShader = shader.vertexShader
				.replace(
					"#include <common>",
					"#include <common>\nvarying vec3 vRushPaint;",
				)
				.replace(
					"#include <begin_vertex>",
					"#include <begin_vertex>\nvRushPaint = position;",
				);
			shader.fragmentShader = shader.fragmentShader
				.replace(
					"#include <common>",
					"#include <common>\nvarying vec3 vRushPaint;",
				)
				.replace(
					"#include <color_fragment>",
					`#include <color_fragment>
          float band = abs(abs(vRushPaint.x) - 0.155);
          float aa = max(fwidth(band), .003);
          float decal = (1.0 - smoothstep(.056 - aa, .056 + aa, band))
            * smoothstep(.50, .52, vRushPaint.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.91, .93, .98), decal);`,
				)
				.replace(
					"#include <roughnessmap_fragment>",
					"#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.35,decal);",
				)
				.replace(
					"#include <metalnessmap_fragment>",
					"#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.015,decal);",
				);
		};
		enamel.customProgramCacheKey = () => "rush-coupe-double-pinstripe-v1";
	}
	return enamel;
}

export function coupeBatches(scene: T.Object3D, details = true) {
	scene.updateMatrixWorld(true);
	const parts = new Map<
		string,
		{ geometry: T.BufferGeometry[]; material: T.Material; wheel: boolean }
	>();
	const matrix = new T.Matrix4();
	scene.traverse((object) => {
		if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
		if (!details && !/^(?:car_body|mirror_[lr]|fastback_(?:BlackTrim|Paint_Red|Glass)|front_splitter|venturi_valance|wheel_[fr][lr]_(?:tire|rim_barrel))$/.test(object.name)) return;
		const source = object.material.name;
		const wheel = /^wheel_[fr][lr]_/.test(object.name);
		const key = source;
		let batch = parts.get(key);
		if (!batch) {
			let material: T.Material;
			if (source === "Glass")
				// Opaque bodywork already closes the lower cabin. Only the single
				// canopy pass needs alpha to expose the actual headrests and shelf.
				material = new T.MeshStandardMaterial({
					color: 0x23374e,
					metalness: 0.055,
					roughness: 0.085,
					envMapIntensity: 0.85,
					transparent: true,
					opacity: 0.64,
					depthWrite: false,
				});
			else if (source === "Headlight")
				material = new T.MeshBasicMaterial({
					color: 0xfff6e6,
					toneMapped: false,
				});
			else {
				material = object.material.clone();
				material.side = T.FrontSide;
			}
			batch = { geometry: [], material, wheel: false };
			parts.set(key, batch);
		}
		const geometry = object.geometry.clone();
		// Materials use no maps, so unused UV/custom streams need not match or upload.
		for (const attr of Object.keys(geometry.attributes))
			if (attr !== "position" && attr !== "normal")
				geometry.deleteAttribute(attr);
		if (!geometry.index) {
			const count = geometry.getAttribute("position").count;
			geometry.setIndex(Array.from({ length: count }, (_, i) => i));
		}
		if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
		geometry.applyMatrix4(matrix.multiplyMatrices(rotate, object.matrixWorld));
		if (object.name === "car_body") {
			// Flare the quarters over the tires while keeping the deck/hood vinyl centered.
			const vertex = geometry.getAttribute("position");
			for (let i = 0; i < vertex.count; i++) {
				const x = vertex.getX(i);
				const y = vertex.getY(i);
				const z = vertex.getZ(i);
				const axle = (Math.abs(z) - 1.4) / 0.53;
				const arch =
					Math.exp(-axle * axle) * T.MathUtils.smoothstep(y, 0.35, 0.64);
				const shoulder = T.MathUtils.smoothstep(Math.abs(x), 0.48, 0.72);
				vertex.setX(i, x + Math.sign(x) * (0.072 + 0.145 * arch) * shoulder);
			}
		} else if (/^wheel_[fr][lr]_/.test(object.name)) {
			// glTF's original left wheels are on positive X after the half turn.
			// The original tires stand proud of its low front hood. Keep them
			// round and ride on the same contact plane, but tuck under that bodywork.
			const axleZ = object.name[6] === "f" ? -1.4 : 1.4;
			geometry.translate(0, 0, -axleZ);
			geometry.scale(1, 0.84, 0.84);
			geometry.translate(object.name[7] === "l" ? -0.145 : 0.145, 0, axleZ);
		}
		// Mixed trim/wheel materials keep one draw: tag only the vertices that follow
		// the unsprung axles. A single byte avoids four extra draws per car.
		batch.wheel ||= wheel;
		geometry.setAttribute(
			"rushWheel",
			new T.Uint8BufferAttribute(
				new Uint8Array(geometry.getAttribute("position").count).fill(
					wheel ? 1 : 0,
				),
				1,
			),
		);
		batch.geometry.push(geometry);
	});

	const batches: CoupeBatch[] = [];
	for (const [source, { geometry, material, wheel }] of parts) {
		const combined = mergeGeometries(geometry);
		for (const part of geometry) part.dispose();
		if (!combined) {
			material.dispose();
			continue;
		}
		if (!wheel) combined.deleteAttribute("rushWheel");
		combined.computeBoundingSphere();
		batches.push({
			source,
			wheel,
			geometry: combined,
			material,
		});
	}
	return batches;
}

function boostTexture() {
	const w = 32;
	const h = 128;
	const pixels = new Uint8Array(w * h * 4);
	for (let y = 0; y < h; y++) {
		const t = y / (h - 1);
		for (let x = 0; x < w; x++) {
			const dx = Math.abs((x + 0.5) / (w / 2) - 1);
			const decay = (1 - t) ** 1.6;
			const shell = Math.exp(-(dx ** 2) / (0.12 + t * 0.13)) * 0.68;
			const core = Math.exp(-(dx ** 2) / 0.023) * decay * 0.46;
			const k = 4 * (y * w + x);
			pixels[k] = pixels[k + 1] = pixels[k + 2] = 255;
			pixels[k + 3] = Math.round(
				255 * Math.min(1, (shell + core) * decay * Math.min(t * 30, 1)),
			);
		}
	}
	const texture = new T.DataTexture(pixels, w, h);
	texture.magFilter = T.LinearFilter;
	texture.minFilter = T.LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

function plumeGeometry() {
	const positions: number[] = [];
	const uv: number[] = [];
	const intensity: number[] = [];
	const indices: number[] = [];
	for (const x of [-0.38, 0.38]) {
		// Two intersecting fins per jet remain visible near the road or in chase cam.
		for (const [dx, dy, height, start, end, width, brightness] of [
			[0.21, 0, 0.338, 2.31, 5.62, 0.38, 1],
			[0, 0.155, 0.338, 2.31, 5.62, 0.38, 1],
			// A wider dim streak on the asphalt, in the same draw as the two jets.
			[0.55, 0, 0.015, 2.14, 5.2, 0.7, 0.18],
		]) {
			const base = positions.length / 3;
			positions.push(
				x - dx * width,
				height - dy * width,
				start,
				x + dx * width,
				height + dy * width,
				start,
				x - dx,
				height * 0.88 - dy,
				end,
				x + dx,
				height * 0.88 + dy,
				end,
			);
			for (let i = 0; i < 4; i++)
				intensity.push(brightness, brightness, brightness);
			uv.push(0, 0, 1, 0, 0, 1, 1, 1);
			indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
		}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("color", new T.Float32BufferAttribute(intensity, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	geometry.setIndex(indices);
	return geometry;
}

// A shallow, curved insert follows the bumper round both rear quarters. The
// two light guides, inner lens details and plate share one small color atlas.
function rearFasciaGeometry() {
	const positions: number[] = [],
		uv: number[] = [],
		indices: number[] = [];
	const segments = 16;
	for (let i = 0; i <= segments; i++) {
		const u = i / segments,
			t = Math.abs(2 * u - 1);
		const x = (2 * u - 1) * 0.87;
		const z = 2.254 - 0.123 * t ** 3.2;
		const tip = T.MathUtils.smoothstep(t, 0.82, 1);
		positions.push(
			x,
			0.454 + 0.115 * t + 0.045 * tip,
			z,
			x,
			0.738 + 0.018 * t - 0.025 * tip,
			z - 0.012,
		);
		uv.push(u, 0, u, 1);
		if (i < segments) {
			const k = i * 2;
			indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
		}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

// Source model: «Sports Coupe (red)», WillItBlender, CC0-1.0.
// Origin/license also embedded in rush-art/coupe.glb by the original acquisition.
export function installRushCarModels(
	cars: readonly RacerVisual[],
	onReady: () => void,
): () => void {
	let disposed = false;
	const original = cars.map(({ chassis, wheels, flame }) => ({
		body: [
			...chassis.children.filter((object) => object !== flame),
			...wheels.children,
		],
		fire: [...flame.children],
	}));
	const originalParts = original.flatMap(({ body, fire }) =>
		[...body, ...fire].map((object) => [object, object.visible] as const),
	);
	const added: T.Object3D[] = [];
	const geometries = new Set<T.BufferGeometry>();
	const materials = new Set<T.Material>();
	const textures = new Set<T.Texture>();
	const release = () => {
		for (const object of added) object.removeFromParent();
		for (const material of materials) material.dispose();
		for (const geometry of geometries) geometry.dispose();
		for (const texture of textures) texture.dispose();
		for (const [object, visibility] of originalParts)
			object.visible = visibility;
		added.length = 0;
		materials.clear();
		geometries.clear();
		textures.clear();
	};
	new GLTFLoader().load(
		"/rush-art/coupe.glb",
		({ scene }) => {
			try {
				if (disposed) return;
				const details = rushDiagnosticEnabled("vehicleDetails");
				const batches = coupeBatches(scene, details);
				const glass = rushDiagnosticEnabled("glass");
				const jets = plumeGeometry();
				const jetMap = boostTexture();
				const fascia = rearFasciaGeometry();
				const fasciaMap = new T.TextureLoader().load(
					"/rush-art/rear-fascia.webp",
					() => {
						if (!disposed) onReady();
					},
				);
				fasciaMap.colorSpace = T.SRGBColorSpace;
				const fasciaMaterial = new T.MeshStandardMaterial({
					map: fasciaMap,
					metalness: 0.15,
					roughness: 0.28,
				});
				fasciaMaterial.onBeforeCompile = (shader) => {
					shader.fragmentShader = shader.fragmentShader.replace(
						"#include <emissivemap_fragment>",
						`#include <emissivemap_fragment>
					float led=smoothstep(.09,.55,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
					totalEmissiveRadiance+=vec3(1.26,.022,.013)*led;`,
					);
				};
				geometries.add(jets);
				geometries.add(fascia);
				textures.add(jetMap);
				textures.add(fasciaMap);
				materials.add(fasciaMaterial);
				for (const batch of batches) {
					geometries.add(batch.geometry);
					materials.add(batch.material);
				}
				if (!batches.some(({ source }) => source === "Paint_Red")) {
					release();
					return;
				}

				cars.forEach(({ chassis, wheels, inputs, flame }, i) => {
					const coupe = new T.Group(),
						axles = new T.Group();
					coupe.name = "rush-coupe";
					const teamEnamel = paint(
						palette[i % palette.length],
						i === 0 || i === 1,
					);
					const nitro = new T.MeshBasicMaterial({
						color: plumeColors[i % plumeColors.length],
						map: jetMap,
						vertexColors: true,
						forceSinglePass: true,
						side: T.DoubleSide,
						transparent: true,
						blending: T.AdditiveBlending,
						depthWrite: false,
						toneMapped: false,
					});
					exhaustOptics(nitro, inputs);
					materials.add(teamEnamel);
					materials.add(nitro);
					lampSpecular(teamEnamel, inputs);
					for (const { source, wheel, geometry, material } of batches) {
						if (source === "Glass" && !glass) continue;
						let finish = source === "Paint_Red" ? teamEnamel : material;
						if (wheel) {
							finish = wheelMaterial(material, inputs);
							materials.add(finish);
						} else if (
							source === "Glass" &&
							material instanceof T.MeshStandardMaterial
						) {
							const glazing = material.clone();
							glazing.onBeforeCompile = (shader) => {
								shader.fragmentShader = shader.fragmentShader.replace(
									"#include <opaque_fragment>",
									`diffuseColor.a=mix(.45,.90,pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.7));
#include <opaque_fragment>`,
								);
							};
							lampSpecular(glazing, inputs);
							finish = glazing;
							materials.add(glazing);
						}
						const mesh = new T.Mesh(geometry, finish);
						mesh.receiveShadow = !finish.transparent;
						(wheel ? axles : coupe).add(mesh);
					}
					const fasciaMesh = new T.Mesh(fascia, fasciaMaterial);
					fasciaMesh.visible = details;
					fasciaMesh.receiveShadow = true;
					coupe.add(fasciaMesh);
					const exhaust = new T.Mesh(jets, nitro);
					flame.add(exhaust);
					chassis.add(coupe);
					wheels.add(axles);
					added.push(coupe, axles, exhaust);
				});
				for (const [object] of originalParts) object.visible = false;
				onReady();
			} catch {
				release();
			} finally {
				destroyScene(scene);
			}
		},
		undefined,
		() => {
			// The original low-poly cars remain playable without the model.
		},
	);
	return () => {
		disposed = true;
		release();
	};
}
