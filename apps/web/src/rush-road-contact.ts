import {
	type BufferGeometry,
	MathUtils,
	type Matrix4,
	Ray,
	Vector3,
	type Vector4,
} from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { roadEnd, roadStart } from "./rush-hero-road";
import { coupeAxles } from "./rush-suspension";

// The two rendered strips use different station spacing. Look up a handful of
// nearby quads, not the whole scene; tyres must also work across both strip joins.
export function createTyreSampler(shop: BufferGeometry, outer: BufferGeometry) {
	const positions = [
		shop.getAttribute("position"),
		outer.getAttribute("position"),
	];
	const first = positions[0].count / 2 - 1,
		total = first + positions[1].count / 2 - 1;
	const ray = new Ray(),
		hit = new Vector3();
	const a = new Vector3(),
		b = new Vector3(),
		c = new Vector3(),
		d = new Vector3();
	const search = [0, 1, -1, 2, -2, 3, -3, 4, -4];
	return (distance: number, frame: Matrix4, contacts: Vector4) => {
		ray.direction.setFromMatrixColumn(frame, 1).negate();
		for (let wheel = 0; wheel < 4; wheel++) {
			const z = wheel < 2 ? -coupeAxles.front : coupeAxles.rear;
			ray.origin
				.set(wheel % 2 ? coupeAxles.halfTrack : -coupeAxles.halfTrack, 1, z)
				.applyMatrix4(frame);
			const station = MathUtils.euclideanModulo(
				distance - z - roadStart,
				lapLength,
			);
			const span = roadEnd - roadStart;
			const near =
				station < span
					? Math.floor((first * station) / span)
					: first +
						Math.floor(
							((total - first) * (station - span)) / (lapLength - span),
						);
			let travel = 0;
			for (const offset of search) {
				const index = (near + offset + total) % total;
				const vertices = positions[index < first ? 0 : 1];
				const j = (index < first ? index : index - first) * 2;
				a.fromBufferAttribute(vertices, j);
				b.fromBufferAttribute(vertices, j + 1);
				c.fromBufferAttribute(vertices, j + 2);
				d.fromBufferAttribute(vertices, j + 3);
				if (
					ray.intersectTriangle(a, b, c, false, hit) ||
					ray.intersectTriangle(b, d, c, false, hit)
				) {
					travel = 1 - ray.origin.distanceTo(hit);
					break;
				}
			}
			contacts.setComponent(wheel, travel);
		}
	};
}
