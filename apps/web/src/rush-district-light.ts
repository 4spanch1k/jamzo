import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { rushDiagnosticEnabled } from "./rush-diagnostics";
import { roadEnd, roadStart } from "./rush-hero-road";

// Only the authored approach changes grade. Preserve the rest of the circuit and the CSS panorama.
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
	const sky = new T.Color(0xfbdce7), duskSky = new T.Color(0xbecfed);
	const ground = new T.Color(0x68709c), duskGround = new T.Color(0x686587);
	const formerSun = new T.Color(0xffbd91), amber = new T.Color(0xffc58a);
	const oldFog = new T.Color(0xae8c9b), duskFog = new T.Color(0xe5b69f);
	// This fixed frustum fits the authored district, not the entire city panorama.
	sun.target.position.set(8, 3, -26);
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
				fill.intensity = 1.82 - t * 0.53;
				sun.color.lerpColors(formerSun, amber, t);
				sun.intensity = 2.9 + t * 1.68;
				sun.position.set(41, 25 - 10 * t, -55).multiplyScalar(2).add(sun.target.position);
				sun.shadow.intensity = 0.75 * t;
				if (scene.fog instanceof T.FogExp2) {
					scene.fog.color.lerpColors(oldFog, duskFog, t);
					scene.fog.density = 0.0091 - 0.0022 * t;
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
