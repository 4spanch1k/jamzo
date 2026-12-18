import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// One physical floor, one indexed mesh, one atlas sample. The glass, terrace slab,
// parapet and recessed mechanical roof are genuine geometry seen from every angle.
function part(
	x: number,
	y: number,
	z: number,
	w: number,
	h: number,
	d: number,
	tex: [number, number, number, number],
	facade = false,
) {
	const g = new T.BoxGeometry(w, h, d);
	g.translate(x, y, z);
	const uv = g.attributes.uv,
		normal = g.attributes.normal;
	for (let i = 0; i < uv.count; i++) {
		const rect =
			facade && Math.abs(normal.getY(i)) > 0.5 ? [0.01, 0.015, 0.1, 0.08] : tex;
		uv.setXY(i, rect[0] + uv.getX(i) * rect[2], rect[1] + uv.getY(i) * rect[3]);
	}
	g.clearGroups();
	return g;
}
export function officeModule() {
	const pieces = [
		part(0, 0.51, 0, 1, 0.88, 1, [0.002, 0.503, 0.996, 0.494], true),
		part(0, 0.075, 0, 1.019, 0.075, 1.019, [0.02, 0.31, 0.5, 0.06]),
		part(0, 0.946, 0, 1.024, 0.085, 1.024, [0.04, 0.398, 0.91, 0.067]),
		part(0, 0.996, -0.03, 0.956, 0.027, 0.941, [0.006, 0.016, 0.986, 0.265]),
	];
	const geometry = mergeGeometries(pieces, false);
	for (const p of pieces) p.dispose();
	return geometry;
}

// Shared local albedo strip; each team uses a different set of bays. The geometric
// atlas is usable immediately and is also the offline fallback if decode fails.
let facadeStrip: Promise<HTMLImageElement> | undefined;
function loadGlass() {
	if (!facadeStrip)
		facadeStrip = new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () => reject(new Error("Tower curtain wall unavailable"));
			img.src = "/tower-rush/atelier-curtain-wall.webp";
		});
	return facadeStrip;
}
export function officeAtlas(tone: string, seed: number) {
	let n = seed >>> 0;
	const random = () => {
		n = (1664525 * n + 1013904223) >>> 0;
		return n / 4294967296;
	};
	const frame = document.createElement("canvas");
	frame.width = 512;
	frame.height = 256;
	const g = frame.getContext("2d");
	if (!g) return;
	// Upper half: a continuous window wall. Lithography-like distant mountain and
	// sky reflections, curtains, selective interior lights and raised mullions.
	const sky = g.createLinearGradient(0, 0, 0, 128);
	sky.addColorStop(0, "#677a96");
	sky.addColorStop(0.48, "#b3acaf");
	sky.addColorStop(0.65, "#938b97");
	sky.addColorStop(1, "#36455d");
	g.fillStyle = sky;
	g.fillRect(0, 0, 512, 128);
	for (let i = 0; i < 16; i++) {
		const x = i * 32,
			k = random();
		if (k > 0.4) {
			const glow = g.createLinearGradient(x, 12, x + 15, 117);
			glow.addColorStop(0, k > 0.75 ? "#ece1cb" : "#b3a9a0");
			glow.addColorStop(0.36, k > 0.75 ? "#c39c72" : "#8193a2");
			glow.addColorStop(1, "#536475");
			g.fillStyle = glow;
			g.fillRect(x + 2, 8, 30, 107);
			g.fillStyle = "#253241";
			g.fillRect(x + 6 + random() * 14, 73, 3, 32);
			g.fillRect(x + 1, 96, 30, 4);
			if (k > 0.77) {
				g.fillStyle = "#fff0c3";
				g.fillRect(x + 5, 21, 20, 3);
			}
			if (k < 0.57) {
				for (let y = 11; y < 65; y += 5) {
					g.fillStyle = "#525a6380";
					g.fillRect(x + 2, y, 28, 2);
				}
			}
		} else {
			g.fillStyle = `rgba(21,41,61,${0.08 + random() * 0.35})`;
			g.fillRect(x, 0, 32, 128);
		}
		g.fillStyle = "#273846";
		g.fillRect(x, 0, 2.8, 128);
		g.fillStyle = "#b7bdc1";
		g.fillRect(x + 3, 0, 1, 128);
	}
	g.fillStyle = "#394b56";
	g.fillRect(0, 113, 512, 6);
	g.fillStyle = "#9dabb4";
	g.fillRect(0, 117, 512, 2);
	g.fillStyle = "#343b48";
	g.fillRect(0, 128, 512, 128);
	g.fillStyle = "#b7b5ae";
	g.fillRect(0, 134, 512, 15);
	g.fillStyle = tone;
	g.fillRect(0, 141, 512, 5);
	g.fillStyle = "#4f525b";
	g.fillRect(0, 155, 512, 20);
	// Lower third seen on top faces; believable tar roof, seams, ducts and grates.
	g.fillStyle = "#5a6064";
	g.fillRect(0, 181, 512, 75);
	for (let j = 0; j < 1700; j++) {
		const k = random();
		g.fillStyle = k < 0.5 ? "#c6bdaf36" : "#282f3a35";
		g.fillRect(random() * 512, 183 + random() * 68, random() * 3 + 1, 1);
	}
	g.strokeStyle = "#3e474d";
	g.lineWidth = 1;
	for (let x = 0; x < 512; x += 49) {
		g.beginPath();
		g.moveTo(x, 182);
		g.lineTo(x, 252);
		g.stroke();
	}
	for (let j = 0; j < 4; j++) {
		const x = 57 + j * 73,
			z = 208 + (j % 2) * 9;
		g.fillStyle = "#293a41";
		g.fillRect(x + 4, z + 2, 34, 10);
		g.fillStyle = "#9da4a2";
		g.fillRect(x, z, 34, 10);
		g.fillStyle = "#586266";
		for (let k = 0; k < 7; k++) g.fillRect(x + 2 + k * 4, z + 2, 2, 6);
	}
	const tex = new T.CanvasTexture(frame);
	tex.colorSpace = T.SRGBColorSpace;
	tex.anisotropy = 2;
	let disposed = false;
	tex.addEventListener("dispose", () => {
		disposed = true;
	});
	void loadGlass()
		.then((photo) => {
			if (disposed) return;
			const bay = photo.width / 14;
			const startBay = (Math.floor((seed - 590) / 73) * 2) % 7;
			g.drawImage(
				photo,
				startBay * bay,
				0,
				7 * bay,
				photo.height,
				0,
				0,
				512,
				128,
			);
			tex.needsUpdate = true;
		})
		.catch(() => {
			/* The procedurally shaded glass remains available. */
		});
	return tex;
}
export function groupStaticBoxes(root: T.Object3D, geometry: T.BufferGeometry) {
	const buckets = new Map<T.Material, T.Mesh[]>();
	for (const obj of [...root.children]) {
		if (
			!(obj instanceof T.Mesh) ||
			obj instanceof T.InstancedMesh ||
			obj.geometry !== geometry ||
			Array.isArray(obj.material)
		)
			continue;
		let group = buckets.get(obj.material);
		if (!group) {
			group = [];
			buckets.set(obj.material, group);
		}
		group.push(obj);
	}
	for (const [mat, items] of buckets) {
		if (items.length < 2) continue;
		const batch = new T.InstancedMesh(geometry, mat, items.length);
		items.forEach((obj, i) => {
			obj.updateMatrix();
			batch.setMatrixAt(i, obj.matrix);
			root.remove(obj);
		});
		batch.computeBoundingSphere();
		root.add(batch);
	}
}
export function lampMap() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 64;
	const g = canvas.getContext("2d");
	if (!g) return;
	const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
	v.addColorStop(0, "rgba(255,210,153,.95)");
	v.addColorStop(0.12, "rgba(255,180,99,.75)");
	v.addColorStop(0.48, "rgba(255,157,78,.22)");
	v.addColorStop(1, "rgba(255,140,78,0)");
	g.fillStyle = v;
	g.fillRect(0, 0, 64, 64);
	const t = new T.CanvasTexture(canvas);
	t.colorSpace = T.SRGBColorSpace;
	return t;
}

// Small utility textures replace an expensive live shadow pass and high-frequency
// geometric grit. Applied to the built environment, not to the dom/HUD.
export function roadSurface() {
	const c = document.createElement("canvas");
	c.width = c.height = 256;
	const g = c.getContext("2d");
	if (!g) return;
	let r = 33363;
	const noise = () => {
		r = (r * 1664525 + 1013904223) >>> 0;
		return r / 4294967296;
	};
	const d = g.createImageData(256, 256);
	for (let i = 0; i < d.data.length; i += 4) {
		const v = 88 + noise() * 28 + (noise() > 0.985 ? 18 : 0);
		d.data[i] = v * 0.98;
		d.data[i + 1] = v;
		d.data[i + 2] = v * 1.05;
		d.data[i + 3] = 255;
	}
	g.putImageData(d, 0, 0);
	for (let i = 0; i < 9; i++) {
		let x = noise() * 256,
			y = noise() * 256;
		g.beginPath();
		g.moveTo(x, y);
		for (let a = 0; a < 4; a++) {
			x += noise() * 11 - 2;
			y += noise() * 6 - 3;
			g.lineTo(x, y);
		}
		g.strokeStyle = "#585764";
		g.lineWidth = 0.65;
		g.stroke();
	}
	const t = new T.CanvasTexture(c);
	t.colorSpace = T.SRGBColorSpace;
	t.wrapS = t.wrapT = T.RepeatWrapping;
	t.repeat.set(9, 1);
	t.anisotropy = 2;
	return t;
}
export function floorContactMap() {
	const c = document.createElement("canvas");
	c.width = c.height = 128;
	const g = c.getContext("2d");
	if (!g) return;
	const d = g.createImageData(128, 128);
	for (let j = 0; j < 128; j++)
		for (let i = 0; i < 128; i++) {
			const dist = Math.hypot(
				Math.max(0, Math.abs(i - 64) - 38),
				Math.max(0, Math.abs(j - 64) - 37),
			);
			const a = Math.exp((-dist * dist) / 92);
			const q = (j * 128 + i) * 4;
			d.data[q] = 4;
			d.data[q + 1] = 8;
			d.data[q + 2] = 16;
			d.data[q + 3] = Math.round(135 * a);
		}
	g.putImageData(d, 0, 0);
	const t = new T.CanvasTexture(c);
	t.colorSpace = T.SRGBColorSpace;
	return t;
}
