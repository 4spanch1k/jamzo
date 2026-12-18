import { useEffect, useRef, useState } from "react";
import * as T from "three";
import type { BombPartyState } from "../../../../games/bomb-party/src/index";
import type { Language } from "../locale";
import { paintMidwayDeck } from "./bomb-party-midway";
import { bombStageQuality } from "./bomb-party-quality";

type Contestant = BombPartyState["players"][number];
type Room = {
	game?: { state?: unknown } | null;
	players?: readonly { id: string; name?: string }[];
};
type StageProps = { room: Room; language: Language; seconds: number };

const colors = {
	blue: 0x296df4,
	red: 0xe54779,
	yellow: 0xffaa25,
	green: 0x20c69e,
};
const tints = {
	blue: "#9ac4ff",
	red: "#ffa0cb",
	yellow: "#ffdf91",
	green: "#a6f2d6",
};
const words = {
	ru: {
		round: "Раунд",
		waiting: "Ждём игроков",
		holding: "Звезда у игрока",
		from: "Передача от",
		popped: "Хлоп! Вне игры",
		finish: "Игра окончена",
		passes: "Передачи",
		players: "В игре",
		unavailable: "3D недоступно на этом экране",
		teams: {
			blue: "Синие",
			red: "Красные",
			yellow: "Жёлтые",
			green: "Зелёные",
		},
	},
	kk: {
		round: "Раунд",
		waiting: "Ойыншыларды күтеміз",
		holding: "Жұлдыз осы ойыншыда",
		from: "Жұлдызды берген:",
		popped: "Тарс! Ойыннан шықты",
		finish: "Ойын аяқталды",
		passes: "Беріліс",
		players: "Ойында",
		unavailable: "Бұл экранда 3D қолжетімсіз",
		teams: {
			blue: "Көктер",
			red: "Қызылдар",
			yellow: "Сарылар",
			green: "Жасылдар",
		},
	},
	en: {
		round: "Round",
		waiting: "Waiting for players",
		holding: "Holding the star",
		from: "Pass from",
		popped: "Pop! Out this round",
		finish: "Game over",
		passes: "Passes",
		players: "In play",
		unavailable: "3D is unavailable on this display",
		teams: { blue: "Blue", red: "Red", yellow: "Yellow", green: "Green" },
	},
};

function material(color: number, roughness = 0.43) {
	return new T.MeshStandardMaterial({ color, roughness });
}

function part(
	parent: T.Object3D,
	geometry: T.BufferGeometry,
	surface: T.Material,
	x = 0,
	y = 0,
	z = 0,
) {
	const mesh = new T.Mesh(geometry, surface);
	mesh.position.set(x, y, z);
	parent.add(mesh);
	return mesh;
}

function starShape(radius: number, inset: number) {
	const path = new T.Shape();
	for (let i = 0; i < 10; i++) {
		const angle = Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 ? radius * inset : radius;
		const x = Math.cos(angle) * r;
		const y = Math.sin(angle) * r;
		if (i === 0) path.moveTo(x, y);
		else path.lineTo(x, y);
	}
	path.closePath();
	return path;
}

function gumdropStage(
	node: HTMLDivElement,
	getState: () => BombPartyState | undefined,
	fail: () => void,
) {
	let renderer: T.WebGLRenderer;
	try {
		renderer = new T.WebGLRenderer({
			antialias: true,
			alpha: false,
			powerPreference: "high-performance",
		});
	} catch {
		fail();
		return;
	}
	const nativeScale = Math.min(devicePixelRatio, 1.5);
	let scale = nativeScale;
	const quality = bombStageQuality(nativeScale);
	renderer.setPixelRatio(scale);
	renderer.toneMapping = T.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.06;
	renderer.domElement.setAttribute("aria-hidden", "true");
	node.append(renderer.domElement);

	const scene = new T.Scene();
	const decor = new T.Scene();
	decor.background = new T.Color(0x302844);
	const midway = new T.TextureLoader().load("/bomb-party/midway.webp", () => {
		midway.colorSpace = T.SRGBColorSpace;
		decor.background = midway;
		resize();
	});
	scene.fog = new T.Fog(0x572f5d, 25, 54);
	const camera = new T.PerspectiveCamera(32, 1, 0.2, 70);
	const aim = new T.Vector3(0, 1.3, 0);
	camera.position.set(0, 8.8, 17.8);
	camera.lookAt(aim);
	scene.add(new T.HemisphereLight(0xffedcf, 0x512c91, 1.55));
	const main = new T.DirectionalLight(0xffdab5, 3.25);
	main.position.set(-7, 10, 7);
	const rim = new T.DirectionalLight(0x53deef, 2.8);
	rim.position.set(6, 4, -8);
	scene.add(main, rim);

	const orb = new T.SphereGeometry(1, 16, 10);
	const disc = new T.CylinderGeometry(1, 1, 1, 80);
	const print = paintMidwayDeck();
	const makeDisc = (
		surface: T.Material,
		radius: number,
		depth: number,
		y: number,
		geometry: T.BufferGeometry = disc,
	) => {
		const tier = part(scene, geometry, surface, 0, y, 0);
		tier.scale.set(radius, depth, radius);
		// Opaque foreground and upper tiers write depth before the large hidden caps.
		tier.renderOrder = 2 - y;
	};
	// Base and risers are real geometry; only the distant midway is photographic.
	makeDisc(material(0x281529, 0.7), 5.58, 0.42, -0.63);
	makeDisc(print?.enamel ?? material(0x422044), 5.45, 0.45, -0.3, print?.floor);
	makeDisc(material(0x885039), 5.41, 0.25, -0.02);
	makeDisc(
		print?.enamel ?? material(0xc47894, 0.6),
		5.26,
		0.16,
		0.17,
		print?.floor,
	);
	makeDisc(material(0x884a74, 0.66), 3.38, 0.08, 0.27);
	part(
		scene,
		new T.ShapeGeometry(starShape(1.78, 0.51)),
		material(0xaa6687),
		0,
		0.311,
	).rotation.x = -Math.PI / 2;
	const glow = new T.MeshBasicMaterial({ color: 0xb4ffe2 });
	const candy = new T.MeshPhysicalMaterial({
		color: 0xcf5884,
		roughness: 0.33,
		clearcoat: 0.65,
	});
	for (const [r, y, s] of [
		[5.3, 0.085, glow],
		[3.4, 0.25, material(0xaf5bba)],
		[4.84, 0.25, material(0xffc0e6)],
	] as const) {
		part(scene, new T.TorusGeometry(r, 0.046, 8, 96), s, 0, y).rotation.x =
			Math.PI / 2;
	}

	// The rear contestants stand on a real raised gallery rather than hovering over the backdrop.
	const riser = part(
		scene,
		print?.gallery ?? disc,
		print?.enamel ?? material(0x754253, 0.6),
		0,
		0.375,
		-2.46,
	);
	riser.scale.set(5.02, 0.42, 2.06);
	part(scene, disc, material(0xe6aa86, 0.48), 0, 0.584, -2.46).scale.set(
		5.02,
		0.055,
		2.06,
	);
	part(
		scene,
		print?.gallery ?? disc,
		print?.enamel ?? material(0xa9677f, 0.8),
		0,
		0.616,
		-2.46,
	).scale.set(4.96, 0.04, 2.0);
	const archR = 6.5,
		archSquash = 0.86;
	const archShape = new T.TorusGeometry(archR, 0.2, 10, 64, Math.PI);
	part(scene, archShape, candy, 0, -0.4, -5).scale.y = archSquash;
	part(
		scene,
		new T.TorusGeometry(archR, 0.032, 6, 64, Math.PI),
		glow,
		0,
		-0.4,
		-4.8,
	).scale.y = archSquash;

	// These bulbs occupy a few pixels; their small smooth spheres do not need the shoe mesh.
	const lampBulb = new T.SphereGeometry(1, 8, 6);
	const archLamps = new T.InstancedMesh(
		lampBulb,
		new T.MeshBasicMaterial({ color: 0xffd18c }),
		31,
	);
	const lampMatrix = new T.Matrix4().makeScale(0.071, 0.071, 0.071);
	for (let i = 0; i < archLamps.count; i++) {
		const a = (Math.PI * (i + 0.5)) / archLamps.count;
		lampMatrix.setPosition(
			archR * Math.cos(a),
			archSquash * archR * Math.sin(a) - 0.4,
			-4.788,
		);
		archLamps.setMatrixAt(i, lampMatrix);
	}
	scene.add(archLamps);
	const pebble = material(0xe8bd86);
	for (const x of [-6.6, 6.6]) {
		part(scene, disc, material(0x8767d2), x, 0.12, -2.7).scale.set(
			1.16,
			1.2,
			1.16,
		);
		part(scene, disc, material(0xffb4e7), x, 0.76, -2.7).scale.set(
			1.04,
			0.2,
			1.04,
		);
		part(scene, orb, pebble, x, 1.33, -2.7).scale.setScalar(0.55);
		part(
			scene,
			new T.TorusGeometry(0.77, 0.028, 8, 40),
			glow,
			x,
			1.38,
			-2.7,
		).rotation.set(1.22, x > 0 ? 0.4 : -0.4, 0);
	}
	const bulbs = new T.InstancedMesh(
		lampBulb,
		new T.MeshBasicMaterial({ color: 0xffe3b4 }),
		28,
	);
	const matrix = new T.Object3D();
	for (let i = 0; i < bulbs.count; i++) {
		const a = (i / bulbs.count) * Math.PI * 2;
		matrix.position.set(Math.cos(a) * 5.43, -0.032, Math.sin(a) * 5.43);
		matrix.scale.setScalar(0.07);
		matrix.updateMatrix();
		bulbs.setMatrixAt(i, matrix.matrix);
	}
	scene.add(bulbs);

	const shadowCanvas = document.createElement("canvas");
	shadowCanvas.width = shadowCanvas.height = 64;
	const pen = shadowCanvas.getContext("2d");
	if (pen) {
		const gradient = pen.createRadialGradient(32, 32, 3, 32, 32, 32);
		gradient.addColorStop(0, "#3f1763ae");
		gradient.addColorStop(1, "#3f176300");
		pen.fillStyle = gradient;
		pen.fillRect(0, 0, 64, 64);
	}
	const shadowTexture = new T.CanvasTexture(shadowCanvas);
	// A soft, real world-space contact patch pins the foreground stage to the midway ground.
	const groundShadow = part(
		scene,
		new T.PlaneGeometry(1, 1),
		new T.MeshBasicMaterial({
			map: shadowTexture,
			transparent: true,
			depthWrite: false,
			opacity: 0.76,
		}),
		0,
		-0.86,
		-0.06,
	);
	groundShadow.rotation.x = -Math.PI / 2;
	groundShadow.scale.set(14.1, 12.3, 1);
	// The broadcast camera is fixed: cache the real stage, not the animated players.
	// Keep its depth so the risers still hide feet and confetti correctly.
	decor.fog = scene.fog;
	for (const child of [...scene.children]) {
		if (child instanceof T.Light) decor.add(child.clone());
		else decor.add(child);
	}
	let backdrop: T.FramebufferTexture | null = null;
	let sceneryDirty = true;
	const cachedZ = new T.WebGLRenderTarget(1, 1, {
		format: T.RedFormat,
		depthTexture: new T.DepthTexture(1, 1),
	});
	const depthOnly = new T.MeshBasicMaterial({ colorWrite: false });
	const composite = new T.ShaderMaterial({
		uniforms: {
			photo: { value: backdrop },
			depthMap: { value: cachedZ.depthTexture },
		},
		vertexShader: `varying vec2 stageUV; void main() {
			stageUV = uv; gl_Position = vec4(position.xy, 0.0, 1.0);
		}`,
		fragmentShader: `uniform sampler2D photo, depthMap; varying vec2 stageUV;
		void main() {
			gl_FragColor = texture2D(photo, stageUV);
			gl_FragDepth = texture2D(depthMap, stageUV).r;
		}`,
		depthFunc: T.AlwaysDepth,
		toneMapped: false,
	});
	const plate = part(scene, new T.PlaneGeometry(2, 2), composite);
	plate.renderOrder = -1;
	plate.frustumCulled = false;
	function bakeScenery() {
		const { width, height } = renderer.domElement;
		if (
			!backdrop ||
			backdrop.image.width !== width ||
			backdrop.image.height !== height
		) {
			backdrop?.dispose();
			backdrop = new T.FramebufferTexture(width, height);
			composite.uniforms.photo.value = backdrop;
			cachedZ.setSize(width, height);
		}
		renderer.render(decor, camera);
		renderer.copyFramebufferToTexture(backdrop);
		const sky = decor.background;
		decor.background = null;
		decor.overrideMaterial = depthOnly;
		groundShadow.visible = false;
		renderer.setRenderTarget(cachedZ);
		renderer.render(decor, camera);
		renderer.setRenderTarget(null);
		groundShadow.visible = true;
		decor.overrideMaterial = null;
		decor.background = sky;
		sceneryDirty = false;
	}
	const shade = new T.MeshBasicMaterial({
		map: shadowTexture,
		transparent: true,
		depthWrite: false,
	});
	const footShadow = new T.PlaneGeometry(1.6, 1.22);
	const white = material(0xfff4eb, 0.29);
	const ink = material(0x39274e, 0.55);
	const eye = new T.SphereGeometry(1, 12, 10);
	const normalMouth = new T.TubeGeometry(
		new T.QuadraticBezierCurve3(
			new T.Vector3(-0.14, 0, 0),
			new T.Vector3(0, -0.18, 0.062),
			new T.Vector3(0.14, 0, 0),
		),
		12,
		0.022,
		8,
	);
	const casing = new T.CapsuleGeometry(0.5, 0.32, 6, 24);
	const armShape = new T.CapsuleGeometry(0.107, 0.39, 5, 12);
	const teams = Object.keys(colors) as Contestant["team"][];
	const suits = Object.fromEntries(
		teams.map((team) => [team, material(colors[team], 0.34)]),
	);
	const off = material(0xa089b4, 0.66);
	const badgeShape = new T.ShapeGeometry(starShape(0.125, 0.45));
	const avatarCount = 14;
	const trim = material(0xffca89, 0.4);
	const rose = material(0xe98f9f, 0.62);
	const earShape = new T.SphereGeometry(1, 12, 8);
	const crown = new T.ConeGeometry(0.123, 0.24, 5);
	const contestants = Array.from({ length: avatarCount }, (_, index) => {
		const root = new T.Group();
		root.visible = false;
		// These transform rigs feed a few instanced draws rather than one draw per toy detail.
		part(root, footShadow, shade, 0, -0.004).rotation.x = -Math.PI / 2;
		const actor = new T.Group();
		root.add(actor);
		const body = part(actor, casing, suits.red, 0, 0.81);
		// Sewn-on ears, a party crown or a double topknot identify each toy at a distance.
		for (const side of [-1, 1]) {
			if (index % 3 === 1) {
				const point = part(actor, crown, trim, side * 0.19, 1.47, 0.025);
				point.rotation.z = -side * 0.16;
			} else {
				const ear = part(
					actor,
					earShape,
					trim,
					side * (index % 3 === 0 ? 0.29 : 0.21),
					1.44,
					0.01,
				);
				ear.scale.set(0.105, index % 3 === 0 ? 0.21 : 0.12, 0.09);
				ear.rotation.z = -side * 0.41;
			}
			part(actor, eye, rose, 0.294 * side, 0.96, 0.397).scale.set(
				0.072,
				0.045,
				0.038,
			);
		}
		const feet = [-1, 1].map((i) => {
			const foot = part(actor, orb, white, 0.24 * i, 0.132, 0.14);
			foot.scale.set(0.21, 0.14, 0.31);
			return foot;
		});
		const arms = [-1, 1].map((i) =>
			part(actor, armShape, suits.red, 0.49 * i, 0.72, 0.05),
		);
		const face = new T.Group();
		face.position.set(0, 0.99, 0.443);
		actor.add(face);
		for (const side of [-1, 1]) {
			const socket = part(face, eye, white, 0.147 * side, 0.073, 0.015);
			socket.scale.set(0.12, 0.145, 0.057);
			part(face, eye, ink, 0.134 * side, 0.067, 0.06).scale.set(
				0.059,
				0.087,
				0.035,
			);
			part(
				face,
				eye,
				white,
				0.134 * side - 0.019,
				0.095,
				0.087,
			).scale.setScalar(0.019);
		}
		const grin = part(face, normalMouth, ink, 0, -0.108, 0.035);
		const surprised = part(face, eye, ink, 0, -0.108, 0.054);
		surprised.scale.set(0.085, 0.098, 0.038);
		part(actor, badgeShape, white, 0, 0.573, 0.465);
		return { root, actor, body, feet, arms, face, grin, surprised };
	});

	// All avatars share geometry. Bucket standard pieces by shape, preserve tint via instanceColor.
	const groups = new Map<
		T.BufferGeometry,
		{
			parts: { source: T.Mesh; visibleParent: T.Object3D }[];
			batch: T.InstancedMesh;
		}
	>();
	for (const avatar of contestants)
		avatar.root.traverse((object) => {
			if (!(object instanceof T.Mesh)) return;
			if (object !== avatar.arms[0] && object !== avatar.arms[1]) {
				// Only the arms articulate locally; body bob and blink come from parent groups.
				object.updateMatrix();
				object.matrixAutoUpdate = false;
			}
			const key = object.geometry as T.BufferGeometry;
			let bucket = groups.get(key);
			if (!bucket) {
				const source = object.material as T.MeshStandardMaterial;
				const surface = key === footShadow ? shade : source.clone();
				if (surface instanceof T.MeshStandardMaterial)
					surface.color.set(0xffffff);
				const batch = new T.InstancedMesh(key, surface, avatarCount * 14);
				batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
				batch.frustumCulled = false;
				batch.count = 0;
				scene.add(batch);
				bucket = { parts: [], batch };
				groups.set(key, bucket);
			}
			bucket.parts.push({ source: object, visibleParent: avatar.root });
		});
	function pose(refreshColours: boolean) {
		for (const avatar of contestants)
			if (avatar.root.visible) avatar.root.updateMatrixWorld(true);
		for (const { parts, batch } of groups.values()) {
			if (batch.geometry === footShadow && !refreshColours) continue;
			let used = 0;
			for (const { source, visibleParent } of parts) {
				if (!visibleParent.visible || !source.visible) continue;
				batch.setMatrixAt(used, source.matrixWorld);
				if (refreshColours)
					batch.setColorAt(
						used,
						(source.material as T.MeshStandardMaterial).color,
					);
				used++;
			}
			batch.count = used;
			if (used === 0) continue;
			batch.instanceMatrix.clearUpdateRanges();
			batch.instanceMatrix.addUpdateRange(0, used * 16);
			batch.instanceMatrix.needsUpdate = true;
			if (refreshColours && batch.instanceColor) {
				batch.instanceColor.clearUpdateRanges();
				batch.instanceColor.addUpdateRange(0, used * 3);
				batch.instanceColor.needsUpdate = true;
			}
		}
	}
	const star = new T.Group();
	const shell = new T.ExtrudeGeometry(starShape(0.69, 0.6), {
		depth: 0.17,
		bevelEnabled: true,
		bevelSegments: 5,
		bevelSize: 0.112,
		bevelThickness: 0.09,
	});
	const gold = new T.MeshPhysicalMaterial({
		color: 0xffc440,
		roughness: 0.32,
		metalness: 0.1,
		clearcoat: 0.72,
		emissive: 0x9d440b,
		emissiveIntensity: 0.36,
	});
	part(star, shell, gold, 0, 0, -0.12);
	for (const x of [-0.19, 0.19]) {
		part(star, eye, ink, x, 0.08, 0.135).scale.set(0.061, 0.094, 0.028);
		part(star, eye, white, x - 0.017, 0.104, 0.156).scale.setScalar(0.016);
		part(star, eye, candy, x * 1.59, -0.06, 0.125).scale.set(0.07, 0.04, 0.025);
	}
	part(star, normalMouth, ink, 0, -0.071, 0.138).scale.setScalar(0.76);
	scene.add(star);
	const aura = part(
		scene,
		new T.TorusGeometry(0.92, 0.024, 8, 60),
		glow,
		0,
		2.25,
	);
	aura.rotation.x = Math.PI / 2.37;
	const light = new T.PointLight(0xffbe5a, 27, 4.5, 1.85);
	scene.add(light);

	const confettiMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
	const pieces = new T.InstancedMesh(
		new T.PlaneGeometry(0.13, 0.078),
		confettiMaterial,
		72,
	);
	pieces.visible = false;
	pieces.frustumCulled = false;
	const velocities = Array.from({ length: pieces.count }, (_, i) => {
		const angle = i * 2.4;
		pieces.setColorAt(
			i,
			new T.Color([0xffa3d8, 0xc8ffdb, 0xffe66d, 0xa3c1ff, 0xffffff][i % 5]),
		);
		const speed = 1.1 + (i % 11) * 0.29;
		return new T.Vector3(
			Math.cos(angle) * speed,
			1.7 + (i % 7) * 0.38,
			Math.sin(angle) * speed,
		);
	});
	scene.add(pieces);

	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const resting = new T.Vector3(0, 2.8, 0.33);
	const target = resting.clone(),
		from = new T.Vector3(),
		popAt = new T.Vector3();
	// A static two-tone footlight links the HUD to the actual contestant.
	// Its outline survives team colours, reduced motion, and the confetti flash.
	const footlight = new T.Group();
	for (const [inner, outer, color] of [
		[0.67, 0.84, 0x512966],
		[0.7, 0.8, 0xffe77d],
	] as const) {
		const ring = part(
			footlight,
			new T.RingGeometry(inner, outer, 48),
			new T.MeshBasicMaterial({ color, toneMapped: false }),
			0,
			inner * 0.13,
		);
		ring.rotation.x = -Math.PI / 2;
	}
	footlight.visible = false;
	scene.add(footlight);
	const positions = new Map<string, T.Vector3>();
	let displayed: BombPartyState | undefined;
	let changedAt = 0,
		previous = 0,
		raf = 0,
		dirty = true;

	function sync(state: BombPartyState | undefined) {
		const roster = state?.players ?? [];
		const shown = roster.slice(0, 12);
		for (const id of [
			state?.holderId,
			state?.lastEvent.playerId,
			state?.lastEvent.fromId,
		]) {
			if (shown.length === avatarCount || !id || shown.some((p) => p.id === id))
				continue;
			const person = roster.find((p) => p.id === id);
			if (person) shown.push(person);
		}
		positions.clear();
		const front =
			shown.length <= 7 ? shown.length : Math.ceil(shown.length / 2);
		contestants.forEach((avatar, i) => {
			const player = shown[i];
			avatar.root.visible = !!player;
			if (!player) return;
			const onRiser = i >= front;
			const j = onRiser ? i - front : i;
			const n = onRiser ? shown.length - front : front;
			const span = Math.min(2.15, Math.max(0.55, (n - 1) * 0.34));
			const angle = n < 2 ? 0 : (j / (n - 1) - 0.5) * span * 2;
			const radius = onRiser ? 4.04 : 3.19;
			avatar.root.position.set(
				Math.sin(angle) * radius,
				onRiser ? 0.64 : 0.31,
				(onRiser ? -Math.cos(angle * 0.64) : Math.cos(angle * 0.85)) * radius,
			);
			avatar.root.rotation.y = -angle * 0.16;
			avatar.root.scale.setScalar(n > 5 ? 0.82 : 1);
			avatar.body.material = player.alive ? suits[player.team] : off;
			for (const arm of avatar.arms) arm.material = avatar.body.material;
			for (const shoe of avatar.feet)
				shoe.material = player.alive ? white : off;
			positions.set(player.id, avatar.root.position);
		});
		const markedId =
			state?.phase === "pop"
				? state.lastEvent.playerId
				: state?.phase === "live"
					? state.holderId
					: null;
		const feetAt = markedId ? positions.get(markedId) : undefined;
		footlight.visible = !!feetAt;
		if (feetAt) footlight.position.copy(feetAt);
		const placeAt = (out: T.Vector3, id?: string | null) => {
			const position = id ? positions.get(id) : undefined;
			if (position) out.set(position.x, position.y + 2.22, position.z + 0.31);
			else out.copy(resting);
		};
		placeAt(from, state?.lastEvent.fromId);
		placeAt(target, state?.holderId);
		placeAt(popAt, state?.lastEvent.playerId);
		return shown;
	}

	let visible: Contestant[] = [];
	const resize = () => {
		const width = node.clientWidth,
			height = node.clientHeight;
		if (!width || !height) return;
		camera.aspect = width / height;
		if (midway.image?.width) {
			const imageAspect = midway.image.width / midway.image.height;
			const factor = camera.aspect / imageAspect;
			midway.repeat.set(Math.min(1, factor), Math.min(1, 1 / factor));
			midway.offset.set((1 - midway.repeat.x) / 2, (1 - midway.repeat.y) / 2);
		}
		camera.fov = T.MathUtils.clamp(39 / camera.aspect, 33, 56);
		camera.updateProjectionMatrix();
		renderer.setSize(width, height, false);
		sceneryDirty = true;
		dirty = true;
	};
	renderer.domElement.addEventListener("webglcontextrestored", resize);
	const observer = new ResizeObserver(resize);
	observer.observe(node);
	resize();

	function frame(now: number) {
		raf = requestAnimationFrame(frame);
		const state = getState();
		const rosterChanged = state !== displayed;
		if (rosterChanged) {
			if (state?.lastEvent.seq !== displayed?.lastEvent.seq) changedAt = now;
			displayed = state;
			visible = sync(state);
			dirty = true;
		}
		const quiet = reduced.matches;
		if (!dirty && (quiet || document.hidden)) return;
		if (!quiet && previous && !document.hidden) {
			const next = quality(now - previous);
			if (next !== scale) {
				scale = next;
				renderer.setPixelRatio(scale);
			}
		}
		dirty = false;
		previous = now;
		const t = quiet ? 0 : now / 1000;
		const age = changedAt ? (now - changedAt) / 1000 : 5;
		const popping = state?.phase === "pop";
		const passing = state?.lastEvent.kind === "pass" && age < 0.34 && !quiet;
		const ease = Math.min(1, age / 0.34);
		star.visible = !popping;
		if (passing) {
			star.position.lerpVectors(from, target, ease);
			star.position.y += Math.sin(Math.PI * ease) * 1.33;
		} else {
			star.position.copy(target);
			star.position.y += Math.sin(t * 2.1) * 0.105;
		}
		star.rotation.set(
			0.035 + Math.cos(t * 2) * 0.08,
			Math.sin(t * 1.55) * 0.19,
			passing ? Math.sin(ease * Math.PI) * 0.65 : Math.sin(t * 1.9) * 0.084,
		);
		aura.position.copy(star.position);
		aura.position.y -= 0.51;
		aura.visible = star.visible && !passing && !quiet;
		light.position.copy(star.position);
		light.position.z += 1.1;
		light.position.y -= 0.24;
		light.intensity = popping ? 0 : 6;
		visible.forEach((player, i) => {
			const avatar = contestants[i];
			const hasStar = player.id === state?.holderId;
			const facePop = player.id === state?.lastEvent.playerId && popping;
			const ruined = !player.alive;
			avatar.actor.scale.set(1, ruined ? 0.73 : 1, 1);
			avatar.actor.position.y = player.alive
				? Math.sin(t * 2.7 + i) * 0.035
				: 0;
			avatar.actor.rotation.z = ruined ? (i % 2 ? 0.14 : -0.14) : 0;
			avatar.arms[0].rotation.z = hasStar ? -2.26 : -0.4;
			avatar.arms[1].rotation.z = hasStar ? 2.26 : 0.4;
			avatar.grin.visible = !hasStar && !facePop && !ruined;
			avatar.surprised.visible = !avatar.grin.visible;
			avatar.face.scale.y =
				quiet || hasStar || (t + i * 0.41) % 4.4 > 0.09 ? 1 : 0.18;
		});

		pieces.visible = popping && (age < 1.42 || quiet);
		if (pieces.visible) {
			velocities.forEach((velocity, i) => {
				const lifetime = quiet ? 0.24 : age;
				matrix.position.copy(popAt).addScaledVector(velocity, lifetime);
				matrix.position.y -= 2.66 * lifetime * lifetime;
				matrix.rotation.set(
					i + lifetime * 9,
					i * 0.65 + lifetime * 4,
					i * 0.34,
				);
				matrix.scale.setScalar(
					stdSize(lifetime, i) * (matrix.position.y < 0.25 ? 0.001 : 1),
				);
				matrix.updateMatrix();
				pieces.setMatrixAt(i, matrix.matrix);
			});
			pieces.instanceMatrix.needsUpdate = true;
		}
		pose(rosterChanged || !state);
		if (sceneryDirty) bakeScenery();
		renderer.render(scene, camera);
	}
	function stdSize(age: number, i: number) {
		return (1 + (i % 5) * 0.23) * (1 - Math.max(0, age - 0.86) * 1.5);
	}
	const motion = () => {
		dirty = true;
	};
	reduced.addEventListener("change", motion);
	raf = requestAnimationFrame(frame);
	return () => {
		cancelAnimationFrame(raf);
		observer.disconnect();
		renderer.domElement.removeEventListener("webglcontextrestored", resize);
		reduced.removeEventListener("change", motion);
		const geometry = new Set<T.BufferGeometry>();
		const materials = new Set<T.Material>();
		const collect = (object: T.Object3D) => {
			if (!(object instanceof T.Mesh)) return;
			geometry.add(object.geometry);
			for (const m of Array.isArray(object.material)
				? object.material
				: [object.material])
				materials.add(m);
			if (object instanceof T.InstancedMesh) object.dispose();
		};
		scene.traverse(collect);
		decor.traverse(collect);
		backdrop?.dispose();
		cachedZ.dispose();
		depthOnly.dispose();
		for (const avatar of contestants)
			avatar.root.traverse((object) => {
				if (object instanceof T.Mesh)
					materials.add(object.material as T.Material);
			});
		for (const m of [...Object.values(suits), off]) materials.add(m);
		midway.dispose();
		for (const g of geometry) g.dispose();
		for (const m of materials) m.dispose();
		shadowTexture.dispose();
		renderer.dispose();
		renderer.domElement.remove();
	};
}

export default function BombPartyStage({ room, language }: StageProps) {
	const node = useRef<HTMLDivElement>(null);
	const [failed, setFailed] = useState(false);
	const state = room.game?.state as BombPartyState | undefined;
	const game = state && Array.isArray(state.players) ? state : undefined;
	const view = useRef(game);
	useEffect(() => {
		view.current = game;
	}, [game]);
	useEffect(() => {
		if (node.current)
			return gumdropStage(
				node.current,
				() => view.current,
				() => setFailed(true),
			);
	}, []);
	const text = words[language];
	const holder = game?.players.find(({ id }) => id === game.holderId);
	// Only use the last public event: this callout never tracks or estimates the hidden fuse.
	const event = game?.lastEvent;
	const participantName = (id?: string | null) => {
		if (!id) return undefined;
		const member = game?.players.find((p) => p.id === id);
		return (
			room.players?.find((p) => p.id === id)?.name ??
			(member && text.teams[member.team])
		);
	};
	const sender =
		event?.kind === "pass" ? participantName(event.fromId) : undefined;
	const isPop = game?.phase === "pop";
	const isPass = game?.phase === "live" && !!sender;
	const mark = isPop ? "✹" : isPass ? "→" : "★";
	const alive = game?.players.filter(({ alive }) => alive) ?? [];
	const counts =
		game && game.players.length > 14
			? (Object.keys(colors) as Contestant["team"][]).map((team) => ({
					team,
					count: alive.filter((p) => p.team === team).length,
				}))
			: [];
	const headline = !game
		? text.waiting
		: game.phase === "pop"
			? text.popped
			: game.phase === "finished"
				? text.finish
				: isPass
					? `${text.from} ${sender}`
					: text.holding;
	const detail =
		game?.phase === "finished" && game.winningTeams.length > 0
			? game.winningTeams.map((team) => text.teams[team]).join(" · ")
			: isPop
				? participantName(event?.playerId)
				: participantName(holder?.id);
	return (
		<section className="bp-broadcast" aria-labelledby="bp-title">
			<style>{`
        .bp-broadcast { position:relative; isolation:isolate; overflow:hidden; min-width:0; min-height:385px;
          width:100%; aspect-ratio:16/9; border-radius:24px; color:#fff5fb; background:#65438d; container-type:inline-size; }
        .bp-world { position:absolute; inset:0; }
        .bp-world canvas { display:block; width:100%; height:100%; }
        .bp-framing { position:absolute; inset:0; pointer-events:none;
          background:linear-gradient(180deg,#130e32a8 0%,transparent 29%,transparent 73%,#130d25ef 100%); }
        .bp-top,.bp-bottom { position:absolute; inset-inline:clamp(14px,3.1cqw,48px); display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
        .bp-top { top:clamp(16px,3cqw,38px); }
        .bp-top h2 { color:#fff6fe; margin:0; font-family:inherit; font-size:clamp(24px,6.1cqw,76px); font-weight:950; line-height:.90; letter-spacing:-.04em; text-shadow:0 4px 0 #9f4d87,0 12px 23px #54266393; }
        .bp-round { margin:0; padding:.53em .88em; border-radius:44px; font-weight:800;
          font-size:clamp(11px,1.4cqw,18px); background:#512760; color:#fff0fa; white-space:nowrap; font-variant-numeric:tabular-nums; }
        .bp-bottom { bottom:clamp(13px,2.2cqw,32px); align-items:end; }
        .bp-state { min-width:0; display:flex; align-items:center; gap:clamp(7px,1.15cqw,14px); }
        .bp-copy { min-width:0; }
        .bp-ticket { flex:none; display:grid; place-items:center; width:clamp(32px,4.6cqw,58px); aspect-ratio:1;
          border:2px solid #fff0ba; border-radius:36%; color:#462343; background:linear-gradient(145deg,#fff8d0,#ffc96a);
          box-shadow:0 3px 0 #b8716e; font:900 clamp(22px,3.2cqw,44px)/1 system-ui; }
        .bp-state[data-event="pop"] .bp-ticket { color:#4a2047; background:#ffd9e5; border-color:#fff2f5; }
        .bp-state p { margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .bp-state p:first-child { color:#ffe4ec; font-weight:770; font-size:clamp(12px,1.55cqw,21px); line-height:1.13; }
        .bp-state p:last-child { margin-top:.05em; font-weight:900; font-size:clamp(21px,3.1cqw,43px); line-height:1.08; letter-spacing:-.025em; text-shadow:0 2px 2px #23122b; }
        .bp-stats { display:flex; gap:clamp(12px,2.2cqw,28px); margin:0; font-variant-numeric:tabular-nums; text-align:right; }
        .bp-stats dt { color:#ffd1ef; font-size:clamp(10px,1.3cqw,16px); }
        .bp-stats dd { color:#fff5fb; margin:0; font-weight:870; font-size:clamp(20px,3.1cqw,43px); line-height:.95; }
        .bp-team-count { display:flex; justify-content:flex-end; gap:8px; margin:6px 0 0; padding:0; list-style:none; font-size:clamp(10px,1.35cqw,16px); font-weight:850; }
        .bp-fallback { position:absolute; inset:39% 1rem auto; text-align:center; font-weight:750; }
        @container (max-width:480px) { .bp-top h2 { max-width:5em; } .bp-stats { gap:9px; } }
      `}</style>
			<div ref={node} className="bp-world" />
			<div className="bp-framing" />
			<header className="bp-top">
				<h2 id="bp-title">Bomb Party</h2>
				{!!game?.maxRounds && (
					<div>
						<p className="bp-round">
							{text.round} {game.round} / {game.maxRounds}
						</p>
						{counts.length > 0 && (
							<ul className="bp-team-count">
								{counts.map(({ team, count }) => (
									<li
										aria-label={`${text.teams[team]}: ${count}`}
										key={team}
										style={{ color: tints[team] }}
									>
										{count}
									</li>
								))}
							</ul>
						)}
					</div>
				)}
			</header>
			{failed && <p className="bp-fallback">{text.unavailable}</p>}
			<footer className="bp-bottom">
				<div
					className="bp-state"
					role="status"
					aria-atomic="true"
					data-event={isPop ? "pop" : isPass ? "pass" : game?.phase}
				>
					{game && (
						<span className="bp-ticket" aria-hidden="true">
							{mark}
						</span>
					)}
					<div className="bp-copy">
						<p>{headline}</p>
						{detail && (
							<p style={holder ? { color: tints[holder.team] } : undefined}>
								{detail}
							</p>
						)}
					</div>
				</div>
				{game && (
					<dl className="bp-stats">
						<div>
							<dt>{text.players}</dt>
							<dd>{alive.length}</dd>
						</div>
						<div>
							<dt>{text.passes}</dt>
							<dd>{game.passCount}</dd>
						</div>
					</dl>
				)}
			</footer>
		</section>
	);
}
