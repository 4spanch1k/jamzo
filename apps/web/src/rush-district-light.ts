import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { rushDiagnosticEnabled } from "./rush-diagnostics";
import { roadEnd, roadStart } from "./rush-hero-road";

// The authored approach blends to the quieter return, never to another time of day.
export function districtLightMix(metres: number) {
	const m = T.MathUtils.euclideanModulo(metres - roadStart, lapLength) + roadStart;
	return T.MathUtils.smoothstep(m, roadStart, roadStart + 9)
		* (1 - T.MathUtils.smoothstep(m, roadEnd - 12, roadEnd));
}

export function installDistrictLight(
	scene: T.Scene,
	gl: { shadowMap: Pick<T.WebGLRenderer["shadowMap"], "enabled" | "type" | "autoUpdate" | "needsUpdate"> },
	allowShadows = rushDiagnosticEnabled("shadows"),
) {
	const fill = new T.HemisphereLight();
	const sun = new T.DirectionalLight();
	const sky = new T.Color(0xc6cae8), duskSky = new T.Color(0xa6b9e4);
	const ground = new T.Color(0x5e6182), duskGround = new T.Color(0x6e657e);
	const formerSun = new T.Color(0xffcb9d), amber = new T.Color(0xffb97a);
	const oldFog = new T.Color(0xaaa2b5), duskFog = new T.Color(0xc9a8a6);
	// This fixed frustum fits the authored district, not the entire city panorama.
	sun.target.position.set(8, 3, -26);
	// Match the static road/city bake on both charts; a lap cannot move the sun.
	sun.position.set(41, 15, -55).multiplyScalar(2).add(sun.target.position);
	sun.castShadow = allowShadows;
	sun.shadow.mapSize.set(1024, 1024);
	Object.assign(sun.shadow.camera, { left: -76, right: 76, top: 42, bottom: -42, near: 5, far: 245 });
	sun.shadow.camera.updateProjectionMatrix();
	sun.shadow.normalBias = 0.085;
	sun.shadow.bias = -0.00022;
	gl.shadowMap.enabled = allowShadows;
	gl.shadowMap.type = T.PCFShadowMap;
	gl.shadowMap.autoUpdate = false;
	scene.add(fill, sun, sun.target);
	let last = -1, dirty = true, fullShadows = allowShadows;
	return {
		assetsChanged() { dirty = true; },
		quality(relativeResolution: number) {
			// Lowest adaptive tier already preserves road light, baked sidewalk AO
			// and the cars' contact sprites: skip the depth map and PCF samples.
			const next = allowShadows && relativeResolution > 0.70;
			if (next === fullShadows) return;
			fullShadows = next;
			gl.shadowMap.enabled = sun.castShadow = next;
			gl.shadowMap.needsUpdate = false;
			dirty = true;
		},
		update(metres: number) {
			const t = districtLightMix(metres);
			if (last !== t) {
				last = t;
				fill.color.lerpColors(sky, duskSky, t);
				fill.groundColor.lerpColors(ground, duskGround, t);
				fill.intensity = 1.58 - t * 0.38;
				sun.color.lerpColors(formerSun, amber, t);
				sun.intensity = 3.35 + t * 1.82;
				sun.shadow.intensity = 0.84 * t;
				if (scene.fog instanceof T.FogExp2) {
					scene.fog.color.lerpColors(oldFog, duskFog, t);
					scene.fog.density = 0.0087 - 0.0018 * t;
				}
			}
			// Only the static city casts into this map. Moving cars receive it, but never dirty it.
			if (fullShadows && dirty && t === 1) {
				gl.shadowMap.needsUpdate = true;
				dirty = false;
			}
		},
		dispose() { sun.shadow.dispose(); },
	};
}
