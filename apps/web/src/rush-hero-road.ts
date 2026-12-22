import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

// The chase view sees pavement behind the starting line as well as in front.
export const roadStart = -18;
export const roadEnd = 160.5;
const localMeter = (meter: number) =>
	meter >= lapLength + roadStart ? meter - lapLength : meter;
function insideChart(meter: number, margin: number) {
	const m = localMeter(meter);
	// Only the hero district and both surviving seam shoulders contain authored paint.
	const finishSeam = lapLength + roadStart;
	return (m > roadStart + margin && m < roadEnd - margin)
		|| (m > roadEnd + margin && m < roadEnd + 11 - margin)
		|| (m > finishSeam - 11 + margin && m < finishSeam - margin);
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
	const extension = prefix === "return-tarmac";
	const atlas = (file: string) => {
		const texture = loader.load(`/rush-art/${file}.webp`, redraw);
		texture.repeat.set(5 / 14.4, 5 / (end - start));
		texture.offset.y = -start / (end - start);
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
	// The old return atlas is sampled at its original metres per texel only
	// within the seam shoulders. Everything beyond them uses world-tiled asphalt.
	if (extension) {
		const stone = loader.load("/rush-art/road-albedo.webp", redraw);
		stone.wrapS = stone.wrapT = T.RepeatWrapping;
		stone.colorSpace = T.SRGBColorSpace;
		stone.anisotropy = 4;
		road.userData.arterialMap = stone;
		road.addEventListener("dispose", () => stone.dispose());
	}
	road.customProgramCacheKey = () => extension ? "arterial-seam-neon-v3" : "hero-bake-neon-v2";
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
		// Reuse the existing road draw. Continuous at the district seam; the
		// exact station/spacing follows the low LED plates in rush-wayfinding.
		shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
			#include <emissivemap_fragment>
			float roadX = abs(vMapUv.x*14.4-7.2);
			if(roadX>5.35) {
				float mRail = mod(vMapUv.y*${(end-start).toFixed(3)}+${start.toFixed(3)}+${lapLength.toFixed(3)},${lapLength.toFixed(3)});
				float lastRail = ${(3+16*Math.floor((lapLength-3)/16)).toFixed(3)};
				float nearest = clamp(3.+16.*floor((mRail-3.)/16.+.5),3.,lastRail);
				float dz = min(abs(mRail-nearest),min(abs(mRail-3.-${lapLength.toFixed(3)}),abs(mRail+${lapLength.toFixed(3)}-lastRail)));
				float x = (7.13-roadX)*1.9, z = max(0.,dz-1.12)*.94;
				float pool=exp(-x*x-z*z)*smoothstep(5.35,5.75,roadX);
				totalEmissiveRadiance+=vec3(.18,.017,.34)*pool;
			}`);
		if (!extension) return;
		shader.uniforms.arterialMap = { value: road.userData.arterialMap };
		const span = (end-start).toFixed(3), tunnel = String(562-roadEnd), exit = String(638-roadEnd);
		shader.fragmentShader = shader.fragmentShader.replace(
			"#include <common>",
			`#include <common>
			uniform sampler2D arterialMap;
			float returnStation(vec2 uv) { return uv.y * ${span}; }
			vec2 shoulderUv(vec2 uv, float m) {
				return vec2(uv.x, clamp(m < ${span}*.5 ? m/61.5 : 1.-(${span}-m)/61.5, 0., 1.));
			}
			float openRoad(float m) { return smoothstep(7., 15., min(m, ${span}-m)); }`
		).replace("#include <map_fragment>", `
			float m = returnStation(vMapUv);
			float open = openRoad(m);
			vec4 asphalt = vec4(1.);
			if (open < 1.) asphalt = texture2D(map, shoulderUv(vMapUv,m));
			if (open > 0.) {
				vec3 grain = texture2D(arterialMap, vNormalMapUv * .52).rgb;
				// Bitumen under a warm sky, with tyre polish in each driving lane.
				float x = abs(mod(vMapUv.x * 14.4 - 7.2 + 2.15,4.3)-2.15);
				float track = 1.-smoothstep(.18,.52,abs(x-.7));
				vec3 stone = vec3(.058,.054,.066) + grain*1.72 - track*.009;
				asphalt = mix(asphalt, vec4(stone,.86-track*.14), open);
			}
			diffuseColor *= asphalt;
		`).replace("vec4 bake = texture2D(lightMap, vLightMapUv);", `
			float metre = returnStation(vLightMapUv);
			float shoulder = openRoad(metre);
			float underRoof = smoothstep(${tunnel},${tunnel}+7.,metre) * (1.-smoothstep(${exit}-7.,${exit},metre));
			vec4 bake = mix(vec4(.44,.51,.62,1.), vec4(.31,.34,.40,.08), underRoof);
			if (shoulder < 1.) bake = mix(texture2D(lightMap, shoulderUv(vLightMapUv,metre)), bake, shoulder);
		`);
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
