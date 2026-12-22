// Offline inventory of the same production batches; not a claim about wall-clock FPS.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { coupeBatches, rushCoachwork } from "../src/rush-cars";
const file = readFileSync(
	new URL("../public/rush-art/coupe.glb", import.meta.url),
);
const { scene } = await new GLTFLoader().parseAsync(
	file.buffer.slice(
		file.byteOffset,
		file.byteOffset + file.byteLength,
	) as ArrayBuffer,
	"",
);
const models = rushCoachwork.map((team) => {
	const entries = [false, true].map((distant) => {
		const batches = coupeBatches(scene, true, team, distant);
		const row = {
			triangles: batches.reduce(
				(n, b) => n + (b.geometry.index?.count ?? 0) / 3,
				0,
			),
			materialBatches: batches.length,
		};
		for (const b of batches) {
			b.material.dispose();
			b.geometry.dispose();
		}
		return row;
	});
	return { team, near: entries[0], distant: entries[1] };
});
console.log(
	JSON.stringify(
		{
			glbBytes: file.length,
			gzipBytes: gzipSync(file).length,
			models,
			scope:
				"GLB material batches only; blue rear light insert, ground shadow and active VFX are separate. Not FPS.",
		},
		null,
		2,
	),
);
