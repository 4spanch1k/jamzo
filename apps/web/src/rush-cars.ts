import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type RacerVisual = { car: T.Group; flame: T.Group };

const palette = [0x135be3, 0xd71a35, 0xf3ab17, 0x218f3c];
const plumeColors = [0x3eabff, 0xff5672, 0xffb62f, 0x50ee7f];
const rotate = new T.Matrix4().makeRotationY(Math.PI);

type CoupeBatch = {
	source: string;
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
		metalness: 0.37,
		roughness: 0.255,
		clearcoat: 0.93,
		clearcoatRoughness: 0.16,
		envMapIntensity: 0.72,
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
				);
		};
		enamel.customProgramCacheKey = () => "rush-coupe-double-pinstripe-v1";
	}
	return enamel;
}

function coupeBatches(scene: T.Object3D) {
	scene.updateMatrixWorld(true);
	const parts = new Map<
		string,
		{ geometry: T.BufferGeometry[]; material: T.Material }
	>();
	const matrix = new T.Matrix4();
	scene.traverse((object) => {
		if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
		// A flush deck is closer to the reference than the oversized racing wing.
		// Dark tinted glazing makes the model's unseen seats and cockpit redundant.
		if (/^(spoiler_|seat_|dashboard|steering_wheel)/.test(object.name)) return;
		const source = object.material.name;
		let batch = parts.get(source);
		if (!batch) {
			let material = object.material.clone();
			if (source === "Glass")
				material = new T.MeshPhysicalMaterial({
					color: 0x101624,
					metalness: 0.23,
					roughness: 0.23,
					clearcoat: 0.67,
					clearcoatRoughness: 0.15,
					envMapIntensity: 0.73,
				});
			else if (source === "Taillight")
				material = new T.MeshBasicMaterial({
					color: 0xff4424,
					toneMapped: false,
				});
			else if (source === "Headlight")
				material = new T.MeshBasicMaterial({
					color: 0xffeee1,
					toneMapped: false,
				});
			else material.side = T.FrontSide;
			batch = { geometry: [], material };
			parts.set(source, batch);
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
		// One draw per material per car, regardless of how many authored details share it.
		if (source === "Taillight") {
			for (const sign of [-1, 1]) {
				const segment = geometry.clone();
				segment.scale(0.42, 1.18, 1);
				segment.translate(sign * 0.47, -0.11, 0.012);
				batch.geometry.push(segment);
			}
			geometry.dispose();
		} else batch.geometry.push(geometry);
	});

	const batches: CoupeBatch[] = [];
	for (const [source, { geometry, material }] of parts) {
		const combined = mergeGeometries(geometry);
		for (const part of geometry) part.dispose();
		if (!combined) {
			material.dispose();
			continue;
		}
		combined.computeBoundingSphere();
		batches.push({ source, geometry: combined, material });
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
	const indices: number[] = [];
	for (const x of [-0.38, 0.38]) {
		// Two intersecting fins per jet remain visible near the road or in chase cam.
		for (const [dx, dy] of [
			[0.21, 0],
			[0, 0.155],
		]) {
			const base = positions.length / 3;
			positions.push(
				x - dx * 0.55,
				0.34 - dy * 0.55,
				2.36,
				x + dx * 0.55,
				0.34 + dy * 0.55,
				2.36,
				x - dx,
				0.28 - dy,
				5.62,
				x + dx,
				0.28 + dy,
				5.62,
			);
			uv.push(0, 0, 1, 0, 0, 1, 1, 1);
			indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
		}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	geometry.setIndex(indices);
	return geometry;
}

function plateTexture() {
	const sign = document.createElement("canvas");
	sign.width = 96;
	sign.height = 32;
	const ctx = sign.getContext("2d");
	if (ctx) {
		ctx.fillStyle = "#cfd4dc";
		ctx.fillRect(0, 0, 96, 32);
		ctx.fillStyle = "#163060";
		ctx.fillRect(0, 0, 15, 32);
		ctx.fillStyle = "#f5ebbf";
		ctx.fillRect(4, 6, 7, 4);
		ctx.fillStyle = "#242731";
		ctx.font = "bold 17px monospace";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("ALM 02", 55, 17);
	}
	const texture = new T.CanvasTexture(sign);
	texture.colorSpace = T.SRGBColorSpace;
	return texture;
}

function rearGlowGeometry() {
	// Only a faint halo around each LED; the geometry itself stays crisp even on
	// low-power targets where the main scene has no full-screen bloom.
	const left = new T.PlaneGeometry(0.54, 0.17).translate(-0.47, 0.74, 2.245);
	const right = new T.PlaneGeometry(0.54, 0.17).translate(0.47, 0.74, 2.245);
	const result = mergeGeometries([left, right]);
	left.dispose();
	right.dispose();
	return result;
}

function rearGlowTexture() {
	const w = 32;
	const pixels = new Uint8Array(w * w * 4);
	for (let y = 0; y < w; y++) {
		for (let x = 0; x < w; x++) {
			const dx = (x + 0.5) / (w / 2) - 1;
			const dy = (y + 0.5) / (w / 2) - 1;
			const i = 4 * (y * w + x);
			pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
			pixels[i + 3] = Math.round(Math.max(0, 1 - dx * dx - dy * dy) ** 2 * 115);
		}
	}
	const texture = new T.DataTexture(pixels, w, w);
	texture.magFilter = T.LinearFilter;
	texture.minFilter = T.LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

// Source model: «Sports Coupe (red)», WillItBlender, CC0-1.0.
// Origin/license also embedded in rush-art/coupe.glb by the original acquisition.
export function installRushCarModels(
	cars: readonly RacerVisual[],
	onReady: () => void,
): () => void {
	let disposed = false;
	const original = cars.map(({ car, flame }) => ({
		body: car.children.filter((object) => object !== flame),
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
				const batches = coupeBatches(scene);
				const jets = plumeGeometry();
				const jetMap = boostTexture();
				const leds = rearGlowGeometry();
				const glowMap = rearGlowTexture();
				const plateMap = plateTexture();
				const plateGeometry = new T.PlaneGeometry(0.3, 0.1).translate(
					0,
					0.51,
					2.251,
				);
				const plate = new T.MeshStandardMaterial({
					map: plateMap,
					color: 0xd5d8e5,
					roughness: 0.62,
				});
				geometries.add(plateGeometry);
				materials.add(plate);
				textures.add(plateMap);
				const glow = new T.MeshBasicMaterial({
					color: 0xe23811,
					map: glowMap,
					transparent: true,
					blending: T.AdditiveBlending,
					depthWrite: false,
					toneMapped: false,
				});
				geometries.add(jets);
				if (leds) geometries.add(leds);
				textures.add(jetMap);
				textures.add(glowMap);
				materials.add(glow);
				for (const batch of batches) {
					geometries.add(batch.geometry);
					materials.add(batch.material);
				}
				if (!batches.some(({ source }) => source === "Paint_Red")) {
					release();
					return;
				}

				cars.forEach(({ car, flame }, i) => {
					const coupe = new T.Group();
					coupe.name = "rush-coupe";
					const teamEnamel = paint(
						palette[i % palette.length],
						i === 0 || i === 1,
					);
					const nitro = new T.MeshBasicMaterial({
						color: plumeColors[i % plumeColors.length],
						map: jetMap,
						side: T.DoubleSide,
						transparent: true,
						blending: T.AdditiveBlending,
						depthWrite: false,
						toneMapped: false,
					});
					materials.add(teamEnamel);
					materials.add(nitro);
					for (const { source, geometry, material } of batches)
						coupe.add(
							new T.Mesh(
								geometry,
								source === "Paint_Red" ? teamEnamel : material,
							),
						);
					if (leds) coupe.add(new T.Mesh(leds, glow));
					coupe.add(new T.Mesh(plateGeometry, plate));
					const exhaust = new T.Mesh(jets, nitro);
					flame.add(exhaust);
					car.add(coupe);
					added.push(coupe, exhaust);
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
