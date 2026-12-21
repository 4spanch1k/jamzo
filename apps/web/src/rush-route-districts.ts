import * as T from "three";
import {
	routeLength,
	routeSectors,
} from "../../../games/almaty-rush/src/route";
import { sampleCircuit } from "./rush-circuit";

type Place = (
	object: T.Object3D,
	metres: number,
	offset: number,
	height?: number,
) => void;

// Surveyed rings make the cut, tunnel and viaduct follow the actual road grade;
// individual boxes spanning a whole bend would leave triangular gaps at its edges.
function sweep(
	start: number,
	end: number,
	profile: readonly [number, number][],
	shades: number[],
) {
	const pos: number[] = [],
		rgb: number[] = [],
		index: number[] = [];
	const p = new T.Vector3(),
		color = new T.Color();
	const rows = Math.ceil((end - start) / 3);
	for (let r = 0; r <= rows; r++) {
		const m = start + ((end - start) * r) / rows;
		for (let j = 0; j < profile.length - 1; j++) {
			color.setHex(shades[j % shades.length]);
			for (const [x, y] of [profile[j], profile[j + 1]]) {
				sampleCircuit(m, x, p);
				pos.push(p.x, p.y + y, p.z);
				rgb.push(color.r, color.g, color.b);
			}
			if (r === rows) continue;
			const a = pos.length / 3 - 2,
				b = a + (profile.length - 1) * 2;
			index.push(a, b, a + 1, a + 1, b, b + 1);
		}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
	geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	return geometry;
}

// The old two-metre flat deck boxes pierced the asphalt when a crest or a
// ramp was steeper than their seven centimetres of clearance. Model only the
// shoulders, fascia and soffit; nothing can cover the drivable surface.
export function addRoadStructure(scene: T.Scene) {
	const profile: [number, number][] = [
		[-7.14, -0.08],
		[-7.57, -0.08],
		[-7.51, -1.18],
		[7.51, -1.18],
		[7.57, -0.08],
		[7.14, -0.08],
	];
	const concrete = new T.MeshLambertMaterial({
		vertexColors: true,
		side: T.DoubleSide,
	});
	for (let m = 0; m < routeLength; m += 75) {
		const geometry = sweep(
			m,
			Math.min(m + 75, routeLength),
			profile,
			[0x675d69, 0x655b66, 0x4c485a, 0x655b66, 0x675d69],
		);
		const mesh = new T.Mesh(geometry, concrete);
		mesh.name = "Almaty deck underside";
		scene.add(mesh);
	}
}

export function addRouteDistricts(scene: T.Scene, place: Place) {
	const groups: { detailed: T.Group; sector: T.Group; bounds: T.Sphere }[] = [];
	const p = new T.Object3D(),
		local = new T.Object3D();
	const box = new T.BoxGeometry();
	const stone = new T.MeshLambertMaterial({
		vertexColors: true,
		side: T.DoubleSide,
	});
	const built = new T.MeshLambertMaterial({ color: 0xffffff });
	const luminous = new T.MeshBasicMaterial({ color: 0xffffff });
	const sides = [-1, 1];
	const uiNames = [
		"АРБАТ",
		"ДОСТЫҚ",
		"ЭСТАКАДА",
		"МЕДЕУ",
		"КӨК-ТӨБЕ",
		"ТОННЕЛЬ",
		"АЛЬ-ФАРАБИ",
		"ФИНИШ",
	];
	const signCanvas = document.createElement("canvas");
	signCanvas.width = 512;
	signCanvas.height = 8 * 64;
	const ctx = signCanvas.getContext("2d");
	if (ctx)
		for (const [i, name] of uiNames.entries()) {
			const y = 64 * i;
			ctx.fillStyle = "#154549";
			ctx.fillRect(0, y, 512, 64);
			ctx.fillStyle = "#79c5b3";
			ctx.fillRect(0, y, 7, 64);
			ctx.fillStyle = "#e0b980";
			ctx.font = "bold 24px sans-serif";
			ctx.fillText(String(i + 1).padStart(2, "0"), 22, y + 39);
			ctx.fillStyle = "#f1ede1";
			ctx.font = "bold 35px sans-serif";
			ctx.fillText(name, 77, y + 44, 399);
		}
	const signMap = new T.CanvasTexture(signCanvas);
	signMap.colorSpace = T.SRGBColorSpace;
	const signs = new T.MeshBasicMaterial({ map: signMap });
	const cameraBox = new T.Box3();
	for (const [i, s] of routeSectors.entries()) {
		const group = new T.Group(),
			detail = new T.Group();
		group.name = "Almaty / " + s.id;
		group.add(detail);
		type Stamp = { transform: T.Matrix4; color: number };
		const solid: Stamp[] = [],
			accents: Stamp[] = [];
		function block(
			m: number,
			x: number,
			y: number,
			w: number,
			h: number,
			d: number,
			color: number,
			accent = false,
		) {
			place(p, m, x, y);
			p.scale.set(w, h, d);
			p.updateMatrix();
			(accent ? accents : solid).push({ transform: p.matrix.clone(), color });
		}
		function brace(
			a: T.Vector3,
			b: T.Vector3,
			w: number,
			d: number,
			color: number,
		) {
			const delta = b.clone().sub(a);
			local.position.copy(a).lerp(b, 0.5);
			local.quaternion.setFromUnitVectors(
				new T.Vector3(0, 1, 0),
				delta.clone().normalize(),
			);
			local.scale.set(w, delta.length(), d);
			local.updateMatrix();
			solid.push({ transform: local.matrix.clone(), color });
		}
		function at(m: number, x: number, h: number) {
			const v = sampleCircuit(m, x, new T.Vector3());
			v.y += h;
			return v;
		}
		function surface(
			start: number,
			end: number,
			profile: [number, number][],
			colors: number[],
		) {
			group.add(new T.Mesh(sweep(start, end, profile, colors), stone));
		}
		// Signs are physical roadside furniture: outside the chassis and camera corridor.
		const gate = s.start + (i === 0 ? 12 : 5);
		block(gate, 9.0, 1.7, 0.18, 3.4, 0.18, 0x535361);
		const sign = new T.Mesh(new T.PlaneGeometry(4.4, 0.8), signs);
		const uv = sign.geometry.getAttribute("uv");
		for (let j = 0; j < uv.count; j++) uv.setY(j, (7 - i + uv.getY(j)) / 8);
		place(sign, gate, 10.6, 3.4);
		group.add(sign);
		if (s.id === "avenue") {
			// Twin rows of narrow warm/cool banners pick out the promenade.
			for (let m = 163; m < 267; m += 16)
				for (const side of sides) {
					block(m, side * 9.5, 3.6, 0.17, 7.2, 0.17, 0x585b66);
					block(
						m,
						side * 10.1,
						5.52,
						1.2,
						2.55,
						0.08,
						m % 3 ? 0x167e88 : 0xb58146,
					);
					block(m, side * 10.1, 4.53, 1.2, 0.18, 0.13, 0xeeb573, true);
				}
		}
		if (s.id === "viaduct") {
			for (const side of sides)
				surface(
					264,
					382,
					[
						[side * 7.55, -0.1],
						[side * 8.2, -0.54],
						[side * 7.56, -1.92],
					],
					[0xb4a8a7, 0x61576a],
				);
			for (let m = 270; m < 379; m += 26) {
				for (const side of sides) {
					const b = at(m, side * 2.9, -4.0),
						c = at(m, side * 6.4, -1.15);
					const foot = b.clone();
					foot.y = -12.15;
					brace(foot, b, 1.15, 2.25, 0x88828a);
					brace(b, c, 1.12, 2.28, 0xb1a6a4);
				}
			}
			// A pair of tapered cable fans dresses the outside of the bridge, not the racing surface.
			for (const side of sides) {
				const mast = at(326, side * 8.45, 11.1);
				brace(at(326, side * 8.45, -1.65), mast, 0.67, 0.81, 0x8999a7);
				for (const d of [-23, -15, -8, 8, 15, 23])
					brace(mast, at(326 + d, side * 8.35, 0.15), 0.095, 0.095, 0xc8c4bd);
			}
		}
		if (s.id === "serpentine" || s.id === "kok-tobe") {
			const start = s.id === "serpentine" ? 375 : 480,
				end = s.id === "serpentine" ? 480 : 563;
			for (const side of sides) {
				// One rock cut and one open valley side keep the lookout and the ridge legible.
				surface(
					start,
					end,
					[
						[side * 7.54, -0.24],
						[side * 10.2, -0.42],
						[side * 15.4, side < 0 ? 2.6 : -2.2],
						[side * 25, side < 0 ? 5.4 : -7.4],
						[side * 34, -16],
					],
					[0x9f9a75, 0x75804c, 0x696f4a, 0x5a6752],
				);
			}
			if (s.id === "kok-tobe") {
				// A cantilevered viewing deck points toward the north-facing mountain plate.
				for (let m = 484; m <= 508; m += 4) {
					block(m, 12.1, -0.17, 8.1, 0.46, 4.28, 0xb6a791);
					block(m, 16.0, 0.71, 0.13, 1.45, 0.13, 0x635a5e);
					block(m, 16, 1.38, 0.12, 0.13, 4.3, 0xdbc3a0);
				}
			}
		}
		if (s.id === "tunnel") {
			const shell: [number, number][] = [
				[-9.6, -0.8],
				[-9.6, 4.6],
				[-8.6, 8.9],
				[-5.5, 11.0],
				[0, 11.8],
				[5.5, 11],
				[8.6, 8.9],
				[9.6, 4.6],
				[9.6, -0.8],
			];
			surface(
				562,
				638,
				shell,
				[
					0x655d61, 0x514b56, 0x48424e, 0x3a3745, 0x3a3745, 0x48424e, 0x514b56,
					0x655d61,
				],
			);
			for (const m of [562, 638]) {
				for (let j = 0; j < shell.length - 1; j++)
					brace(
						at(m, ...shell[j]),
						at(m, ...shell[j + 1]),
						0.82,
						0.8,
						0xb2a39b,
					);
			}
			for (let m = 565; m <= 636; m += 6)
				for (const side of sides) {
					block(m, side * 9.45, 2.5, 0.16, 1.4, 0.22, 0xc0a28b);
					block(m, side * 8.66, 8.34, 0.24, 0.14, 3.9, 0xffd39c, true);
					block(m, side * 9.38, 0.86, 0.12, 0.18, 4.5, 0x85dada, true);
				}
			for (const side of sides)
				surface(
					562,
					638,
					[
						[side * 9.72, 4],
						[side * 10.3, 7.2],
						[side * 16.5, 3.8],
						[side * 27, -6],
					],
					[0x938a73, 0x75846a, 0x647650],
				);
		}
		if (s.id === "sprint") {
			// Outside sound screens alternate amber glass and steel on the fast western straight.
			for (let m = 817; m < 913; m += 4.6) {
				block(m, -8.3, 1.95, 0.17, 2.8, 4.4, 0x9c948e);
				block(m, -8.27, 3.12, 0.21, 0.65, 4.35, 0x65858b);
				block(m - 2.25, -8.27, 2.24, 0.28, 3.29, 0.17, 0x4c5966);
			}
		}
		if (s.id === "finish") {
			for (const m of [942, 957, 972])
				for (const side of sides) {
					block(m, side * 9.23, 4.32, 0.33, 8.64, 0.38, 0x657782);
					block(m, side * 9.23, 6.91, 0.49, 2.91, 0.51, 0x64bbbe, true);
				}
			// Leave headroom for the camera as it pulls back to include a trailing crew.
			const lintelHeight = 14.0;
			for (const side of sides) {
				const postHeight = lintelHeight - 0.2;
				block(
					1049,
					side * 8.75,
					postHeight / 2,
					0.68,
					postHeight,
					0.76,
					0x676272,
				);
				brace(
					at(1049, side * 8.7, lintelHeight - 2.3),
					at(1049, side * 6.3, lintelHeight - 0.12),
					0.28,
					0.35,
					0xab96a1,
				);
			}
			block(1049, 0, lintelHeight, 18.4, 0.58, 0.66, 0x504457);
			for (let k = -8; k <= 8; k++)
				block(
					1049,
					k,
					lintelHeight - 0.02,
					1,
					0.27,
					0.74,
					k % 2 ? 0x252331 : 0xebdfbe,
					true,
				);
		}
		for (const [stamps, material] of [
			[solid, built],
			[accents, luminous],
		] as const) {
			if (!stamps.length) continue;
			const mesh = new T.InstancedMesh(box, material, stamps.length);
			stamps.forEach((st, j) => {
				mesh.setMatrixAt(j, st.transform);
				mesh.setColorAt(j, new T.Color(st.color));
			});
			mesh.computeBoundingSphere();
			detail.add(mesh);
		}
		scene.add(group);
		cameraBox.setFromObject(group);
		groups.push({
			sector: group,
			detailed: detail,
			bounds: cameraBox.getBoundingSphere(new T.Sphere()),
		});
	}
	return (camera: T.Camera) => {
		for (const { sector, detailed, bounds } of groups) {
			const distance =
				camera.position.distanceTo(bounds.center) - bounds.radius;
			sector.visible = distance < 245;
			// Only small decorative props leave early; the silhouettes/portals stay.
			detailed.visible = distance < 190;
		}
	};
}
