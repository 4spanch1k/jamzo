import { useEffect, useRef, useState } from "react";
import * as T from "three";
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
				cylinder,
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
			for (const g of [cube, cylinder, ball]) if (!queue.has(g)) g.dispose();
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
function makeRocket(index: number) {
	const o = new T.Group(),
		ink = painted(0x172335, 0.55),
		trim = painted(0x9eafb4, 0.75, 0.26),
		shell = painted(0xeee8d3, 0.24, 0.31),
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
	return o;
}
function skyline(parent: T.Group) {
	const random = rng(198);
	const mats = [
		painted(0x77778b, 0.1, 1),
		painted(0x77798e, 0.1, 1),
		painted(0x575f78, 0.1, 1),
	];
	for (let l = 0; l < 3; l++) {
		const verts: number[] = [],
			idx: number[] = [],
			cols: number[] = [],
			n = 95,
			rows = 8;
		const wave = (x: number) =>
			3.5 * Math.sin(x * 0.067 + l) +
			2.8 * Math.sin(x * 0.16 + 2.1 * l) +
			6 * Math.cos(0.031 * x + l);
		for (let j = 0; j < rows; j++)
			for (let i = 0; i <= n; i++) {
				const x = -240 + (i * 480) / n + random() * 1.8,
					f = j / (rows - 1),
					h = (l * 3 + 12 + wave(x) + random() * 2) * (1 - f);
				verts.push(x, h - 1, -158 + l * 40 + f * 34);
				const c = new T.Color(h > 13 && l === 0 ? 0xffd9be : 0xffffff);
				c.multiplyScalar(0.87 + random() * 0.13);
				cols.push(c.r, c.g, c.b);
				if (j && i) {
					const p = j * (n + 1) + i;
					idx.push(p - 1, p - n - 2, p, p, p - n - 2, p - n - 1);
				}
			}
		const g = new T.BufferGeometry();
		g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
		g.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
		g.setIndex(idx);
		g.computeVertexNormals();
		mats[l].vertexColors = true;
		mats[l].flatShading = true;
		mats[l].side = T.DoubleSide;
		addMesh(parent, g, mats[l]);
	}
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
	b.box(concrete, 0, -0.63, -15, 400, 1, 330);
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
	paving.repeat.set(54, 45);
	paving.anisotropy = 4;
	concrete.map = paving;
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
	skyline(parent);
}

function skyDome() {
	const g = new T.SphereGeometry(270, 40, 24),
		m = new T.ShaderMaterial({
			side: T.BackSide,
			depthWrite: false,
			fog: false,
			uniforms: { ascent: { value: 0 } },
			vertexShader: `varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
			fragmentShader: `varying vec3 d;uniform float ascent;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise2(vec2 uv){vec2 i=floor(uv), f=fract(uv);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){vec3 ray=normalize(d);float a=clamp(ascent,0.,1.),h=ray.y;float orbit=smoothstep(.46,.91,a);
 vec3 dusk=mix(vec3(.84,.45,.37),vec3(.39,.46,.67),smoothstep(-.13,.06,h));dusk=mix(dusk,vec3(.038,.075,.24),smoothstep(-.015,.48,h));
 float sd=max(0.,dot(ray,normalize(vec3(-.46,.034,-1.))));dusk+=vec3(.63,.25,.09)*pow(sd,14.)+vec3(1.,.69,.35)*smoothstep(.9991,.9998,sd);
 vec3 deep=mix(vec3(.12,.18,.35),vec3(.012,.018,.065),smoothstep(-.28,.25,h));vec3 col=mix(dusk,deep,orbit);
 float band=pow(max(0.,1.-abs(ray.x*.39+ray.y+.09)*2.9),7.)*noise2(ray.xy*8.)*.12;col+=vec3(.38,.22,.54)*band*orbit;
 vec2 sphereUv=vec2(atan(ray.z,ray.x),asin(ray.y));vec2 grid=sphereUv*280.;vec2 ci=floor(grid);float seed=hash(ci);float point=max(0.,1.-length(fract(grid)-.5)*2.25);col+=vec3(.84,.91,1.)*point*smoothstep(.981,.999,seed)*(.14+.86*orbit);
 vec3 pc=normalize(vec3(.05,-1.17,-1.4));float limb=dot(ray,pc)-.831;float planet=smoothstep(-.001,.003,limb);float gleam=exp(-abs(limb)*85.);
 vec2 uv=sphereUv*9.; vec2 bend=vec2(noise2(uv*.75),noise2(uv*.65+13.));uv+=bend*1.25;
 float land=noise2(uv)*.5+noise2(uv*3.)*.29+noise2(uv*8.)*.15+noise2(uv*20.)*.06;
 vec2 cur=uv*vec2(1.2,3.4);cur.y+=1.23*sin(cur.x*.86+noise2(cur*.32));float vapor=noise2(cur)*.48+noise2(cur*2.8)*.34+noise2(cur*8.)*.18;
 vec3 earth=mix(vec3(.03,.14,.24),vec3(.16,.28,.30),smoothstep(.47,.57,land));earth=mix(earth,vec3(.66,.77,.80),smoothstep(.48,.79,vapor)*.82);earth=mix(earth,vec3(.3,.55,.69),gleam*.77);
 col=mix(col,earth,planet*orbit);col+=vec3(.22,.57,1.)*gleam*.57*orbit;
 gl_FragColor=vec4(col,1.);}`,
		});
	const mesh = new T.Mesh(g, m);
	mesh.renderOrder = -100;
	mesh.frustumCulled = false;
	return { mesh, m };
}
function mountScene(
	canvas: HTMLCanvasElement,
	read: () => RocketSnapshot | null,
) {
	const renderer = new T.WebGLRenderer({
		canvas,
		alpha: false,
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
	const sky = skyDome();
	scene.add(sky.mesh);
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
	const cloudMats = [0xf3d9cf, 0xdacbd9, 0xa6b1ce].map(
		(c) =>
			new T.SpriteMaterial({
				map: cloudTex,
				color: c,
				opacity: 0.51,
				transparent: true,
				depthWrite: false,
				rotation: 0,
			}),
	);
	const clouds = new T.Group();
	scene.add(clouds);
	for (let k = 0; k < 64; k++) {
		const s = new T.Sprite(cloudMats[k % 3]);
		const upper = k >= 33;
		const y = upper ? 42 + random() * 30 : 8 + random() * 6;
		s.position.set((random() - 0.5) * 148, y, -89 + random() * 69);
		s.scale.set(12 + random() * 22, 4 + random() * 7, 1);
		clouds.add(s);
	}
	const rockets = teams.map((_team, i) => {
		const craft = makeRocket(i);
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
		const puffs = Array.from({ length: 12 }, (_v, j) => {
			const mat = new T.SpriteMaterial({
				map: cloudTex,
				color: j % 3 ? 0xd6d7dc : 0xc0c9dc,
				opacity: 0,
				depthWrite: false,
			});
			const s = new T.Sprite(mat);
			scene.add(s);
			return s;
		});
		return { craft, flame, puffs, smoothed: 0 };
	});
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	let raf = 0,
		last = 0,
		easedLead = 0,
		dead = false,
		elapsed = 0,
		tracked = false,
		w = 1,
		h = 1;
	const resize = () => {
		const box = canvas.getBoundingClientRect();
		w = Math.max(1, box.width);
		h = Math.max(1, box.height);
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	resize();
	const look = new T.Vector3(),
		lightOne = new T.Color(0x9ca7c5),
		lightTwo = new T.Color(0x343f68);
	// Lower only the WebGL backing buffer when the display cannot sustain the scene;
	// scoreboard, labels and phone input keep their native resolution.
	let budgetStart = 0,
		budgetFrames = 0,
		fastWindows = 0;
	function frame(now: number) {
		if (dead) return;
		raf = requestAnimationFrame(frame);
		const dt = Math.min(0.085, (now - (last || now)) / 1000);
		last = now;
		if (document.hidden) {
			budgetStart = 0;
			budgetFrames = 0;
			return;
		}
		if (!budgetStart) budgetStart = now;
		budgetFrames++;
		if (now - budgetStart >= 1900) {
			const mean = (now - budgetStart) / budgetFrames;
			fastWindows = mean < 17.8 ? fastWindows + 1 : 0;
			const next =
				mean > 36
					? Math.max(0.64, drawRatio * 0.81)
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
		const data = read(),
			lanes = rockets.map((_r, i) =>
				data?.rockets.find((r) => r.team === teams[i]),
			),
			finish = data?.finishHeight || 1400;
		const maxFrac = Math.max(
			0,
			...lanes.map((l) => (l?.altitude || 0) / finish),
		);
		const snap = !!data && !tracked;
		tracked = !!data;
		const s = reduced || snap ? 1 : 1 - Math.exp(-dt * 5.6),
			sf = reduced || snap ? 1 : 1 - Math.exp(-dt * 3.5);
		elapsed += dt;
		easedLead += (maxFrac - easedLead) * sf;
		const altitude = easedLead * 145;
		const active = lanes.filter((r) => r && r.altitude > 0);
		// Track a tight racing pack, not just the leading nose. Ignore far-offscreen inactive pads.
		const spread =
			active.length > 1
				? Math.min(
						30,
						Math.max(
							0,
							(maxFrac -
								Math.min(...active.map((r) => (r?.altitude || 0) / finish))) *
								145,
						),
					)
				: 0;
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
		sky.mesh.position.copy(camera.position);
		sky.m.uniforms.ascent.value = easedLead;
		sun.intensity = 3.7 - easedLead;
		rim.intensity = 2.6 + easedLead;
		fog.color.lerpColors(lightOne, lightTwo, easedLead);
		fog.density = 0.012 - easedLead * 0.009;
		clouds.visible = easedLead < 0.77;
		ground.visible = easedLead < 0.74;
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
			for (let j = 0; j < entry.puffs.length; j++) {
				const puff = entry.puffs[j];
				puff.visible = burn;
				if (!burn) continue;
				const a =
						(elapsed * (reduced ? 0.2 : 0.48) +
							j / entry.puffs.length +
							i * 0.17) %
						1,
					spread = a * a * (lift < 6 ? 3.15 : 1.06),
					r = j * 2.399 + i;
				const siz = 0.73 + a * (lift < 6 ? 3.9 : 2);
				puff.scale.set(siz * 1.19, siz, 1);
				puff.position.set(
					ship.position.x + Math.sin(r) * spread,
					Math.max(0.64, ship.position.y + 0.2 - a * (3.1 + power * 7)),
					ship.position.z + Math.cos(r) * spread,
				);
				puff.material.opacity =
					(1 - a) * (lift < 3 ? 0.61 : 0.3) * (0.35 + 0.65 * power);
			}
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
		[fault, setFault] = useState(false);
	ref.current = data;
	useEffect(() => {
		if (!canvas.current) return;
		try {
			return mountScene(canvas.current, () => ref.current);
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
 .jamzo-rocket canvas{display:block;width:100%;height:100%;position:absolute;inset:0}.jr-top{pointer-events:none;position:absolute;top:0;left:0;right:0;padding:clamp(12px,2.4cqw,30px);display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;background:linear-gradient(#0a172a99,transparent)}
 .jr-sign{display:flex;align-items:center;gap:10px;line-height:1}.jr-sign svg{width:clamp(25px,3.5cqw,42px);height:auto}.jr-sign strong{display:block;font-weight:950;font-size:clamp(20px,3.1cqw,46px);font-style:italic;letter-spacing:-.045em;color:#fff}.jr-sign small,.jr-time small{display:block;font:700 clamp(9px,1.05cqw,13px)/1.4 ui-monospace,monospace;letter-spacing:.13em;color:#e6eaf3}
 .jr-time{text-align:right;font:800 clamp(20px,2.6cqw,36px)/1 ui-monospace,monospace;text-shadow:0 2px 7px #14203e}
 .jr-bottom{position:absolute;bottom:0;left:0;right:0;padding:20px clamp(10px,2.4cqw,30px) clamp(10px,1.8cqw,22px);background:linear-gradient(transparent,#0a172ade 78%);pointer-events:none}
 .jr-lanes{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(5px,1.9cqw,25px);color:#fff}.jr-lane{min-width:0;padding-top:5px}.jr-meter{position:relative;height:3px;background:#d4def24b;overflow:hidden}.jr-meter i{display:block;height:100%;min-width:4px}.jr-readout{display:flex;align-items:center;justify-content:space-between;gap:4px;white-space:nowrap;margin:7px 0 0;font:700 clamp(9px,1.05cqw,15px)/1.1 ui-monospace,monospace}.jr-readout b{letter-spacing:.12em}.jr-unit{font-size:.8em;color:#c1cfdf}
 .jr-error{position:absolute;inset:40% 0 auto;padding:1rem;text-align:center;background:#162841}.jr-offline{font-size:11px;color:#e2e8f0;margin:0 0 8px}
 @container(max-width:520px){.jr-readout{flex-direction:column;align-items:flex-start;gap:4px}.jr-sign small,.jr-time small{letter-spacing:.045em}.jr-bottom{padding-top:12px}}
 `}</style>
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
