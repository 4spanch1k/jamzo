import { describe, it, expect, vi } from "vitest";
import * as T from "three";
import { addRouteDistricts } from "./rush-route-districts";
import { sampleCircuit } from "./rush-circuit";
import { routeSectors } from "../../../games/almaty-rush/src/route";

describe("Almaty route engineering", () => {
	it("models an enclosed 76 m tunnel with headroom above all three lanes, and open sky at both ends", () => {
		vi.stubGlobal("document", {
			createElement: () => ({ width: 0, height: 0, getContext: () => null }),
		});
		try {
			const scene = new T.Scene(),
				bearing = new T.Vector3();
			addRouteDistricts(scene, (o, m, x, y = 0) => {
				sampleCircuit(m, x, o.position, bearing);
				o.position.y += y;
				o.rotation.y = Math.atan2(-bearing.x, -bearing.z);
			});
			expect(scene.children.map((s) => s.name)).toEqual(
				routeSectors.map((s) => "Almaty / " + s.id),
			);
			scene.updateMatrixWorld(true);
			const tunnel = scene.getObjectByName("Almaty / tunnel")!;
			const origin = new T.Vector3(),
				upwards = new T.Vector3(0, 1, 0);
			const ray = new T.Raycaster();
			for (const m of [559, 565, 579, 594, 615, 632, 641]) {
				for (const lane of [-4.3, 0, 4.3]) {
					sampleCircuit(m, lane, origin);
					origin.y += 0.1;
					ray.set(origin, upwards);
					const hits = ray.intersectObject(tunnel);
					if (m < 562 || m > 638) expect(hits).toHaveLength(0);
					else {
						expect(hits[0].distance).toBeGreaterThan(9.4);
						expect(hits[0].distance).toBeLessThan(13);
					}
				}
			}
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
