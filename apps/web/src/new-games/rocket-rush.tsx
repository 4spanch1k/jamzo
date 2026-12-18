import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
	RocketSnapshot,
	RocketTeam,
} from "../../../../games/rocket-rush/src/index";

type Props = {
	room: { game?: { state?: unknown } | null };
	language: string;
	seconds?: number;
};
const teams = ["blue", "red", "yellow", "green"] as const;
const colors = ["#29bcff", "#ff545e", "#ffd249", "#5beb9d"];
const teamColors = [0x1e85c7, 0xe4424b, 0xf6b51e, 0x25a76f];
const crewNames = ["AZURE", "VERMILION", "SAFFRON", "JADE"];
const stages = {
	en: [
		"Launchpad",
		"Liftoff",
		"Cloud deck",
		"Upper sky",
		"Outer space",
		"Flight complete",
		"WebGL unavailable",
		"Altitude",
		"Team flight",
		"No telemetry",
	],
	ru: [
		"Космодром",
		"Отрыв от земли",
		"Облака",
		"Стратосфера",
		"Открытый космос",
		"Полёт завершён",
		"WebGL недоступен",
		"Высота",
		"Командный полёт",
		"Нет телеметрии",
	],
	kk: [
		"Ғарыш айлағы",
		"Ұшып шығу",
		"Бұлттар",
		"Стратосфера",
		"Ғарыш кеңістігі",
		"Ұшу аяқталды",
		"WebGL қолжетімсіз",
		"Биіктік",
		"Командалық ұшу",
		"Дерек жоқ",
	],
};
const stageIdx = { pad: 0, liftoff: 1, clouds: 2, upper: 3, space: 4 };
function rng(initial: number) {
	let s = initial;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 4294967296;
	};
}
function snapshot(val: unknown): RocketSnapshot | null {
	const s = val as RocketSnapshot | undefined;
	return s?.kind === "rocket-rush" &&
		s.finishHeight > 0 &&
		Array.isArray(s.rockets)
		? s
		: null;
}
function painted(n: number, metal = 0.32, rough = 0.39) {
	return new T.MeshStandardMaterial({
		color: n,
		roughness: rough,
		metalness: metal,
	});
}
function unlit(n: number) {
	return new T.MeshBasicMaterial({ color: n });
}
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
function canvasTex(
	w: number,
	h: number,
	draw: (c: CanvasRenderingContext2D) => void,
) {
	const c = document.createElement("canvas");
	c.width = w;
	c.height = h;
	const ctx = c.getContext("2d");
	if (ctx) draw(ctx);
	const t = new T.CanvasTexture(c);
	t.colorSpace = T.SRGBColorSpace;
	return t;
}
function vaporTexture() {
	const random = rng(94);
	return canvasTex(128, 128, (c) => {
		for (let i = 0; i < 44; i++) {
			const a = random() * Math.PI * 2,
				r = Math.sqrt(random()) * 34,
				x = 64 + Math.cos(a) * r,
				y = 64 + Math.sin(a) * r,
				sz = 15 + random() * 24;
			const g = c.createRadialGradient(x, y, 0, x, y, sz);
			g.addColorStop(0, "rgba(255,255,255,.29)");
			g.addColorStop(0.52, "rgba(251,250,255,.14)");
			g.addColorStop(1, "rgba(255,255,255,0)");
			c.fillStyle = g;
			c.fillRect(x - sz, y - sz, sz * 2, sz * 2);
		}
	});
}
const starMap = () =>
	canvasTex(32, 32, (c) => {
		const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
		g.addColorStop(0, "#fff");
		g.addColorStop(0.21, "#fff");
		g.addColorStop(0.55, "rgba(255,255,255,.27)");
		g.addColorStop(1, "transparent");
		c.fillStyle = g;
		c.fillRect(0, 0, 32, 32);
	});
// Group repeated geometries by material and draw each group just once.
function builder(parent: T.Object3D) {
	const cube = new T.BoxGeometry(),
		cylinder = new T.CylinderGeometry(1, 1, 1, 16),
		ball = new T.SphereGeometry(1, 14, 10);
	const strut = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
	const queue = new Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>();
	const o = new T.Object3D(),
		axis = v(0, 1, 0);
	const stamp = (
		g: T.BufferGeometry,
		m: T.Material,
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
		rotation?: T.Quaternion,
	) => {
		o.position.set(x, y, z);
		o.scale.set(w, h, d);
		o.quaternion.identity();
		if (rotation) o.quaternion.copy(rotation);
		o.updateMatrix();
		if (!queue.has(g)) queue.set(g, new Map());
		const by = queue.get(g);
		if (!by) return;
		if (!by.has(m)) by.set(m, []);
		by.get(m)?.push(o.matrix.clone());
	};
	return {
		box: (
			m: T.Material,
			x: number,
			y: number,
			z: number,
			w: number,
			h: number,
			d: number,
		) => stamp(cube, m, x, y, z, w, h, d),
		cyl: (
			m: T.Material,
			x: number,
			y: number,
			z: number,
			r: number,
			h: number,
			d = r,
		) => stamp(cylinder, m, x, y, z, r, h, d),
		orb: (
			m: T.Material,
			x: number,
			y: number,
			z: number,
			w: number,
			h: number,
			d: number,
		) => stamp(ball, m, x, y, z, w, h, d),
		rod: (m: T.Material, a: T.Vector3, b: T.Vector3, r: number) => {
			const along = b.clone().sub(a),
				l = along.length(),
				mid = a.clone().add(b).multiplyScalar(0.5);
			stamp(
				strut,
				m,
				mid.x,
				mid.y,
				mid.z,
				r,
				l,
				r,
				new T.Quaternion().setFromUnitVectors(axis, along.normalize()),
			);
		},
		finish: () => {
			for (const [g, by] of queue)
				for (const [m, ms] of by) {
					const inst = new T.InstancedMesh(g, m, ms.length);
					ms.forEach((matrix, i) => {
						inst.setMatrixAt(i, matrix);
					});
					inst.castShadow = false;
					inst.receiveShadow = true;
					parent.add(inst);
				}
			for (const g of [cube, cylinder, ball, strut])
				if (!queue.has(g)) g.dispose();
		},
	};
}
function addMesh(
	parent: T.Object3D,
	g: T.BufferGeometry,
	m: T.Material,
	x = 0,
	y = 0,
	z = 0,
) {
	const mesh = new T.Mesh(g, m);
	mesh.position.set(x, y, z);
	parent.add(mesh);
	return mesh;
}
function latch(parent: T.Object3D, profile: number[][], mat: T.Material) {
	return addMesh(
		parent,
		new T.LatheGeometry(
			profile.map(([y, r]) => new T.Vector2(r, y)),
			40,
		),
		mat,
	);
}
// Static rigid pieces share vertex colours in one batch; no CPU/GPU per-rivet draws.
function batchRigid(root: T.Group, material: T.Material) {
	root.updateWorldMatrix(true, true);
	const parts: T.BufferGeometry[] = [],
		old = new Set<T.BufferGeometry>(),
		retired = new Set<T.Material>(),
		remove: T.Mesh[] = [];
	const inst = new T.Matrix4(),
		local = new T.Matrix4(),
		inverse = root.matrixWorld.clone().invert();
	root.traverse((obj) => {
		if (!(obj instanceof T.Mesh) || Array.isArray(obj.material)) return;
		const m = obj.material as T.MeshStandardMaterial;
		if (m.transparent || m.map || !m.color) return;
		old.add(obj.geometry);
		retired.add(m);
		remove.push(obj);
		for (let k = 0; k < (obj instanceof T.InstancedMesh ? obj.count : 1); k++) {
			local.copy(inverse).multiply(obj.matrixWorld);
			if (obj instanceof T.InstancedMesh) {
				obj.getMatrixAt(k, inst);
				local.multiply(inst);
			}
			// Keep the author's shared vertices. Expanding indexed triangles made
			// every hull ring and gantry brace pay repeated vertex shading.
			const geom = obj.geometry.clone();
			if (!geom.index) {
				const count = geom.getAttribute("position").count;
				geom.setIndex(
					new T.BufferAttribute(
						Uint32Array.from({ length: count }, (_, i) => i),
						1,
					),
				);
			}
			geom.applyMatrix4(local);
			geom.clearGroups();
			const n = geom.getAttribute("position").count,
				rgb = new Float32Array(n * 3);
			for (let t = 0; t < n; t++) {
				rgb[t * 3] = m.color.r;
				rgb[t * 3 + 1] = m.color.g;
				rgb[t * 3 + 2] = m.color.b;
			}
			for (const key of Object.keys(geom.attributes))
				if (key !== "position" && key !== "normal") geom.deleteAttribute(key);
			geom.setAttribute("color", new T.BufferAttribute(rgb, 3));
			parts.push(geom);
		}
	});
	if (!parts.length) return;
	const merged = mergeGeometries(parts, false);
	if (merged) {
		for (const o of remove) {
			o.removeFromParent();
			if (o instanceof T.InstancedMesh) o.dispose();
		}
		root.add(new T.Mesh(merged, material));
		for (const g of old) g.dispose();
		for (const m of retired) m.dispose();
	}
	for (const g of parts) g.dispose();
}
// A reusable photographic softbox response. Gloss stays on curved surfaces as they turn.
function glasshouseReflectance() {
	return canvasTex(160, 160, (c) => {
		const im = c.createImageData(160, 160);
		const cap = (a: number) => Math.max(0, Math.min(1, a));
		for (let iy = 0; iy < 160; iy++)
			for (let ix = 0; ix < 160; ix++) {
				const x = (ix + 0.5) / 80 - 1,
					y = 1 - (iy + 0.5) / 80,
					z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
				const sun = Math.max(0, -0.54 * x + 0.7 * y + 0.47 * z),
					rim = (1 - z) ** 2;
				const refl = 2 * z * y,
					line = Math.exp(-(((refl + 0.12) / 0.065) ** 2));
				const spec = Math.exp(
					-(((x + 0.39) / 0.12) ** 2 + ((y - 0.49) / 0.43) ** 2),
				);
				const fill = Math.exp(
					-(((x - 0.63) / 0.23) ** 2 + ((y - 0.12) / 0.48) ** 2),
				);
				const radiance = 0.06 + 0.59 * sun + 0.115 * (y * 0.5 + 0.5);
				const i = (iy * 160 + ix) * 4;
				const order = [
					radiance + 0.18 * sun + 0.5 * spec + 0.21 * rim + 0.2 * line,
					radiance + 0.38 * spec + 0.16 * fill + 0.21 * rim + 0.13 * line,
					radiance + 0.22 * fill + 0.3 * rim + 0.14 * line,
				];
				for (let ch = 0; ch < 3; ch++)
					im.data[i + ch] = Math.round(cap(order[ch]) ** 0.4545 * 255);
				im.data[i + 3] = 255;
			}
		c.putImageData(im, 0, 0);
	});
}
// Original fictional enamel and foil livery. UVs stick to the rotating hull,
// so panel edges and worn fasteners never swivel when the camera moves.
function hullFinish() {
	return canvasTex(768, 512, (c) => {
		const random = rng(841);
		c.fillStyle = "#eeebe1";
		c.fillRect(0, 0, 768, 512);
		for (let band = 0; band < 8; band++) {
			for (let col = 0; col < 12; col++) {
				const x = col * 64 + (band % 2) * 32 - 32,
					y = band * 64;
				c.fillStyle = `rgba(70,64,55,${0.025 + random() * 0.055})`;
				c.fillRect(x, y, 63, 63);
				c.fillStyle = "rgba(67,60,54,.28)";
				c.fillRect(x, y, 64, 1.2);
				c.fillRect(x, y, 1.4, 64);
				c.fillStyle = "rgba(255,255,253,.85)";
				c.fillRect(x + 1.4, y + 1.4, 62, 1);
				for (let j = 0; j < 4; j++) {
					c.fillStyle = "rgba(65,60,55,.32)";
					c.fillRect(x + 3 + j * 17, y + 3, 1.7, 1.7);
				}
			}
		}
		for (let k = 0; k < 16000; k++) {
			const x = random() * 768,
				y = random() * 512;
			c.fillStyle =
				random() > 0.5 ? "rgba(62,55,51,.055)" : "rgba(255,255,255,.20)";
			c.fillRect(x, y, 0.8 + random(), 1);
		}
		for (let i = 0; i < 6; i++) {
			const x = i * 128 + 22;
			c.fillStyle = "#677783";
			c.fillRect(x, 401, 7, 2);
			c.fillRect(x, 405, 16, 1.5);
			c.fillRect(x, 408.5, 11, 1.5);
			c.fillStyle = "#cf7049";
			c.fillRect(x - 7, 400, 3.5, 10);
		}
	});
}
function makeRocket(index: number, reflect: T.Texture, finish: T.Texture) {
	const o = new T.Group(),
		ink = painted(0x172335, 0.55),
		trim = painted(0x9eafb4, 0.75, 0.26),
		shell = new T.MeshMatcapMaterial({ map: finish, matcap: reflect }),
		accent = painted(teamColors[index], 0.45, 0.31);
	const glass = new T.MeshPhysicalMaterial({
		color: 0x153247,
		metalness: 0.63,
		roughness: 0.17,
		clearcoat: 1,
	});
	// One-piece enamel toy silhouette; porthole and insignia are raised surface details.
	latch(
		o,
		[
			[0.65, 0.74],
			[1, 1.08],
			[2, 1.3],
			[4.4, 1.43],
			[6.1, 1.38],
			[7, 1.17],
			[7.45, 0.86],
		],
		shell,
	);
	latch(
		o,
		[
			[7.05, 1.19],
			[7.5, 0.94],
			[8, 0.59],
			[8.43, 0.3],
			[8.73, 0.04],
			[8.76, 0],
		],
		accent,
	);
	latch(
		o,
		[
			[0.25, 0.72],
			[0.38, 0.92],
			[0.63, 0.91],
			[0.94, 0.77],
		],
		ink,
	);
	for (const [y, sz, r, m] of [
		[1.42, 0.34, 1.25, accent],
		[1.88, 0.11, 1.33, ink],
		[4.75, 0.07, 1.44, trim],
		[6.92, 0.12, 1.21, trim],
	] as const)
		latch(
			o,
			[
				[y, r],
				[y + sz, r],
			],
			m,
		);
	const win = new T.TorusGeometry(0.49, 0.085, 10, 40);
	const ring = addMesh(o, win, trim, 0, 5.88, 1.36);
	ring.rotation.x = -0.04;
	const b = builder(o);
	b.orb(glass, 0, 5.88, 1.36, 0.47, 0.47, 0.13);
	const glint = unlit(0xafdbff);
	b.orb(glint, -0.15, 6.04, 1.475, 0.13, 0.05, 0.019);
	const badge = canvasTex(256, 160, (c) => {
		c.textAlign = "center";
		c.fillStyle = "#1a2b35";
		c.font = "900 84px monospace";
		c.fillText(`0${index + 1}`, 128, 82);
		c.font = "bold 24px monospace";
		c.fillText(crewNames[index], 128, 119);
	});
	const plane = addMesh(
		o,
		new T.PlaneGeometry(1.53, 0.96),
		new T.MeshBasicMaterial({
			map: badge,
			transparent: true,
			depthWrite: false,
		}),
		0,
		3.53,
		1.47,
	);
	plane.renderOrder = 2;
	// Swept sculpted fins: curved leading edge, a contrasting cutout, and a brass foot.
	const shape = new T.Shape();
	shape.moveTo(0.89, 3.35);
	shape.quadraticCurveTo(1.4, 3.2, 1.68, 2.61);
	shape.lineTo(2.22, 0.96);
	shape.quadraticCurveTo(2.34, 0.58, 2.21, 0.32);
	shape.lineTo(2.03, 0.29);
	shape.lineTo(1.45, 1.37);
	shape.lineTo(0.99, 1.15);
	shape.closePath();
	const fin = new T.ExtrudeGeometry(shape, {
		depth: 0.18,
		bevelEnabled: true,
		bevelSegments: 2,
		steps: 1,
		bevelThickness: 0.08,
		bevelSize: 0.09,
		curveSegments: 8,
	});
	fin.translate(0, 0, -0.09);
	for (let k = 0; k < 3; k++) {
		const pivot = new T.Group();
		pivot.rotation.y = (k * Math.PI * 2) / 3 - Math.PI / 6;
		o.add(pivot);
		addMesh(pivot, fin, accent);
	}
	b.finish();
	batchRigid(
		o,
		new T.MeshMatcapMaterial({ matcap: reflect, vertexColors: true }),
	);
	return o;
}
const laneX = (i: number) => (i - 1.5) * 10.4;
function launchComplex(parent: T.Group) {
	const b = builder(parent),
		inkPad = painted(0x28343d, 0.48, 0.54),
		steel = painted(0x32475a, 0.62),
		braces = painted(0x9b9c95, 0.45),
		paint = painted(0xd5673c, 0.4),
		concrete = painted(0x777a7b, 0.15, 0.9),
		tar = painted(0x343f49, 0.12, 0.85),
		cream = painted(0xe2ddc6, 0.32),
		amber = unlit(0xffbe70),
		red = unlit(0xff5447),
		windows = unlit(0x8fbed5);
	b.box(concrete, 0, -0.63, -13, 125, 1, 109);
	b.box(tar, 0, -0.02, -8, 49, 0.1, 20);
	for (let n = -26; n <= 26; n += 3)
		b.box(cream, n, 0.074, 8, 1.5, 0.014, 0.13);
	for (let k = 0; k < 4; k++) {
		const x = laneX(k),
			z = k % 2 ? -2.1 : 0,
			accent = painted(teamColors[k], 0.28),
			tx = x - 3.5,
			tz = z - 2.7;
		b.cyl(steel, x, 0.16, z, 3.29, 0.28);
		b.cyl(braces, x, 0.36, z, 2.86, 0.17);
		b.cyl(inkPad, x, 0.48, z, 1.92, 0.1);
		for (let j = 0; j < 10; j++) {
			const a = j * 0.628;
			b.box(
				amber,
				x + 2.84 * Math.cos(a),
				0.48,
				z + 2.84 * Math.sin(a),
				0.18,
				0.08,
				0.18,
			);
		}
		for (const dx of [-0.65, 0.65])
			for (const dz of [-0.57, 0.57])
				b.box(steel, tx + dx, 5.4, tz + dz, 0.18, 10.7, 0.18);
		for (let j = 0; j < 5; j++) {
			const y = 0.4 + j * 2;
			b.box(j === 4 ? paint : steel, tx, y, tz, 1.68, 0.21, 1.5);
			for (const dz of [-0.57, 0.57]) {
				b.rod(
					braces,
					v(tx - 0.64, y, tz + dz),
					v(tx + 0.64, y + 1.95, tz + dz),
					0.055,
				);
				b.rod(
					braces,
					v(tx + 0.64, y, tz + dz),
					v(tx - 0.64, y + 1.95, tz + dz),
					0.055,
				);
			}
		}
		b.box(paint, tx, 10.55, tz, 1.7, 0.38, 1.5);
		b.box(steel, tx + 1.3, 8.3, tz, 3.5, 0.21, 0.5);
		b.rod(braces, v(tx, 9.6, tz), v(tx + 2.8, 8.38, tz), 0.08);
		b.orb(red, tx, 11, tz, 0.14, 0.16, 0.14);
		b.box(accent, x, 0.16, z + 3.64, 5.7, 0.16, 0.45);
	}
	// Taxiway paint, concrete seams and low inset lights give the apron a readable scale.
	const paving = canvasTex(256, 256, (c) => {
		c.fillStyle = "#eeeae3";
		c.fillRect(0, 0, 256, 256);
		const seed = rng(219);
		for (let k = 0; k < 7000; k++) {
			c.fillStyle =
				seed() < 0.5 ? "rgba(46,44,41,.075)" : "rgba(255,255,255,.18)";
			c.fillRect(seed() * 256, seed() * 256, 1 + seed() * 2, 1);
		}
		c.fillStyle = "rgba(62,64,62,.28)";
		c.fillRect(0, 0, 2, 256);
		c.fillRect(0, 0, 256, 2);
		c.fillStyle = "rgba(255,255,249,.65)";
		c.fillRect(2, 0, 1, 256);
		c.fillRect(0, 2, 256, 1);
	});
	paving.wrapS = paving.wrapT = T.RepeatWrapping;
	paving.repeat.set(18, 16);
	paving.anisotropy = 4;
	concrete.map = paving;
	// Dissolve the far apron into the real horizon. A hard rectangle through the
	// foothills looked like a flat grey wall during the camera climb.
	concrete.transparent = true;
	concrete.alphaMap = canvasTex(16, 128, (c) => {
		const g = c.createLinearGradient(0, 0, 0, 128);
		g.addColorStop(0, "#000");
		g.addColorStop(0.14, "#151515");
		g.addColorStop(0.35, "#e2e2e2");
		g.addColorStop(0.46, "#fff");
		g.addColorStop(1, "#fff");
		c.fillStyle = g;
		c.fillRect(0, 0, 16, 128);
	});
	concrete.alphaMap.colorSpace = T.NoColorSpace;
	concrete.depthWrite = false;
	for (let x = -30; x <= 30; x += 2.5)
		if (Math.abs(x) > 21 || x % 5 === 0)
			b.box(amber, x, 0.06, 7.7, 0.26, 0.014, 0.07);
	for (const x of [-20, 20]) {
		b.box(cream, x, 0.069, 1, 0.085, 0.02, 15);
		b.box(paint, x + 0.31, 0.069, 1, 0.1, 0.02, 15);
	}
	for (let i = 0; i < 4; i++) {
		const x = laneX(i);
		const map = canvasTex(384, 128, (c) => {
			c.textAlign = "center";
			c.font = "900 82px monospace";
			c.fillStyle = "#ddd7bd";
			c.fillText(`PAD 0${i + 1}`, 192, 81);
			c.fillRect(42, 102, 300, 4);
		});
		const m = new T.MeshBasicMaterial({
			map,
			transparent: true,
			depthWrite: false,
		});
		const slab = addMesh(
			parent,
			new T.PlaneGeometry(4.4, 1.5),
			m,
			x,
			0.105,
			5.0,
		);
		slab.rotation.x = -Math.PI / 2;
	}
	// The observation gallery and communications dome break up the repeated pad silhouette.
	const navy = painted(0x334b60, 0.45),
		teal = painted(0x427c8b, 0.48);
	b.box(navy, -17, 2.3, -23, 19, 4.5, 8);
	b.box(cream, -17, 4.78, -23, 20, 0.52, 8.8);
	b.box(teal, -17, 3.37, -18.88, 18, 1.64, 0.16);
	for (let k = 0; k < 15; k++)
		b.box(navy, -25.6 + k * 1.21, 3.37, -18.74, 0.08, 1.7, 0.09);
	b.orb(cream, -22, 6.44, -23, 3.37, 2.68, 3.37);
	b.cyl(steel, -22, 6.05, -23, 3.42, 0.19);
	b.box(steel, 14, 3.2, -17, 12, 6.4, 6);
	b.box(navy, 14, 6.51, -17, 12.4, 0.28, 6.4);
	for (let k = 0; k < 15; k++)
		b.box(braces, 8.25 + k * 0.79, 2, -13.93, 0.12, 3.6, 0.1);
	const sign = canvasTex(512, 110, (c) => {
		c.fillStyle = "#14283a";
		c.fillRect(0, 0, 512, 110);
		c.fillStyle = "#f4bc80";
		c.font = "900 64px monospace";
		c.fillText("ORBITAL / 04", 12, 78);
	});
	addMesh(
		parent,
		new T.PlaneGeometry(10.8, 2.05),
		new T.MeshBasicMaterial({ map: sign }),
		14,
		5.04,
		-13.82,
	);
	const random = rng(712);
	for (let k = 0; k < 24; k++) {
		const x = (random() - 0.5) * 150,
			z = -17 - random() * 37,
			w = 3 + random() * 8,
			h = 1.8 + random() * 3.2;
		b.box(braces, x, h / 2, z, w, h, 4);
		b.box(steel, x, h + 0.08, z, w + 0.31, 0.3, 4.3);
		for (let i = 0; i < w - 1; i += 1.1)
			b.box(
				random() < 0.4 ? amber : windows,
				x - w / 2 + i + 0.52,
				h * 0.61,
				z + 2.04,
				0.65,
				0.32,
				0.04,
			);
		if (k % 3 === 0) {
			b.cyl(cream, x, h + 1.2, z, 1.19, 2.4);
			b.orb(cream, x, h + 2.38, z, 1.19, 0.61, 1.19);
		}
	}
	for (let k = -8; k < 9; k++) {
		b.box(steel, k * 6, 1.9, -13, 0.07, 3.8, 0.07);
		b.box(amber, k * 6 - 0.3, 3.75, -13, 0.7, 0.12, 0.22);
	}
	b.finish();
	batchRigid(parent, new T.MeshLambertMaterial({ vertexColors: true }));
}

// Only scenery beyond the playable space is a photographed-style matte. The launch
// complex, vehicles, lighting details, exhaust and near cloud layer are real 3D.
// Only the photographic horizon uses compositor layers. Rendering a screen-wide
// sky shader in front of every pixel competed with vehicle materials on small GPUs.
// Source image pixels remain native-resolution even when the 3-D budget scales.
function photoSky(day: HTMLDivElement, space: HTMLDivElement) {
	let w = 1,
		h = 1,
		iw = 1,
		ih = 1;
	let lastX = NaN,
		lastY = NaN,
		lastMix = -1;
	function resize(width: number, height: number) {
		w = width;
		h = height;
		const aspect = w / h,
			crop = 0.962;
		iw = w / (Math.min(aspect / (16 / 9), 1) * crop);
		ih = h / (Math.min(16 / 9 / aspect, 1) * crop);
		for (const layer of [day, space]) {
			layer.style.width = `${iw}px`;
			layer.style.height = `${ih}px`;
		}
		lastX = NaN;
	}
	function position(ascent: number, yaw: number) {
		const climb = T.MathUtils.smoothstep(ascent, 0.01, 0.26);
		const x = Math.round((w / 2 - (0.5 + yaw) * iw) * 2) / 2;
		const dayY =
			Math.round((h / 2 - (0.48 + 0.3 * (1 - climb) - 0.23 * climb) * ih) * 2) /
			2;
		if (x !== lastX || dayY !== lastY) {
			day.style.transform = `translate3d(${x}px,${dayY}px,0)`;
			space.style.transform = `translate3d(${x}px,${h / 2 - 0.48 * ih}px,0)`;
			lastX = x;
			lastY = dayY;
		}
		const mix =
			Math.round(T.MathUtils.smoothstep(ascent, 0.27, 0.82) * 255) / 255;
		if (mix !== lastMix) {
			space.style.opacity = String(mix);
			day.style.visibility = mix >= 1 ? "hidden" : "visible";
			lastMix = mix;
		}
	}
	return { resize, position };
}
function Horizon({
	src,
	layer,
}: {
	src: string;
	layer: React.RefObject<HTMLDivElement | null>;
}) {
	// Duplicate single edge rows only where the camera sees outside the photograph;
	// equivalent to the old clamp-to-edge sampler. There is no full-screen shader.
	return (
		<div className="jr-photo" ref={layer} aria-hidden="true">
			<svg
				aria-hidden="true"
				viewBox="0 0 1535 864"
				overflow="visible"
				preserveAspectRatio="none"
				width="100%"
				height="100%"
			>
				<image
					href={src}
					width="1535"
					height="864"
					preserveAspectRatio="none"
				/>
				<svg
					aria-hidden="true"
					x="0"
					y="-432"
					width="1535"
					height="432"
					viewBox="0 0 1535 1"
					preserveAspectRatio="none"
				>
					<image
						href={src}
						width="1535"
						height="864"
						preserveAspectRatio="none"
					/>
				</svg>
				<svg
					aria-hidden="true"
					x="0"
					y="864"
					width="1535"
					height="432"
					viewBox="0 863 1535 1"
					preserveAspectRatio="none"
				>
					<image
						href={src}
						width="1535"
						height="864"
						preserveAspectRatio="none"
					/>
				</svg>
			</svg>
		</div>
	);
}
// A whole camera-facing wash of vapour takes one draw, not one per puff.
function vaporBatch(texture: T.Texture, capacity: number, dynamic: boolean) {
	const geo = new T.InstancedBufferGeometry();
	const q = new T.PlaneGeometry(1, 1);
	geo.setIndex(q.index);
	geo.setAttribute("position", q.getAttribute("position"));
	geo.setAttribute("uv", q.getAttribute("uv"));
	const centres = new T.InstancedBufferAttribute(
			new Float32Array(capacity * 3),
			3,
		),
		scales = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2),
		data = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
	for (const a of [centres, scales, data])
		if (dynamic) a.setUsage(T.DynamicDrawUsage);
	geo.setAttribute("centerPoint", centres);
	geo.setAttribute("puffSize", scales);
	geo.setAttribute("tint", data);
	geo.instanceCount = capacity;
	const mat = new T.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		uniforms: { tex: { value: texture } },
		// The tint is flat across a puff: convert it once per vertex, not once per
		// covered translucent pixel. The renderer outputs sRGB.
		vertexShader: `#include <colorspace_pars_fragment>
attribute vec3 centerPoint;attribute vec2 puffSize;attribute vec4 tint;varying vec4 col;varying vec2 puv;void main(){puv=uv;col=sRGBTransferOETF(tint);vec4 mv=modelViewMatrix*vec4(centerPoint,1.);mv.xy+=position.xy*puffSize;gl_Position=projectionMatrix*mv;}`,
		fragmentShader: `uniform sampler2D tex;varying vec4 col;varying vec2 puv;void main(){float alpha=texture2D(tex,puv).a*col.a;gl_FragColor=vec4(col.rgb,alpha);}`,
	});
	const mesh = new T.Mesh(geo, mat);
	mesh.frustumCulled = false;
	mesh.renderOrder = 3;
	return { geo, mesh, centres, scales, data };
}
function mountScene(
	canvas: HTMLCanvasElement,
	day: HTMLDivElement,
	space: HTMLDivElement,
	read: () => RocketSnapshot | null,
) {
	const renderer = new T.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: "high-performance",
	});
	const topRatio = Math.min(window.devicePixelRatio || 1, 1.6);
	let drawRatio = topRatio;
	renderer.setPixelRatio(drawRatio);
	renderer.outputColorSpace = T.SRGBColorSpace;
	renderer.toneMapping = T.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.02;
	const scene = new T.Scene();
	const camera = new T.PerspectiveCamera(34, 1, 0.33, 495),
		fog = new T.FogExp2(0x9ca7c5, 0.0095);
	scene.fog = fog;
	const sky = photoSky(day, space);
	scene.add(new T.HemisphereLight(0xffe2d0, 0x3d516d, 1.72));
	const sun = new T.DirectionalLight(0xffbd90, 3.75);
	sun.position.set(-40, 34, 22);
	scene.add(sun);
	const rim = new T.DirectionalLight(0x829ef5, 2.7);
	rim.position.set(18, 16, -24);
	scene.add(rim);
	const ground = new T.Group();
	launchComplex(ground);
	scene.add(ground);
	// Soft contact under the launch pads; lights are geometry to keep the GPU budget predictable.
	const shadow = canvasTex(96, 96, (c) => {
		const g = c.createRadialGradient(48, 48, 2, 48, 48, 47);
		g.addColorStop(0, "#000");
		g.addColorStop(0.48, "rgba(0,0,0,.65)");
		g.addColorStop(1, "transparent");
		c.fillStyle = g;
		c.fillRect(0, 0, 96, 96);
	});
	const contactMat = new T.MeshBasicMaterial({
		map: shadow,
		transparent: true,
		opacity: 0.58,
		depthWrite: false,
	});
	for (let i = 0; i < 4; i++) {
		const sh = addMesh(
			ground,
			new T.PlaneGeometry(8, 8),
			contactMat,
			laneX(i) + 0.9,
			0.094,
			(i % 2 ? -2.1 : 0) + 0.42,
		);
		sh.rotation.x = -Math.PI / 2;
	}
	const cloudTex = vaporTexture(),
		glowTex = starMap();
	const random = rng(308);
	const cloudLayer = vaporBatch(cloudTex, 20, false);
	for (let k = 0; k < 20; k++) {
		cloudLayer.centres.setXYZ(
			k,
			(random() - 0.5) * 155,
			27 + random() * 41,
			-70 + random() * 48,
		);
		cloudLayer.scales.setXY(k, 15 + random() * 22, 3 + random() * 5);
		cloudLayer.data.setXYZW(k, 0.83, 0.79, 0.85, 0.46);
	}
	scene.add(cloudLayer.mesh);
	const exhaust = vaporBatch(cloudTex, 48, true);
	scene.add(exhaust.mesh);
	const reflect = glasshouseReflectance(),
		hullMap = hullFinish();
	const rockets = teams.map((_team, i) => {
		const craft = makeRocket(i, reflect, hullMap);
		craft.scale.setScalar(1.12);
		craft.position.set(laneX(i), 0.51, i % 2 ? -2.1 : 0);
		scene.add(craft);
		const flame = new T.Group();
		craft.add(flame);
		const hot = new T.MeshBasicMaterial({
			color: 0xfff2b3,
			transparent: true,
			opacity: 0.94,
			depthWrite: false,
		});
		const fire = new T.MeshBasicMaterial({
			color:
				i === 0 ? 0x64d7ff : i === 1 ? 0xff7652 : i === 2 ? 0xffcd48 : 0x55e7ab,
			transparent: true,
			opacity: 0.68,
			blending: T.AdditiveBlending,
			depthWrite: false,
			side: T.DoubleSide,
			// Addition is order-independent; draw both faces in one pass.
			forceSinglePass: true,
		});
		latch(
			flame,
			[
				[-2.6, 0.015],
				[-1.3, 0.27],
				[-0.48, 0.59],
				[0.33, 0.68],
			],
			hot,
		);
		latch(
			flame,
			[
				[-4.5, 0.015],
				[-2.05, 0.33],
				[-0.53, 0.77],
				[0.32, 0.8],
			],
			fire,
		);
		const glow = new T.Sprite(
			new T.SpriteMaterial({
				map: glowTex,
				color: fire.color,
				opacity: 0.71,
				blending: T.AdditiveBlending,
				depthWrite: false,
			}),
		);
		glow.scale.set(4.7, 4.7, 1);
		glow.position.y = -0.38;
		flame.add(glow);
		return { craft, flame, smoothed: 0 };
	});
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	let padDrawn = false;
	let raf = 0,
		last = 0,
		easedLead = 0,
		dead = false,
		elapsed = 0,
		tracked = false,
		w = 1,
		h = 1;
	const resize = () => {
		padDrawn = false;
		const box = canvas.getBoundingClientRect();
		w = Math.max(1, box.width);
		h = Math.max(1, box.height);
		renderer.setSize(w, h, false);
		sky.resize(w, h);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	resize();
	const look = new T.Vector3(),
		lightOne = new T.Color(0xc19d90),
		lightTwo = new T.Color(0x343f68);
	// Lower only the WebGL backing buffer when the display cannot sustain the scene;
	// scoreboard, labels and phone input keep their native resolution.
	let budgetStart = 0,
		budgetFrames = 0,
		fastWindows = 0;
	// Snapshots are delivered at server tick rate. Cache rank/spread between ticks:
	// the visual loop should not allocate new arrays for the same game state.
	const lanes: (RocketSnapshot["rockets"][number] | undefined)[] = new Array(4);
	let cached: RocketSnapshot | null = null,
		finish = 1400,
		maxFrac = 0,
		spread = 0;
	function frame(now: number) {
		if (dead) return;
		raf = requestAnimationFrame(frame);
		const dt = Math.min(0.085, (now - (last || now)) / 1000);
		last = now;
		if (document.hidden) {
			padDrawn = false;
			budgetStart = 0;
			budgetFrames = 0;
			return;
		}
		const data = read();
		if (data !== cached) {
			cached = data;
			finish = data?.finishHeight || 1400;
			maxFrac = 0;
			let minActive = 1;
			for (let i = 0; i < 4; i++) {
				const l = data?.rockets.find((r) => r.team === teams[i]);
				lanes[i] = l;
				const a = (l?.altitude || 0) / finish;
				if (a > 0 && a < minActive) minActive = a;
				if (a > maxFrac) maxFrac = a;
			}
			spread = Math.min(30, Math.max(0, maxFrac - minActive) * 145);
		}
		// A parked pad has no moving geometry until any team provides input.
		// Keep its submitted frame; CSS matte images and HUD load/update independently.
		// Never count these idle browser ticks in the active drawing budget.
		const parked =
			maxFrac === 0 &&
			easedLead < 0.00001 &&
			lanes.every((lane) => !lane?.speed);
		if (parked && padDrawn) {
			budgetStart = 0;
			budgetFrames = 0;
			fastWindows = 0;
			return;
		}
		padDrawn = parked;
		if (!budgetStart) budgetStart = now;
		budgetFrames++;
		if (now - budgetStart >= 1900) {
			const mean = (now - budgetStart) / budgetFrames;
			fastWindows = mean < 17.8 ? fastWindows + 1 : 0;
			const next =
				mean > 22
					? Math.max(0.7, drawRatio * 0.83)
					: fastWindows >= 3
						? Math.min(topRatio, drawRatio + 0.12)
						: drawRatio;
			if (Math.abs(next - drawRatio) > 0.03) {
				drawRatio = next;
				renderer.setPixelRatio(drawRatio);
				fastWindows = 0;
			}
			budgetStart = now;
			budgetFrames = 0;
		}
		const snap = !!data && !tracked;
		tracked = !!data;
		const s = reduced || snap ? 1 : 1 - Math.exp(-dt * 5.6),
			sf = reduced || snap ? 1 : 1 - Math.exp(-dt * 3.5);
		elapsed += dt;
		easedLead += (maxFrac - easedLead) * sf;
		const altitude = easedLead * 145;
		const centerY = altitude - 0.46 * spread;
		const distance = Math.max(43 + spread * 0.72, 47 / Math.max(0.3, w / h));
		const dogleg = reduced ? 0 : Math.sin(easedLead * Math.PI) * 2.8;
		camera.position.set(
			5.2 + dogleg,
			centerY + 11.7 + easedLead * 2.6,
			distance + 0.5,
		);
		look.set(0, centerY + 4.5 + easedLead * 1.8, -1.3);
		camera.lookAt(look);
		sky.position(easedLead, dogleg * 0.0027);
		sun.intensity = 3.7 - easedLead;
		rim.intensity = 2.6 + easedLead;
		fog.color.lerpColors(lightOne, lightTwo, easedLead);
		fog.density = 0.0065 - easedLead * 0.004;
		cloudLayer.mesh.visible = easedLead > 0.065 && easedLead < 0.63;
		let puffCount = 0;
		ground.visible = easedLead < 0.22;
		for (let i = 0; i < 4; i++) {
			const entry = rockets[i],
				l = lanes[i],
				target = T.MathUtils.clamp((l?.altitude || 0) / finish, 0, 1);
			entry.smoothed += (target - entry.smoothed) * s;
			const lift = entry.smoothed * 145,
				power = Math.min(1, (l?.speed || 0) / 63),
				burn = power > 0.018 && !data?.finished;
			const ship = entry.craft;
			ship.position.y = 0.51 + lift;
			ship.rotation.z = reduced
				? 0
				: Math.sin(elapsed * 0.9 + i) * 0.018 * power;
			ship.rotation.y = 0.12 + 0.15 * Math.sin(i * 1.1 + easedLead * 2);
			entry.flame.visible = burn;
			entry.flame.scale.y =
				(0.48 + 0.95 * power) *
				(reduced ? 1 : 1 + 0.07 * Math.sin(elapsed * 14 + i));
			if (!burn) continue;
			for (let j = 0; j < 12; j++) {
				const a = (elapsed * (reduced ? 0.2 : 0.48) + j / 12 + i * 0.17) % 1;
				const spread = a * a * (lift < 6 ? 3.18 : 1.13),
					r = j * 2.399 + i;
				const sz = 0.74 + a * (lift < 6 ? 4.15 : 2.08);
				exhaust.centres.setXYZ(
					puffCount,
					ship.position.x + Math.sin(r) * spread,
					Math.max(0.64, ship.position.y + 0.2 - a * (3.1 + power * 7)),
					ship.position.z + Math.cos(r) * spread,
				);
				exhaust.scales.setXY(puffCount, sz * 1.22, sz);
				exhaust.data.setXYZW(
					puffCount,
					0.73 + 0.16 * (1 - a),
					0.69 + 0.12 * a,
					0.68 + 0.19 * a,
					(1 - a) * (lift < 3 ? 0.68 : 0.33) * (0.35 + 0.65 * power),
				);
				puffCount++;
			}
		}
		exhaust.mesh.visible = puffCount > 0;
		exhaust.geo.instanceCount = puffCount;
		if (puffCount) {
			exhaust.centres.needsUpdate = true;
			exhaust.scales.needsUpdate = true;
			exhaust.data.needsUpdate = true;
		}
		renderer.render(scene, camera);
	}
	raf = requestAnimationFrame(frame);
	return () => {
		dead = true;
		cancelAnimationFrame(raf);
		observer.disconnect();
		const gs = new Set<T.BufferGeometry>(),
			ms = new Set<T.Material>(),
			tx = new Set<T.Texture>();
		scene.traverse((o) => {
			const obj = o as T.Mesh;
			if (obj.geometry) gs.add(obj.geometry);
			if (obj.material)
				for (const m of Array.isArray(obj.material)
					? obj.material
					: [obj.material])
					ms.add(m);
			if (o instanceof T.InstancedMesh) o.dispose();
		});
		cloudTex.dispose();
		reflect.dispose();
		for (const m of ms) {
			for (const val of Object.values(m))
				if (val instanceof T.Texture) tx.add(val);
			m.dispose();
		}
		for (const g of gs) g.dispose();
		for (const t of tx) t.dispose();
		renderer.dispose();
	};
}
export default function RocketRush({ room, language, seconds }: Props) {
	const data = snapshot(room.game?.state),
		ref = useRef(data),
		canvas = useRef<HTMLCanvasElement>(null),
		day = useRef<HTMLDivElement>(null),
		space = useRef<HTMLDivElement>(null),
		[fault, setFault] = useState(false);
	ref.current = data;
	useEffect(() => {
		if (!canvas.current || !day.current || !space.current) return;
		try {
			return mountScene(
				canvas.current,
				day.current,
				space.current,
				() => ref.current,
			);
		} catch {
			setFault(true);
		}
	}, []);
	const lang =
			language === "ru"
				? "ru"
				: language === "kk" || language === "kz"
					? "kk"
					: "en",
		words = stages[lang],
		leader = data?.rockets.reduce<RocketSnapshot["rockets"][number] | null>(
			(a, r) => (!a || r.altitude > a.altitude ? r : a),
			null,
		),
		phase = data?.finished ? 5 : stageIdx[leader?.stage || "pad"],
		remaining = data
			? Math.max(0, Math.ceil((data.durationMs - data.elapsedMs) / 1000))
			: typeof seconds === "number"
				? Math.max(0, Math.ceil(seconds))
				: null;
	return (
		<section className="jamzo-rocket" aria-label="Rocket Rush">
			<style>{`
 .jamzo-rocket{isolation:isolate;position:relative;overflow:hidden;width:100%;height:clamp(320px,72svh,860px);min-width:0;background:#192740;color:#f8f5e9;border-radius:16px;font-family:Inter,system-ui,sans-serif;container-type:inline-size}
 .jr-photo{pointer-events:none;position:absolute;top:0;left:0;will-change:transform,opacity}.jr-photo svg{display:block}.jr-photo+.jr-photo{opacity:0}
 .jamzo-rocket canvas{display:block;width:100%;height:100%;position:absolute;inset:0}.jr-top{pointer-events:none;position:absolute;top:0;left:0;right:0;padding:clamp(12px,2.4cqw,30px);display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;background:linear-gradient(#0a172a99,transparent)}
 .jr-sign{display:flex;align-items:center;gap:10px;line-height:1}.jr-sign svg{width:clamp(25px,3.5cqw,42px);height:auto}.jr-sign strong{display:block;font-weight:950;font-size:clamp(20px,3.1cqw,46px);font-style:italic;letter-spacing:-.045em;color:#fff}.jr-sign small,.jr-time small{display:block;font:700 clamp(9px,1.05cqw,13px)/1.4 ui-monospace,monospace;letter-spacing:.13em;color:#e6eaf3}
 .jr-time{text-align:right;font:800 clamp(20px,2.6cqw,36px)/1 ui-monospace,monospace;text-shadow:0 2px 7px #14203e}
 .jr-bottom{position:absolute;bottom:0;left:0;right:0;padding:20px clamp(10px,2.4cqw,30px) clamp(10px,1.8cqw,22px);background:linear-gradient(transparent,#0a172ade 78%);pointer-events:none}
 .jr-lanes{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(5px,1.9cqw,25px);color:#fff}.jr-lane{min-width:0;padding-top:5px}.jr-meter{position:relative;height:3px;background:#d4def24b;overflow:hidden}.jr-meter i{display:block;height:100%;min-width:4px}.jr-readout{display:flex;align-items:center;justify-content:space-between;gap:4px;white-space:nowrap;margin:7px 0 0;font:700 clamp(9px,1.05cqw,15px)/1.1 ui-monospace,monospace}.jr-readout b{letter-spacing:.12em}.jr-unit{font-size:.8em;color:#c1cfdf}
 .jr-error{position:absolute;inset:40% 0 auto;padding:1rem;text-align:center;background:#162841}.jr-offline{font-size:11px;color:#e2e8f0;margin:0 0 8px}
 @container(max-width:520px){.jr-readout{flex-direction:column;align-items:flex-start;gap:4px}.jr-sign small,.jr-time small{letter-spacing:.045em}.jr-bottom{padding-top:12px}}
 `}</style>
			<Horizon layer={day} src="/rocket-rush/steppe-dawn.webp" />
			<Horizon layer={space} src="/rocket-rush/orbital-earth.webp" />
			<canvas ref={canvas} aria-label={words[phase]} />
			<div className="jr-top">
				<div className="jr-sign">
					<svg aria-hidden="true" viewBox="0 0 36 40" fill="none">
						<path
							d="M2 30 20 3h8L12 30Zm10 7L30 10l3 8-13 19Z"
							fill="#ffc471"
						/>
					</svg>
					<div>
						<small>JAMZO / ORBITAL</small>
						<strong>ROCKET RUSH</strong>
					</div>
				</div>
				<div className="jr-time">
					{data?.finished
						? "FIN"
						: remaining === null
							? "—"
							: String(Math.floor(remaining / 60)).padStart(2, "0") +
								":" +
								String(remaining % 60).padStart(2, "0")}
					<small>{words[phase]}</small>
				</div>
			</div>
			<div className="jr-bottom">
				{!data && <p className="jr-offline">{words[9]}</p>}
				<div className="jr-lanes">
					{teams.map((team: RocketTeam, i) => {
						const r = data?.rockets.find((t) => t.team === team),
							m = Math.floor(r?.altitude || 0);
						return (
							<div key={team} className="jr-lane">
								<div className="jr-meter">
									<i
										style={{
											background: colors[i],
											width: `${data ? (100 * m) / data.finishHeight : 0}%`,
										}}
									/>
								</div>
								<div className="jr-readout">
									<b style={{ color: colors[i] }}>
										{data?.finished && data.winners.includes(team)
											? "★"
											: `0${i + 1}`}{" "}
										/ {crewNames[i]}
									</b>
									<span>
										{r ? m.toLocaleString(lang) : "—"}{" "}
										<span className="jr-unit">{lang === "en" ? "m" : "м"}</span>
									</span>
								</div>
							</div>
						);
					})}
				</div>
			</div>
			{fault && (
				<p role="status" className="jr-error">
					{words[6]}
				</p>
			)}
		</section>
	);
}
