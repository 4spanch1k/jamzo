import * as T from "three";
import { KTXLoader } from "three/examples/jsm/loaders/KTXLoader.js";

const rad = T.MathUtils.degToRad;

// Both shells share one atlas and draw. They stay in world coordinates; driving
// sideways shifts the apartment roofs against the much more distant Alatau.
export function cityHorizonGeometry() {
	const positions: number[] = [],
		uvs: number[] = [],
		indices: number[] = [];
	const azimuths = [
		...new Set([
			...Array.from({ length: 121 }, (_, i) => -180 + 3 * i),
			-52,
			52,
		]),
	].sort((a, b) => a - b);
	function shell(radius: number, angles: number[], rows: number[]) {
		const base = positions.length / 3;
		for (let i = 0; i < angles.length; i++) {
			for (const yaw of azimuths) {
				const a = rad(yaw - 7);
				positions.push(
					24 + radius * Math.sin(a),
					radius * Math.tan(rad(angles[i])),
					-18 - radius * Math.cos(a),
				);
				const u =
					yaw < -52
						? (yaw + 180) / 512
						: yaw > 52
							? 0.75 + (yaw - 52) / 512
							: 0.5 + yaw / 208;
				uvs.push(u, 1 - (rows[i] + 0.5) / 1024);
			}
			if (i === 0) continue;
			for (let j = 1; j < azimuths.length; j++) {
				const b = base + i * azimuths.length + j,
					a = b - azimuths.length;
				indices.push(a - 1, b, b - 1, a - 1, a, b);
			}
		}
	}
	const farAngles = [-16, 0, 16, 31, 46];
	shell(
		3200,
		farAngles,
		farAngles.map((deg) => ((46 - deg) / 62) * 789),
	);
	shell(350, [-7.6, 5.4], [1023, 800]);
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	return geometry;
}

export function installCityHorizon(
	scene: T.Scene,
	gl: T.WebGLRenderer,
	ready: () => void,
) {
	const material = new T.MeshBasicMaterial({
		fog: false,
		toneMapped: false,
		depthWrite: false,
		depthTest: true,
		alphaTest: 0.42,
	});
	// Draw after opaque streets: their depth rejects hidden sky fragments. Pin this
	// distant shell to the far depth without changing road depth precision.
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader.replace(
			"#include <project_vertex>",
			"#include <project_vertex>\n gl_Position.z = gl_Position.w * 0.99999994;",
		);
	};
	const mesh = new T.Mesh(cityHorizonGeometry(), material);
	mesh.name = "Almaty world horizon";
	mesh.renderOrder = 10000;
	mesh.frustumCulled = false;
	mesh.visible = false;
	scene.add(mesh);
	let disposed = false;

	async function load(): Promise<T.Texture> {
		if (
			gl.extensions.has("WEBGL_compressed_texture_etc") &&
			typeof DecompressionStream !== "undefined"
		) {
			try {
				const loader = new T.FileLoader().setResponseType("arraybuffer");
				const packed = (await loader.loadAsync(
					"/rush-art/city-horizon.ktx.gz",
				)) as ArrayBuffer;
				const stream = new Blob([packed])
					.stream()
					.pipeThrough(new DecompressionStream("gzip"));
				const { mipmaps, width, height } = new KTXLoader().parse(
					await new Response(stream).arrayBuffer(),
					true,
				);
				return new T.CompressedTexture(
					mipmaps,
					width,
					height,
					T.RGBA_ETC2_EAC_Format,
				);
			} catch (error) {
				console.warn("Almaty horizon: falling back to WebP.", error);
			}
		}
		return new T.TextureLoader().loadAsync("/rush-art/city-horizon.webp");
	}
	load()
		.then((map) => {
			if (disposed) {
				map.dispose();
				return;
			}
			map.colorSpace = T.SRGBColorSpace;
			map.minFilter = T.LinearMipmapLinearFilter;
			map.magFilter = T.LinearFilter;
			map.wrapS = T.RepeatWrapping;
			map.needsUpdate = true;
			material.map = map;
			material.needsUpdate = true;
			mesh.visible = true;
			ready();
		})
		.catch((error) =>
			console.warn("Almaty horizon unavailable; using neutral sky.", error),
		);
	// Circuit releases geometry, material and loaded textures during its traversal.
	return () => {
		disposed = true;
	};
}
