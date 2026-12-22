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
const plumeColors = [0x2294ff, 0xff3b5c, 0xffaf20, 0x30e96c];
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

function paint(color: number, team: number) {
	const enamel = new T.MeshPhysicalMaterial({
		color,
		metalness: 0.49,
		roughness: 0.26,
		clearcoat: 1,
		clearcoatRoughness: 0.105,
		envMapIntensity: 1.0,
		ior: 1.52,
	});
	// Automotive vinyl follows the actual body and roof surfaces. The dark glass is
	// a separate batch, so the stripes break naturally instead of painting the window.
	enamel.onBeforeCompile = (shader) => {
		shader.uniforms.uRushLivery = { value: team };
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
				"#include <common>\nvarying vec3 vRushPaint; uniform float uRushLivery;",
			)
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
          float band=abs(abs(vRushPaint.x)-.155), width=.056;
          float gate=smoothstep(.50,.52,vRushPaint.y);
          vec3 vinyl=vec3(.91,.93,.98);
          if(uRushLivery > .5 && uRushLivery < 1.5){
            // Asymmetric pale graphite offset pinstripes along the supercar's engine cover.
            band=min(abs(vRushPaint.x-.27),abs(vRushPaint.x-.326)+.008);
            width=.020;vinyl=vec3(.36,.39,.42);gate=smoothstep(.57,.60,vRushPaint.y);
          }else if(uRushLivery>1.5 && uRushLivery<2.5){
            // Satin charcoal twin stripes, broad on the muscle car's long hood.
            band=abs(abs(vRushPaint.x)-.267);width=.104;vinyl=vec3(.024,.030,.041);
          }else if(uRushLivery>2.5){
            // Japanese tuner: ivory sill stripe sweeps upward over the rear quarter.
            float h=.38+.10*smoothstep(-.64,1.20,vRushPaint.z);
            band=min(abs(vRushPaint.y-h),abs(vRushPaint.y-h-.05)+.009);
            width=.019;gate=smoothstep(.72,.81,abs(vRushPaint.x));
            vinyl=vec3(.76,.85,.80);
          }
          float aa=clamp(fwidth(band),.002,.045);
          float decal=(1.-smoothstep(width-aa,width+aa,band))*gate;
          diffuseColor.rgb=mix(diffuseColor.rgb,vinyl,decal);`,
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
	enamel.customProgramCacheKey = () => "rush-v5-four-coachwork-liveries";
	return enamel;
}

export const rushCoachwork = ["gt", "red", "yellow", "green"] as const;
type TeamShape = (typeof rushCoachwork)[number];

// All four designs share the original mounting points, imported running gear and exhaust bores.
// Blender authors the complete coachwork; team colours never select a different physics body.
function selectPart(
	name: string,
	team: TeamShape,
	detail: boolean,
	distant: boolean,
) {
	const wheel = /^wheel_[fr][lr]_/.test(name);
	if (distant && wheel && !/_(tire|rim_barrel|hubcap)$/.test(name))
		return false;
	if (team === "gt") {
		if (name.startsWith("v5_")) return false;
		return (
			detail ||
			/^(?:car_body|mirror_[lr]|fastback_(?:BlackTrim|Paint_Red|Glass)|front_splitter|venturi_valance|wheel_[fr][lr]_(?:tire|rim_barrel))$/.test(
				name,
			)
		);
	}
	if (wheel)
		return !/_spoke/.test(name) && (detail || /_(tire|rim_barrel)$/.test(name));
	if (name.startsWith("rolled_exhaust_")) return detail;
	const prefix = `v5_${team}_`;
	if (!name.startsWith(prefix)) return false;
	const part = name.slice(prefix.length);
	if (part.startsWith("forgedwheel")) return detail && !distant;
	if (
		distant &&
		/^(?:shutline|seat|hood_gill|diffuser|wing_stay|tag|engine_louver|engine_panel_line|dash|door_latch|mirror_glint|valance_centre|bumper_outboard)/.test(part)
	)
		return false;
	return (
		detail ||
		/^(?:shell|canopy_|splitter|undertray|rear_wing|endplate|ducktail|flying_buttress|hood_scoop)/.test(
			part,
		)
	);
}

export function coupeBatches(
	scene: T.Object3D,
	details = true,
	team: TeamShape = "gt",
	distant = false,
) {
	scene.updateMatrixWorld(true);
	const parts = new Map<
		string,
		{ geometry: T.BufferGeometry[]; material: T.Material; wheel: boolean }
	>();
	const matrix = new T.Matrix4();
	scene.traverse((object) => {
		if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
		if (!selectPart(object.name, team, details, distant)) return;
		const source = object.material.name;
		const wheel = /^wheel_[fr][lr]_|^v5_(?:red|green|yellow)_forgedwheel/.test(
			object.name,
		);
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
		} else if (team !== "gt" && object.name.startsWith("rolled_exhaust_")) {
			// The retained outlet bore is aligned to the existing jet origin, not extended past the shorter valance.
			const pos = geometry.getAttribute("position");
			for (let k = 0; k < pos.count; k++)
				pos.setZ(k, 2.18 + (pos.getZ(k) - 2.18) * 0.57);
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

function plumeGeometry() {
	const positions: number[] = [];
	const uv: number[] = [];
	const intensity: number[] = [];
	const indices: number[] = [];
	for (const x of [-0.38, 0.38]) {
		// Two intersecting fins per jet remain visible near the road or in chase cam.
		for (const [dx, dy, height, start, end, width, brightness] of [
			[0.37, 0, 0.338, 2.18, 6.24, 0.49, 1],
			[0, 0.24, 0.338, 2.18, 6.24, 0.49, 1],
			// A wider dim streak on the asphalt, in the same draw as the two jets.
			[1.1, 0, 0.025, 2.1, 6.52, 0.83, 0.22],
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
				const garages = rushCoachwork.map((team) => ({
					near: coupeBatches(scene, details, team),
					far: coupeBatches(scene, details, team, true),
				}));
				const glass = rushDiagnosticEnabled("glass");
				const jets = plumeGeometry();
				const jetMap = new T.TextureLoader().load(
					"/rush-art/feel-jets.webp",
					() => {
						if (!disposed) onReady();
					},
				);
				jetMap.colorSpace = T.SRGBColorSpace;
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
				for (const batch of garages.flatMap(({ near, far }) => [
					...near,
					...far,
				])) {
					geometries.add(batch.geometry);
					materials.add(batch.material);
				}
				if (
					garages.some(
						({ near }) => !near.some(({ source }) => source === "Paint_Red"),
					)
				) {
					release();
					return;
				}

				cars.forEach(({ chassis, wheels, inputs, flame }, i) => {
					const shape = rushCoachwork[i % rushCoachwork.length];
					const spec = garages[i % garages.length];
					const bodyLOD = new T.LOD(),
						axleLOD = new T.LOD();
					bodyLOD.name = `rush-body-lod-${shape}`;
					axleLOD.name = `rush-axle-lod-${shape}`;
					const buildLevel = (batches: CoupeBatch[], far: boolean) => {
						const coupe = new T.Group(),
							axles = new T.Group();
						coupe.name = far ? "rush-coupe-far" : "rush-coupe";
						const teamEnamel = paint(
							palette[i % palette.length],
							i % palette.length,
						);
						materials.add(teamEnamel);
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
								if (shape !== "gt") glazing.color.setHex(0x172e3e);
								glazing.onBeforeCompile = (shader) => {
									shader.fragmentShader = shader.fragmentShader.replace(
										"#include <opaque_fragment>",
										`diffuseColor.a=mix(${shape === "gt" ? ".45" : ".77"},.93,pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.7));
#include <opaque_fragment>`,
									);
								};
								glazing.customProgramCacheKey = () =>
									shape === "gt" ? "gt-glazing" : "coached-glazing";
								lampSpecular(glazing, inputs);
								finish = glazing;
								materials.add(glazing);
							}
							const mesh = new T.Mesh(geometry, finish);
							mesh.receiveShadow = !finish.transparent;
							(wheel ? axles : coupe).add(mesh);
						}
						const fasciaMesh = new T.Mesh(fascia, fasciaMaterial);
						fasciaMesh.visible = details && shape === "gt";
						fasciaMesh.receiveShadow = true;
						coupe.add(fasciaMesh);
						const distance = far ? 53 : 0;
						bodyLOD.addLevel(coupe, distance, 0.12);
						axleLOD.addLevel(axles, distance, 0.12);
					};
					buildLevel(spec.near, false);
					buildLevel(spec.far, true);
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
					exhaustOptics(nitro, inputs, i);
					materials.add(nitro);
					const exhaust = new T.Mesh(jets, nitro);
					flame.add(exhaust);
					chassis.add(bodyLOD);
					wheels.add(axleLOD);
					added.push(bodyLOD, axleLOD, exhaust);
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
