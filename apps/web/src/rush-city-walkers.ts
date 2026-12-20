import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type Place = (o: T.Object3D, m: number, x: number, h?: number) => void;
// Short walking circuits between, not through, the preexisting raised terraces.
// Each person stays on one side of the race and never steps into a shop/planter.
export const walkRoutes = [
	[-1, 17.9, 28, 9.47, 0.53, 0.96, 4.1],
	[1, 18.8, 35.0, 10.13, 0.57, 1.07, 15.7],
	[1, 48.5, 62.8, 9.4, 0.61, 0.88, 3.5],
	[-1, 98.2, 112.9, 9.91, 0.58, 1.02, 20.9],
] as const;
export function walkPose(route: (typeof walkRoutes)[number], seconds: number) {
	const [side, start, end, x, r, speed, phase] = route,
		line = end - start,
		arc = Math.PI * r,
		loop = 2 * (line + arc);
	const u = (((phase + seconds * speed) % loop) + loop) % loop;
	// The derivatives agree at both semicircles: walkers slow neither to a
	// dead stop nor instantly flip their heading at the ends of the walk.
	let m = start,
		o = x - r,
		dm = 1,
		dx = 0;
	if (u < line) {
		m += u;
	} else if (u < line + arc) {
		const a = (u - line) / r;
		m = end + r * Math.sin(a);
		o = x - r * Math.cos(a);
		dm = Math.cos(a);
		dx = Math.sin(a);
	} else if (u < 2 * line + arc) {
		m = end - (u - line - arc);
		o = x + r;
		dm = -1;
	} else {
		const a = (u - 2 * line - arc) / r;
		m = start - r * Math.sin(a);
		o = x + r * Math.cos(a);
		dm = -Math.cos(a);
		dx = -Math.sin(a);
	}
	return {
		m,
		x: side * o,
		yaw: Math.atan2(dx * side, -dm),
		gait: ((seconds * speed) / 1.18 + phase * 0.29) % 1,
	};
}
export function addCityWalkers(
	scene: T.Scene,
	place: Place,
	redraw: () => void,
) {
	let disposed = false;
	type Crowd = { mesh: T.InstancedMesh; pose: T.Mesh; ids: number[] };
	const crowds: Crowd[] = [],
		cursor = new T.Object3D();
	new GLTFLoader().load(
		"/rush-art/promenade-walkers.glb",
		({ scene: source }) => {
			const materials = new Set<T.Material>();
			for (const obj of source.children) {
				if (!(obj instanceof T.Mesh) || !obj.geometry) continue;
				const i = obj.name === "man" ? 0 : 1,
					ids = [i, i + 2];
				for (const m of Array.isArray(obj.material)
					? obj.material
					: [obj.material])
					materials.add(m);
				if (disposed) {
					obj.geometry.dispose();
					continue;
				}
				const material = new T.MeshLambertMaterial({ vertexColors: true });
				const mesh = new T.InstancedMesh(obj.geometry, material, ids.length);
				mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
				mesh.name = `Promenade gait / ${obj.name}`;

				mesh.frustumCulled = false;
				// Supply morph weights independently per person, no live joint evaluation.
				const pose = new T.Mesh(obj.geometry, material);
				// Three sizes morphTexture from the current instance count; allocate
				// before compacting the first near/far visibility mask.
				mesh.setMorphAt(0, pose);
				mesh.count = 0;
				crowds.push({ mesh, pose, ids });
				scene.add(mesh);
			}
			for (const m of materials) m.dispose();
			if (!disposed) redraw();
		},
		undefined,
		(error) => {
			if (!disposed) console.warn("Almaty Rush walkers could not load", error);
		},
	);
	return {
		update(eye: T.Vector3, seconds: number) {
			for (const { mesh, pose, ids } of crowds) {
				let count = 0;
				for (const id of ids) {
					const p = walkPose(walkRoutes[id], seconds);
					place(
						cursor,
						p.m,
						p.x,
						-0.544 - (0.02 * (Math.abs(p.x) - 8.04)) / 4.51,
					);
					if (cursor.position.distanceToSquared(eye) > 72 * 72) continue;
					cursor.rotateY(p.yaw);
					cursor.scale.setScalar(id % 3 === 0 ? 0.98 : 1);
					cursor.updateMatrix();
					mesh.setMatrixAt(count, cursor.matrix);
					const weights = pose.morphTargetInfluences;
					if (weights?.length === 5) {
						weights.fill(0);
						const phase = p.gait * 6,
							j = Math.floor(phase),
							k = (j + 1) % 6,
							blend = phase - j;
						if (j) weights[j - 1] = 1 - blend;
						if (k) weights[k - 1] = blend;
						mesh.setMorphAt(count, pose);
					}
					count++;
				}
				mesh.count = count;
				mesh.visible = count > 0;
				mesh.instanceMatrix.needsUpdate = true;
				if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
			}
		},
		dispose() {
			disposed = true;
			for (const c of crowds) c.mesh.dispose();
		},
	};
}
