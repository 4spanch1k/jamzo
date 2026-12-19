import * as T from "three";
import { rushDiagnosticEnabled } from "./rush-diagnostics";

type Place = (
	o: T.Object3D,
	meter: number,
	offset: number,
	height?: number,
) => void;
export const promenadeSites = [
	[5, -10.7],
	[14, 10.6],
	[34, -10.9],
	[42, 10.7],
	[57, -10.9],
	[70, 10.8],
	[91, -10.7],
	[121, -10.9],
	[147, 10.7],
] as const;
type Point = [number, number, number];
const v = (p: Point) => new T.Vector3(...p);
const box = new T.BoxGeometry(),
	head = new T.SphereGeometry(1, 7, 5),
	oval = new T.SphereGeometry(1, 6, 3),
	torso = new T.CylinderGeometry(0.8, 1, 1, 7),
	rod = new T.CylinderGeometry(0.8, 1, 1, 6);

/** Bake original coloured solids into a single opaque prototype; once per scene,
 * never per frame. Vertex wind masks affect stems/scarves but not their mounts. */
class Sculpt {
	xyz: number[] = [];
	normal: number[] = [];
	rgb: number[] = [];
	wind: number[] = [];
	add(
		geo: T.BufferGeometry,
		p: Point,
		scale: Point,
		tint: number,
		rotation = new T.Quaternion(),
		flex = 0,
	) {
		const m = new T.Matrix4().compose(v(p), rotation, v(scale));
		const n = new T.Matrix3().getNormalMatrix(m),
			point = new T.Vector3(),
			norm = new T.Vector3();
		const c = new T.Color(tint),
			verts = geo.getAttribute("position"),
			normals = geo.getAttribute("normal"),
			ix = geo.index;
		for (let j = 0; j < (ix?.count ?? verts.count); j++) {
			const i = ix?.getX(j) ?? j;
			point.fromBufferAttribute(verts, i).applyMatrix4(m);
			norm.fromBufferAttribute(normals, i).applyNormalMatrix(n);
			this.xyz.push(point.x, point.y, point.z);
			this.normal.push(norm.x, norm.y, norm.z);
			this.rgb.push(c.r, c.g, c.b);
			this.wind.push(flex * Math.max(0, Math.min(1, verts.getY(i) + 0.5)));
		}
	}
	beam(a: Point, b: Point, r: number, c: number, flex = 0) {
		const d = v(b).sub(v(a));
		this.add(
			rod,
			v(a).lerp(v(b), 0.5).toArray() as Point,
			[r, d.length(), r],
			c,
			new T.Quaternion().setFromUnitVectors(
				new T.Vector3(0, 1, 0),
				d.normalize(),
			),
			flex,
		);
	}
	triangle(a: Point, b: Point, c: Point, color: number, flex: number) {
		const n = v(b)
				.sub(v(a))
				.cross(v(c).sub(v(a)))
				.normalize(),
			tint = new T.Color(color);
		for (const [i, p] of [a, b, c].entries()) {
			this.xyz.push(...p);
			this.normal.push(n.x, n.y, n.z);
			this.rgb.push(tint.r, tint.g, tint.b);
			this.wind.push(i === 2 ? flex : 0);
		}
	}
	mesh() {
		const g = new T.BufferGeometry();
		g.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
		g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
		g.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
		g.setAttribute("rushBreeze", new T.Float32BufferAttribute(this.wind, 1));
		g.computeBoundingSphere();
		return g;
	}
}

function spectator(
	s: Sculpt,
	x: number,
	z: number,
	shirt: number,
	skin: number,
	pose: boolean,
) {
	// Profile faces local +X (inward on both verges). Knees and elbows are bent;
	// the camera meets a raised palm or phone instead of repeated T-pose dolls.
	const at = (a: number, b: number, c: number): Point => [x + a, b, z + c];
	const limb = (a: Point, b: Point, r: number, color: number) =>
		s.beam(at(...a), at(...b), r, color);
	const jeans = 0x334553,
		hair = pose ? 0x4e362d : 0x2b282c;
	for (const k of [-1, 1]) {
		const step = k * (pose ? 0.065 : 0.045);
		limb([0, 0.82, k * 0.105], [step, 0.44, k * 0.105], 0.088, jeans);
		limb([step, 0.44, k * 0.105], [-step, 0.12, k * 0.13], 0.066, jeans);
		s.add(
			oval,
			at(0.063 - step, 0.08, k * 0.13),
			[0.15, 0.073, 0.085],
			0xccc2ac,
		);
	}
	s.add(torso, at(0, 1.08, 0), [0.17, 0.56, 0.235], shirt);
	s.add(oval, at(0, 1.44, 0), [0.075, 0.09, 0.08], skin);
	s.add(head, at(0.018, 1.59, 0), [0.119, 0.148, 0.102], skin);
	s.add(oval, at(-0.012, 1.672, -0.004), [0.125, 0.097, 0.107], hair);
	if (pose) {
		limb([0, 1.31, -0.18], [0.12, 1.15, -0.27], 0.065, shirt);
		limb([0.12, 1.15, -0.27], [0.25, 1.49, -0.18], 0.044, skin);
		s.add(box, at(0.26, 1.52, -0.17), [0.028, 0.11, 0.059], 0x20343c);
		limb([0, 1.31, 0.18], [0.03, 1.04, 0.24], 0.068, shirt);
		limb([0.03, 1.04, 0.24], [0.14, 0.91, 0.2], 0.05, skin);
	} else {
		limb([0, 1.31, 0.18], [0.09, 1.49, 0.29], 0.065, shirt);
		limb([0.09, 1.49, 0.29], [0.17, 1.76, 0.36], 0.043, skin);
		s.add(oval, at(0.17, 1.8, 0.36), [0.043, 0.067, 0.052], skin);
		limb([0, 1.31, -0.18], [-0.025, 1.06, -0.22], 0.065, shirt);
		limb([-0.025, 1.06, -0.22], [0.065, 0.91, -0.23], 0.047, skin);
		// Soft textile end attached at the collar rather than waving the head.
		s.triangle(
			at(0.11, 1.39, -0.12),
			at(0.1, 1.36, 0.03),
			at(0.23, 1.09, -0.085),
			0xb78c4d,
			0.024,
		);
	}
}
function promenadePrototype(variant: number, vegetation: boolean) {
	const base = new Sculpt(),
		sprays = base;
	// The walkway is carried by a real pier and capped with a pale coping edge.
	base.add(box, [0, -0.21, 0], [3.55, 0.42, 7.5], 0x8f8990);
	base.add(box, [0.02, -0.03, 0], [3.58, 0.09, 7.52], 0xb5aa9a);
	base.add(box, [-1.25, -6.1, 0], [0.52, 12, 1.0], 0x797582);
	// Outside face has a modest safety rail. Near face leaves the road-side view open.
	for (const z of [-3.5, -1.16, 1.16, 3.5])
		base.beam([-1.68, 0.01, z], [-1.68, 0.94, z], 0.039, 0x4d585b);
	base.beam([-1.68, 0.93, -3.54], [-1.68, 0.93, 3.54], 0.041, 0x867c6d);
	// Slatted timber seat and a raised steel/stone planting trough.
	for (const z of [-0.83, 0.83])
		base.add(box, [-0.7, 0.21, z], [0.42, 0.4, 0.08], 0x414c50);
	for (const x of [-0.86, -0.7, -0.54])
		base.add(box, [x, 0.46, 0], [0.13, 0.085, 2.02], 0x99724f);
	for (const h of [0.7, 0.86])
		base.add(box, [-0.92, h, 0], [0.075, 0.12, 2.05], 0xa27c53);
	for (const z of [-2.46, 2.53]) {
		base.add(box, [0.06, 0.2, z], [2.24, 0.4, 1.39], 0x746e66);
		base.add(box, [0.06, 0.41, z], [2.32, 0.075, 1.45], 0xb09f86);
		base.add(box, [0.06, 0.455, z], [2.16, 0.026, 1.29], 0x423f34);
		if (!vegetation) continue;
		// Deliberately nonuniform underplanting: willow-like branching, arching
		// leaves and violet/gold flower heads, with depth and open silhouettes.
		for (let k = 0; k < 13; k++) {
			const a = k * 2.39996 + variant * 1.25,
				dx = Math.cos(a) * 0.84,
				dz = Math.sin(a) * 0.43;
			const y = 0.76 + 0.19 * Math.sin(a * 1.6),
				center: Point = [0.06 + dx, y, z + dz];
			base.add(
				oval,
				center,
				[0.285 + 0.06 * Math.sin(a), 0.21, 0.23],
				k % 3 === 0 ? 0x53664d : 0x636f4a,
			);
			for (let j = 0; j < 8; j++) {
				const b = j * 2.39996 + a,
					ss = Math.sin(b),
					cc = Math.cos(b),
					r = 0.17 + 0.07 * (j % 3);
				const fx = center[0] + cc * 0.15,
					fz = center[2] + ss * 0.12,
					top = y + 0.15 + 0.19 * ((j + 1) % 3);
				const tip: Point = [fx + cc * r, top, fz + ss * r],
					wid = 0.033;
				sprays.triangle(
					[fx - ss * wid, y - 0.04, fz + cc * wid],
					[fx + ss * wid, y - 0.04, fz - cc * wid],
					tip,
					[0x80905c, 0x879568, 0x6e8050, 0xa4a565][j % 4],
					0.031,
				);
				if (j % 4 === 1) {
					const color = k % 3 === 0 ? 0xb48eab : 0xc0a15a;
					sprays.triangle(
						[tip[0] - 0.024, top - 0.055, tip[2]],
						[tip[0] + 0.024, top - 0.055, tip[2]],
						[tip[0] + cc * 0.018, top + 0.044, tip[2] + 0.007],
						color,
						0.032,
					);
				}
			}
		}
	}
	spectator(
		base,
		0.75,
		-0.65,
		variant ? 0x7b5982 : 0x307f84,
		variant ? 0xc28d6b : 0xba896b,
		true,
	);
	spectator(
		base,
		0.53,
		0.71,
		variant ? 0x5f7365 : 0x9c6054,
		variant ? 0xa6795d : 0xd8a989,
		false,
	);
	// Beyond the plaza, preserve the same profile (including spectators): no
	// tiny per-finger, bench-slat or leaf geometry. No overlap/double draw.
	const far = new Sculpt();
	far.add(box, [0, -0.21, 0], [3.55, 0.42, 7.5], 0x8f8990);
	far.add(box, [-1.25, -6.1, 0], [0.52, 12, 1], 0x797582);
	far.beam([-1.68, 0.93, -3.54], [-1.68, 0.93, 3.54], 0.041, 0x867c6d);
	far.add(box, [-0.7, 0.46, 0], [0.45, 0.1, 2.02], 0x99724f);
	for (const z of [-2.46, 2.53]) {
		far.add(box, [0.06, 0.21, z], [2.24, 0.42, 1.39], 0x867c6d);
		if (vegetation) far.add(oval, [0.06, 0.75, z], [1.08, 0.43, 0.61], 0x65754f);
	}
	for (const [x, z, shirt, skin] of [
		[0.75, -0.65, variant ? 0x7b5982 : 0x307f84, 0xba896b],
		[0.53, 0.71, variant ? 0x5f7365 : 0x9c6054, 0xd0a082],
	]) {
		far.add(torso, [x, 0.54, z], [0.11, 0.8, 0.13], 0x334553);
		far.add(torso, [x, 1.08, z], [0.17, 0.56, 0.235], shirt);
		far.add(oval, [x, 1.405, z], [0.081, 0.102, 0.079], skin);
		far.add(oval, [x, 1.59, z], [0.119, 0.15, 0.102], skin);
	}
	return [far.mesh(), base.mesh()] as const;
}

// The opening capture showed nine isolated platforms hovering over the lower
// street. Give them a continuous, curved access walk from the viaduct, with a
// retaining face that meets the lower city rather than an unsupported slab.
function addWalkway(scene: T.Scene, place: Place) {
	const shape = new Sculpt(),
		cursor = new T.Object3D();
	const point = (m: number, x: number, y: number): Point => {
		place(cursor, m, x, y);
		return cursor.position.toArray() as Point;
	};
	for (const [side, start, end] of [
		[-1, 0, 63],
		[-1, 85, 126],
		[1, 7, 76],
		[1, 139, 154],
	]) {
		const quad = (a: Point, b: Point, c: Point, d: Point, color: number) => {
			if (side > 0) {
				shape.triangle(a, b, c, color, 0);
				shape.triangle(a, c, d, color, 0);
			} else {
				shape.triangle(a, c, b, color, 0);
				shape.triangle(a, d, c, color, 0);
			}
		};
		for (let m = start; m < end; m += 2) {
			const n = Math.min(m + 2, end);
			const pt = (k: number, x: number, y: number) => point(k, x * side, y);
			const span = (
				a: number,
				ay: number,
				b: number,
				by: number,
				color: number,
			) => quad(pt(m, a, ay), pt(m, b, by), pt(n, b, by), pt(n, a, ay), color);
			span(7.56, -0.54, 8.04, -0.54, 0x887f79);
			span(8.04, -0.55, 12.55, -0.57, m % 4 < 2 ? 0xaaa293 : 0xaaa192);
			span(12.55, -0.57, 12.63, -0.57, 0xc0b5a4);
			span(12.63, -0.57, 12.63, -0.79, 0xa59582);
			span(12.63, -0.79, 12.54, -0.88, 0x766e6a);
			span(12.54, -0.88, 12.54, -14, 0x857e7b);
			if (m % 8 < 2) {
				const e = Math.min(m + 0.025, n);
				quad(
					pt(m, 8.04, -0.545),
					pt(m, 12.55, -0.565),
					pt(e, 12.55, -0.565),
					pt(e, 8.04, -0.545),
					0x807a72,
				);
			}
		}
	}
	const mesh = new T.Mesh(
		shape.mesh(),
		new T.MeshLambertMaterial({ vertexColors: true }),
	);
	mesh.name = "Hero promenade access walks";
	scene.add(mesh);
}
/** Four instanced furniture batches plus one static walkway for the whole district. Close detail is submitted only
 * for sites inside the LOD radius; no billboard faces the camera. */
export function addRushPromenade(scene: T.Scene, place: Place, vegetation = rushDiagnosticEnabled("vegetation")) {
	addWalkway(scene, place);
	const clock = { value: 0 };
	const material = new T.MeshLambertMaterial({ vertexColors: true });
	material.onBeforeCompile = (shader) => {
		shader.uniforms.rushTime = clock;
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nattribute float rushBreeze; uniform float rushTime;",
			)
			.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\ntransformed.x += rushBreeze * sin(rushTime*1.9 + position.z*3.1 + instanceMatrix[3].x);",
			);
	};
	const detail: T.InstancedMesh[] = [];
	const far: T.InstancedMesh[] = [];
	const lod: { matrix: T.Matrix4; center: T.Vector3 }[][] = [];
	for (let style = 0; style < 2; style++) {
		const forms = promenadePrototype(style, vegetation);
		const sites = promenadeSites
			.filter((_, i) => i % 2 === style)
			.map(([m, x]) => {
				const o = new T.Object3D();
				place(o, m, x, -0.45);
				if (x > 0) o.rotateY(Math.PI);
				o.updateMatrix();
				return { matrix: o.matrix, center: o.position };
			});
		forms.forEach((form, i) => {
			const batch = new T.InstancedMesh(form, material, sites.length);
			batch.name = `Rush promenade / ${i ? "sprays" : "terrace & spectators"} ${style}`;
			for (const [j, { matrix }] of sites.entries())
				batch.setMatrixAt(j, matrix);
			batch.computeBoundingSphere();
			scene.add(batch);
			batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
			if (i) {
				detail.push(batch);
				lod.push(sites);
			} else far.push(batch);
		});
	}
	const masks = [-1, -1];
	return (eye: T.Vector3, seconds = 0) => {
		clock.value = seconds;
		for (let i = 0; i < detail.length; i++) {
			const batch = detail[i],
				sites = lod[i];
			let mask = 0;
			for (let j = 0; j < sites.length; j++)
				if (
					sites[j].center.distanceToSquared(eye) <
					(masks[i] & (1 << j) ? 50 : 44) ** 2
				)
					mask |= 1 << j;
			if (mask === masks[i]) continue;
			masks[i] = mask;
			const proxy = far[i];
			batch.count = 0;
			proxy.count = 0;
			for (let j = 0; j < sites.length; j++) {
				const target = mask & (1 << j) ? batch : proxy;
				target.setMatrixAt(target.count++, sites[j].matrix);
			}
			batch.instanceMatrix.needsUpdate = true;
			proxy.instanceMatrix.needsUpdate = true;
		}
	};
}
