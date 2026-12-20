import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { heroCitySites } from "./rush-hero-city";

type Place = (o: T.Object3D, m: number, x: number, h?: number) => void;
// Mature trees on the lower city grade. A staggered, interrupted avenue leaves
// the road, horizon and storefront doors open rather than walling in the track.
export const bendPlanting = [
	[159, -12.4, 16.6, 3.4],
	[168, 13.6, 15.9, 3.7],
	[178, -12.0, 17.9, 3.6],
	[186, 12.9, 17.5, 3.1],
	[193, -13.4, 16.8, 4.2],
	[201, 12.3, 18.0, 3.4],
	[207, -11.8, 16.0, 3.2],
	[214, 13.6, 16.8, 4.1],
	[220, -12.3, 18.1, 3.4],
	[227, 13.0, 16.6, 4.0],
	[233, -13.0, 15.8, 3.6],
] as const;
export function groveSites(place: Place) {
	const o = new T.Object3D();
	const trees: {
		root: T.Vector3;
		crown: T.Vector3;
		width: number;
		height: number;
		yaw: number;
	}[] = [];
	for (const [i, [name, m, x, h, yaw, scale]] of heroCitySites.entries()) {
		if (name !== "SteppeElm") continue;
		place(o, m, x, h);
		const width = (i % 3 === 0 ? 3.5 : 2.9) * scale,
			height = (i % 3 === 1 ? 3.7 : 3.1) * scale;
		const crown = o.position
			.clone()
			.add(
				new T.Vector3(
					0.22 * Math.sin(yaw),
					5 * scale + height * 0.31,
					0.23 * Math.cos(yaw),
				),
			);
		// Retain the GLB's real lower trunk. A fork continues from its crotch.
		trees.push({
			root: o.position.clone().add(new T.Vector3(0, 2.62 * scale, 0)),
			crown,
			width,
			height,
			yaw,
		});
	}
	for (const [i, [m, x, height, width]] of bendPlanting.entries()) {
		place(o, m, x);
		const root = o.position.clone().setY(-12.075),
			crown = root.clone();
		const depth = (i % 3 === 0 ? 0.28 : 0.24) * height;
		crown.y += height - depth * 0.7;
		trees.push({ root, crown, width, height: depth, yaw: 2.39996 * i + 0.57 });
	}
	return trees;
}
function branchFrame() {
	// Forks taper continuously into the three-dimensional leaf masses.
	const wood: T.BufferGeometry[] = [];
	const beam = (a: number[], b: number[], r1: number, r2: number) => {
		const start = new T.Vector3(...a),
			end = new T.Vector3(...b),
			d = end.clone().sub(start);
		const g = new T.CylinderGeometry(
			r2,
			r1,
			d.length(),
			r1 > 0.05 ? 6 : 4,
			1,
			true,
		);
		g.applyQuaternion(
			new T.Quaternion().setFromUnitVectors(
				new T.Vector3(0, 1, 0),
				d.normalize(),
			),
		);
		g.translate(...start.lerp(end, 0.5).toArray());
		wood.push(g);
	};
	beam([0, 0, 0], [0.014, 0.64, -0.014], 0.083, 0.046);
	for (let i = 0; i < 4; i++) {
		const a = i * 2.39996,
			x = Math.cos(a),
			z = Math.sin(a);
		const joint = [x * 0.26, 0.83 + 0.025 * (i % 3), z * 0.26],
			tip = [x * 0.64, 1 + 0.068 * (i % 3), z * 0.64];
		beam([0.014, 0.44 + 0.038 * (i % 4), -0.014], joint, 0.038, 0.018);
		beam(joint, tip, 0.019, 0.006);
	}
	const g = mergeGeometries(wood);
	if (!g) throw new Error("Incompatible grove branch geometry");
	for (const part of wood) part.dispose();
	return g;
}
function crownLobe() {
	// Vertical arc rather than a billboard: when a camera grazes the lobe its
	// opposite wing and the neighbouring boughs remain visible.
	const pos: number[] = [],
		uv: number[] = [],
		rgb: number[] = [],
		idx: number[] = [];
	for (const y of [0, 2])
		for (let x = 0; x <= 2; x++) {
			const u = x - 1,
				v = y - 1;
			pos.push(u, v + 0.06 * u, 0.47 * (1 - u * u) + 0.23 * v);
			uv.push(x / 2, y / 2);
			const k = 0.77 + 0.1 * y + 0.035 * (1 - Math.abs(u));
			rgb.push(k, k, k + 0.028 * (1 - y / 2));
		}
	for (let n = 0; n < 2; n++) {
		idx.push(n, n + 1, n + 3, n + 1, n + 4, n + 3);
	}
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
	g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
	g.setIndex(idx);
	return g;
}
export function addBendGrove(scene: T.Scene, place: Place, redraw: () => void) {
	const trees = groveSites(place),
		tex = new T.TextureLoader().load("/rush-art/elm-canopy.webp", redraw);
	tex.colorSpace = T.SRGBColorSpace;
	// Fixed-depth alpha-tested boughs: no order-dependent blending, shadow pass
	// or second material on the back face. Lighting is baked per bough in world space.
	const mat = new T.MeshBasicMaterial({
		map: tex,
		vertexColors: true,
		side: T.DoubleSide,
		alphaTest: 0.32,
	});
	const clock = { value: 0 };
	mat.onBeforeCompile = (s) => {
		s.uniforms.groveTime = clock;
		s.vertexShader = s.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nuniform float groveTime; varying float lobeFacing;",
			)
			.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\ntransformed.x += .013*uv.y*uv.y*sin(groveTime+instanceMatrix[3].x*.61);\nvec3 leafRay=normalize(cameraPosition-instanceMatrix[3].xyz); lobeFacing=smoothstep(.035,.42,abs(dot(leafRay, normalize(instanceMatrix[2].xyz))));",
			);
		s.fragmentShader = s.fragmentShader
			.replace(
				"#include <common>",
				"#include <common>\nvarying float lobeFacing;",
			)
			.replace(
				"#include <alphatest_fragment>",
				"diffuseColor.a *= lobeFacing;\n#include <alphatest_fragment>",
			);
	};
	const coreCount = 8,
		lobeCount = 12;
	const leaves = new T.InstancedMesh(
		crownLobe(),
		mat,
		trees.length * lobeCount,
	);
	const wood = new T.InstancedMesh(
		branchFrame(),
		new T.MeshLambertMaterial({ color: 0x77634e }),
		trees.length,
	);
	for (const [mesh, name] of [
		[leaves, "Mature elm and poplar crowns"],
		[wood, "Grove stems and tapered forks"],
	] as const) {
		mesh.name = name;
		mesh.frustumCulled = false;
		mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
		scene.add(mesh);
	}
	const cursor = new T.Object3D(),
		sun = new T.Vector3(41, 0, -55).normalize();
	const groups = trees.map(({ root, crown, width, height, yaw }, i) => {
		cursor.position.copy(root);
		cursor.rotation.set(0, yaw, 0);
		cursor.scale.set(width, crown.y - root.y - height * 0.22, width);
		cursor.updateMatrix();
		const stem = cursor.matrix.clone();
		const base = new T.Color(
			[0xb6cead, 0xf2c58c, 0x9fc4ae, 0xc5b58e, 0xb2c8b0][i % 5],
		);
		const entries = Array.from({ length: lobeCount }, (_, j) => {
			const a = yaw + j * 2.39996 + 0.13 * Math.sin(i * 1.7 + j);
			const dx = Math.cos(a),
				dz = Math.sin(a);
			const upper = j === 5 || j === 7 || j === 10,
				fill = j >= coreCount;
			const r =
				(upper ? 0.24 : fill ? 0.67 : 0.64) * (1 + 0.12 * Math.sin(i + j));
			cursor.position.set(
				crown.x + dx * width * r,
				crown.y +
					(upper
						? 0.41 + 0.09 * Math.sin(j + i)
						: -0.17 + 0.14 * Math.sin(i * 0.8 + j)) *
						height,
				crown.z + dz * width * r,
			);
			cursor.rotation.set(
				-0.34 + 0.15 * (j % 3),
				Math.PI / 2 - a + 0.22 * Math.sin(i + j),
				(upper ? 0.14 : 0.31) * Math.sin(a),
			);
			cursor.scale.set(
				width * (fill ? 0.47 : 0.69),
				height * (upper ? 0.63 : fill ? 0.54 : 0.77),
				width * 0.47,
			);
			cursor.updateMatrix();
			const sunward = dx * sun.x + dz * sun.z;
			const exposure = 0.5 + 0.3 * sunward + (upper ? 0.2 : 0);
			const tint = base.clone().multiplyScalar(exposure);
			tint.b += 0.023 * (1 - sunward);
			return { matrix: cursor.matrix.clone(), tint };
		});
		const bounds = new T.Box3().setFromCenterAndSize(
			crown,
			new T.Vector3(3.1 * width, 2.8 * height, 3.1 * width),
		);
		bounds.expandByPoint(root);
		return { stem, entries, bounds, crown, near: false };
	});
	const frustum = new T.Frustum(),
		vp = new T.Matrix4();
	let oldVisible = -1,
		oldNear = -1;
	return (camera: T.PerspectiveCamera, seconds: number) => {
		clock.value = seconds * 0.92;
		frustum.setFromProjectionMatrix(
			vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
		);
		let visible = 0,
			near = 0;
		for (const [i, g] of groups.entries()) {
			if (!frustum.intersectsBox(g.bounds)) continue;
			visible |= 1 << i;
			const distance = camera.position.distanceToSquared(g.crown);
			g.near = distance < (g.near ? 48 : 42) ** 2;
			if (g.near) near |= 1 << i;
		}
		if (visible === oldVisible && near === oldNear) return;
		oldVisible = visible;
		oldNear = near;
		leaves.count = 0;
		wood.count = 0;
		for (const [i, g] of groups.entries()) {
			if (!(visible & (1 << i))) continue;
			wood.setMatrixAt(wood.count++, g.stem);
			const count = near & (1 << i) ? lobeCount : coreCount;
			for (let j = 0; j < count; j++) {
				const lobe = g.entries[j];
				leaves.setColorAt(leaves.count, lobe.tint);
				leaves.setMatrixAt(leaves.count++, lobe.matrix);
			}
		}
		wood.visible = wood.count > 0;
		leaves.visible = leaves.count > 0;
		wood.instanceMatrix.needsUpdate = true;
		leaves.instanceMatrix.needsUpdate = true;
		if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
	};
}
