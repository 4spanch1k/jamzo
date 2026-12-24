import { createNitroWake } from "./rush-nitro-wake";
import { slotBoosting, jetEnvelope } from "./rush-nitro";
import { neonContactPatch, exhaustTints } from "./rush-neon";
import { addEnergyOptics } from "./rush-energy-optics";
import { installCityHorizon } from "./rush-city-horizon";
import { gateWidth, gateDepth } from "../../../games/almaty-rush/src/barrier";
import { createContactVfx, type ContactState } from "./rush-contact-vfx";
import { facadeProbe } from "./rush-facade-probe";
import { rushDiagnosticEnabled } from "./rush-diagnostics";
import { installDistrictLight } from "./rush-district-light";
import { circuit, circuitPhase, sampleCircuit } from "./rush-circuit";
import { addRoadStructure, addRouteDistricts } from "./rush-route-districts";
import { rushRoadMaterials, stitchRoadNormals, hasBakedMarking, hasBakedLamp, roadEnd, roadStart } from "./rush-hero-road";
import { cameraFov, createRaceCamera } from "./rush-camera";
import { renderQuality } from "./rush-render-quality";
import { useEffect, useRef } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { DDSLoader } from "three/addons/loaders/DDSLoader.js";
import { coupeInputs } from "./rush-coupe-optics";
import { tyreScrub } from "./rush-driving-feedback";
import { addSkidMarks } from "./rush-skid-marks";
import { createTyreSampler } from "./rush-road-contact";
import { chassisSteering, createSuspension } from "./rush-suspension";
import { installRushCarModels } from "./rush-cars";
import { addCityWalkers } from "./rush-city-walkers";
import { addRecoveredBeds,addTreeWells } from "./rush-planted-verges";
import { addRushPromenade } from "./rush-promenade";
import { addRushHeroCity,heroCitySites } from "./rush-hero-city";
import { addRushWayfinding } from "./rush-wayfinding";
import {
	gates,
	impactSeconds,
	lapCount,
	lapLength,
	pads,
	pickups,
	type Race,
} from "../../../games/almaty-rush/src/race";

const centerPoint = new T.Vector3();
const tangent = new T.Vector3();
const phase = circuitPhase;

const place = (obj: T.Object3D, meter: number, offset: number, height = 0) => {
	sampleCircuit(meter, offset, centerPoint, tangent);
	const angle = Math.atan2(-tangent.x, -tangent.z);
	obj.position.set(
		centerPoint.x,
		centerPoint.y + height,
		centerPoint.z,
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

function sportsCar(color: number, slot: number) {
	const car = new T.Group(),
		wheels = new T.Group(),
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
	part(car, shell, paint).receiveShadow = true;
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
			part(wheels, wheel, black, x, 0.36, z).rotation.z = Math.PI / 2;
			part(wheels, rim, alloy, x, 0.36, z).rotation.z = Math.PI / 2;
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
		cyan = glow(exhaustTints[slot].getHex());
	for (const x of [-0.57, 0.57])
		part(flame, plume, cyan, x, 0.33, 2.43).rotation.x = Math.PI / 2;
	flame.visible = false;
	const roadFrame = new T.Group();
	roadFrame.rotation.order = "YXZ";
	roadFrame.add(car, wheels, flame);
	return { car: roadFrame, chassis: car, wheels, flame, inputs: coupeInputs(), solve: createSuspension() };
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
			uv.push((side - left) / 5, m / 5);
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
	// The hero atlas already ray-traces every static city caster. Keep live
	// shadows while it streams; once on the GPU, don't sample them twice.
	if (start === roadStart && material instanceof T.MeshStandardMaterial && material.lightMap) {
		material.lightMap.onUpdate = () => { obj.receiveShadow = false; };
	}
	return g;
}

function instances(
	scene: T.Scene,
	geo: T.BufferGeometry,
	mat: T.Material,
	transforms: T.Matrix4[],
	visible = true,
) {
	const mesh = new T.InstancedMesh(geo, mat, transforms.length);
	mesh.visible = visible;
	transforms.forEach((matrix, i) => {
		mesh.setMatrixAt(i, matrix);
	});
	scene.add(mesh);
	return mesh;
}

function spatialInstances(
	scene: T.Scene, geometry: T.BufferGeometry, material: T.Material,
	transforms: T.Matrix4[], visible = true,
) {
	const cells = new Map<string,T.Matrix4[]>();
	for (const transform of transforms) {
		const e=transform.elements;
		const key=Math.floor(e[12]/80)+":"+Math.floor(e[14]/80);
		let batch=cells.get(key);
		if(!batch) { batch=[];cells.set(key,batch); }
		batch.push(transform);
	}
	for(const batch of cells.values()) instances(scene,geometry,material,batch,visible).computeBoundingSphere();
}

function buildScenery(scene: T.Scene, redraw: () => void) {
	addRushWayfinding(scene, place);
	// Reserve image-based specular lighting for glossy car paint. Rough concrete,
	// medians and rooftops need only the same sunset key and cool hemisphere.
	const matte = (color: number) => new T.MeshLambertMaterial({ color });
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
	const [districtRoad, asphalt] = rushRoadMaterials(loader, redraw, rushDiagnosticEnabled("roadMaterials"));
	const shopDeck = ribbon(scene, roadStart, roadEnd, -7.2, 7.2, 0, districtRoad);
	const outerDeck = ribbon(scene, roadEnd, lapLength + roadStart, -7.2, 7.2, 0, asphalt);
	stitchRoadNormals(shopDeck, outerDeck);
	const sampleTyres = createTyreSampler(shopDeck, outerDeck);

	const edgePaint = matte(0xd8c4be);
	const concrete = matte(0x555268);
	const curb = matte(0x887183);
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
	cursor.rotation.order = "YXZ";
	const matrix = (
		m: number,
		x: number,
		y: number,
		w: number,
		h: number,
		d: number,
		followGrade = false,
	) => {
		place(cursor, m, x, y);
		cursor.rotation.x = followGrade ? Math.asin(tangent.y) : 0;
		cursor.scale.set(w, h, d);
		cursor.updateMatrix();
		return cursor.matrix.clone();
	};
	const bars: T.Matrix4[] = [],
		marks: T.Matrix4[] = [],
		pillars: T.Matrix4[] = [];
	const reflectors: T.Matrix4[] = [];
	for (let m = 0; m < lapLength; m += 2) {
		for (const side of [-1, 1]) {
			bars.push(matrix(m, side * 7.42, 0.41, 0.15, 0.78, 2.65, true));
			if (m % 8 === 0 && !hasBakedMarking(m))
				marks.push(matrix(m, side * 2.15, 0.042, 0.095, 0.035, 3.5, true));
			if (m % 6 === 0)
				reflectors.push(matrix(m, side * 7.31, 0.62, 0.05, 0.14, 0.32));
		}
		if (m % 14 === 0) pillars.push(matrix(m, 0, -6.5, 2.5, 12, 3));
	}
	spatialInstances(scene, box, concrete, bars);
	instances(scene, box, white, marks);
	addRoadStructure(scene);
	instances(scene, box, matte(0x5c586e), pillars);
	instances(scene, box, lantern, reflectors);

	// Detailed baked interior, dark mullions and sunset reflections belong to the
	// physical facade geometry, not a screen-space picture of the city.
	const glazing = loader.load("/rush-art/dusk-glass.webp", redraw);
	glazing.colorSpace = T.SRGBColorSpace;
	glazing.anisotropy = 4;
	const residences = loader.load("/rush-art/apartment-bays.webp", redraw);
	residences.colorSpace = T.SRGBColorSpace;
	residences.anisotropy = 4;
	const towers: T.Matrix4[] = [],
		offices: T.Matrix4[] = [],
		roofs: T.Matrix4[] = [],
		plinths: T.Matrix4[] = [],
		balconies: T.Matrix4[] = [];
	const treeGroups: T.Matrix4[][] = [[], [], []];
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
	const points = circuit.getSpacedPoints(Math.ceil(lapLength / 2.5));
	const offRoad = (x: number, z: number, clearance: number) =>
		points.every(
			(point) => (x - point.x) ** 2 + (z - point.z) ** 2 > clearance ** 2,
		);
	// The return leg crosses behind the opening district. Clear old blocks only
	// where their footprint overlaps the authored promenade even if m > 160.
	const promenade = [0, 7, 14, 21, 28, 35, 42].map((meter) => {
		place(cursor, meter, 18);
		return cursor.position.clone();
	});
	function building(
		m: number,
		side: number,
		offset: number,
		w: number,
		d: number,
		h: number,
		glass: boolean,
	) {
		// Keep the mountain cut, tunnel portals and lookout free of urban blocks.
		if (m <= 160 || (m >= 376 && m <= 644)) return;
		place(cursor, m, side * offset);
		const { x, z } = cursor.position;
		const radius = Math.hypot(w, d) / 2;
		if (!offRoad(x, z, 8.6 + radius)) return;
		if (
			promenade.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (6 + radius) ** 2)
		)
			return;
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
	// The first district is authored; procedural blocks continue on the remaining lap.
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
	// Keep seeded placements identical across diagnostic variants.
	const buildings = rushDiagnosticEnabled("buildings");
	instances(scene, box, new T.MeshBasicMaterial({ map: glazing, color: 0xeae4ed }), towers, buildings);
	const apartmentBatch = instances(scene, box, facadeProbe(new T.MeshLambertMaterial({ map: residences })), offices, buildings);
	const tint = new T.Color();
	for (let i = 0; i < offices.length; i++) {
		tint.setHex([0xe2c0b8, 0xbdb6cf, 0xe2cdd1, 0xd3bac7][i % 4]);
		apartmentBatch.setColorAt(i, tint);
	}
	instances(scene, box, facadeProbe(matte(0x5f5068)), roofs, buildings);
	instances(scene, box, facadeProbe(matte(0x55465b)), plinths, buildings);
	instances(scene, box, facadeProbe(matte(0x796779)), balconies, buildings);
	const landUse = loader.load("/rush-art/district-courts.webp", redraw);
	landUse.colorSpace = T.SRGBColorSpace;
	landUse.anisotropy = 4;
	landUse.wrapS = landUse.wrapT = T.RepeatWrapping;
	landUse.repeat.set(1.62, 1.52);
	const ground = part(
		scene,
		new T.PlaneGeometry(680, 640),
		new T.MeshLambertMaterial({ map: landUse, color: 0xb6adbb }),
		15,
		-12.05,
		-28,
	);
	ground.rotation.x = -Math.PI / 2;
	// Preserve the existing tree layout independently of the retired procedural window painter.
	seed = 2_102_977_391;
	for (let m = 0; m < lapLength; m += 3.5)
		for (const side of [-1, 1]) {
			place(cursor, m + rnd() * 2, side * (10.2 + rnd() * 8));
			const { x, z } = cursor.position;
			if (!offRoad(x, z, 9.5)) continue;
			const variant = Math.floor(rnd() * 3);
			const canopyHeight = 8.5 + rnd() * 6.6;
			const width =
				canopyHeight * [0.36, 0.74, 0.42][variant] * (0.9 + rnd() * 0.19);
			if (m <= 160 || (m >= 559 && m <= 642)) continue;
			treeGroups[variant].push(
				compose(
					x,
					-12 + canopyHeight / 2,
					z,
					width,
					canopyHeight,
					width,
					rnd() * Math.PI,
				),
			);
		}
	// Each canopy has real world size and depth: two crossing cutout planes.
	// Local alpha-tested mipmaps avoid sorting and the old faceted ball trees.
	for (let i = 0; i < treeGroups.length; i++) {
		const map = loader.load(`/rush-art/tree-${i}.webp`, redraw);
		map.colorSpace = T.SRGBColorSpace;
		const leaves = new T.MeshBasicMaterial({
			map,
			alphaTest: 0.31,
			side: T.DoubleSide,
			color: 0xe0d4d0,
		});
		const foliage = new T.BufferGeometry();
		const vertices: number[] = [],
			uv: number[] = [],
			index: number[] = [];
		for (let face = 0; face < 2; face++) {
			const first = vertices.length / 3;
			for (const [x, y] of [
				[-0.5, -0.5],
				[0.5, -0.5],
				[-0.5, 0.5],
				[0.5, 0.5],
			]) {
				vertices.push(face === 0 ? x : 0, y, face === 1 ? x : 0);
				uv.push(x + 0.5, y + 0.5);
			}
			index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
		}
		foliage.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
		foliage.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
		foliage.setIndex(index);
		spatialInstances(scene, foliage, leaves, treeGroups[i], rushDiagnosticEnabled("vegetation"));
	}

	const poles: T.Matrix4[] = [],
		heads: T.Matrix4[] = [],
		lenses: T.Matrix4[] = [],
		pools: T.Matrix4[] = [];
	const poleAnchors: number[] = [], headAnchors: number[] = [], lensAnchors: number[] = [];
	for (let m = 7; m < lapLength; m += 21) {
		for (const side of [-1, 1]) {
			poles.push(
				matrix(m, side * 7.82, 3.05, 0.13, 6.1, 0.14),
				matrix(m, side * 7.34, 5.95, 1.18, 0.12, 0.14),
			);
			// Use one footprint for the complete fixture, including the arm and LEDs.
			const footprint = poles[poles.length - 2].elements;
			const x = footprint[12], z = footprint[14];
			poleAnchors.push(x, z, x, z);
			headAnchors.push(x, z);
			lensAnchors.push(x, z, x, z);
			heads.push(matrix(m, side * 6.89, 5.85, 0.48, 0.21, 0.31));
			for (const bank of [-1, 1])
				lenses.push(matrix(m, side * 6.89 + bank * 0.162, 5.744, 0.267, 0.078, 0.42));
			if (!hasBakedLamp(m)) pools.push(matrix(m, side * 5.12, 0.048, 4.8, 1, 8.8));
		}
	}
	// One stamped aluminium head, two LED banks. No per-fixture point lights.
	const housing = new T.LatheGeometry([
		new T.Vector2(0, -0.42), new T.Vector2(0.83, -0.42),
		new T.Vector2(1, -0.10),
		new T.Vector2(0.57, 0.48), new T.Vector2(0, 0.48),
	], 8, Math.PI / 8);
	const shell = matte(0x464957);
	const diffuser = new T.MeshBasicMaterial({ color: new T.Color(2.35, 1.63, 0.91) });
	// The chase boom can overhang the outside curb. Fade the complete fixture
	// together only within the camera's clearance zone; keep the actual street
	// placement and baked pools, and don't add a transparent draw or shadow pass.
	const clearance = (
		geometry: T.BufferGeometry,
		material: T.Material,
		anchors: number[],
	) => {
		geometry.setAttribute(
			"fixtureFootprint",
			new T.InstancedBufferAttribute(new Float32Array(anchors), 2),
		);
		material.onBeforeCompile = (shader) => {
			shader.vertexShader = `
				attribute vec2 fixtureFootprint;
				varying float fixtureVisibility;
			` + shader.vertexShader.replace("#include <begin_vertex>", `
				#include <begin_vertex>
				float fixtureDistance = distance(
					(modelMatrix * vec4(fixtureFootprint.x, 0.0, fixtureFootprint.y, 1.0)).xz,
					cameraPosition.xz
				);
				fixtureVisibility = smoothstep(3.1, 5.5, fixtureDistance);
			`);
			shader.fragmentShader = `
				varying float fixtureVisibility;
			` + shader.fragmentShader.replace("#include <alphatest_fragment>", `
				#include <alphatest_fragment>
				if (fixtureVisibility <= 0.0) discard;
				if (fixtureVisibility < 1.0) {
					float screenCoverage = fract(52.9829189 * fract(
						dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))
					));
					if (screenCoverage >= fixtureVisibility) discard;
				}
			`);
		};
		return geometry;
	};
	const supports = matte(0x635466);
	instances(scene, clearance(box.clone(), supports, poleAnchors), supports, poles);
	instances(scene, clearance(housing, shell, headAnchors), shell, heads);
	instances(scene, clearance(box.clone(), diffuser, lensAnchors), diffuser, lenses);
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
	const barrier = matte(0xfd813e),
		black = matte(0x35333a),
		warm = glow(0xffdf91),
		coneGeo = new T.ConeGeometry(0.36, 1, 9);
	const barricades: T.Matrix4[] = [],
		feet: T.Matrix4[] = [],
		stripes: T.Matrix4[] = [],
		cones: T.Matrix4[] = [];
	const gateFrames: T.Matrix4[] = [];
	const local = new T.Object3D(),
		gateHolder = new T.Object3D();
	const gatePart = (
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
		tilt = 0,
	) => {
		local.position.set(x, y, z);
		local.rotation.set(0, 0, tilt);
		local.scale.set(w, h, d);
		local.updateMatrix();
		return new T.Matrix4().multiplyMatrices(gateHolder.matrix, local.matrix);
	};
	for (const gate of gates.filter(({ distance }) => distance < lapLength)) {
		place(gateHolder, gate.distance, gate.lane * 4.3);
		gateHolder.updateMatrix();
		gateFrames.push(gateHolder.matrix.clone());
		barricades.push(gatePart(0, 0.56, 0, gateWidth, 0.93, gateDepth));
		for (const x of [-0.7, 0, 0.7])
			stripes.push(gatePart(x, 0.56, 0.27, 0.24, 0.8, 0.045, 0.32));
		for (const x of [-0.9, 0.9])
			feet.push(gatePart(x, 0.1, 0, 0.42, 0.2, 0.85));
		for (const x of [-1.55, 1.55]) {
			cones.push(gatePart(x, 0.54, 0.12, 1, 1, 1));
			feet.push(gatePart(x, 0.06, 0.12, 0.64, 0.12, 0.64));
		}
	}
	const boards = instances(scene, box, barrier, barricades);
	const gatePaint = instances(scene, box, warm, stripes);
	const inverseFrames = gateFrames.map(frame => frame.clone().invert());
	const angles = new Float32Array(gateFrames.length);
	const transform = new T.Matrix4(), hinge = new T.Matrix4(), gateMatrix = new T.Matrix4();
	function flexGates(race: Race, present: readonly boolean[] | undefined) {
		for (let g = 0; g < gateFrames.length; g++) {
			let angle = 0;
			for (let i = 0; i <= race.rivals.length; i++) {
				const driver = i === 0 ? race : race.rivals[i-1];
				if (present?.[i] === false || driver.lastBarrier < 0 ||
					driver.lastBarrier % gateFrames.length !== g || driver.impact <= 0) continue;
				const age = impactSeconds - driver.impact;
				const pulse = Math.min(1, age / .075) * Math.max(0, 1 - age / .48) ** 2;
				angle = Math.max(angle, pulse * Math.min(1, driver.barrierEntrySpeed/30) * .95);
			}
			if (Math.abs(angle - angles[g]) < 0.001) continue;
			angles[g] = angle;
			// The board yields but never disappears: the weighted base and cones
			// stay put. No extra meshes, dynamic shadows, or particle allocations.
			transform.copy(gateFrames[g]).multiply(hinge.makeRotationX(-angle)).multiply(inverseFrames[g]);
			boards.setMatrixAt(g,gateMatrix.multiplyMatrices(transform,barricades[g]));
			for(let j=g*3; j<g*3+3; j++) gatePaint.setMatrixAt(j,gateMatrix.multiplyMatrices(transform,stripes[j]));
			boards.instanceMatrix.needsUpdate = gatePaint.instanceMatrix.needsUpdate = true;
		}
	}
	instances(scene, box, black, feet);
	instances(scene, coneGeo, barrier, cones);

	// The pad is one real world-space surface with a baked luminous face. The
	// chevrons point forward along -Z and intensify on an actual turbo crossing.
	const padFace = loader.load("/rush-art/feel-accelerator.webp", redraw);
	padFace.colorSpace = T.SRGBColorSpace;
	padFace.anisotropy = 4;
	const boostPads = pads
		.filter(({ distance }) => distance < lapLength)
		.map((pad) => {
			const panel = new T.MeshBasicMaterial({
				map: padFace,
				toneMapped: false,
			});
			// Sample the identical closed curve and lateral frame used by the road;
			// a flat rotated rectangle otherwise sinks into the sloped deck.
			const center = pad.distance - 0.15, side = pad.lane * 4.3;
			const face = ribbon(scene, center - 2.6, center + 2.6, side - 1.75, side + 1.75, 0.036, panel);
			const uv = face.getAttribute("uv");
			for (let i = 0; i < uv.count; i++) uv.setXY(i, i % 2, (i >> 1) / (uv.count / 2 - 1));
			uv.needsUpdate = true;
			return { ...pad, panel };
		});
	const lightTiles: T.Matrix4[] = [],
		darkTiles: T.Matrix4[] = [];
	for (let i = 0; i < 16; i++)
		for (let j = 0; j < 2; j++) {
			((i + j) % 2 ? darkTiles : lightTiles).push(
				matrix(j * 0.85, -6.875 + i * 0.86, 0.05, 0.86, 0.03, 0.85),
			);
		}
	instances(scene, box, black, darkTiles);
	instances(scene, box, white, lightTiles);
	const localPickups = pickups.filter(({ distance }) => distance < lapLength);
	// One textured mesh rather than a box and six trim meshes per collectible.
	const boxFace = canvasMap(128, 128, (ctx) => {
		const bg = ctx.createRadialGradient(32, 24, 0, 70, 70, 90);
		bg.addColorStop(0, "#bc78eb");
		bg.addColorStop(0.4, "#6d228e");
		bg.addColorStop(1, "#351252");
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, 128, 128);
		ctx.strokeStyle = "#ffd1ff";
		ctx.lineWidth = 5;
		ctx.strokeRect(4, 4, 120, 120);
		ctx.strokeStyle = "#eb8cff";
		ctx.lineWidth = 2;
		ctx.strokeRect(10, 10, 108, 108);
		// A recessed lens keeps the bright symbol readable against the bevel at distance.
		ctx.strokeStyle = "#3d1152";
		ctx.lineWidth = 7;
		ctx.lineJoin = "round";
		ctx.fillStyle = "#fff8ff";
		ctx.shadowColor = "#ffaeff";
		ctx.shadowBlur = 7;
		ctx.textAlign = "center";
		ctx.font = "900 93px sans-serif";
		ctx.strokeText("?", 64, 99);
		ctx.fillText("?", 64, 99);
	});
	const casing = new RoundedBoxGeometry(1,1,1,1,.085);
	const pickupMat = new T.MeshPhongMaterial({
		shininess:48, specular:0x765f94,
		map: boxFace,
		emissiveMap: boxFace,
		emissive: 0xd697ff,
		emissiveIntensity: 0.45,
	});
	const items = localPickups.map((p) => {
		const holder = new T.Group();
		place(holder, p.distance, p.lane * 4.3, 1.16);
		const ornament = new T.Group();
		holder.add(ornament);
		part(ornament, casing, pickupMat);
		scene.add(holder);
		return { holder, ornament, distance: p.distance };
	});
	return { items, boostPads, sampleTyres, flexGates, energy: addEnergyOptics(scene, place, districtRoad instanceof T.MeshStandardMaterial ? districtRoad.normalMap : null) };
}

export function Circuit({
	race,
	liveRace,
	label,
	unavailable,
	failed,
	onFailed,
	present,
	focusSlot = 0,
	focusPickups,
	contactStates,
	boosting,
}: {
	race: Race;
	liveRace?: Readonly<{ current: Race }>;
	label: string;
	unavailable: string;
	failed: boolean;
	onFailed: (failed: boolean) => void;
	focusSlot?: number;
	focusPickups?: readonly number[];
	contactStates?: readonly (ContactState | undefined)[];
	present?: readonly boolean[];
	boosting?: readonly boolean[];
}) {
	const host = useRef<HTMLDivElement>(null),
		live = useRef(race),
		liveFocus = useRef(focusSlot),
		livePickups = useRef(focusPickups),
		livePresence = useRef(present),
		liveContacts = useRef(contactStates),
		liveBoosts = useRef(boosting);
	live.current = race;
	liveFocus.current = focusSlot;
	livePickups.current = focusPickups;
	livePresence.current = present;
	liveBoosts.current = boosting;
	liveContacts.current = contactStates;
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
		gl.toneMapping = rushDiagnosticEnabled("postprocessing") ? T.ACESFilmicToneMapping : T.NoToneMapping;
		gl.toneMappingExposure = 1.1;
		node.appendChild(gl.domElement);
		let disposed = false,
			needsDraw = true;
		// The sunset is static. Its GGX roughness levels are filtered offline,
		// rather than convolving six 256² faces on every new host.
		let reflections: T.CompressedCubeTexture | undefined;
		if (rushDiagnosticEnabled("reflections")) {
			new DDSLoader().load("/rush-art/paint-reflection.dds", (dds) => {
				if (disposed || !Array.isArray(dds.image)) return;
				reflections = new T.CompressedCubeTexture(dds.image, dds.format);
				reflections.colorSpace = T.SRGBColorSpace;
				reflections.isPMREMTexture = true;
				reflections.needsUpdate = true;
				scene.environment = reflections;
				scene.environmentIntensity = 0.5;
				needsDraw = true;
			});
		}
		const updateRouteDistricts = addRouteDistricts(scene, place);
		const stopHorizon = installCityHorizon(scene, gl, () => { needsDraw = true; });
		const districtLight = installDistrictLight(scene, gl);
		const granite = new T.TextureLoader().load("/rush-art/promenade-granite.webp", () => { needsDraw = true; });
		granite.colorSpace = T.SRGBColorSpace;
		granite.wrapS = granite.wrapT = T.RepeatWrapping;
		granite.anisotropy = 4;
		const updatePromenade = addRushPromenade(scene, place, rushDiagnosticEnabled("vegetation"), granite);
		const cityWalkers = addCityWalkers(scene, place, () => { needsDraw = true; });
		if (rushDiagnosticEnabled("vegetation")) addTreeWells(scene, place, heroCitySites);
		const updateBeds = rushDiagnosticEnabled("vegetation") ? addRecoveredBeds(scene, place, () => { needsDraw = true; }) : undefined;
		const heroCity = addRushHeroCity(scene, place, (castersChanged) => {
			if (!disposed) {
				if (castersChanged) districtLight.assetsChanged();
				needsDraw = true;
			}
		});
		const { items, boostPads, sampleTyres, flexGates, energy } = buildScenery(scene, () => {
			if (!disposed) needsDraw = true;
		});
		const cars = [0x167eff, 0xd62a45, 0xf3b839, 0x12a973].map(sportsCar);
		for (const { car } of cars) scene.add(car);
		const poles: { m: number; left: T.Vector3; right: T.Vector3 }[] = [];
		const lamp = new T.Object3D();
		for (let m = 7; m < lapLength; m += 21) {
			place(lamp, m, -6.89, 5.83);
			const left = lamp.position.clone();
			place(lamp, m, 6.89, 5.83);
			poles.push({ m, left, right: lamp.position.clone() });
		}
		// A screen-space marker is anchored to each live vehicle. It adds no WebGL
		// draw calls and remains legible when the 3D framebuffer scales down.
		const anchorPoint = new T.Vector3();
		const markerLayer = document.createElement("div");
		markerLayer.className = "rush-world-markers";
		markerLayer.setAttribute("aria-hidden", "true");
		const markers = ["#24bfff", "#fd344f", "#f6bd26", "#54cf57"].map((tint) => {
			const mark = document.createElement("i");
			mark.style.setProperty("--marker", tint);
			mark.hidden = true;
			markerLayer.appendChild(mark);
			return mark;
		});
		node.appendChild(markerLayer);
		const contacts = createContactVfx(scene, () => { if (!disposed) needsDraw = true; }, place);
		const drawSkid = addSkidMarks(scene, place);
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
			// A narrower dark umbra at each contact anchors all four tires; the broad
			// body occlusion remains soft. One tiny map and the existing ground draw.
			for (const x of [16, 48]) for (const y of [15, 49]) {
				ctx.save();
				ctx.translate(x, y);
				ctx.scale(.78, 1.12);
				const contact = ctx.createRadialGradient(0, 0, 1.6, 0, 0, 6.8);
				contact.addColorStop(0, "rgba(9,7,15,.76)");
				contact.addColorStop(1, "rgba(9,7,15,0)");
				ctx.fillStyle = contact;
				ctx.fillRect(-7, -7, 14, 14);
				ctx.restore();
			}
		}
		const shadowMap = new T.CanvasTexture(shadowCanvas);
		const wakes = createNitroWake(scene);
		const rawBoost = [false,false,false,false];
		const envelopes = cars.map(() => jetEnvelope());
		const roadLight = cars.map((_, slot) => neonContactPatch(shadowMap, slot));
		for (const [slot, { car }] of cars.entries()) {
			const s = part(
				car,
				new T.PlaneGeometry(3.25, 5.4),
				roadLight[slot].material,
				0,
				0.045,
				0,
			);
			s.rotation.x = -Math.PI / 2;
		}
		let id = 0,
			last: Race | null = null;
		let viewportWidth = 1,
			viewportHeight = 1;
		const resize = () => {
			const rect = node.getBoundingClientRect();
			if (!rect.width || !rect.height) return;
			viewportWidth = rect.width;
			viewportHeight = rect.height;
			gl.setSize(rect.width, rect.height, false);
			camera.aspect = rect.width / rect.height;
			camera.fov = cameraFov(camera.aspect);
			camera.updateProjectionMatrix();
			needsDraw = true;
		};
		const watcher = new ResizeObserver(resize);
		watcher.observe(node);
		resize();
		const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
		let cameraSettling = false;
		const frameCamera = createRaceCamera(place),
			padIdle = new T.Color(0xe3f8ff),
			padActive = new T.Color(0xffffff).multiplyScalar(1.18);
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
					districtLight.quality(ratio / baseRatio);
					needsDraw = true;
				}
			}
			const r = liveRace?.current ?? live.current;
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
				const driver = index === 0 ? r : r.rivals[index-1];
				const nitro = slotBoosting(driver, index, visible, boosts);
				rawBoost[index] = nitro;
				const gain = envelopes[index](nitro, r.seconds, visible);
				if (visible !== car.visible || gain !== roadLight[index].powered.value)
					effectsChanged = true;
				car.visible = visible;
				flame.visible = gain > 0;
				roadLight[index].powered.value = gain;
				cars[index].inputs.jet.set(gain, T.MathUtils.smoothstep(driver?.velocity ?? 0, 15, 43));
			}
			if (r !== last || needsDraw || effectsChanged || cameraSettling) {
				last = r;
				needsDraw = false;
				flexGates(r, active);
				for (let i = 0; i < cars.length; i++) {
					const driver = i === 0 ? r : r.rivals[i - 1], v = cars[i];
					if (!driver || !v.car.visible) continue;
					place(v.car, driver.distance, driver.x * 4.3);
					const roadYaw = v.car.rotation.y;
					v.car.rotation.x = Math.asin(T.MathUtils.clamp(tangent.y, -1, 1));
					v.car.rotation.z = 0;
					v.car.rotateY(chassisSteering(driver));
					v.car.updateMatrix();
					sampleTyres(driver.distance, v.car.matrix, v.inputs.contacts);
					const contact = liveContacts.current?.[i] ?? driver;
					const p = v.solve(driver, r.seconds, roadYaw, contact?.impact, v.inputs.contacts, rawBoost[i], contact?.lastContact ?? driver.lastContact);
					drawSkid(i, driver, r.seconds);
					v.chassis.position.y = p.heave;
					v.chassis.rotation.set(p.pitch, 0, p.roll, "YXZ");
					v.chassis.updateMatrix();
					v.inputs.chassis.setFromMatrix4(v.chassis.matrix);
					v.inputs.wheelAngle.set(p.spin, p.steer);
					v.inputs.attitude.set(p.pitch, p.roll, p.heave, r.seconds * 17 % (Math.PI * 2));
					const m = phase(driver.distance) * lapLength;
					let delta = Infinity, closest = poles[0];
					for (const station of poles) {
						const d = Math.abs(station.m - m), length = Math.min(d, lapLength - d);
						if (length < delta) { closest = station; delta = length; }
					}
					v.inputs.lamps[0].copy(closest.left);
					v.inputs.lamps[1].copy(closest.right);
				}
				for (const [padIndex, pad] of boostPads.entries()) {
					let pulse = 0;
					for (let index=0; index<cars.length; index++) {
						const driver = index === 0 ? r : r.rivals[index - 1];
						if (
							!rawBoost[index] ||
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

					pad.panel.color.lerpColors(padIdle, padActive, pulse);
					energy.pad(padIndex, pulse);
				}
				const subject = r.rivals[liveFocus.current - 1] ?? r;
				districtLight.update(subject.distance);
				const taken = livePickups.current ?? r.collected;
				for (const [index, item] of items.entries()) {
					const currentLap = T.MathUtils.clamp(
						Math.floor(subject.distance / lapLength),
						0,
						lapCount - 1,
					);
					const recordLap =
						subject.distance - (item.distance + currentLap * lapLength) > 80
							? currentLap + 1
							: currentLap;
					item.holder.visible =
						recordLap < lapCount &&
						!taken.includes(recordLap * items.length + index);
					item.ornament.rotation.y = r.seconds * 1.75 + index;
					item.ornament.position.y = Math.sin(r.seconds * 3 + index) * 0.12;
					energy.pickup(index, item.holder.visible, item.ornament.position.y);
				}
				cameraSettling = frameCamera(
					camera, r, liveFocus.current, active, now,
					rawBoost[liveFocus.current] === true,
					motionPreference.matches,
					liveContacts.current?.[liveFocus.current]?.impact ?? subject.impact,
					liveContacts.current?.[liveFocus.current]?.lastContact ?? (liveFocus.current === 0 ? r.lastContact : r.rivals[liveFocus.current - 1]?.lastContact),
				);
				contacts.begin();
				wakes.begin();
				for (let i = 0; i < cars.length; i++) {
					wakes.car(i,r.seconds,rawBoost[i],cars[i].car,cars[i].car.visible && !motionPreference.matches);
					const driver = i === 0 ? r : r.rivals[i - 1];
					const state = liveContacts.current?.[i] ?? driver;
					if (!driver || !cars[i].car.visible) continue;
					contacts.tyres(i, r.seconds, tyreScrub(driver), cars[i].car, camera, motionPreference.matches);
					contacts.exhaust(i, r.seconds, rawBoost[i], cars[i].car, camera, motionPreference.matches);
					contacts.vehicle(state ?? driver, r.seconds, camera, motionPreference.matches);
					if (state) contacts.emit(state, driver.distance, camera, motionPreference.matches);
				}
				contacts.end();
				wakes.end();
				updatePromenade(camera.position, r.seconds);
				updateBeds?.(camera, r.seconds);
				cityWalkers.update(camera, r.seconds);
				updateRouteDistricts(camera);
				heroCity.update(camera, gl.domElement.height, gl.shadowMap.enabled && gl.shadowMap.needsUpdate);
				gl.render(scene, camera);
				for (let i = 0; i < cars.length; i++) {
					const mark = markers[i],
						car = cars[i].car;
					anchorPoint.copy(car.position);
					anchorPoint.y += 1.95;
					anchorPoint.project(camera);
					mark.hidden =
						!car.visible ||
						anchorPoint.z < -1 ||
						anchorPoint.z > 1 ||
						Math.abs(anchorPoint.x) > 1 ||
						Math.abs(anchorPoint.y) > 1;
					if (!mark.hidden) {
						const size = T.MathUtils.clamp(
							1.55 * viewportHeight * (1 - anchorPoint.z),
							viewportHeight * 0.016,
							viewportHeight * 0.036,
						);
						const x = (anchorPoint.x + 1) * 0.5 * viewportWidth,
							y = (1 - anchorPoint.y) * 0.5 * viewportHeight;
						mark.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%) scale(${size / 20})`;
					}
				}
			}
			id = requestAnimationFrame(render);
		}
		render(performance.now());
		return () => {
			cancelAnimationFrame(id);
			watcher.disconnect();
			node.removeChild(gl.domElement);
			node.removeChild(markerLayer);
			heroCity.dispose();
			cityWalkers.dispose();
			districtLight.dispose();
			stopHorizon();
			contacts.dispose();
			wakes.dispose();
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
					m.lightMap?.dispose();
					m.emissiveMap?.dispose();
				} else if (m instanceof T.MeshPhongMaterial) {
					m.map?.dispose();
					m.normalMap?.dispose();
				} else if (
					m instanceof T.MeshBasicMaterial ||
					m instanceof T.MeshLambertMaterial
				)
					m.map?.dispose();
				m.dispose();
			}
			reflections?.dispose();
			shadowMap.dispose();
			gl.dispose();
		};
	}, [onFailed, liveRace]);
	return (
		<div ref={host} className="rush-circuit" role="img" aria-label={label}>
			{failed && <p className="rush-no-gl">{unavailable}</p>}
		</div>
	);
}
