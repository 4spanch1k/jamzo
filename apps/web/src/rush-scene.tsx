import { useEffect, useRef } from "react";
import * as T from "three";
import { installRushCarModels } from "./rush-cars";
import { addRushWayfinding } from "./rush-wayfinding";
import {
	gates,
	lapCount,
	lapLength,
	pads,
	pickups,
	type Race,
} from "../../../games/almaty-rush/src/race";

// Follow the same closed center line for the level mesh, cars and camera. The
// wide approach gives the opening frame a long S bend rather than a hairpin.
const circuit = new T.CatmullRomCurve3(
	[
		[0, 0, 13],
		[-2, 0.2, -11],
		[-5, 0.8, -32],
		[1, 1.6, -54],
		[16, 2.6, -67],
		[37, 2.9, -62],
		[50, 1.9, -40],
		[53, 0.9, -15],
		[52, -0.2, 12],
		[43, -0.6, 31],
		[23, -0.5, 37],
		[6, -0.25, 29],
	].map(([x, y, z]) => new T.Vector3(x, y, z)),
	true,
);
circuit.arcLengthDivisions = 768;
const centerPoint = new T.Vector3();
const tangent = new T.Vector3();
const phase = (meter: number) =>
	T.MathUtils.euclideanModulo(meter, lapLength) / lapLength;

const place = (obj: T.Object3D, meter: number, offset: number, height = 0) => {
	const u = phase(meter);
	circuit.getPointAt(u, centerPoint);
	circuit.getTangentAt(u, tangent);
	const angle = Math.atan2(-tangent.x, -tangent.z);
	obj.position.set(
		centerPoint.x + Math.cos(angle) * offset,
		centerPoint.y + height,
		centerPoint.z - Math.sin(angle) * offset,
	);
	obj.rotation.y = angle;
};
const solid = (color: number, metalness = 0, roughness = 0.8) =>
	new T.MeshStandardMaterial({ color, metalness, roughness });
const glow = (color: number) => new T.MeshBasicMaterial({ color });
const box = new T.BoxGeometry(1, 1, 1);
function part(
	parent: T.Object3D,
	mesh: T.BufferGeometry,
	material: T.Material,
	x = 0,
	y = 0,
	z = 0,
) {
	const obj = new T.Mesh(mesh, material);
	obj.position.set(x, y, z);
	parent.add(obj);
	return obj;
}

function bodyHull(rows: number[][]) {
	const points: number[] = [],
		indices: number[] = [];
	for (const [z, w, bottom, shoulder, top] of rows) {
		for (const [x, y] of [
			[-w * 0.84, bottom],
			[-w, shoulder],
			[-w * 0.74, top],
			[w * 0.74, top],
			[w, shoulder],
			[w * 0.84, bottom],
		])
			points.push(x, y, z);
	}
	for (let r = 0; r < rows.length - 1; r++)
		for (let i = 0; i < 6; i++) {
			const a = r * 6 + i,
				b = r * 6 + ((i + 1) % 6);
			indices.push(a, a + 6, b, b, a + 6, b + 6);
		}
	for (let i = 1; i < 5; i++) {
		const end = (rows.length - 1) * 6;
		indices.push(0, i, i + 1, end, end + i + 1, end + i);
	}
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
	g.setIndex(indices);
	g.computeVertexNormals();
	return g;
}

function sportsCar(color: number) {
	const car = new T.Group(),
		paint = new T.MeshPhysicalMaterial({
			color,
			metalness: 0.42,
			roughness: 0.24,
			clearcoat: 1,
			clearcoatRoughness: 0.14,
		}),
		glass = solid(0x26364c, 0.52, 0.16),
		black = solid(0x151927, 0.1, 0.55);
	// Longitudinal cross sections shape a sloping hood, high wheel arches and a short rear deck.
	const shell = bodyHull([
		[-2.05, 0.68, 0.24, 0.37, 0.48],
		[-1.5, 0.96, 0.22, 0.58, 0.68],
		[-0.64, 1.02, 0.2, 0.61, 0.73],
		[0.52, 1.01, 0.2, 0.61, 0.73],
		[1.36, 1.04, 0.24, 0.68, 0.82],
		[1.93, 0.89, 0.3, 0.58, 0.71],
	]);
	paint.side = T.DoubleSide;
	glass.side = T.DoubleSide;
	part(car, shell, paint).castShadow = true;
	part(
		car,
		bodyHull([
			[-0.85, 0.73, 0.61, 0.68, 0.7],
			[-0.24, 0.72, 0.68, 0.91, 1.14],
			[0.45, 0.7, 0.68, 0.96, 1.16],
			[1.14, 0.72, 0.7, 0.76, 0.8],
		]),
		glass,
	);
	part(car, box, paint, 0, 1.155, 0.17).scale.set(1.04, 0.055, 0.57);
	const vent = solid(0x1c2330);
	for (const z of [1.08, 1.17, 1.26])
		part(car, box, vent, 0, 0.81, z).scale.set(0.97, 0.038, 0.042);
	for (const x of [-0.9, 0.9])
		part(car, box, black, x, 0.22, 0.07).scale.set(0.2, 0.12, 1.8);
	part(car, box, black, 0, 0.47, 1.95).scale.set(0.9, 0.14, 0.06);
	part(car, box, glow(0xefddb1), 0, 0.45, 1.99).scale.set(0.27, 0.1, 0.03);
	const wheel = new T.CylinderGeometry(0.36, 0.36, 0.2, 16),
		rim = new T.CylinderGeometry(0.22, 0.22, 0.215, 12),
		alloy = solid(0xced1da, 0.5, 0.32);
	for (const x of [-0.93, 0.93])
		for (const z of [-1.22, 1.17]) {
			part(car, wheel, black, x, 0.36, z).rotation.z = Math.PI / 2;
			part(car, rim, alloy, x, 0.36, z).rotation.z = Math.PI / 2;
		}
	for (const x of [-0.71, 0.71]) {
		part(car, box, glow(0xff334c), x, 0.58, 1.93).scale.set(0.43, 0.085, 0.06);
		part(car, box, glow(0xf3f8ff), x, 0.46, -1.91).scale.set(0.34, 0.09, 0.08);
		part(car, box, black, x, 0.86, 1.48).scale.set(0.08, 0.32, 0.13);
		part(car, box, paint, 1.06 * Math.sign(x), 0.76, -0.46).scale.set(
			0.22,
			0.12,
			0.27,
		);
	}
	part(car, box, black, 0, 0.28, 1.9).scale.set(1.54, 0.18, 0.19);
	part(car, box, black, 0, 1.04, 1.48).scale.set(2.16, 0.085, 0.35);
	const flame = new T.Group();
	const plume = new T.ConeGeometry(0.14, 1.5, 9),
		cyan = glow(0x64eeff);
	for (const x of [-0.57, 0.57])
		part(flame, plume, cyan, x, 0.33, 2.43).rotation.x = Math.PI / 2;
	car.add(flame);
	flame.visible = false;
	return { car, flame };
}

function ribbon(
	scene: T.Scene,
	start: number,
	end: number,
	left: number,
	right: number,
	height: number,
	material: T.Material,
) {
	const points: number[] = [],
		index: number[] = [],
		uv: number[] = [];
	const cursor = new T.Object3D();
	const segments = Math.ceil((end - start) / 1.5);
	for (let i = 0; i <= segments; i++) {
		const m = start + ((end - start) * i) / segments;
		for (const side of [left, right]) {
			place(cursor, m, side, height);
			points.push(cursor.position.x, cursor.position.y, cursor.position.z);
			uv.push((side - left) / 5, (m - start) / 5);
		}
		if (i < segments)
			index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
	}
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
	g.setIndex(index);
	g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	g.computeVertexNormals();
	const obj = part(scene, g, material);
	obj.receiveShadow = true;
}

function instances(
	scene: T.Scene,
	geo: T.BufferGeometry,
	mat: T.Material,
	transforms: T.Matrix4[],
) {
	const mesh = new T.InstancedMesh(geo, mat, transforms.length);
	transforms.forEach((matrix, i) => {
		mesh.setMatrixAt(i, matrix);
	});
	scene.add(mesh);
	return mesh;
}

function buildScenery(scene: T.Scene, redraw: () => void) {
	addRushWayfinding(scene, place);
	const loader = new T.TextureLoader();
	let seed = 745;
	const rnd = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	const canvasMap = (
		width: number,
		height: number,
		draw: (ctx: CanvasRenderingContext2D) => void,
	) => {
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (ctx) draw(ctx);
		const map = new T.CanvasTexture(canvas);
		map.colorSpace = T.SRGBColorSpace;
		map.anisotropy = 4;
		return map;
	};
	const roadMap = (url: string, colorSpace: T.ColorSpace = T.NoColorSpace) => {
		const map = loader.load(url, redraw);
		map.colorSpace = colorSpace;
		map.wrapS = map.wrapT = T.RepeatWrapping;
		map.anisotropy = 4;
		return map;
	};
	const asphalt = new T.MeshStandardMaterial({
		color: 0xa598b1,
		emissive: 0x392d3d,
		emissiveIntensity: 0.34,
		map: roadMap("/rush-art/road-albedo.webp", T.SRGBColorSpace),
		normalMap: roadMap("/rush-art/road-normal.webp"),
		normalScale: new T.Vector2(0.68, 0.68),
		roughnessMap: roadMap("/rush-art/road-roughness.webp"),
		roughness: 1,
		metalness: 0.025,
	});
	ribbon(scene, 0, lapLength, -7.2, 7.2, 0, asphalt);

	const edgePaint = solid(0xd8c4be, 0.01, 0.88);
	const concrete = solid(0x555268, 0.04, 0.82);
	const curb = solid(0x887183, 0.08, 0.78);
	const lantern = glow(0xffb36a);
	const white = glow(0xe6d5cb);
	for (const side of [-1, 1]) {
		const edge = side === 1 ? [6.56, 6.66] : [-6.66, -6.56];
		const rail = side === 1 ? [7.32, 7.55] : [-7.55, -7.32];
		const base = side === 1 ? [7.1, 7.42] : [-7.42, -7.1];
		ribbon(scene, 0, lapLength, edge[0], edge[1], 0.04, edgePaint);
		ribbon(scene, 0, lapLength, rail[0], rail[1], 0.86, curb);
		ribbon(scene, 0, lapLength, base[0], base[1], 0.16, concrete);
		if (side === 1) ribbon(scene, 0, lapLength, 7.29, 7.34, 0.79, lantern);
	}
	const cursor = new T.Object3D();
	const matrix = (
		m: number,
		x: number,
		y: number,
		w: number,
		h: number,
		d: number,
	) => {
		place(cursor, m, x, y);
		cursor.scale.set(w, h, d);
		cursor.updateMatrix();
		return cursor.matrix.clone();
	};
	const bars: T.Matrix4[] = [],
		marks: T.Matrix4[] = [],
		decks: T.Matrix4[] = [],
		pillars: T.Matrix4[] = [];
	const reflectors: T.Matrix4[] = [];
	for (let m = 0; m < lapLength; m += 2) {
		decks.push(matrix(m, 0, -0.62, 15.5, 1.1, 2.85));
		for (const side of [-1, 1]) {
			bars.push(matrix(m, side * 7.42, 0.41, 0.15, 0.78, 2.65));
			if (m % 8 === 0)
				marks.push(matrix(m, side * 2.15, 0.025, 0.095, 0.035, 3.5));
			if (m % 6 === 0)
				reflectors.push(matrix(m, side * 7.31, 0.62, 0.05, 0.14, 0.32));
		}
		if (m % 14 === 0) pillars.push(matrix(m, 0, -6.5, 2.5, 12, 3));
	}
	instances(scene, box, concrete, bars);
	instances(scene, box, white, marks);
	instances(scene, box, solid(0x4c485a), decks);
	instances(scene, box, solid(0x5c586e), pillars);
	instances(scene, box, lantern, reflectors);

	const city = (glass: boolean) =>
		new T.MeshStandardMaterial({
			color: 0xd4c5d5,
			metalness: glass ? 0.34 : 0.04,
			roughness: glass ? 0.27 : 0.82,
			map: canvasMap(256, 256, (ctx) => {
				ctx.fillStyle = glass ? "#3c405c" : "#7a6573";
				ctx.fillRect(0, 0, 256, 256);
				const blues = ["#2c3f58", "#65597c", "#3d4c6c", "#7b637d", "#43516c"];
				for (let row = 0; row < 10; row++)
					for (let col = 0; col < 8; col++) {
						const x = col * 32 + 2,
							y = row * 25.6 + 2;
						ctx.fillStyle =
							rnd() < 0.29
								? "#bc7b53"
								: blues[Math.floor(rnd() * blues.length)];
						ctx.fillRect(x, y, glass ? 29 : 23, glass ? 22 : 14);
						if (glass) {
							ctx.fillStyle = "#bfb0c45b";
							ctx.fillRect(x, y, 29, 1);
							ctx.fillStyle = "#40364d";
							ctx.fillRect(x + 16, y, 1, 22);
						}
					}
			}),
			emissive: 0xffa85e,
			emissiveIntensity: 0.7,
			emissiveMap: canvasMap(256, 256, (ctx) => {
				ctx.fillStyle = "#000";
				ctx.fillRect(0, 0, 256, 256);
				for (let row = 0; row < 10; row++)
					for (let col = 0; col < 8; col++) {
						if (rnd() > (glass ? 0.27 : 0.13)) continue;
						ctx.fillStyle = rnd() < 0.45 ? "#e8bc85" : "#685050";
						ctx.fillRect(
							col * 32 + 4,
							row * 25.6 + 3,
							glass ? 25 : 18,
							glass ? 20 : 12,
						);
					}
			}),
		});
	const towers: T.Matrix4[] = [],
		offices: T.Matrix4[] = [],
		roofs: T.Matrix4[] = [],
		plinths: T.Matrix4[] = [],
		balconies: T.Matrix4[] = [];
	const trees: T.Matrix4[] = [],
		crowns: T.Matrix4[] = [],
		trunks: T.Matrix4[] = [];
	const plant = new T.Object3D();
	const compose = (
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
		yaw = 0,
	) => {
		plant.position.set(x, y, z);
		plant.rotation.set(0, yaw, 0);
		plant.scale.set(w, h, d);
		plant.updateMatrix();
		return plant.matrix.clone();
	};
	const points = circuit.getSpacedPoints(100);
	const offRoad = (x: number, z: number, clearance: number) =>
		points.every(
			(point) => (x - point.x) ** 2 + (z - point.z) ** 2 > clearance ** 2,
		);
	function building(
		m: number,
		side: number,
		offset: number,
		w: number,
		d: number,
		h: number,
		glass: boolean,
	) {
		place(cursor, m, side * offset);
		const { x, z } = cursor.position;
		if (!offRoad(x, z, 8.6 + Math.hypot(w, d) / 2)) return;
		const yaw = cursor.rotation.y * 0.58;
		const base = -11.9;
		(glass ? towers : offices).push(compose(x, base + h / 2, z, w, h, d, yaw));
		roofs.push(compose(x, base + h, z, w * 1.04, 0.3, d * 1.035, yaw));
		plinths.push(compose(x, base + 0.75, z, w * 1.13, 1.5, d * 1.14, yaw));
		if (h > 16) {
			roofs.push(compose(x, base + h + 0.62, z, w * 0.54, 1, d * 0.64, yaw));
			if (glass)
				roofs.push(compose(x, base + h + 1.4, z, w * 0.29, 0.7, d * 0.38, yaw));
		}
	}
	// A low, warm commercial facade beside the opening bend, and a taller glass volume behind it.
	building(12, 1, 16.5, 8.6, 9.4, 15.4, true);
	building(29, 1, 20, 13, 9, 17.7, true);
	building(37, -1, 16.8, 9, 8, 10, false);
	for (let m = 5; m < lapLength; m += 12)
		for (const side of [-1, 1]) {
			building(
				m,
				side,
				17 + rnd() * 9,
				6.5 + rnd() * 5,
				5 + rnd() * 7,
				7 + rnd() * 13,
				rnd() < 0.45,
			);
			building(
				m + 4,
				side,
				35 + rnd() * 11,
				8 + rnd() * 6,
				7 + rnd() * 8,
				8 + rnd() * 14,
				rnd() < 0.35,
			);
		}
	// The second skyline layer drifts slower than the close glass and trees.
	for (const [x, z, w, d, h] of [
		[-36, -73, 12, 8, 12],
		[-23, -81, 9, 9, 16],
		[-12, -89, 11, 8, 14],
		[3, -91, 12, 9, 17],
		[24, -92, 9, 8, 15],
		[40, -94, 13, 9, 19],
		[60, -77, 11, 9, 15],
		[75, -60, 14, 9, 16],
	]) {
		const top = -12 + h;
		offices.push(
			compose(x, -12 + h / 2, z, w, h, d),
			compose(x - w * 0.18, top + 0.8, z - 0.7, w * 0.62, 1.6, d * 0.78),
		);
		roofs.push(
			compose(x - w * 0.18, top + 1.65, z - 0.7, w * 0.63, 0.18, d * 0.79),
		);
		for (let floor = 2.4; floor < h - 1.6; floor += 2.75) {
			balconies.push(
				compose(x, -12 + floor, z + d * 0.5, w * 0.84, 0.18, 0.84),
			);
		}
	}
	instances(scene, box, city(true), towers);
	const apartmentBatch = instances(scene, box, city(false), offices);
	const tint = new T.Color();
	for (let i = 0; i < offices.length; i++) {
		tint.setHex([0xe2c0b8, 0xbdb6cf, 0xe2cdd1, 0xd3bac7][i % 4]);
		apartmentBatch.setColorAt(i, tint);
	}
	instances(scene, box, solid(0x5f5068, 0.1, 0.7), roofs);
	instances(scene, box, solid(0x55465b), plinths);
	instances(scene, box, solid(0x796779), balconies);
	const ground = part(
		scene,
		new T.PlaneGeometry(420, 420),
		solid(0x5c4c5e, 0, 0.97),
		15,
		-12.05,
		-28,
	);
	ground.rotation.x = -Math.PI / 2;
	for (let m = 0; m < lapLength; m += 3.5)
		for (const side of [-1, 1]) {
			place(cursor, m + rnd() * 2, side * (10.2 + rnd() * 8));
			const { x, z } = cursor.position;
			if (!offRoad(x, z, 9.5)) continue;
			const top = -6.85 + rnd() * 7.35;
			const r = 1.2 + rnd() * 0.9;
			trunks.push(compose(x, (-12 + top) / 2, z, 0.18, top + 12, 0.18));
			trees.push(compose(x, top - 0.2, z, r, 1.8 + rnd(), r * 0.92, rnd()));
			for (const nudge of [-0.75, 0.8]) {
				crowns.push(
					compose(
						x + nudge,
						top + 0.65 + rnd(),
						z + rnd(),
						r * 0.72,
						1.15 + rnd(),
						r * 0.68,
						rnd(),
					),
				);
			}
		}
	instances(
		scene,
		new T.CylinderGeometry(0.7, 1, 1, 5),
		solid(0x473645),
		trunks,
	);
	instances(scene, new T.IcosahedronGeometry(1, 1), solid(0x304a47), trees);
	instances(scene, new T.IcosahedronGeometry(1, 1), solid(0x45564e), crowns);

	const poles: T.Matrix4[] = [],
		bulbs: T.Matrix4[] = [],
		pools: T.Matrix4[] = [];
	for (let m = 7; m < lapLength; m += 21) {
		for (const side of [-1, 1]) {
			poles.push(
				matrix(m, side * 7.82, 3.05, 0.13, 6.1, 0.14),
				matrix(m, side * 7.34, 5.95, 1.18, 0.12, 0.14),
			);
			bulbs.push(matrix(m, side * 6.89, 5.83, 0.48, 0.11, 0.3));
			pools.push(matrix(m, side * 5.12, 0.048, 4.8, 1, 8.8));
		}
	}
	instances(scene, box, solid(0x635466), poles);
	instances(scene, box, lantern, bulbs);
	// Light projected onto the road without a per-lamp shadow or point-light pass.
	const lightPatch = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const lightMap = canvasMap(48, 48, (ctx) => {
		const gradient = ctx.createRadialGradient(24, 24, 1, 24, 24, 24);
		gradient.addColorStop(0, "#ffbf81");
		gradient.addColorStop(0.36, "#e5a65f9a");
		gradient.addColorStop(1, "#e5a65f00");
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, 48, 48);
	});
	instances(
		scene,
		lightPatch,
		new T.MeshBasicMaterial({
			map: lightMap,
			transparent: true,
			opacity: 0.21,
			blending: T.AdditiveBlending,
			depthWrite: false,
			toneMapped: false,
		}),
		pools,
	);
	const barrier = solid(0xfd813e),
		black = solid(0x35333a),
		warm = glow(0xffdf91),
		coneGeo = new T.ConeGeometry(0.36, 1, 9);
	for (const gate of gates.filter(({ distance }) => distance < lapLength)) {
		const obj = new T.Group();
		place(obj, gate.distance, gate.lane * 4.3);
		scene.add(obj);
		part(obj, box, barrier, 0, 0.56, 0).scale.set(2.35, 0.93, 0.52);
		for (const x of [-0.7, 0, 0.7])
			part(obj, box, warm, x, 0.56, 0.27).scale.set(0.24, 0.7, 0.045);
		for (const x of [-0.9, 0.9])
			part(obj, box, black, x, 0.1, 0).scale.set(0.42, 0.2, 0.85);
		for (const x of [-1.55, 1.55]) {
			part(obj, coneGeo, barrier, x, 0.54, 0.12);
			part(obj, box, black, x, 0.06, 0.12).scale.set(0.64, 0.12, 0.64);
		}
	}

	const boostPads = pads
		.filter(({ distance }) => distance < lapLength)
		.map((pad) => {
			const arrows = glow(0x47f2f7);
			arrows.toneMapped = false;
			const panel = new T.MeshStandardMaterial({
				color: 0x104052,
				emissive: 0x138ba2,
				emissiveIntensity: 0.26,
				roughness: 0.78,
			});
			const base = part(scene, box, panel);
			place(base, pad.distance - 0.15, pad.lane * 4.3, 0.035);
			base.scale.set(3.4, 0.006, 5.2);

			for (const dz of [-0.75, 0, 0.75])
				for (const side of [-1, 1]) {
					const obj = part(scene, box, arrows);
					place(obj, pad.distance + dz, pad.lane * 4.3 + side * 0.55, 0.055);
					obj.rotation.y += side * 0.53;
					obj.scale.set(0.22, 0.04, 1.3);
				}
			return { ...pad, arrows, panel };
		});
	for (let i = 0; i < 16; i++)
		for (let j = 0; j < 2; j++) {
			const tile = part(scene, box, (i + j) % 2 ? black : white);
			place(tile, j * 0.85, -6.875 + i * 0.86, 0.05);
			tile.scale.set(0.86, 0.03, 0.85);
		}
	const localPickups = pickups.filter(({ distance }) => distance < lapLength);
	const pickupMat = new T.MeshStandardMaterial({
		color: 0xc372d9,
		emissive: 0x8b2aa7,
		emissiveIntensity: 0.56,
		roughness: 0.42,
		metalness: 0.18,
	});
	const pickupTrim = glow(0xff95eb);
	pickupTrim.toneMapped = false;
	const items = localPickups.map((p) => {
		const holder = new T.Group();
		place(holder, p.distance, p.lane * 4.3, 1.16);
		const ornament = new T.Group();
		holder.add(ornament);
		part(ornament, box, pickupMat).scale.set(0.88, 0.88, 0.88);
		for (const y of [-0.46, 0.46]) {
			part(ornament, box, pickupTrim, 0, y, 0).scale.set(0.98, 0.055, 0.98);
		}
		for (const x of [-0.465, 0.465])
			for (const z of [-0.465, 0.465]) {
				part(ornament, box, pickupTrim, x, 0, z).scale.set(0.045, 0.9, 0.045);
			}
		scene.add(holder);
		return { holder, ornament, distance: p.distance };
	});
	return { items, boostPads };
}

// Keep the HTML HUD and photographic skyline at display resolution. Only the 3D
// backing buffer trades pixels for sustained frame time on weaker projectors.
function renderQuality(baseRatio: number) {
	const tiers = [1, 0.83, 0.67];
	let tier = 0,
		samples = 0,
		elapsed = 0,
		fastWindows = 0;
	return (frameMs: number): number | undefined => {
		// A hidden tab or a single long suspension is not a GPU benchmark.
		if (frameMs <= 0 || frameMs > 1000) {
			samples = elapsed = fastWindows = 0;
			return;
		}
		samples++;
		elapsed += Math.min(frameMs, 200);
		if (elapsed < 950 || samples < 6) return;
		const mean = elapsed / samples;
		samples = elapsed = 0;
		fastWindows = mean < 19 ? fastWindows + 1 : 0;
		const next =
			mean > 36
				? Math.min(tier + 1, tiers.length - 1)
				: fastWindows >= 4
					? Math.max(0, tier - 1)
					: tier;
		if (next === tier) return;
		tier = next;
		fastWindows = 0;
		return baseRatio * tiers[tier];
	};
}

export function Circuit({
	race,
	label,
	unavailable,
	failed,
	onFailed,
	present,
	boosting,
}: {
	race: Race;
	label: string;
	unavailable: string;
	failed: boolean;
	onFailed: (failed: boolean) => void;
	present?: readonly boolean[];
	boosting?: readonly boolean[];
}) {
	const host = useRef<HTMLDivElement>(null),
		live = useRef(race),
		livePresence = useRef(present),
		liveBoosts = useRef(boosting);
	live.current = race;
	livePresence.current = present;
	liveBoosts.current = boosting;
	useEffect(() => {
		const node = host.current;
		if (!node) return;
		let gl: T.WebGLRenderer;
		try {
			gl = new T.WebGLRenderer({
				antialias: true,
				alpha: true,
				powerPreference: "high-performance",
			});
		} catch {
			onFailed(true);
			return;
		}
		const scene = new T.Scene(),
			camera = new T.PerspectiveCamera(49, 1, 0.1, 260);
		scene.fog = new T.FogExp2(0xae8c9b, 0.0091);
		const baseRatio = Math.min(devicePixelRatio, 1.6);
		const sampleQuality = renderQuality(baseRatio);
		gl.setPixelRatio(baseRatio);
		gl.setClearColor(0x000000, 0);
		gl.outputColorSpace = T.SRGBColorSpace;
		gl.toneMapping = T.ACESFilmicToneMapping;
		gl.toneMappingExposure = 1.1;
		node.appendChild(gl.domElement);
		let disposed = false,
			needsDraw = true;
		const reflections = new T.TextureLoader().load(
			"/rush-art/almaty-dusk.webp",
			(image) => {
				if (disposed) return;
				image.mapping = T.EquirectangularReflectionMapping;
				image.colorSpace = T.SRGBColorSpace;
				scene.environment = image;
				scene.environmentIntensity = 0.5;
				needsDraw = true;
			},
		);
		scene.add(new T.HemisphereLight(0xfbdce7, 0x68709c, 1.82));
		const sun = new T.DirectionalLight(0xffbd91, 2.9);
		sun.position.set(41, 25, -55);
		scene.add(sun);
		const { items, boostPads } = buildScenery(scene, () => {
			if (!disposed) needsDraw = true;
		});
		const cars = [0x167eff, 0xd62a45, 0xf3b839, 0x12a973].map(sportsCar);
		for (const { car } of cars) scene.add(car);
		const stopCarModels = installRushCarModels(cars, () => {
			needsDraw = true;
		});
		// A soft contact patch grounds each car without a screen-size dynamic shadow map.
		const shadowCanvas = document.createElement("canvas");
		shadowCanvas.width = shadowCanvas.height = 64;
		const ctx = shadowCanvas.getContext("2d");
		if (ctx) {
			const gradient = ctx.createRadialGradient(32, 32, 5, 32, 32, 32);
			gradient.addColorStop(0, "rgba(8,9,20,.8)");
			gradient.addColorStop(1, "rgba(8,9,20,0)");
			ctx.fillStyle = gradient;
			ctx.fillRect(0, 0, 64, 64);
		}
		const shadowMap = new T.CanvasTexture(shadowCanvas),
			shadowMat = new T.MeshBasicMaterial({
				map: shadowMap,
				transparent: true,
				depthWrite: false,
			});
		for (const { car } of cars) {
			const s = part(
				car,
				new T.PlaneGeometry(3.25, 5.4),
				shadowMat,
				0,
				0.045,
				0,
			);
			s.rotation.x = -Math.PI / 2;
		}
		let id = 0,
			last: Race | null = null;
		const resize = () => {
			const rect = node.getBoundingClientRect();
			if (!rect.width || !rect.height) return;
			gl.setSize(rect.width, rect.height, false);
			camera.aspect = rect.width / rect.height;
			// Portrait needs a wider horizontal field so the outer lanes remain in view.
			camera.fov = Math.max(
				49,
				T.MathUtils.radToDeg(
					2 * Math.atan(Math.tan(T.MathUtils.degToRad(27.5)) / camera.aspect),
				),
			);
			camera.updateProjectionMatrix();
			needsDraw = true;
		};
		const watcher = new ResizeObserver(resize);
		watcher.observe(node);
		resize();
		const pos = new T.Object3D(),
			aim = new T.Object3D(),
			padIdle = new T.Color(0x47f2f7),
			padActive = new T.Color(0xe9ffff);
		let previousMovingFrame: number | undefined;
		function render(now: number) {
			// Sample the *next* animation frame after actual race work, not the
			// network snapshot interval (hosts receive snapshots less often than RAF).
			if (previousMovingFrame !== undefined) {
				const ratio = sampleQuality(
					document.hidden ? 0 : now - previousMovingFrame,
				);
				if (ratio !== undefined) {
					gl.setPixelRatio(ratio);
					needsDraw = true;
				}
			}
			const r = live.current;
			previousMovingFrame =
				!document.hidden &&
				last !== null &&
				r !== last &&
				(r.distance !== last.distance || r.seconds !== last.seconds)
					? now
					: undefined;
			const active = livePresence.current;
			const boosts = liveBoosts.current;
			let effectsChanged = false;
			for (const [index, { car, flame }] of cars.entries()) {
				const visible = active === undefined || active[index] === true;
				const nitro =
					visible &&
					(boosts === undefined
						? index === 0 && r.turbo > 0
						: boosts[index] === true);
				if (visible !== car.visible || nitro !== flame.visible)
					effectsChanged = true;
				car.visible = visible;
				flame.visible = nitro;
			}
			if (r !== last || needsDraw || effectsChanged) {
				last = r;
				needsDraw = false;
				place(cars[0].car, r.distance, r.x * 4.3, 0.03);
				cars[0].car.rotation.z = -T.MathUtils.clamp(
					r.sideSpeed * 0.038,
					-0.11,
					0.11,
				);
				r.rivals.forEach((bot, i) => {
					place(cars[i + 1].car, bot.distance, bot.x * 4.3, 0.03);
					cars[i + 1].car.rotation.z = -T.MathUtils.clamp(
						bot.sideSpeed * 0.034,
						-0.095,
						0.095,
					);
				});
				for (const pad of boostPads) {
					let pulse = 0;
					for (const [index, { flame }] of cars.entries()) {
						const driver = index === 0 ? r : r.rivals[index - 1];
						if (
							!flame.visible ||
							!driver ||
							Math.abs(driver.x - pad.lane) > 0.6
						)
							continue;
						const offset =
							T.MathUtils.euclideanModulo(
								driver.distance - pad.distance + lapLength / 2,
								lapLength,
							) -
							lapLength / 2;
						if (offset >= -0.8 && offset <= 7) {
							pulse = Math.max(pulse, Math.max(0, 1 - Math.abs(offset) / 7));
						}
					}
					pad.panel.emissiveIntensity = 0.26 + pulse * 0.9;
					pad.arrows.color.lerpColors(padIdle, padActive, pulse);
				}
				for (const [index, item] of items.entries()) {
					const currentLap = T.MathUtils.clamp(
						Math.floor(r.distance / lapLength),
						0,
						lapCount - 1,
					);
					const recordLap =
						r.distance - (item.distance + currentLap * lapLength) > 80
							? currentLap + 1
							: currentLap;
					item.holder.visible =
						recordLap < lapCount &&
						!r.collected.includes(recordLap * items.length + index);
					item.ornament.rotation.y = r.seconds * 1.75 + index;
					item.ornament.position.y = Math.sin(r.seconds * 3 + index) * 0.12;
				}
				place(pos, r.distance, r.x * 1.85 - 2.54, 5.32);
				pos.translateZ(13.3);
				place(aim, r.distance + 24, r.x * 0.62 - 0.42, 0.52);
				camera.position.copy(pos.position);
				camera.lookAt(aim.position);
				gl.render(scene, camera);
			}
			id = requestAnimationFrame(render);
		}
		render(performance.now());
		return () => {
			cancelAnimationFrame(id);
			watcher.disconnect();
			node.removeChild(gl.domElement);
			stopCarModels();
			const geometries = new Set<T.BufferGeometry>(),
				materials = new Set<T.Material>();
			scene.traverse((o) => {
				if (o instanceof T.Mesh) {
					if (o.geometry !== box) geometries.add(o.geometry);
					for (const mat of Array.isArray(o.material)
						? o.material
						: [o.material])
						materials.add(mat);
				}
			});
			disposed = true;
			for (const g of geometries) g.dispose();
			for (const m of materials) {
				if (m instanceof T.MeshStandardMaterial) {
					m.map?.dispose();
					m.normalMap?.dispose();
					m.roughnessMap?.dispose();
					m.emissiveMap?.dispose();
				} else if (m instanceof T.MeshBasicMaterial) m.map?.dispose();
				m.dispose();
			}
			reflections.dispose();
			shadowMap.dispose();
			gl.dispose();
		};
	}, [onFailed]);
	return (
		<div ref={host} className="rush-circuit" role="img" aria-label={label}>
			{failed && <p className="rush-no-gl">{unavailable}</p>}
		</div>
	);
}
