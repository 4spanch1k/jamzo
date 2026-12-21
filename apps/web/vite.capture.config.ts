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
		if (code.split(policy).length !== 2 || code.split(draw).length !== 2) {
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
							"\n observeEvidenceFrame(gl, scene, camera, r, cars[0].car, place, cars[0].chassis, cars[0].inputs.contacts);",
					),
			map: null,
		};
	},
};

export default mergeConfig(normalConfig, defineConfig({ plugins: [probe] }));
