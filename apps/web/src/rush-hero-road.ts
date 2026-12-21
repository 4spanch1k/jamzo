import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

// The chase view sees pavement behind the starting line as well as in front.
export const roadStart = -18;
export const roadEnd = 160.5;
const localMeter = (meter: number) =>
	meter >= lapLength + roadStart ? meter - lapLength : meter;
function insideChart(meter: number, margin: number) {
	const m = localMeter(meter);
	return (
		(m > roadStart + margin && m < roadEnd - margin) ||
		(m > roadEnd + margin && m < lapLength + roadStart - margin)
	);
}
export const hasBakedMarking = (meter: number) => insideChart(meter, 1.9);
export const hasBakedLamp = (meter: number) => insideChart(meter, 4.5);

// Separate atlas charts share positions and UV phase, but Three's per-mesh
// normal accumulation cannot see the adjoining triangles. Weld only normals;
// keep independent UV charts, disjoint draw ranges and both depth receivers.
export function stitchRoadNormals(
	first: T.BufferGeometry,
	second: T.BufferGeometry,
) {
	const a = first.getAttribute("normal"),
		b = second.getAttribute("normal");
	const n = new T.Vector3(),
		other = new T.Vector3();
	for (let side = 0; side < 2; side++) {
		for (const [i, j] of [
			[a.count - 2 + side, side],
			[side, b.count - 2 + side],
		]) {
			n.fromBufferAttribute(a, i)
				.add(other.fromBufferAttribute(b, j))
				.normalize();
			a.setXYZ(i, n.x, n.y, n.z);
			b.setXYZ(j, n.x, n.y, n.z);
		}
	}
}

function bakedRoad(
	loader: T.TextureLoader,
	normal: T.Texture,
	prefix: string,
	start: number,
	end: number,
	redraw: () => void,
) {
	// The recovered return bake covers 61.5 m, not a kilometre. An odd number of
	// mirrored tiles preserves both previously matched seam ends and texel density.
	const repeats = prefix === "return-tarmac"
		? Math.max(1, 2 * Math.round(((end - start) / 61.5 - 1) / 2) + 1)
		: 1;
	const atlas = (file: string) => {
		const texture = loader.load(`/rush-art/${file}.webp`, redraw);
		if (repeats > 1) texture.wrapT = T.MirroredRepeatWrapping;
		texture.repeat.set(5 / 14.4, (5 * repeats) / (end - start));
		texture.offset.y = (-start * repeats) / (end - start);
		texture.anisotropy = 4;
		return texture;
	};
	const surface = atlas(prefix);
	surface.colorSpace = T.SRGBColorSpace;
	const lighting = atlas(prefix + "-light");
	lighting.channel = 0;
	const road = new T.MeshStandardMaterial({
		name: "Almaty / sun-worn asphalt",
		map: surface,
		normalMap: normal,
		normalScale: new T.Vector2(0.5, 0.5),
		lightMap: lighting,
		metalness: 0,
	});
	road.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader
			.replace(
				"#include <roughnessmap_fragment>",
				"float roughnessFactor = diffuseColor.a; diffuseColor.a = 1.0;",
			)
			// The RGB bake contains cosine-weighted sky, one diffuse bounce and local
			// lamp/neon pools. Alpha stores sun visibility from real world geometry.
			.replace(
				"#include <lights_fragment_maps>",
				`
				vec4 bake = texture2D(lightMap, vLightMapUv);
				reflectedLight.directDiffuse *= bake.a;
				reflectedLight.directSpecular *= bake.a;
				vec3 districtBounce = 2.0 * bake.rgb * bake.rgb;
				// Keep part of the scene hemisphere at grazing angles. Direct-sun
				// occlusion must not extinguish the reflected sunset horizon.
				irradiance = irradiance * 0.44 + districtBounce;
				radiance += irradiance * 0.7;
				float grazing = 1.0 - saturate(dot(geometryViewDir, geometryNormal));
				radiance += vec3(0.48, 0.28, 0.19) * grazing * grazing * (1.0 - 0.5 * roughnessFactor);
				vec3 pools = max(districtBounce - vec3(0.42, 0.53, 0.74), 0.0);
				reflectedLight.directSpecular += pools * (0.035 + 0.38 * grazing * grazing) * (1.1 - roughnessFactor);
			`,
			);
	};
	return road;
}

// Only swap materials. Both ribbons still submit the same positions, triangles,
// depth writes and shadow receivers; the diagnostic never cuts a hole in the road.
export function rushRoadMaterials(
	loader: T.TextureLoader,
	redraw: () => void,
	detailed: boolean,
) {
	if (!detailed) {
		const flat = new T.MeshLambertMaterial({ color: 0x56515a });
		// r187 supplies scene.environment to plain Lambert too. Do not add a cube
		// sample to the flat control which the detailed hero shader already skips.
		flat.onBeforeCompile = (shader) => {
			shader.vertexShader = "#undef USE_ENVMAP\n" + shader.vertexShader;
			shader.fragmentShader = "#undef USE_ENVMAP\n" + shader.fragmentShader;
		};
		return [flat, flat] as const;
	}
	const normal = loader.load("/rush-art/road-normal.webp", redraw);
	normal.wrapS = normal.wrapT = T.RepeatWrapping;
	normal.anisotropy = 4;
	return [
		bakedRoad(loader, normal, "hero-tarmac", roadStart, roadEnd, redraw),
		bakedRoad(
			loader,
			normal,
			"return-tarmac",
			roadEnd,
			lapLength + roadStart,
			redraw,
		),
	] as const;
}
