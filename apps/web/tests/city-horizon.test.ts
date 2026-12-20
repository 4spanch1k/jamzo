import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { KTXLoader } from "three/examples/jsm/loaders/KTXLoader.js";
import { cityHorizonGeometry } from "../src/rush-city-horizon";

describe("Almaty skyline recovery", () => {
	it("has a real full mip pyramid and an independent WebP fallback", () => {
		const base = new URL("../public/rush-art/", import.meta.url);
		const raw = Uint8Array.from(
			gunzipSync(readFileSync(new URL("city-horizon.ktx.gz", base))),
		);
		const atlas = new KTXLoader().parse(raw.buffer, true);
		expect([atlas.width, atlas.height, atlas.mipmaps.length]).toEqual([
			4096, 1024, 13,
		]);
		expect(atlas.format).toBe(0x9278);
		for (const { width, height, data } of atlas.mipmaps)
			expect(data.byteLength).toBe(
				16 * Math.ceil(width / 4) * Math.ceil(height / 4),
			);
		expect(
			readFileSync(new URL("city-horizon.webp", base)).toString("ascii", 8, 12),
		).toBe("WEBP");
	});

	it("closes both rings in world space; the nearer ring has measurable relative parallax", () => {
		const geometry = cityHorizonGeometry();
		const pos = geometry.getAttribute("position"),
			uv = geometry.getAttribute("uv");
		const countPerRing = pos.count / 7;
		for (let r = 0; r < 7; ++r) {
			const i = r * countPerRing,
				last = i + countPerRing - 1;
			expect(pos.getX(last)).toBeCloseTo(pos.getX(i), 4);
			expect(pos.getZ(last)).toBeCloseTo(pos.getZ(i), 4);
			expect(uv.getX(last) - uv.getX(i)).toBe(1);
			expect(Math.hypot(pos.getX(i) - 24, pos.getZ(i) + 18)).toBeCloseTo(
				r < 5 ? 3200 : 350,
				3,
			);
		}
		const angle = (start: number) => {
			const i = start + Math.floor(countPerRing / 2);
			const x = pos.getX(i),
				z = -pos.getZ(i);
			return Math.abs(Math.atan2(x - 20, z) - Math.atan2(x, z));
		};
		expect(angle(5 * countPerRing) / angle(0)).toBeGreaterThan(8);
		expect(geometry.groups.length).toBe(0);
		expect(geometry.index!.count / 3).toBe(1220);
		geometry.dispose();
	});
});
