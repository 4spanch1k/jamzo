// Offline geometry only: Blender reads the same WebP pixels itself. Do not
// initialize a WebGL context or duplicate the artist's mesh and placement math.
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
const [checkout, destination] = process.argv.slice(2);
const web = resolve(checkout, "apps/web");
const T = await import(resolve(web, "node_modules/three/build/three.module.js"));
const { circuit } = await import(resolve(web, "src/rush-circuit.ts"));
const { lapLength } = await import(resolve(checkout, "games/almaty-rush/src/race.ts"));
const { addBendGrove, groveSites } = await import(resolve(web, "src/rush-bend-grove.ts"));
T.TextureLoader.prototype.load = (url) => Object.assign(new T.Texture(), { name: url });
const place = (o, metres, offset, height = 0) => {
	const t = T.MathUtils.euclideanModulo(metres, lapLength) / lapLength;
	const p = circuit.getPointAt(t), dir = circuit.getTangentAt(t);
	o.rotation.y = Math.atan2(-dir.x, -dir.z);
	o.position.set(p.x + offset * Math.cos(o.rotation.y), p.y + height, p.z - offset * Math.sin(o.rotation.y));
};
const scene = new T.Scene(), update = addBendGrove(scene, place, () => {});
const camera = new T.OrthographicCamera(-300, 300, 300, -300, -300, 300);
const meshes = scene.children.filter(o => o.isInstancedMesh);
if (!meshes.length) throw Error("No grove foliage or timber to bake");
const transforms = meshes.map(() => new Map()), matrix = new T.Matrix4();
for (const { crown } of groveSites(place)) {
	camera.position.copy(crown);
	camera.updateMatrixWorld();
	update(camera, 0);
	for (const [k, mesh] of meshes.entries()) {
		for (let i = 0; i < mesh.count; i++) {
			mesh.getMatrixAt(i, matrix);
			transforms[k].set(matrix.elements.join(","), matrix.toArray());
		}
	}
}
const dump = meshes.map(({ geometry, material }, i) => ({
	positions: Array.from(geometry.attributes.position.array), uv: Array.from(geometry.attributes.uv.array),
	indices: Array.from(geometry.index.array), transforms: Array.from(transforms[i].values()),
	cutout: material.map?.name || null, threshold: material.alphaTest,
}));
writeFileSync(destination, JSON.stringify(dump));
