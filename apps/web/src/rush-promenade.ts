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
	oval = new T.SphereGeometry(1, 6, 3),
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

function promenadePrototype(variant: number, vegetation: boolean) {
	const base = new Sculpt();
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
		base.add(box, [x, 0.46, 0], [0.13, 0.085, 2.02], variant ? 0x9b7955 : 0x99724f);
	for (const h of [0.7, 0.86])
		base.add(box, [-0.92, h, 0], [0.075, 0.12, 2.05], 0xa27c53);
	for (const z of [-2.46, 2.53]) {
		base.add(box, [0.06, 0.2, z], [2.24, 0.4, 1.39], 0x746e66);
		base.add(box, [0.06, 0.41, z], [2.32, 0.075, 1.45], 0xb09f86);
		base.add(box, [0.06, 0.455, z], [2.16, 0.026, 1.29], 0x423f34);
		if (!vegetation) continue;
		// Soil plugs below the actual recovered boughs; these stop light from
		// passing underneath the roots. No block shrubs or synthetic petals.
		for (let k = 0; k < 3; k++)
			base.add(oval, [-0.60 + k * 0.62, 0.47, z], [0.48, 0.066, 0.35], 0x514739);

	}
	// The authored walkers replace the old stick-figure crowd at both LODs.
	const far = new Sculpt();
	far.add(box, [0, -0.21, 0], [3.55, 0.42, 7.5], 0x8f8990);
	far.add(box, [-1.25, -6.1, 0], [0.52, 12, 1], 0x797582);
	far.beam([-1.68, 0.93, -3.54], [-1.68, 0.93, 3.54], 0.041, 0x867c6d);
	far.add(box, [-0.7, 0.46, 0], [0.45, 0.1, 2.02], variant ? 0x9b7955 : 0x99724f);
	for (const z of [-2.46, 2.53]) {
		far.add(box, [0.06, 0.21, z], [2.24, 0.42, 1.39], 0x867c6d);
		if (vegetation) far.add(box, [0.06, 0.447, z], [2.12, 0.04, 1.27], 0x514739);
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
/** Two small roadside waiting terraces use the existing slatted benches. The
 * perforated timber back and canted metal canopy remain open to the skyline. */
function addPromenadeShelters(scene: T.Scene, place: Place) {
	const s = new Sculpt();
	for (const z of [-1.28, 1.28]) {
		s.add(box,[-1.34,.07,z],[.19,.11,.22],0x777169);
		s.add(box,[-1.34,1.28,z],[.085,2.48,.11],0x425759);
		s.beam([-1.34,1.79,z],[-.37,2.31,z],.05,0x516865);
	}
	for(let k=0;k<9;k++)
		s.add(box,[-1.39,1.26,-1.09+.27*k],[.052,1.90,.082], k%3===0 ? 0x93775d:0x795f4c);
	const pitch=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.075);
	s.add(box,[-.75,2.45,0],[1.65,.11,2.99],0x435b5e,pitch);
	s.add(box,[-.74,2.395,0],[1.54,.036,2.90],0xb79b72,pitch);
	s.add(box,[.063,2.39,0],[.056,.13,3.02],0x51696b);
	// Small stop flag: cream cap, green band and two route stripes.
	s.add(box,[-1.32,1.84,1.35],[.085,.52,.41],0xdbceab);
	s.add(box,[-1.272,2.0,1.35],[.018,.12,.41],0x315750);
	s.add(box,[-1.272,1.84,1.33],[.018,.021,.28],0x476963);
	s.add(box,[-1.272,1.76,1.30],[.018,.021,.22],0x607668);
	const mat=new T.MeshLambertMaterial({vertexColors:true});
	const group=new T.Group(); group.name="Two open tram shelters";
	const mesh=new T.InstancedMesh(s.mesh(),mat,2);
	for (const [i,site] of [1,6].entries()){
		const [m,x]=promenadeSites[site],o=new T.Object3D();
		place(o,m,x,-.45);if(x>0)o.rotateY(Math.PI);
		o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
	}
	mesh.computeBoundingSphere();group.add(mesh);scene.add(group);
}
/** Four instanced furniture batches plus one static walkway for the whole district. Close detail is submitted only
 * for sites inside the LOD radius; no billboard faces the camera. */
export function addRushPromenade(scene: T.Scene, place: Place, vegetation = rushDiagnosticEnabled("vegetation")) {
	addWalkway(scene, place);
	addPromenadeShelters(scene, place);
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
