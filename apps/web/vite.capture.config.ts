// Only loaded by explicit local visual-review build. The normal Vite build has no
// capture hook, camera inspector or native-resolution override.
import { defineConfig, mergeConfig, type Plugin } from "vite";
import normalConfig from "./vite.config";

const probe: Plugin = {
	name: "jamzo-local-native-almaty-capture",
	enforce: "pre",
	transform(code, id) {
		if (!id.split("?")[0].endsWith("/src/rush-scene.tsx")) return;
		const policy = "const sampleQuality = renderQuality(baseRatio);";
		const draw = "gl.render(scene, camera);";
		// Reapply the production pre-draw visibility block to each inspection
		// camera. Otherwise GPU batches are still culled for the previous lens.
		const visibilityStart = "updatePromenade(camera.position, r.seconds);";
		const start = code.indexOf(visibilityStart);
		const end = code.indexOf(draw);
		const prepareView = code.slice(start, end);
		if (
			code.split(policy).length !== 2 ||
			code.split(draw).length !== 2 ||
			start < 0 ||
			start >= end ||
			!prepareView.includes("heroCity.update(camera,")
		) {
			this.error(
				"Renderer entry changed: review capture instrument before claiming native 1080p.",
			);
		}
		return {
			code:
				'import { observeEvidenceFrame } from "../evidence/observe-frame";\n' +
				code
					.replace(
						policy,
						"const sampleQuality = (_ms: number): number | undefined => undefined;",
					)
					.replace(
						draw,
						draw +
							`\n observeEvidenceFrame(gl, scene, camera, r, cars[0].car, place, (camera: T.PerspectiveCamera) => { ${prepareView} });`,
					),
			map: null,
		};
	},
};

export default mergeConfig(normalConfig, defineConfig({ plugins: [probe] }));
