// Compiles the actual solo route, renderer, camera and HUD in production mode.
// Instrumentation exists only in this explicitly selected local benchmark build.
import { defineConfig, mergeConfig, type Plugin } from "vite";
import normal from "./vite.config";

function anchor(source: string, from: string, to: string) {
	if (source.split(from).length !== 2)
		throw Error("Review Almaty benchmark anchor: " + from);
	return source.replace(from, to);
}
const reflectionHoldout = process.env.JAMZO_RUSH_REFLECTION_HOLDOUT ?? "";
if (
	reflectionHoldout &&
	!["cars", "near", "mid", "far"].includes(reflectionHoldout)
)
	throw Error("Expected reflection holdout cars, near, mid or far.");

// Diagnostic build only: same four contact decals & geometry; isolate the added local
// underbody/exhaust fragment math. This does not remove track rail or boost-pad emissives.
const isolateUnderlight = process.env.JAMZO_ALMATY_NEON_HOLDOUT === "1";
let matchedUnderlight = false;
const instrument: Plugin = {
  buildEnd(error) {
    if (!error && isolateUnderlight && !matchedUnderlight) this.error("V5 underlight shader holdout was not applied");
  },
	name: "local-almaty-performance-benchmark",
	enforce: "pre",
	transform(code, id) {
		const path = id.split("?")[0];
		if (isolateUnderlight && path.endsWith("/src/rush-neon.ts")) {
      matchedUnderlight = true;
      return {code: anchor(code, "return { material, powered };", "material.onBeforeCompile = () => {}; return { material, powered };"),map:null};
    }
    if (path.endsWith("/src/rush-scene.tsx")) {
			code = anchor(
				code,
				"Math.min(devicePixelRatio, 1.6)",
				"devicePixelRatio",
			);
			code = anchor(
				code,
				"const sampleQuality = renderQuality(baseRatio);",
				"const sampleQuality = (_ms: number): number | undefined => undefined;",
			);
			code = anchor(
				code,
				"function render(now: number) {",
				`const replay = createPerfReplay(gl,camera,scene);
        function render(now: number) {
          const step = replay.begin();
          if (!step) { id = requestAnimationFrame(render); return; }
          now = step.now;`,
			);
			code = anchor(
				code,
				"const r = liveRace?.current ?? live.current;",
				"const r = step.race;",
			);
			code = anchor(
				code,
				"gl.render(scene, camera);",
				"replay.draw(() => gl.render(scene, camera));",
			);
			code = anchor(
				code,
				"\n\t\t\tid = requestAnimationFrame(render);",
				"\n\t\t\treplay.end(cars.map(v => v.car));\n\t\t\tid = requestAnimationFrame(render);",
			);
			code = anchor(
				code,
				"cancelAnimationFrame(id);",
				"cancelAnimationFrame(id); replay.dispose();",
			);
			if (reflectionHoldout) {
				code = anchor(
					code,
					"const replay = createPerfReplay(gl,camera,scene);",
					"let holdoutPrepared = false; const replay = createPerfReplay(gl,camera,scene);",
				);
				code = anchor(
					code,
					"now = step.now;",
					`now = step.now;
				if (!holdoutPrepared) {
					isolateReflectionCategory(scene,cars.map(x => x.car),${JSON.stringify(reflectionHoldout)});
					holdoutPrepared = true;
				}`,
				);
				code =
					'import {isolateReflectionCategory} from "../bench/reflection-holdout";\n' +
					code;
			}
			return {
				code: 'import {createPerfReplay} from "../bench/runtime";\n' + code,
				map: null,
			};
		}
		if (path.endsWith("/src/rush.tsx")) {
			code = anchor(
				code,
				'const [run, setRun] = useState(0);',
				`const [run, setRun] = useState(0);
        useEffect(() => {
          const sync = (ev: Event) => {setRun(1); setFrame((ev as CustomEvent<Race>).detail);};
          window.addEventListener("almaty-benchmark-hud",sync);
          return () => window.removeEventListener("almaty-benchmark-hud",sync);
        }, []);`,
			);
			return { code, map: null };
		}
	},
};
export default mergeConfig(
	normal,
	defineConfig({
		define: { __JAMZO_RUSH_DIAGNOSTIC_BUILD__: true },
		plugins: [instrument],
	}),
);
