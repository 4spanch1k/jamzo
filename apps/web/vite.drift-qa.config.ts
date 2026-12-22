// Explicit local QA build only. The normal Vite config imports neither the practice
// checkpoint nor the capture hook. Real simulation clock, renderer and controls.
import { defineConfig, mergeConfig, type Plugin } from "vite";
import normal from "./vite.config";
const probe: Plugin = {
	name: "almaty-drift-practice",
	enforce: "pre",
	transform(code, id) {
		const path = id.split("?")[0];
		if (path.endsWith("/src/rush.tsx")) {
			const marker = 'from "../../../games/almaty-rush/src/race";';
			const at = code.indexOf(marker);
			if (at < 0) throw Error("Review practice import");
			const imports = code.slice(0, at);
			if (!/\bstartRace\b/.test(imports))
				throw Error("Review practice race factory");
			code =
				imports.replace(
					/\bstartRace\b/,
					"startRace as rawRace, tick as liveTick, steer as liveSteer",
				) + code.slice(at);
			return {
				code:
					code +
					`
function startRace(enabled=true){
 const race=rawRace(enabled);
 race.distance=322; race.velocity=27;
 for(const rival of race.rivals)rival.distance+=322;
 // Warm a repeatable rolling start by using normal one-tap input and ten normal ticks.
 // The following race uses the original solo clock; the renderer never advances time.
 liveSteer(race,-1);for(let i=0;i<10;i++)liveTick(race);
 return race;
}`,
				map: null,
			};
		}
		if (path.endsWith("/src/rush-scene.tsx")) {
			const anchor = "gl.render(scene, camera);";
			if (code.split(anchor).length !== 2)
				throw Error("Review drift render hook");
			return {
				code: code.replace(
					anchor,
					anchor +
						`
window.dispatchEvent(new CustomEvent("jamzo-live-corner",{detail:{canvas:gl.domElement,s:r.distance,seconds:r.seconds,active:!!r.drift?.active,reward:r.drift?.rewards??0,slip:r.slipAngle,rack:r.steerAngle}}));`,
				),
				map: null,
			};
		}
	},
};
export default mergeConfig(normal, defineConfig({ plugins: [probe] }));
