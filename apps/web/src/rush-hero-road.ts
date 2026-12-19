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
			// The three channels are direct-sun visibility, lantern spill and violet rail spill.
			// A low-frequency sky fill complements the moving GGX sun highlight; the glossy
			// car bodies keep their own full cubemap. No per-pixel cubemap on the asphalt.
			.replace(
				"#include <lights_fragment_maps>",
				`
				vec3 bake = texture2D(lightMap, vLightMapUv).rgb;
				reflectedLight.directDiffuse *= bake.r;
				reflectedLight.directSpecular *= bake.r;
				radiance += vec3(0.18, 0.205, 0.29);
				vec3 street = bake.g * vec3(0.46, 0.20, 0.075) + bake.b * vec3(0.32, 0.105, 0.70);
				radiance += street * 3.0;
				float grazing = 1.0 - saturate(dot(geometryViewDir, geometryNormal));
				reflectedLight.directSpecular += street * (0.04 + 0.36 * grazing * grazing) * (1.1 - roughnessFactor);
				irradiance += street;
			`,
			);
	};
	return road;
}
