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

const instrument: Plugin = {
	name: "local-almaty-performance-benchmark",
	enforce: "pre",
	transform(code, id) {
		const path = id.split("?")[0];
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
				'const phase = run ? status(frame) : "ready";',
				`const phase = run ? status(frame) : "ready";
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
