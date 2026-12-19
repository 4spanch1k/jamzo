import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

// The chase view sees pavement behind the starting line as well as in front.
export const roadStart = -18;
export const roadEnd = 160.5;
const localMeter = (meter: number) =>
	meter >= lapLength + roadStart ? meter - lapLength : meter;
export const hasBakedMarking = (meter: number) =>
	localMeter(meter) > roadStart + 1.9 && localMeter(meter) < roadEnd - 1.9;
export const hasBakedLamp = (meter: number) =>
	localMeter(meter) > roadStart + 4.5 && localMeter(meter) < roadEnd - 4.5;

export function heroRoad(
	loader: T.TextureLoader,
	normal: T.Texture,
	redraw: () => void,
) {
	const atlas = (file: string) => {
		const texture = loader.load(`/rush-art/${file}.webp`, redraw);
		texture.repeat.set(5 / 14.4, 5 / (roadEnd - roadStart));
		texture.offset.y = -roadStart / (roadEnd - roadStart);
		texture.anisotropy = 4;
		return texture;
	};
	const surface = atlas("hero-tarmac");
	surface.colorSpace = T.SRGBColorSpace;
	const lighting = atlas("hero-tarmac-light");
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
