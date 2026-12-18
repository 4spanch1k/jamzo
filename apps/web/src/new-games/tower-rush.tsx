import { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
	TOWER_FALL_MS,
	type TowerBlock,
	type TowerState,
	towerSwing,
} from "../../../../games/tower-rush/src/index";
import {
	officeModule,
	officeAtlas,
	floorContactMap,
	roadSurface,
	groupStaticBoxes,
	lampMap,
} from "./tower-architecture";
import { towerFeedback, towerWinners } from "./tower-feedback";
import type { Language } from "../locale";

const teams = ["blue", "red", "yellow", "green"] as const;
const tones = ["#63d9ff", "#ff8c83", "#f6c95f", "#8ae4a9"];
const names = {
	ru: ["Синие", "Красные", "Жёлтые", "Зелёные"],
	kk: ["Көктер", "Қызылдар", "Сарылар", "Жасылдар"],
	en: ["Blue", "Red", "Yellow", "Green"],
};
const copy = {
	ru: {
		scene: "Игровое поле: четыре строительные площадки",
		ready: "Ожидание команд",
		goal: "Цель",
		floors: "этажей",
		finished: "Раунд завершён",
		winner: "Победа",
		tie: "Общее 1-е",
		inactive: "Нет команды",
		perfect: "Точно!",
		dropping: "Сброс",
		trim: "Край срезан",
		miss: "Промах",
		fallback: "3D недоступно. Счёт команд обновляется.",
	},
	kk: {
		scene: "Ойын алаңы: төрт құрылыс алаңы",
		ready: "Командаларды күту",
		goal: "Мақсат",
		floors: "қабат",
		finished: "Раунд аяқталды",
		winner: "Жеңіс",
		tie: "Ортақ 1-орын",
		inactive: "Команда жоқ",
		perfect: "Дәл түсті!",
		dropping: "Түсуде",
		trim: "Шеті кесілді",
		miss: "Мүлт кетті",
		fallback: "3D қолжетімсіз. Командалардың есебі жаңарып тұр.",
	},
	en: {
		scene: "Game board: four construction sites",
		ready: "Waiting for teams",
		goal: "Goal",
		floors: "floors",
		finished: "Round over",
		winner: "Winner",
		tie: "Joint first",
		inactive: "No team",
		perfect: "Perfect!",
		dropping: "Dropping",
		trim: "Trimmed",
		miss: "Missed",
		fallback: "3D is unavailable. Team scores still update.",
	},
};

type TowerProps = {
	room: { game?: { state?: unknown } | null };
	language: Language;
	seconds: number;
};
type Crane = TowerState["towers"]["blue"];
const step = 1.19;
const baseY = 0.32;
const displayLimits = 13;
const startingBlock: TowerBlock = { x: 0, z: 0, width: 4, depth: 4 };
// Four uprights, four perimeter rails and four diagonal braces per mast section.
const mastMembers = 12;
const unitBox = new T.BoxGeometry(1, 1, 1);
const origin = new T.Vector3();
const vertical = new T.Vector3(0, 1, 0);
const dummy = new T.Object3D();

function validState(state: unknown): TowerState | undefined {
	if (
		typeof state !== "object" ||
		!state ||
		!("kind" in state) ||
		state.kind !== "tower-rush" ||
		!("towers" in state)
	)
		return;
	const next = state as TowerState;
	if (
		!next.towers ||
		teams.some((team) => !next.towers[team]?.floors?.length) ||
		!Number.isFinite(next.now)
	)
		return;
	return next;
}

function box(
	parent: T.Object3D,
	material: T.Material | T.Material[],
	x: number,
	y: number,
	z: number,
	w: number,
	h: number,
	d: number,
) {
	const o = new T.Mesh(unitBox, material);
	o.position.set(x, y, z);
	o.scale.set(w, h, d);
	parent.add(o);
	return o;
}

function material(
	color: T.ColorRepresentation,
	metalness = 0.15,
	roughness = 0.72,
) {
	return new T.MeshStandardMaterial({ color, metalness, roughness });
}

function beam(
	out: T.InstancedMesh,
	index: number,
	a: number[],
	b: number[],
	thickness: number,
) {
	const start = new T.Vector3(...a),
		end = new T.Vector3(...b);
	const delta = end.clone().sub(start);
	dummy.position.copy(start).addScaledVector(delta, 0.5);
	dummy.quaternion.setFromUnitVectors(vertical, delta.clone().normalize());
	dummy.scale.set(thickness, delta.length(), thickness);
	dummy.updateMatrix();
	out.setMatrixAt(index, dummy.matrix);
	return index + 1;
}

function random(seed: number) {
	let n = seed >>> 0;
	return () => {
		n = (1664525 * n + 1013904223) >>> 0;
		return n / 4_294_967_296;
	};
}

// Transform-only handles retain authoritative placement; all visible floors for a team
// are submitted through a single instance buffer (including falling cut-offs).
function floorHandle() {
	return new T.Object3D();
}

function newCrane(parent: T.Group) {
	const mastFoot = { x: -3.42, z: -4.13 };
	const constructionGold = material("#edaa55", 0.43, 0.4);
	const railLights = new T.MeshBasicMaterial({ color: "#ffcf83" });
	const mast = new T.InstancedMesh(unitBox, constructionGold, 14 * mastMembers);
	const segmentHeight = 1.7;
	let segments = 0;
	for (let level = 0; level < 14; level++) {
		const y = level * segmentHeight;
		for (const x of [-0.48, 0.48])
			for (const z of [-0.48, 0.48]) {
				segments = beam(
					mast,
					segments,
					[x, y, z],
					[x, y + segmentHeight, z],
					0.077,
				);
			}
		for (const side of [-0.48, 0.48]) {
			segments = beam(mast, segments, [side, y, -0.48], [side, y, 0.48], 0.059);
			segments = beam(mast, segments, [-0.48, y, side], [0.48, y, side], 0.059);
		}
		segments = beam(
			mast,
			segments,
			[-0.48, y, 0.48],
			[0.48, y + segmentHeight, 0.48],
			0.064,
		);
		segments = beam(
			mast,
			segments,
			[0.48, y, -0.48],
			[0.48, y + segmentHeight, 0.48],
			0.064,
		);
		segments = beam(
			mast,
			segments,
			[0.48, y, -0.48],
			[-0.48, y + segmentHeight, -0.48],
			0.064,
		);
		segments = beam(
			mast,
			segments,
			[-0.48, y, 0.48],
			[-0.48, y + segmentHeight, -0.48],
			0.064,
		);
	}
	mast.position.set(mastFoot.x, 0.1, mastFoot.z);
	mast.count = 0;
	mast.frustumCulled = false;
	parent.add(mast);
	const swing = new T.Group();
	parent.add(swing);
	const truss = new T.InstancedMesh(unitBox, constructionGold, 40);
	let bars = 0;
	const start = -2.6,
		end = 10.2;
	for (const z of [-0.32, 0.32]) {
		bars = beam(truss, bars, [start, 0.15, z], [end, 0.15, z], 0.094);
		bars = beam(truss, bars, [start, 0.73, z], [end, 0.73, z], 0.066);
		for (let i = 0; i < 9; i++) {
			const x = T.MathUtils.lerp(start, end, i / 9);
			const next = T.MathUtils.lerp(start, end, (i + 1) / 9);
			bars = beam(
				truss,
				bars,
				[x, i % 2 ? 0.74 : 0.15, z],
				[next, i % 2 ? 0.15 : 0.74, z],
				0.061,
			);
		}
	}
	for (const x of [-2.6, -0.2, 2.8, 5.8, 8.8, 10.2]) {
		bars = beam(truss, bars, [x, 0.15, -0.31], [x, 0.15, 0.31], 0.072);
	}
	// Derrick head and tension stays form a proper peak over the lattice boom.
	for (const z of [-0.27, 0.27]) {
		bars = beam(truss, bars, [-0.49, 0.74, z], [0.35, 2.51, 0], 0.084);
		bars = beam(truss, bars, [1.49, 0.74, z], [0.35, 2.51, 0], 0.084);
		bars = beam(truss, bars, [0.35, 2.51, 0], [8.45, 0.77, z], 0.035);
		bars = beam(truss, bars, [-2.49, 0.75, z], [0.35, 2.51, 0], 0.035);
	}
	truss.count = bars;
	swing.add(truss);
	box(swing, material("#534b54"), -2.15, -0.11, 0, 1.1, 0.68, 0.84);
	box(
		swing,
		material("#1c344a", 0.3, 0.21),
		0.42,
		-0.24,
		0.52,
		0.7,
		0.54,
		0.72,
	);
	box(swing, railLights, 0.57, -0.27, 0.91, 0.44, 0.17, 0.029);
	box(swing, railLights, 10.17, 0.19, 0.02, 0.13, 0.22, 0.72);
	const cable = box(
		parent,
		material("#cecfca", 0.6, 0.22),
		0,
		0,
		0,
		0.029,
		1,
		0.029,
	);
	const hook = box(parent, constructionGold, 0, 0, 0, 0.31, 0.21, 0.3);
	groupStaticBoxes(swing, unitBox);
	const ropeGeo = new T.BufferGeometry();
	ropeGeo.setAttribute(
		"position",
		new T.Float32BufferAttribute(
			[
				0, 1, 0, -0.39, 0, -0.39, 0, 1, 0, 0.39, 0, -0.39, 0, 1, 0, -0.39, 0,
				0.39, 0, 1, 0, 0.39, 0, 0.39,
			],
			3,
		),
	);
	const sling = new T.LineSegments(
		ropeGeo,
		new T.LineBasicMaterial({ color: "#edc690" }),
	);
	parent.add(sling);
	return { mast, swing, cable, hook, sling, mastFoot, segmentHeight };
}

const pad = material("#253250", 0.27, 0.63);
const asphaltMark = new T.MeshBasicMaterial({ color: "#eab578" });
const foundationEdge = material("#455371", 0.37, 0.43);

/** Construction survey marks: one draw, 16 top-facing triangles, no texture. */
function landingBrackets() {
	const v: number[] = [];
	function rect(ax: number, az: number, bx: number, bz: number) {
		const l = Math.min(ax, bx), r = Math.max(ax, bx);
		const n = Math.min(az, bz), f = Math.max(az, bz);
		v.push(l,0,n, l,0,f, r,0,f, l,0,n, r,0,f, r,0,n);
	}
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
		rect(sx * .5, sz * .5, sx * .29, sz * .469);
		rect(sx * .5, sz * .469, sx * .469, sz * .29);
	}
	return new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(v, 3));
}

function site(
	scene: T.Scene,
	deck: T.Material,
	index: number,
	x: number,
	z: number,
) {
	const root = new T.Group();
	root.position.set(x, 0, z);
	scene.add(root);
	const tone = new T.Color(tones[index]);
	const signage = new T.MeshBasicMaterial({ color: tone });
	const map = officeAtlas(tones[index], 590 + index * 73);
	const facade = new T.MeshLambertMaterial({
		color: "#e1e6e4",
		map,
		emissive: "#a7a3aa",
		emissiveIntensity: 0.25,
		emissiveMap: map,
	});
	const modules = new T.InstancedMesh(
		officeModule(),
		facade,
		displayLimits + 2,
	);
	modules.instanceMatrix.setUsage(T.DynamicDrawUsage);
	modules.frustumCulled = false;
	modules.count = 0;
	root.add(modules);
	// All four sites share a world-space batch for their static props.
	const fixtures = new T.Group();
	box(fixtures, pad, 0, 0.015, 0.12, 9.5, 0.14, 10);
	box(fixtures, foundationEdge, 0, 0.13, 0.25, 8.46, 0.23, 7.8);
	box(fixtures, deck, 0, 0.275, 0.25, 7.94, 0.15, 7.28);
	for (const at of [-4.13, 4.13]) {
		box(fixtures, signage, at, 0.264, 0.25, 0.1, 0.04, 7.7);
		for (const z of [-3.35, 3.85])
			box(fixtures, signage, at, 0.263, z, 0.45, 0.05, 0.34);
	}
	for (const z of [-4.55, 4.88]) {
		for (let i = 0; i < 15; i++) {
			const marking = box(
				fixtures,
				asphaltMark,
				-4.25 + i * 0.6,
				0.096,
				z,
				0.32,
				0.017,
				0.068,
			);
			marking.rotation.y = -0.8;
		}
	}
	// Site stores, steel stacks, safety rails and illuminated corner bollards ground each team.
	box(fixtures, foundationEdge, 3.15, 0.65, -2.46, 1.11, 0.88, 1.84);
	box(fixtures, deck, 3.15, 1.12, -2.46, 1.17, 0.12, 1.92);
	box(fixtures, signage, 3.15, 0.82, -1.53, 0.76, 0.17, 0.028);
	for (let j = 0; j < 3; j++) {
		box(
			fixtures,
			foundationEdge,
			-3.13,
			0.48 + j * 0.14,
			2.18,
			0.53,
			0.12,
			1.62,
		);
		box(fixtures, asphaltMark, -3.13, 0.48 + j * 0.14, 2.18, 0.55, 0.13, 0.07);
	}
	for (let j = 0; j < 8; j++) {
		const u = -3.6 + j;
		box(fixtures, foundationEdge, u, 0.55, 3.67, 0.06, 0.45, 0.06);
		if (j < 7) box(fixtures, asphaltMark, u + 0.5, 0.74, 3.67, 1, 0.039, 0.045);
	}
	for (const mesh of [...fixtures.children]) {
		mesh.position.add(root.position);
		scene.add(mesh);
	}
	const footShadow = new T.Mesh(
		new T.PlaneGeometry(7.15, 7.15),
		new T.MeshBasicMaterial({
			map: floorContactMap(),
			transparent: true,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -1,
		}),
	);
	footShadow.rotation.x = -Math.PI / 2;
	footShadow.position.set(0.12, 0.355, 0.18);
	root.add(footShadow);
	const floors = Array.from({ length: displayLimits }, floorHandle);
	const held = floorHandle(),
		debris = floorHandle();
	const pulseMaterial = new T.MeshBasicMaterial({
		color: tone,
		transparent: true,
		depthWrite: false,
		opacity: 0.7,
	});
	const pulse = new T.Mesh(landingBrackets(), pulseMaterial);
	root.add(pulse);
	const crane = newCrane(root);
	return {
		root,
		floors,
		held,
		debris,
		modules,
		pulse,
		pulseMaterial,
		crane,
		settled: 0,
	};
}

// Far photographic environment only: the crane rigs, skyline, streets, towers
// and all moving parts are independent parallax geometry; no screenshot backdrop.
function addSky(scene: T.Scene) {
	const tex = new T.TextureLoader().load(
		"/tower-rush/foothills-blue-hour.webp",
	);
	tex.colorSpace = T.SRGBColorSpace;
	const sky = new T.Mesh(
		new T.PlaneGeometry(1, 1),
		new T.MeshBasicMaterial({
			map: tex,
			toneMapped: false,
			fog: false,
			depthWrite: false,
		}),
	);
	// Opaque geometry fills depth first, so covered sky pixels do not sample the background.
	sky.renderOrder = 1;
	scene.add(sky);
	return sky;
}
// A city block in plan: inset paving, loading bays, service lane and planted verges.
// All detail stays on the existing ground draw and mipmaps away towards the skyline.
function serviceBlockSurface() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 512;
	const g = canvas.getContext("2d");
	if (!g) return;
	const rect = (color: string, x: number, y: number, w: number, h: number) => {
		g.fillStyle = color;
		g.fillRect(x, y, w, h);
	};
	rect("#49534b", 0, 0, 512, 512);
	rect("#6c6d63", 31, 62, 407, 397);
	rect("#595c5b", 36, 67, 397, 387);
	rect("#343c42", 0, 0, 512, 42);
	rect("#333a3f", 454, 0, 44, 512);
	for (let i = 0; i < 512; i += 41) {
		rect("#8b8979", i, 20, 19, 1.5);
		rect("#8b8979", 475, i, 1.5, 19);
	}
	for (let i = 0; i < 9; i++) {
		rect("#a09b83", 51 + i * 31, 82, 1.8, 54);
		rect("#53584c", 52 + i * 31, 81, 19, 3);
	}
	rect("#485443", 53, 342, 260, 91);
	const rng = random(491);
	for (let i = 0; i < 12000; i++) {
		const x = rng() * 512,
			y = rng() * 512;
		rect(i % 2 ? "#ffffff0b" : "#10162115", x, y, 1 + rng() * 4, 1.5);
	}
	const map = new T.CanvasTexture(canvas);
	map.colorSpace = T.SRGBColorSpace;
	map.wrapS = map.wrapT = T.RepeatWrapping;
	map.repeat.set(8, 8);
	map.anisotropy = 2;
	return map;
}
function addCity(scene: T.Scene) {
	const rng = random(83038);
	const backdropMap = new T.TextureLoader().load(
		"/tower-rush/skyline-district.webp",
	);
	backdropMap.colorSpace = T.SRGBColorSpace;
	backdropMap.anisotropy = 2;
	// Distant planar facades have constant normals. Vertex lighting retains the
	// reflections baked into their atlas without a costly per-fragment PBR pass.
	const wall = new T.MeshLambertMaterial({
		color: "#c3c3bd",
		map: backdropMap,
		emissiveMap: backdropMap,
		emissive: "#bd9c84",
		emissiveIntensity: 0.26,
	});
	const roofs = material("#394777", 0.28, 0.57);
	// Keep the original UVs and normals, but submit the four facade faces in one draw.
	// BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z. The base is below the ground.
	const shell = unitBox.clone();
	const index = shell.getIndex();
	if (!index) throw new Error("Tower facades require indexed box geometry");
	const indices = Array.from(index.array);
	shell.setIndex([
		...indices.slice(0, 12),
		...indices.slice(24, 36),
		...indices.slice(12, 18),
	]);
	shell.clearGroups();
	shell.addGroup(0, 24, 0);
	shell.addGroup(24, 6, 1);
	const facadeTints = [
		"#af9f8e",
		"#9aabb1",
		"#b6aca1",
		"#869298",
		"#a58d7c",
		"#b8b3a4",
	];
	// Select a curtain-wall family and a plausible number of floors per building.
	// All 95 buildings still share the two facade/roof submissions.
	const elevations = new Float32Array(95 * 3);
	shell.setAttribute(
		"districtElevation",
		new T.InstancedBufferAttribute(elevations, 3),
	);
	const prepareWall = wall.onBeforeCompile.bind(wall);
	wall.onBeforeCompile = (shader, renderer) => {
		prepareWall(shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nattribute vec3 districtElevation;",
			)
			.replace(
				"#include <uv_vertex>",
				`#include <uv_vertex>
				vMapUv = vec2((districtElevation.x + 0.006 + uv.x * 0.988) * 0.25,
					districtElevation.z + uv.y * districtElevation.y);
				vEmissiveMapUv = vMapUv;`,
			);
	};
	const city = new T.InstancedMesh(shell, [wall, roofs], 95);
	for (let i = 0; i < 95; i++) {
		const band = i % 5,
			j = Math.floor(i / 5);
		const x = (j - 9) * (5.2 + band * 0.5) + (rng() - 0.5) * 4;
		const z = -17 - band * 11 - rng() * 6;
		const width = 1.85 + rng() * 3.4,
			height = 1.25 + rng() ** 2 * (band === 1 ? 15 : 11);
		dummy.position.set(x, height / 2 - 0.6, z);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(width, height, 2.45 + rng() * 5);
		dummy.updateMatrix();
		city.setMatrixAt(i, dummy.matrix);
		const storeys = Math.min(16, Math.max(2, Math.round(height / 0.84)));
		elevations.set(
			[((i * 17) % 7) % 4, storeys / 16, ((i * 11) % (17 - storeys)) / 16],
			i * 3,
		);
		city.setColorAt(
			i,
			new T.Color(
				facadeTints[Math.floor(rng() * facadeTints.length)],
			).multiplyScalar(0.8 + rng() * 0.45),
		);
	}
	scene.add(city);
	const ground = new T.MeshLambertMaterial({
		color: "#aeb8b6",
		map: serviceBlockSurface(),
	});
	box(scene, ground, 0, -0.39, 7, 153, 0.6, 142);
	const drive = new T.MeshLambertMaterial({
		color: "#a0a3ae",
		map: roadSurface(),
	});
	box(scene, drive, 0, -0.072, 8.5, 65, 0.05, 4.35);
	const stripes = new T.MeshBasicMaterial({ color: "#8996af" });
	box(scene, stripes, 0, -0.041, 6.16, 61, 0.01, 0.035);
	for (let x = -29; x <= 29; x += 2.1)
		box(scene, asphaltMark, x, -0.04, 8.43, 0.38, 0.012, 0.045);
	// Pedestrian crossings and pavement joints carry scale, even from the high scoreboard camera.
	for (const px of [-20, 20])
		for (let k = 0; k < 9; k++)
			box(scene, stripes, px, -0.038, 6.61 + k * 0.42, 0.95, 0.009, 0.18);
	for (const z of [5.94, 10.76])
		box(scene, foundationEdge, 0, -0.043, z, 63, 0.1, 0.27);
	const pole = material("#39486c", 0.45, 0.44);
	const lamp = new T.MeshBasicMaterial({ color: "#f8d99a" });
	for (const x of [-24, -16, -7, 3, 12, 21]) {
		for (const z of [-8.4, 11.3]) {
			box(scene, pole, x, 1.37, z, 0.075, 2.85, 0.075);
			box(scene, pole, x, 2.7, z - 0.3, 0.065, 0.09, 0.63);
			box(scene, lamp, x, 2.62, z - 0.57, 0.22, 0.055, 0.25);
		}
	}
	// Physical rooftop silhouettes interrupt the uniform perimeter of the blocks.
	// All details, road markings and street furniture are statically instanced by material.
	const brass = material("#a1a09a", 0.27, 0.65);
	const towerGlass = material("#566e83", 0.16, 0.5);
	for (let i = 0; i < 95; i++) {
		const m = new T.Matrix4();
		city.getMatrixAt(i, m);
		const position = new T.Vector3(),
			size = new T.Vector3();
		m.decompose(position, new T.Quaternion(), size);
		// A stepped bronze lantern marks one civic tower against the foothills.
		// Its fins, clerestory and light rail reuse the city furniture batches.
		if (i === 36) {
			const top = position.y + size.y / 2;
			box(
				scene,
				towerGlass,
				position.x,
				top + 0.82,
				position.z,
				size.x * 0.89,
				1.64,
				size.z * 0.81,
			);
			for (let fin = -4; fin <= 4; fin++) {
				const rise = 1.42 + Math.abs(fin) * 0.29;
				const x = position.x + fin * size.x * 0.099;
				const z = position.z + size.z * 0.43;
				const rib = box(scene, brass, x, top + rise / 2, z, 0.25, rise, 0.57);
				rib.rotation.z = -fin * 0.045;
				const lip = box(
					scene,
					lamp,
					x + fin * 0.015,
					top + rise * 0.72,
					z + 0.295,
					0.065,
					rise * 0.49,
					0.035,
				);
				lip.rotation.z = rib.rotation.z;
			}
			box(
				scene,
				lamp,
				position.x,
				top + 0.08,
				position.z + size.z * 0.45,
				size.x * 0.96,
				0.07,
				0.1,
			);
			continue;
		}
		if (i % 3 === 0) {
			box(
				scene,
				roofs,
				position.x,
				position.y + size.y * 0.5 + 0.09,
				position.z,
				size.x * 1.025,
				0.18,
				size.z * 1.025,
			);
			box(
				scene,
				brass,
				position.x + 0.15,
				position.y + size.y * 0.5 + 0.39,
				position.z,
				size.x * 0.49,
				0.57,
				size.z * 0.34,
			);
		}
		if (i % 7 === 0) {
			box(
				scene,
				towerGlass,
				position.x,
				position.y + size.y * 0.5 + 0.9,
				position.z,
				size.x * 0.64,
				1.85,
				size.z * 0.68,
			);
			box(
				scene,
				brass,
				position.x + 0.16,
				position.y + size.y * 0.5 + 2.7,
				position.z,
				0.055,
				2.3,
				0.055,
			);
		}
	}
	const bark = material("#443e40", 0, 0.9);
	const treeGeometry = new T.IcosahedronGeometry(1, 1);
	const leaves = new T.InstancedMesh(
		treeGeometry,
		new T.MeshLambertMaterial({ color: "#86957d", flatShading: true }),
		96,
	);
	let leaf = 0;
	for (let j = 0; j < 28; j++) {
		const x = -37 + j * 2.7 + (rng() - 0.5) * 1.4,
			z = -10 - rng() * 3,
			h = 1.4 + rng() * 1.2;
		box(scene, bark, x, h * 0.43, z, 0.11, h * 0.94, 0.12);
		for (let l = 0; l < 3; l++) {
			dummy.position.set(
				x + (rng() - 0.5) * 0.7,
				h + (l === 2 ? 0.42 : 0),
				z + (rng() - 0.5) * 0.6,
			);
			dummy.rotation.set(0.3, rng() * 6, 0.1);
			dummy.scale.set(
				0.58 + rng() * 0.36,
				0.85 + rng() * 0.52,
				0.65 + rng() * 0.32,
			);
			dummy.updateMatrix();
			leaves.setMatrixAt(leaf, dummy.matrix);
			leaves.setColorAt(
				leaf++,
				new T.Color().setHSL(
					0.19 + rng() * 0.08,
					0.16 + rng() * 0.28,
					0.22 + rng() * 0.24,
				),
			);
		}
	}
	leaves.count = leaf;
	scene.add(leaves);
	const lightPool = new T.InstancedMesh(
		new T.PlaneGeometry(1, 1),
		new T.MeshBasicMaterial({
			map: lampMap(),
			transparent: true,
			opacity: 0.44,
			depthWrite: false,
			blending: T.AdditiveBlending,
		}),
		12,
	);
	let pool = 0;
	for (const x of [-24, -16, -7, 3, 12, 21])
		for (const z of [-8.4, 11.3]) {
			dummy.position.set(x, -0.03, z - 0.58);
			dummy.rotation.set(-Math.PI / 2, 0, 0);
			dummy.scale.set(3.4, 2.7, 1);
			dummy.updateMatrix();
			lightPool.setMatrixAt(pool++, dummy.matrix);
		}
	scene.add(lightPool);
}

function placeBlock(o: T.Object3D, block: TowerBlock, y: number) {
	o.position.set(block.x, y, block.z);
	o.scale.set(block.width, step, block.depth);
}

function animateSite(
	plot: ReturnType<typeof site>,
	crane: Crane | undefined,
	clock: number,
	playing: boolean,
	calm: boolean,
	phase: number,
) {
	const { floors, held, debris, pulse, pulseMaterial } = plot;
	const count = crane?.floors.length ?? 1;
	const standing = Math.min(count, floors.length);
	let firstChanged = standing;
	for (let i = 0; i < standing; i++) {
		const block = crane?.floors[i] ?? startingBlock;
		const model = floors[i];
		if (
			i < plot.settled &&
			model.position.x === block.x &&
			model.position.z === block.z &&
			model.scale.x === block.width &&
			model.scale.z === block.depth
		)
			continue;
		placeBlock(model, block, baseY + i * step);
		model.updateMatrix();
		plot.modules.setMatrixAt(i, model.matrix);
		firstChanged = Math.min(firstChanged, i);
	}
	plot.settled = standing;
	const roof = baseY + count * step;
	const top = crane?.floors[count - 1];
	const offered =
		crane?.active && playing
			? crane.dropAt === null
				? towerSwing(crane, clock)
				: crane.moving
			: null;
	const rig = plot.crane;
	const anchorY = roof + 3.68;
	const mastSections = Math.min(
		14,
		Math.max(1, Math.ceil((anchorY - 0.1) / rig.segmentHeight)),
	);
	rig.mast.count = mastMembers * mastSections;
	rig.mast.scale.y = (anchorY - 0.1) / (mastSections * rig.segmentHeight);
	rig.swing.position.set(rig.mastFoot.x, anchorY, rig.mastFoot.z);
	const cableX = offered?.x ?? (top?.x ?? 0) + Math.cos(phase) * 2.4;
	const cableZ = offered?.z ?? top?.z ?? 0;
	rig.swing.rotation.y = -Math.atan2(
		cableZ - rig.mastFoot.z,
		cableX - rig.mastFoot.x,
	);
	let blockY = roof + 2.12;
	held.visible = !!offered;
	if (offered && crane) {
		if (crane.dropAt !== null) {
			const ratio = T.MathUtils.clamp(
				(clock - crane.dropAt) / TOWER_FALL_MS,
				0,
				1,
			);
			blockY -= 2.12 * ratio * ratio;
		}
		placeBlock(held, offered, blockY);
	}
	const lineB =
		offered?.width && crane?.dropAt === null
			? blockY + step + 0.72
			: roof + 1.98;
	rig.cable.visible = crane?.dropAt === null || !crane;
	rig.hook.visible = rig.cable.visible;
	rig.cable.position.set(cableX, (anchorY + 0.27 + lineB) * 0.5, cableZ);
	rig.cable.scale.y = Math.max(0.07, anchorY + 0.27 - lineB);
	rig.hook.position.set(cableX, lineB, cableZ);
	rig.sling.visible = !!offered && rig.cable.visible;
	if (offered && rig.sling.visible) {
		rig.sling.position.set(cableX, blockY + step, cableZ);
		rig.sling.scale.set(offered.width, 0.72, offered.depth);
	}
	const last = crane?.last;
	const age = last
		? Math.max(0, (clock - last.at) / 1000)
		: Number.POSITIVE_INFINITY;
	const scrap =
		last?.kind === "trim"
			? last.offcut
			: last?.kind === "miss"
				? last.block
				: null;
	debris.visible = !!scrap && age < 0.86 && !calm;
	if (scrap && debris.visible && top) {
		const dx = scrap.x - top.x,
			dz = scrap.z - top.z;
		const facing = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : Math.sign(dz);
		const y = roof - (last?.kind === "trim" ? step : 0) - age * age * 8;
		placeBlock(debris, scrap, y);
		debris.position.x += Math.abs(dx) > Math.abs(dz) ? facing * age : 0;
		debris.position.z += Math.abs(dz) >= Math.abs(dx) ? facing * age : 0;
		debris.rotation.set(age * dz * -0.6, 0, age * Math.sign(dx) * -0.85);
	}
	pulse.visible = !!last && last.kind !== "miss" && age < 0.54 && !calm;
	if (pulse.visible && top) {
		// Trace the actual kept roof, not a generic circle around the whole tower.
		const ease = Math.min(1, age / 0.54);
		const pad = .16 + (1 - (1 - ease) ** 2) * .55;
		pulse.position.set(top.x, roof + 0.052, top.z);
		pulse.scale.set(top.width + pad, 1, top.depth + pad);
		pulseMaterial.opacity = .94 * (1 - ease * ease);
	}
	let n = standing;
	for (const model of [held, debris]) {
		if (model.visible) {
			model.updateMatrix();
			plot.modules.setMatrixAt(n++, model.matrix);
		}
	}
	plot.modules.count = n;
	// Keep settled stories on the GPU. Only a changed floor, hook load or cut-off
	// needs uploading; shrinking count alone does not modify any live instances.
	if (n > firstChanged) {
		plot.modules.instanceMatrix.addUpdateRange(
			firstChanged * 16,
			(n - firstChanged) * 16,
		);
		plot.modules.instanceMatrix.needsUpdate = true;
	}
	return roof;
}

function createStage(
	host: HTMLDivElement,
	snapshot: () => { state?: TowerState; receivedAt: number },
) {
	const gl = new T.WebGLRenderer({
		antialias: true,
		alpha: false,
		powerPreference: "high-performance",
	});
	const scene = new T.Scene();
	scene.fog = new T.FogExp2("#8990a5", 0.008);
	scene.background = new T.Color("#626798");
	const camera = new T.PerspectiveCamera(43, 1, 0.2, 220);
	gl.outputColorSpace = T.SRGBColorSpace;
	gl.toneMapping = T.ACESFilmicToneMapping;
	gl.toneMappingExposure = 1.11;
	let quality = 1,
		slowSamples = 0,
		fastSamples = 0;
	const nativeRatio = Math.min(window.devicePixelRatio || 1, 1.5);
	gl.setPixelRatio(nativeRatio);
	gl.domElement.setAttribute("aria-hidden", "true");
	host.appendChild(gl.domElement);

	const sky = addSky(scene);
	addCity(scene);
	const deck = material("#36425e", 0.35, 0.46);
	const plots = teams.map((_, i) =>
		site(scene, deck, i, (i - 1.5) * 10.45, i === 1 || i === 2 ? -0.45 : 0.88),
	);
	groupStaticBoxes(scene, unitBox);
	const ambient = new T.HemisphereLight("#dce7ff", "#706264", 1.7);
	scene.add(ambient);
	const evening = new T.DirectionalLight("#ffae6e", 3.1);
	evening.position.set(-20, 17, -13);
	scene.add(evening);
	const bounce = new T.DirectionalLight("#a3caff", 1.35);
	bounce.position.set(8, 13, 17);
	scene.add(bounce);
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	let fpsId = 0,
		raise = baseY + step,
		previous = 0,
		lastRender = 0,
		needsDraw = true;
	const aim = origin.clone();
	const resize = () => {
		const { clientWidth: w, clientHeight: h } = host;
		if (w < 1 || h < 1) return;
		gl.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		needsDraw = true;
	};
	const watch = new ResizeObserver(resize);
	watch.observe(host);
	resize();

	function draw(now: number) {
		fpsId = requestAnimationFrame(draw);
		if (document.hidden) return;
		const active = snapshot().state?.phase === "playing";
		if (!active && !needsDraw && now - lastRender < 66) return;
		// Cap only idle views. During a live round aim for every display refresh.
		// A small drawing buffer is preferable to lost input cues; all labels stay native CSS.
		const gap = now - lastRender;
		if (active && lastRender && gap > 0 && gap < 1600) {
			// Count severe frames too: 300+ ms used to be excluded entirely, preventing
			// recovery on software WebGL and on overwhelmed integrated GPUs. Require
			// multiple misses; one dropped frame after tab focus is not a downscale.
			slowSamples =
				gap > 23
					? slowSamples + (gap > 55 ? 3 : 1)
					: Math.max(0, slowSamples - 1);
			fastSamples = gap < 18 ? fastSamples + 1 : 0;
			const next =
				slowSamples >= 10
					? Math.max(
							gap > 55 || quality < 0.7 ? 0.6 : 0.7,
							quality - (gap > 55 ? 0.18 : 0.1),
						)
					: fastSamples >= 185
						? Math.min(1, quality + 0.08)
						: quality;
			if (next !== quality) {
				quality = next;
				slowSamples = 0;
				fastSamples = 0;
				gl.setPixelRatio(nativeRatio * quality);
			}
		}
		lastRender = now;
		needsDraw = false;
		const { state, receivedAt } = snapshot();
		const playing = state?.phase === "playing";
		// Reuse the authoritative swing and extrapolate at most a small network interval.
		const clock =
			(state?.now ?? 0) +
			(playing ? Math.min(180, Math.max(0, now - receivedAt)) : 0);
		const calm = reduced.matches;
		const elapsed = previous ? Math.min((now - previous) / 1000, 0.12) : 0;
		previous = now;
		let tallest = baseY + step;
		for (let i = 0; i < plots.length; i++)
			tallest = Math.max(
				tallest,
				animateSite(
					plots[i],
					state?.towers[teams[i]],
					clock,
					playing,
					calm,
					i * 1.9,
				),
			);
		raise = T.MathUtils.lerp(raise, tallest, 1 - Math.exp(-3.15 * elapsed));
		const verticalDistance = Math.max(35, 62 / Math.max(0.9, camera.aspect));
		camera.position.set(
			calm ? 3.7 : 3.7 + Math.sin(now * 0.00023) * 0.5,
			12 + raise * 0.77,
			verticalDistance + (raise - 1) * 0.5,
		);
		aim.set(0, 2.77 + (raise - 1) * 0.54, -1.2);
		camera.lookAt(aim);
		// Infinity sky follows the lens; its far side cannot cross the camera far plane.
		sky.position.set(
			camera.position.x * 0.8,
			camera.position.y + 25,
			camera.position.z - 133,
		);
		const skyWidth = Math.max(218, 130 * camera.aspect);
		sky.scale.set(skyWidth, skyWidth / 1.777, 1);
		gl.render(scene, camera);
	}
	draw(performance.now());
	return () => {
		cancelAnimationFrame(fpsId);
		watch.disconnect();
		gl.domElement.remove();
		const geos = new Set<T.BufferGeometry>(),
			mats = new Set<T.Material>(),
			maps = new Set<T.Texture>();
		scene.traverse((item) => {
			if (!(item instanceof T.Mesh || item instanceof T.LineSegments)) return;
			if (item.geometry !== unitBox) geos.add(item.geometry);
			if (item instanceof T.InstancedMesh) item.dispose();
			for (const m of Array.isArray(item.material)
				? item.material
				: [item.material]) {
				if (m !== pad && m !== asphaltMark && m !== foundationEdge) mats.add(m);
				if (
					m instanceof T.MeshStandardMaterial ||
					m instanceof T.MeshLambertMaterial
				) {
					if (m.map) maps.add(m.map);
					if (m.emissiveMap) maps.add(m.emissiveMap);
				} else if (m instanceof T.MeshBasicMaterial && m.map) {
					maps.add(m.map);
				}
			}
		});
		for (const geo of geos) geo.dispose();
		for (const m of mats) m.dispose();
		for (const texture of maps) texture.dispose();
		gl.dispose();
	};
}

export default function TowerRush({ room, language, seconds }: TowerProps) {
	const state = validState(room.game?.state);
	const live = useRef({ state, receivedAt: 0 });
	const canvas = useRef<HTMLDivElement>(null);
	const [unavailable, setUnavailable] = useState(false);
	useEffect(() => {
		live.current = { state, receivedAt: performance.now() };
	}, [state]);
	useEffect(() => {
		if (!canvas.current) return;
		try {
			return createStage(canvas.current, () => live.current);
		} catch (error) {
			console.warn("Tower Rush WebGL unavailable", error);
			setUnavailable(true);
		}
	}, []);
	const strings = copy[language];
	const winners = state?.phase === "finished" ? towerWinners(teams, state.towers) : null;
	return (
		<section className="tower-rush" aria-label="Tower Rush">
			<style>{styles}</style>
			<div
				ref={canvas}
				className="tower-world"
				role="img"
				aria-label={strings.scene}
			/>
			<div className="tower-hud">
				<h1 className="tower-title">
					<span>TOWER</span>
					<strong>RUSH</strong>
				</h1>
				<div className="tower-clock">
					{state ? (
						<>
							<time>{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</time>
							<span>
								{state.phase === "finished"
									? strings.finished
									: `${strings.goal} · ${state.targetFloors} ${strings.floors}`}
							</span>
						</>
					) : (
						<span>{strings.ready}</span>
					)}
				</div>
			</div>
			{unavailable && <p className="tower-webgl">{strings.fallback}</p>}
			<ul className="tower-score">
				{teams.map((team, i) => {
					const c = state?.towers[team];
					const { cue: landing, height, progress } = towerFeedback(c, state?.now ?? 0, state?.targetFloors ?? 1);
					const cue = !winners || !c?.active ? landing : winners.has(team) ? (winners.size > 1 ? "tie" : "winner") : "idle";
					return (
						<li
							key={team}
							data-team={team}
							data-result={cue}
							data-active={c?.active || undefined}
						>
							<div className="tower-stat-line">
								<span>{names[language][i]}</span>
								<b>{height}</b>
							</div>
							<small>
								{cue !== "idle" && cue !== "inactive" && (
									<svg className="tower-outcome-icon" aria-hidden="true" viewBox="0 0 16 16">
										<path d={cue === "winner" || cue === "tie" ? "m1.5 4.5 3.5 3 3-5 3 5 3.5-3-2 8h-9z" : cue === "perfect" ? "m2 8 4 4 8-8" : cue === "trim" ? "M2 4h12L9 12H2zM8 4l-4 8" : cue === "dropping" ? "M8 2v10m-5-5 5 5 5-5" : "m3 3 10 10M13 3 3 13"} />
									</svg>
								)}
								{cue === "idle" ? strings.floors : strings[cue]}
							</small>
							<div className="tower-ruler" aria-hidden="true">
								<i style={{ transform: `scaleX(${progress})` }} />
							</div>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

const styles = `
.tower-rush {
	position:relative; isolation:isolate; width:100%; height:clamp(348px,min(69vw,77svh),770px);
	background:#303d66; color:#fff4df; overflow:hidden; border:1px solid #465475;
	border-radius:18px; font-variant-numeric:tabular-nums;
}
.tower-world { position:absolute; inset:0; }
.tower-world canvas { display:block; width:100%; height:100%; }
.tower-hud {
	position:absolute; inset:clamp(14px,3.4%,28px) clamp(14px,3.4%,28px) auto;
	display:flex; justify-content:space-between; align-items:start; pointer-events:none;
}
.tower-title {
	--title-size:clamp(2rem,5.1vw,4.65rem);
	display:flex; flex-direction:column; align-items:start; margin:0; padding:0 .12em 0 0;
	color:#fff4df; font-family: "Arial Narrow", "Aptos Narrow", system-ui, sans-serif;
	font-weight:820; font-size:var(--title-size); letter-spacing:-.04em; line-height:.83;
	text-shadow:0 .065em .09em #12233a, 0 0 1em #17274960;
}
.tower-title strong { color:#f9bd6a; align-self:end; font:inherit; }
.tower-clock {
	display:grid; grid-template-columns:auto; justify-items:end; gap:.35rem; padding:.58rem .76rem;
	border-radius:.65rem; background:#142137d9; color:#fff5df;
}
.tower-clock time { font-weight:820; font-size:clamp(1.35rem,3.2vw,3.2rem); line-height:1; }
.tower-clock > span { color:#e8d9c3; font-size:clamp(.69rem,1.3vw,1rem); line-height:1.2; }
.tower-score {
	display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:clamp(4px,1.3vw,13px);
	list-style:none; margin:0; padding:0; position:absolute; inset:auto clamp(8px,3.4%,28px) clamp(8px,3.4%,28px);
}
.tower-score li {
	--team:#63d9ff;
	background:#0c1930e8; border-top:3px solid var(--team); border-radius:.48rem;
	min-width:0; padding:.38rem clamp(.36rem,1.2vw,.95rem) .6rem;
}
.tower-score li[data-team="red"] { --team:#ff9a90; }
.tower-score li[data-team="yellow"] { --team:#ffce72; }
.tower-score li[data-team="green"] { --team:#94e6ab; }
.tower-stat-line { display:flex; align-items:baseline; justify-content:space-between; gap:.2em; color:var(--team); }
.tower-stat-line span { font-size:clamp(.63rem,1.52vw,1.23rem); font-weight:750; min-width:0; overflow-wrap:anywhere; }
.tower-stat-line b { font-size:clamp(1rem,3.2vw,2.4rem); line-height:1.1; }
.tower-score small {display:flex; align-items:center; gap:.32em; min-height:1.35em; font-size:clamp(.65rem,1.3vw,1.02rem); color:#d4dceb; }
.tower-outcome-icon {flex:none; width:.9em; height:.9em; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round;}
.tower-ruler {position:relative; height:3px; margin-top:.28rem; background:#3c4960; border-radius:2px; overflow:hidden;}
.tower-ruler i {display:block; height:100%; background:var(--team); transform-origin:left; transition:transform 180ms ease-out;}
.tower-score [data-result="miss"] small {color:#ffb5a6;}
.tower-score [data-result="trim"] small {color:#f8e1c4;}
@media(prefers-reduced-motion:reduce){.tower-ruler i{transition:none;}}
.tower-score [data-result="winner"] small,.tower-score [data-result="tie"] small {color:#ffda88;font-weight:750;}
.tower-score [data-result="perfect"] { background:#26334a; }
.tower-score [data-result="perfect"] small { color:#ffda88; font-weight:750; }
.tower-webgl {
	position:absolute; inset:45% 12% auto; text-align:center; padding:.7em; border-radius:.65rem;
	background:#182235; color:#ffeed7;
}
@media (max-width:500px) {
	.tower-rush { height:clamp(302px,100vw,444px); border-radius:12px; }
	.tower-score li { padding-bottom:.4rem; }
	.tower-stat-line { display:grid; justify-content:start; gap:.1em; margin-bottom:.15em; }
}
`;
