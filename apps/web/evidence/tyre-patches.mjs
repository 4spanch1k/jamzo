// Run in an integrated V3 checkout; pass a Gameplay V2 checkout at 7bf748a.
// Real 60-Hz race modules, no frame rendering and no FPS inference.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
	BufferAttribute,
	BufferGeometry,
	Object3D,
	Vector3,
	Vector4,
} from "three";
import * as v3 from "../../../games/almaty-rush/src/race.ts";
import { routeSectors } from "../../../games/almaty-rush/src/route.ts";
import { createTyreSampler } from "../src/rush-road-contact.ts";
import { sampleCircuit } from "../src/rush-circuit.ts";
import { roadStart, roadEnd } from "../src/rush-hero-road.ts";
import { createSuspension } from "../src/rush-suspension.ts";

if (!process.argv[2])
	throw Error(
		"Usage: node --import tsx apps/web/evidence/tyre-patches.mjs <path-to-V2-checkout>",
	);
const base = (p) => pathToFileURL(resolve(process.argv[2], p)).href;
const v2 = await import(base("games/almaty-rush/src/race.ts"));
const { createSuspension: v2Suspension } = await import(
	base("apps/web/src/rush-suspension.ts")
);

function deck(from, to) {
	const count = Math.ceil((to - from) / 1.5),
		xyz = [],
		v = new Vector3();
	for (let i = 0; i <= count; i++)
		for (const across of [-7.2, 7.2])
			xyz.push(
				...sampleCircuit(from + ((to - from) * i) / count, across, v).toArray(),
			);
	return new BufferGeometry().setAttribute(
		"position",
		new BufferAttribute(new Float32Array(xyz), 3),
	);
}
const contact = createTyreSampler(
	deck(roadStart, roadEnd),
	deck(roadEnd, v3.lapLength + roadStart),
);
const group = (xs, quantiles) => {
	xs.sort((a, b) => a - b);
	return quantiles.map((q) =>
		Number(xs[Math.round(q * (xs.length - 1))].toFixed(3)),
	);
};
const trials = [];
for (const [version, authority, spring] of [
	["V2", v2, v2Suspension],
	["V3", v3, createSuspension],
]) {
	const r = authority.startRace(),
		solve = spring();
	if (version === "V3" && typeof r.bodyYaw !== "number")
		throw Error("Requires integrated V3 authoritative dynamics");
	const car = new Object3D(),
		direction = new Vector3(),
		patches = new Vector4();
	const gaps = [],
		pitch = [],
		roll = [],
		sectors = routeSectors.map(() => []);
	let nitroPitch = 0,
		samples = 0;
	while (r.distance < v3.lapLength && samples < 12_000) {
		if (samples === 36 || samples === 215) authority.steer(r, -1);
		if (samples === 115 || samples === 145) authority.steer(r, 1);
		if (samples === 48) authority.boost(r);
		authority.tick(r);
		sampleCircuit(r.distance, r.x * 4.3, car.position, direction);
		const roadYaw = Math.atan2(-direction.x, -direction.z);
		car.rotation.set(Math.asin(direction.y), roadYaw, 0, "YXZ");
		if (version === "V2") car.position.y += 0.023;
		else car.rotateY(-r.bodyYaw);
		car.updateMatrix();
		contact(r.distance, car.matrix, patches);
		const p = solve(r, samples / 60, roadYaw, r.impact, patches, r.turbo > 0);
		const slacks = [
			p.fl - patches.x,
			p.fr - patches.y,
			p.rl - patches.z,
			p.rr - patches.w,
		].map((x) => 1000 * x);
		gaps.push(...slacks);
		const sector = routeSectors.findLastIndex((s) => r.distance >= s.start);
		sectors[Math.max(sector, 0)].push(...slacks);
		roll.push((p.roll * 180) / Math.PI);
		pitch.push((p.pitch * 180) / Math.PI);
		if (r.turbo > 0.1)
			nitroPitch = Math.max(nitroPitch, (p.pitch * 180) / Math.PI);
		samples++;
	}
	if (r.distance < v3.lapLength) throw Error("Replay did not complete the lap");
	trials.push({
		version,
		samples,
		metres: r.distance,
		hits: r.hits,
		grade_relative_roll_deg: group(roll, [0, 0.95, 1]),
		grade_relative_pitch_deg: group(pitch, [0, 0.95, 1]),
		nitro_max_pitch_deg: nitroPitch,
		tyre_vs_deck_mm: group(gaps, [0, 0.5, 0.95, 1]),
		sectors_p95_tyre_gap_mm: Object.fromEntries(
			routeSectors.map((s, i) => [s.id, group(sectors[i], [0.95])[0]]),
		),
	});
}
console.log(JSON.stringify(trials, null, 2));
