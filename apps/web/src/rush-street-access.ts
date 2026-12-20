import * as T from "three";
import { heroCitySites } from "./rush-hero-city";

type Place = (o: T.Object3D, m: number, x: number, y?: number) => void;
const up = new T.Vector3(0, 1, 0);
const footing = -12.1; // Below the actual lower-city plane, independent of track height.
const lower = (p: T.Vector3, y: number) => new T.Vector3(p.x, y, p.z);

/** One indexed, opaque street surface for the four public walks and the mall entry. */
export function addAccessWalks(
	scene: T.Scene,
	place: Place,
	granite?: T.Texture,
) {
	const cursor = new T.Object3D();
	const pt = (m: number, x: number, y: number) => {
		place(cursor, m, x, y);
		return cursor.position.clone();
	};
	const xyz: number[] = [],
		color: number[] = [],
		uv: number[] = [],
		indices: number[] = [];
	const quad = (
		a: T.Vector3,
		b: T.Vector3,
		c: T.Vector3,
		d: T.Vector3,
		tint: number,
		outward: T.Vector3,
	) => {
		const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
		const offset = xyz.length / 3;
		const rgb = new T.Color(tint);
		for (const q of [a, b, c, d]) {
			xyz.push(q.x, q.y, q.z);
			color.push(rgb.r, rgb.g, rgb.b);
			// World metre mapping keeps the six 30 cm courses continuous at every joint.
			if (Math.abs(normal.y) > 0.7) uv.push(q.x / 2.4, q.z / 1.8);
			else
				uv.push(
					(Math.abs(normal.x) > Math.abs(normal.z) ? q.z : q.x) / 2.4,
					q.y / 1.8,
				);
		}
		indices.push(
			...(normal.dot(outward) >= 0
				? [0, 1, 2, 0, 2, 3]
				: [0, 2, 1, 0, 3, 2]
			).map((i) => i + offset),
		);
	};
	for (const [side, start, end] of [
		[-1, 0, 63],
		[-1, 85, 126],
		[1, 7, 76],
		[1, 139, 154],
	]) {
		const at = (m: number, x: number, h: number) => pt(m, side * x, h);
		for (let m = start; m < end; m += 2) {
			const n = Math.min(m + 2, end);
			const a = at(m, 7.56, -0.54),
				b = at(m, 12.63, -0.57),
				c = at(n, 12.63, -0.57),
				d = at(n, 7.56, -0.54);
			const out = b.clone().sub(a).setY(0);
			quad(a, at(m, 8.04, -0.54), at(n, 8.04, -0.54), d, 0xb4ada0, up);
			quad(
				at(m, 8.04, -0.54),
				at(m, 12.47, -0.57),
				at(n, 12.47, -0.57),
				at(n, 8.04, -0.54),
				0xfcf6ef,
				up,
			);
			quad(at(m, 12.47, -0.57), b, c, at(n, 12.47, -0.57), 0xe2ded6, up);
			const bLip = lower(b, b.y - 0.28),
				cLip = lower(c, c.y - 0.28);
			quad(b, c, cLip, bLip, 0xd0c2b0, out);
			quad(bLip, cLip, lower(c, footing), lower(b, footing), 0xa39890, out);
			// Hide neither the reverse side nor the completely open cuts on the approaches.
			quad(
				a,
				d,
				lower(d, footing),
				lower(a, footing),
				0x998e88,
				out.clone().negate(),
			);
			if (m === start)
				quad(
					a,
					b,
					lower(b, footing),
					lower(a, footing),
					0xbbaea0,
					a.clone().sub(d),
				);
			if (n === end)
				quad(
					d,
					c,
					lower(c, footing),
					lower(d, footing),
					0xbbaea0,
					d.clone().sub(a),
				);
		}
	}

	// Finite, grounded staircase from the high public promenade to ARQA's
	// end entrance. Its lower landing is in the *actual model transform*.
	const mall = heroCitySites.find(([name]) => name === "ArqaAtrium");
	if (!mall) throw new Error("Missing ARQA portal anchor");
	const [, m, x, base, yaw, scale] = mall;
	place(cursor, m, x, base);
	cursor.rotateY(yaw);
	cursor.scale.setScalar(scale);
	cursor.updateMatrix();
	const portal = (x: number, z: number) =>
		new T.Vector3(x, 0.991, z).applyMatrix4(cursor.matrix);
	const entrance = [portal(9.9, 4.12), portal(12.34, 4.12)];
	const landing = [portal(9.9, 6.29), portal(12.34, 6.29)];
	const u = pt(20.9, 12.58, -0.565),
		v = pt(19.1, 12.58, -0.565);
	const top =
		u.distanceTo(landing[0]) < v.distanceTo(landing[0]) ? [u, v] : [v, u];
	quad(entrance[0], entrance[1], landing[1], landing[0], 0xfff4dd, up);
	const through = top[1].clone().sub(top[0]).setY(0);
	const count = Math.max(
		1,
		Math.ceil((Math.max(top[0].y, top[1].y) - landing[0].y) / 0.175),
	);
	for (let i = 0; i < count; i++) {
		const near = top.map((q, k) => q.clone().lerp(landing[k], i / count));
		const far = top.map((q, k) => q.clone().lerp(landing[k], (i + 1) / count));
		const lip = far.map((q, k) => lower(q, near[k].y));
		quad(near[0], near[1], lip[1], lip[0], 0xffefdb, up);
		quad(
			lip[0],
			lip[1],
			far[1],
			far[0],
			0xcab7a4,
			far[0].clone().sub(near[0]).setY(0),
		);
		for (const k of [0, 1]) {
			quad(
				near[k],
				lip[k],
				lower(lip[k], footing),
				lower(near[k], footing),
				0xb3a699,
				through.clone().multiplyScalar(k ? 1 : -1),
			);
		}
	}
	for (const k of [0, 1])
		quad(
			landing[k],
			entrance[k],
			lower(entrance[k], footing),
			lower(landing[k], footing),
			0xb6a798,
			through.clone().multiplyScalar(k ? 1 : -1),
		);
	// A continuous lower arcade meets the front plinth all along the shops;
	// previously the stair alone reached a narrow shelf above the bare city.
	const shopWidth = 13.02;
	const arcade = [
		portal(-shopWidth, 5.62),
		portal(shopWidth, 5.62),
		portal(shopWidth, 7.32),
		portal(-shopWidth, 7.32),
	];
	// Below landing height so that the shared strip does not z-fight at the entry.
	for (const q of arcade) q.y -= 0.027;
	quad(arcade[0], arcade[1], arcade[2], arcade[3], 0xdcd3c5, up);
	const center = arcade
		.reduce((a, q) => a.add(q), new T.Vector3())
		.multiplyScalar(0.25);
	for (const i of [1, 2, 3]) {
		const a = arcade[i],
			b = arcade[(i + 1) % 4];
		quad(
			a,
			b,
			lower(b, footing),
			lower(a, footing),
			0xaa9b8b,
			a.clone().lerp(b, 0.5).sub(center),
		);
	}

	// Slim pinned handrails: square-section brass rail and charcoal steel posts
	// with actual gaps between. Geometry shares the street's existing batch.
	const rail = (a: T.Vector3, b: T.Vector3, width: number, tint: number) => {
		const axis = b.clone().sub(a).normalize();
		const side = new T.Vector3(0, 0, 1).cross(axis);
		if (side.lengthSq() < 0.01) side.copy(up).cross(axis);
		side.normalize().multiplyScalar(width / 2);
		const depth = axis
			.clone()
			.cross(side)
			.normalize()
			.multiplyScalar(width / 2);
		const corners = [
			side.clone().add(depth),
			side.clone().negate().add(depth),
			side.clone().negate().sub(depth),
			side.clone().sub(depth),
		];
		for (let i = 0; i < 4; i++) {
			const c = corners[i],
				d = corners[(i + 1) % 4];
			quad(
				a.clone().add(c),
				a.clone().add(d),
				b.clone().add(d),
				b.clone().add(c),
				tint,
				c.clone().add(d),
			);
		}
	};
	for (const k of [0, 1]) {
		const start = top[k].clone().lerp(top[1 - k], 0.055),
			end = landing[k].clone().lerp(landing[1 - k], 0.055);
		for (const i of [0, 0.25, 0.5, 0.75, 1]) {
			const p = start.clone().lerp(end, i);
			rail(lower(p, p.y - 0.02), lower(p, p.y + 0.92), 0.052, 0x777b78);
		}
		rail(lower(start, start.y + 0.9), lower(end, end.y + 0.9), 0.078, 0xe3be86);
		rail(
			lower(start, start.y + 0.48),
			lower(end, end.y + 0.48),
			0.038,
			0xa39887,
		);
	}
	const g = new T.BufferGeometry();
	g.setIndex(indices);
	g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
	g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
	g.computeVertexNormals();
	g.computeBoundingSphere();
	const mesh = new T.Mesh(
		g,
		new T.MeshLambertMaterial({ map: granite ?? null, vertexColors: true }),
	);
	mesh.name = "Hero promenade access walks";
	scene.add(mesh);
}
