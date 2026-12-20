import * as T from "three";
import { addBendGrove } from "./rush-bend-grove";
import { promenadeSites } from "./rush-promenade";

type Place = (o: T.Object3D, m: number, offset: number, h?: number) => void;
/** Exactly the transforms used by the seat/soil geometry, including the mirror
 * on the east side. Sampling the spline again at m + z cuts across curved beds. */
export function recoveredBedMatrices(place: Place) {
	const beds: T.Matrix4[] = [];
	const local = new T.Object3D();
	for (const [n, [m, x]] of promenadeSites.entries()) {
		const platform = new T.Object3D();
		place(platform, m, x, -0.45);
		if (x > 0) platform.rotateY(Math.PI);
		platform.updateMatrix();
		for (const [k, z] of [-2.46, 2.53].entries()) {
			for (let j = 0; j < 5; j++) {
				const seed = n * 2.39996 + k + j * 1.61;
				local.position.set(-0.71 + j * 0.39, 0.468, z + 0.32 * Math.sin(seed));
				local.rotation.set(0, seed + Math.sin(n + j), 0);
				const height = 0.5 + 0.19 * (1 + Math.sin(seed * 2.6));
				local.scale.set(0.58 + 0.08 * Math.cos(seed), height, 0.52);
				local.updateMatrix();
				beds.push(
					new T.Matrix4().multiplyMatrices(platform.matrix, local.matrix),
				);
			}
		}
	}
	return beds;
}
function branchGeometry() {
	// Two folded sun-facing lobes grow from the same base; noncoincident,
	// non-camera-facing surfaces stay stable on reverse views and on turns.
	const xyz: number[] = [],
		uv: number[] = [],
		color: number[] = [],
		idx: number[] = [];
	for (const yaw of [0.1, 2.03]) {
		const start = xyz.length / 3,
			cs = Math.cos(yaw),
			sn = Math.sin(yaw);
		for (const y of [0, 0.47, 1])
			for (const u of [-0.5, 0, 0.5]) {
				const x = u * (0.7 + 0.5 * y) + y * 0.12;
				const z = (0.23 - Math.abs(u) * 0.32) * y + 0.15 * y * y;
				xyz.push(cs * x - sn * z, y, sn * x + cs * z);
				uv.push(u + 0.5, y);
				const c = 0.73 + 0.24 * y;
				color.push(c, c * (yaw > 1 ? 0.95 : 1), c * 0.89);
			}
		for (let row = 0; row < 2; row++)
			for (let col = 0; col < 2; col++) {
				const i = start + row * 3 + col;
				idx.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
			}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
	geometry.setIndex(idx);
	geometry.computeVertexNormals();
	return geometry;
}
export function addRecoveredBeds(
	scene: T.Scene,
	place: Place,
	redraw: () => void,
) {
	const map = new T.TextureLoader().load(
		"/rush-art/elm-recovered.webp",
		redraw,
	);
	map.colorSpace = T.SRGBColorSpace;
	map.anisotropy = 2;
	const material = new T.MeshLambertMaterial({
		map,
		vertexColors: true,
		side: T.DoubleSide,
		alphaTest: 0.33,
	});
	const t = { value: 0 };
	material.onBeforeCompile = (shader) => {
		shader.uniforms.elmPhase = t;
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nuniform float elmPhase;",
			)
			.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\ntransformed.x += 0.027 * uv.y * uv.y * sin(elmPhase + instanceMatrix[3].x * 0.73);",
			);
	};
	const updateGrove = addBendGrove(scene, place, redraw);
	const matrices = recoveredBedMatrices(place);
	const geom = branchGeometry();
	// All the crowns share one draw. Cull nine terrace bounds and only upload
	// instance matrices when the visible set changes; never submit a full lap
	// of transparent cards for storefronts behind the chase camera.
	const mesh = new T.InstancedMesh(geom, material, matrices.length);
	mesh.name = "Elm cuttings / promenade terraces";
	mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
	mesh.frustumCulled = false;
	const ids = Array.from({ length: promenadeSites.length }, (_, i) => {
		const points = matrices
			.slice(i * 10, i * 10 + 10)
			.map((m) => new T.Vector3().setFromMatrixPosition(m));
		const sphere = new T.Sphere().setFromPoints(points);
		sphere.radius += 1.1;
		return sphere;
	});
	const frustum = new T.Frustum(),
		pv = new T.Matrix4();
	let lastMask = -1;
	scene.add(mesh);
	return (camera: T.PerspectiveCamera, seconds: number) => {
		t.value = seconds * 1.2;
		camera.updateMatrixWorld();
		updateGrove(camera, seconds);
		frustum.setFromProjectionMatrix(
			pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
		);
		let mask = 0;
		for (let j = 0; j < ids.length; j++)
			if (frustum.intersectsSphere(ids[j])) mask |= 1 << j;
		if (mask === lastMask) return;
		lastMask = mask;
		mesh.count = 0;
		mesh.visible = mask !== 0;
		for (let j = 0; j < ids.length; j++)
			if (mask & (1 << j)) {
				for (let k = j * 10; k < j * 10 + 10; k++)
					mesh.setMatrixAt(mesh.count++, matrices[k]);
			}
		mesh.instanceMatrix.needsUpdate = true;
	};
}

/** The GLB roots live partway between road level and the lower district. Wrap
 * them in structural planting wells reaching down to the city, not a floating
 * disc. Geometry colours encode a shadow below coping and a darker plinth. */
export function addTreeWells(
	scene: T.Scene,
	place: Place,
	trees: readonly (readonly [string, number, number, number, number, number])[],
) {
	const xyz: number[] = [],
		rgb: number[] = [];
	const frame = new T.Object3D(),
		pt = new T.Vector3();
	for (const [name, m, x, h, yaw, scale] of trees) {
		if (name !== "SteppeElm") continue;
		place(frame, m, x, h);
		frame.rotateY(yaw);
		frame.updateMatrix();
		const emit = (x: number, y: number, z: number, c: number) => {
			pt.set(x, y, z).applyMatrix4(frame.matrix);
			xyz.push(pt.x, pt.y, pt.z);
			const col = new T.Color(c);
			rgb.push(col.r, col.g, col.b);
		};
		const rim = 1.2 * scale,
			ring = (i: number, r: number) => [
				r * Math.cos((i * Math.PI) / 4),
				r * Math.sin((i * Math.PI) / 4),
			];
		for (let i = 0; i < 8; i++) {
			const [ax, az] = ring(i, rim),
				[bx, bz] = ring(i + 1, rim);
			// A narrow light stone collar encloses the inset dark root soil.
			const side = (
				top: number,
				bottom: number,
				r0: number,
				r1: number,
				c: number,
			) => {
				emit(ax * r0, top, az * r0, c);
				emit(bx * r0, top, bz * r0, c);
				emit(ax * r1, bottom, az * r1, c);
				emit(bx * r0, top, bz * r0, c);
				emit(bx * r1, bottom, bz * r1, c);
				emit(ax * r1, bottom, az * r1, c);
			};
			side(-0.1, -15 - h, 1, 1, i % 4 === 0 ? 0x8f7a68 : 0x827267);
			side(0.04, -0.1, 1.055, 1.055, 0xb29879);
			side(0.04, 0.041, 1.055, 0.82, 0xbba385);
			emit(0, 0, 0, 0x51412f);
			emit(bx * 0.82, 0, bz * 0.82, 0x584430);
			emit(ax * 0.82, 0, az * 0.82, 0x57452f);
		}
	}
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
	g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
	g.computeVertexNormals();
	const mesh = new T.Mesh(
		g,
		new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
	);
	mesh.name = "Stepped root wells / lower retaining district";
	scene.add(mesh);
}
