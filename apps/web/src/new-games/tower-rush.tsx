import { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
	TOWER_FALL_MS,
	type TowerBlock,
	type TowerState,
	towerSwing,
} from "../../../../games/tower-rush/src/index";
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
		inactive: "Нет команды",
		perfect: "Точно!",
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
		inactive: "Команда жоқ",
		perfect: "Дәл түсті!",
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
		inactive: "No team",
		perfect: "Perfect!",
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

function paintFacade(tone: string, seed: number, sign = false) {
	const frame = document.createElement("canvas");
	frame.width = 256;
	frame.height = 128;
	const g = frame.getContext("2d");
	if (!g) return undefined;
	const rng = random(seed);
	const light = g.createLinearGradient(0, 0, 150, 128);
	light.addColorStop(0, "#060f28");
	light.addColorStop(0.5, "#385574");
	light.addColorStop(1, "#102238");
	g.fillStyle = light;
	g.fillRect(0, 0, 256, 128);
	g.fillStyle = "#334366";
	g.fillRect(0, 0, 256, 4);
	g.fillRect(0, 121, 256, 7);
	for (let x = 2; x < 250; x += 31.5) {
		const lit = rng() > 0.44;
		g.fillStyle = lit ? (rng() > 0.66 ? "#fbe0ab" : tone) : "#101c2e";
		g.globalAlpha = lit ? 0.8 : 0.63;
		g.fillRect(x + 3, 17, 24, 87);
		g.globalAlpha = 0.21;
		g.fillStyle = "#f1f3ff";
		g.fillRect(x + 3, 19, 1, 82);
		g.fillRect(x + 4, 21, 23, 1);
		g.globalAlpha = 0.35;
		g.fillStyle = "#0a1930";
		g.fillRect(x + 4, 63, 22, 3);
		g.globalAlpha = 1;
	}
	g.fillStyle = tone;
	g.fillRect(1, 113, 254, sign ? 6 : 2);
	const tex = new T.CanvasTexture(frame);
	tex.colorSpace = T.SRGBColorSpace;
	tex.anisotropy = 4;
	return tex;
}

function assembleFloor(
	parent: T.Object3D,
	surfaces: T.Material[],
	trim: T.Material,
) {
	const o = new T.Group();
	box(o, surfaces, 0, 0.5, 0, 1, 0.95, 1);
	box(o, trim, 0, 0.965, 0, 1.028, 0.055, 1.028);
	box(o, trim, 0, 0.05, 0, 1.018, 0.05, 1.018);
	parent.add(o);
	return o;
}

function newCrane(parent: T.Group) {
	const mastFoot = { x: -3.42, z: -4.13 };
	const constructionGold = material("#edaa55", 0.43, 0.4);
	const railLights = new T.MeshBasicMaterial({ color: "#ffcf83" });
	const mast = new T.InstancedMesh(unitBox, constructionGold, 14 * 16);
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
				segments = beam(mast, segments, [x, y, -0.48], [x, y, 0.48], 0.059);
				segments = beam(mast, segments, [-0.48, y, z], [0.48, y, z], 0.059);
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
	const truss = new T.InstancedMesh(unitBox, constructionGold, 33);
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
	return { mast, swing, cable, hook, mastFoot, segmentHeight };
}

const pad = material("#253250", 0.27, 0.63);
const asphaltMark = new T.MeshBasicMaterial({ color: "#eab578" });
const foundationEdge = material("#455371", 0.37, 0.43);

function site(scene: T.Scene, index: number, x: number, z: number) {
	const root = new T.Group();
	root.position.set(x, 0, z);
	scene.add(root);
	const tone = new T.Color(tones[index]);
	const deck = material("#36425e", 0.35, 0.46);
	const signage = new T.MeshBasicMaterial({ color: tone });
	const roof = material(tone.clone().multiplyScalar(0.62), 0.28, 0.57);
	const map = paintFacade(tones[index], 590 + index * 73);
	const glass = new T.MeshStandardMaterial({
		color: "#d5edff",
		roughness: 0.32,
		metalness: 0.21,
		map,
		emissive: "#c7d8ff",
		emissiveMap: map,
		emissiveIntensity: 0.48,
	});
	const faces = [glass, glass, roof, deck, glass, glass];
	box(root, pad, 0, 0.015, 0.12, 9.5, 0.14, 10);
	box(root, foundationEdge, 0, 0.13, 0.25, 8.46, 0.23, 7.8);
	box(root, deck, 0, 0.275, 0.25, 7.94, 0.15, 7.28);
	for (const at of [-4.13, 4.13]) {
		box(root, signage, at, 0.264, 0.25, 0.1, 0.04, 7.7);
		for (const z of [-3.35, 3.85])
			box(root, signage, at, 0.263, z, 0.45, 0.05, 0.34);
	}
	for (const z of [-4.55, 4.88]) {
		for (let i = 0; i < 15; i++) {
			const marking = box(
				root,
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
	const floors = Array.from({ length: displayLimits }, () =>
		assembleFloor(root, faces, deck),
	);
	const held = assembleFloor(root, faces, signage);
	const debris = assembleFloor(root, faces, signage);
	const pulseMaterial = new T.MeshBasicMaterial({
		color: tone,
		transparent: true,
		depthWrite: false,
		opacity: 0.7,
	});
	const pulse = new T.Mesh(new T.TorusGeometry(1, 0.018, 6, 48), pulseMaterial);
	pulse.rotation.x = -Math.PI / 2;
	root.add(pulse);
	const crane = newCrane(root);
	return { root, floors, held, debris, pulse, pulseMaterial, crane };
}

function addSky(scene: T.Scene) {
	const sky = new T.Mesh(
		new T.SphereGeometry(180, 48, 30),
		new T.ShaderMaterial({
			side: T.BackSide,
			depthWrite: false,
			uniforms: {
				dusk: { value: new T.Color("#182e65") },
				dusk2: { value: new T.Color("#4c5d98") },
				amber: { value: new T.Color("#f49771") },
				warm: { value: new T.Color("#ffc992") },
			},
			vertexShader: `
				varying vec3 ray;
				void main() {
					ray = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
				}`,
			fragmentShader: `
				varying vec3 ray;
				uniform vec3 dusk;
				uniform vec3 dusk2;
				uniform vec3 amber;
				uniform vec3 warm;
				void main() {
					vec3 n = normalize(ray);
					float y = max(n.y+.11, 0.0);
					float west = smoothstep(-.75,.7,-n.x);
					vec3 sky = mix(dusk2, dusk, smoothstep(.12,.76,y));
					sky = mix(sky, mix(dusk2,amber,west*.85+.1), 1.0-smoothstep(0.02,.33,y));
					float sun = max(dot(n,normalize(vec3(-.56,.11,-.85))),0.);
					sky += pow(sun,18.) * warm * .19;
					sky += smoothstep(.99965,.99989,sun) * warm * 1.5;
					gl_FragColor=vec4(sky,1.0);
					#include <tonemapping_fragment>
					#include <colorspace_fragment>
				}`,
		}),
	);
	sky.renderOrder = -5;
	scene.add(sky);
	return sky;
}

function addCity(scene: T.Scene) {
	const rng = random(83038);
	const backdropMap = paintFacade("#99a7dc", 3135);
	if (backdropMap) {
		backdropMap.wrapT = T.RepeatWrapping;
		backdropMap.repeat.y = 7;
	}
	const wall = new T.MeshStandardMaterial({
		color: "#8c98bd",
		map: backdropMap,
		emissiveMap: backdropMap,
		emissive: "#809ed4",
		emissiveIntensity: 0.26,
		metalness: 0.13,
		roughness: 0.65,
	});
	const roofs = material("#394777", 0.28, 0.57);
	const city = new T.InstancedMesh(
		unitBox,
		[wall, wall, roofs, wall, wall, wall],
		95,
	);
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
		city.setColorAt(
			i,
			new T.Color().setHSL(0.58 + rng() * 0.12, 0.23, 0.35 + rng() * 0.5),
		);
	}
	scene.add(city);
	const ground = material("#242f48", 0.35, 0.62);
	box(scene, ground, 0, -0.39, 7, 153, 0.6, 142);
	const drive = material("#18283d", 0.22, 0.54);
	box(scene, drive, 0, -0.072, 8.5, 65, 0.05, 4.35);
	const stripes = new T.MeshBasicMaterial({ color: "#8996af" });
	box(scene, stripes, 0, -0.041, 6.16, 61, 0.01, 0.035);
	for (let x = -29; x <= 29; x += 2.1)
		box(scene, asphaltMark, x, -0.04, 8.43, 0.38, 0.012, 0.045);
	const pole = material("#39486c", 0.45, 0.44);
	const lamp = new T.MeshBasicMaterial({ color: "#f8d99a" });
	for (const x of [-24, -16, -7, 3, 12, 21]) {
		for (const z of [-8.4, 11.3]) {
			box(scene, pole, x, 1.37, z, 0.075, 2.85, 0.075);
			box(scene, pole, x, 2.7, z - 0.3, 0.065, 0.09, 0.63);
			box(scene, lamp, x, 2.62, z - 0.57, 0.22, 0.055, 0.25);
		}
	}
}

function placeBlock(o: T.Group, block: TowerBlock, y: number) {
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
	if (!crane) {
		floors[0].visible = true;
		placeBlock(floors[0], { x: 0, z: 0, width: 4, depth: 4 }, baseY);
	}
	floors.forEach((mesh, i) => {
		const block = crane?.floors[i];
		mesh.visible = !!block || (!crane && i === 0);
		if (block) placeBlock(mesh, block, baseY + i * step);
	});
	const count = crane?.floors.length ?? 1;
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
	rig.mast.count = 16 * Math.max(1, Math.floor(anchorY / rig.segmentHeight));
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
			? blockY + step + 0.15
			: roof + 1.98;
	rig.cable.visible = crane?.dropAt === null || !crane;
	rig.hook.visible = rig.cable.visible;
	rig.cable.position.set(cableX, (anchorY + 0.27 + lineB) * 0.5, cableZ);
	rig.cable.scale.y = Math.max(0.07, anchorY + 0.27 - lineB);
	rig.hook.position.set(cableX, lineB, cableZ);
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
		const radius = 0.63 * Math.max(top.width, top.depth) + age * 2.2;
		pulse.position.set(top.x, roof + 0.052, top.z);
		pulse.scale.setScalar(radius);
		pulseMaterial.opacity = 0.58 * (1 - age / 0.54);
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
	scene.fog = new T.FogExp2("#626798", 0.012);
	scene.background = new T.Color("#626798");
	const camera = new T.PerspectiveCamera(43, 1, 0.2, 220);
	gl.outputColorSpace = T.SRGBColorSpace;
	gl.toneMapping = T.ACESFilmicToneMapping;
	gl.toneMappingExposure = 1.22;
	gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
	gl.domElement.setAttribute("aria-hidden", "true");
	host.appendChild(gl.domElement);

	const sky = addSky(scene);
	addCity(scene);
	const plots = teams.map((_, i) =>
		site(scene, i, (i - 1.5) * 10.45, i === 1 || i === 2 ? -0.45 : 0.88),
	);
	const ambient = new T.HemisphereLight("#b1ceff", "#665068", 1.9);
	scene.add(ambient);
	const evening = new T.DirectionalLight("#ffca8e", 3.2);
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
		if ((!needsDraw && now - lastRender < 30) || document.hidden) return;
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
		sky.position.copy(camera.position);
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
			if (!(item instanceof T.Mesh)) return;
			if (item.geometry !== unitBox) geos.add(item.geometry);
			if (item instanceof T.InstancedMesh) item.dispose();
			for (const m of Array.isArray(item.material)
				? item.material
				: [item.material]) {
				if (m !== pad && m !== asphaltMark && m !== foundationEdge) mats.add(m);
				if (m instanceof T.MeshStandardMaterial) {
					if (m.map) maps.add(m.map);
					if (m.emissiveMap) maps.add(m.emissiveMap);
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
					const result =
						c?.last && state && state.now - c.last.at < 950
							? c.last.kind
							: undefined;
					const height = c ? c.floors.length - 1 : 0;
					return (
						<li
							key={team}
							data-team={team}
							data-result={result}
							data-active={c?.active || undefined}
						>
							<div className="tower-stat-line">
								<span>{names[language][i]}</span>
								<b>{height}</b>
							</div>
							<small>
								{result
									? strings[result]
									: c?.active
										? strings.floors
										: strings.inactive}
							</small>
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
.tower-score small {display:block; font-size:clamp(.58rem,1.12vw,.92rem); color:#d4dceb; }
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
