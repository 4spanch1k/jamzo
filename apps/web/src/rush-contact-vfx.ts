import * as T from "three";
import { scrapeLevel, impactFloor, type SurfaceContact } from "./rush-contact-feel";
import { exhaustTints } from "./rush-neon";
import {
	gates,
	impactSeconds,
	pickups,
} from "../../../games/almaty-rush/src/race";

// Only read the visual subset of the authoritative server contact; no client collision detection.
type ContactMark = SurfaceContact & { id: string; seconds: number; distance: number; x: number; normalX: number; normalZ: number; strength: number; kind: string; nitro: boolean };
const perCarCapacity = 32; // 8 gate + 4 pickup + 3 tyre + 6 exhaust + 8 impact + 3 scrape = 32 max.
export type ContactState = {
	lastContact?: ContactMark;
	impact: number;
	lastBarrier: number;
	impactSide: -1 | 1;
	pickupFlash: number;
	collected: readonly number[];
};
type Place = (
	obj: T.Object3D,
	metre: number,
	side: number,
	height: number,
) => void;

// Use gameplay counters, never screen-space proximity. The same counters survive
// skipped host snapshots and don't need a second, visual-only event stream.
export function activeContact(driver: ContactState) {
	return driver.impact > 0 ? gates[driver.lastBarrier] : undefined;
}
export function activePickup(driver: ContactState) {
	const last = driver.collected.at(-1);
	return driver.pickupFlash > 0 && last !== undefined
		? pickups[last]
		: undefined;
}

export function createContactVfx(
	scene: T.Scene,
	redraw: () => void,
	place: Place,
) {
	const texture = new T.TextureLoader().load(
		"/rush-art/feel-contact.webp",
		redraw,
	);
	texture.colorSpace = T.SRGBColorSpace;
	const geometry = new T.PlaneGeometry(1, 1);
	const data = new T.InstancedBufferAttribute(new Float32Array(4 * perCarCapacity * 2), 2);
	data.setUsage(T.DynamicDrawUsage);
	geometry.setAttribute("rushFxData", data);
	const material = new T.MeshBasicMaterial({
		map: texture,
		transparent: true,
		depthWrite: false,
		toneMapped: false,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nattribute vec2 rushFxData; varying float rushFxAlpha;",
			)
			.replace(
				"#include <uv_vertex>",
				"#include <uv_vertex>\nvMapUv.x=(vMapUv.x+rushFxData.x)*0.5; rushFxAlpha=rushFxData.y;",
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				"#include <common>",
				"#include <common>\nvarying float rushFxAlpha;",
			)
			.replace(
				"#include <map_fragment>",
				"#include <map_fragment>\ndiffuseColor.a*=rushFxAlpha;",
			);
	};
	const mesh = new T.InstancedMesh(geometry, material, 4 * perCarCapacity);
	mesh.name = "rush-contact-bursts";
	mesh.count = 0;
	mesh.visible = false;
	mesh.frustumCulled = false;
	mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
	scene.add(mesh);
	// Stripe and plastic fragments use a single pooled draw only while a gate is hit.
	const chips = new T.InstancedMesh(
		new T.BoxGeometry(1, 1, 1),
		new T.MeshStandardMaterial({ roughness: 0.84 }),
		4 * 6,
	);
	chips.name = "rush-barrier-fragments";
	chips.count = 0;
	chips.visible = false;
	chips.frustumCulled = false;
	chips.instanceMatrix.setUsage(T.DynamicDrawUsage);
	const orange = new T.Color(0xfd813e),
		reflector = new T.Color(0xffdf91), metal = new T.Color(0x939cad);
	// Allocate the colour buffer once, before the first live contact.
	chips.setColorAt(0, metal);
	chips.instanceColor?.setUsage(T.DynamicDrawUsage);
	scene.add(chips);
	const stamp = new T.Object3D(),
		anchor = new T.Object3D();
	const smoke = new T.Color(0xd9c7bd),
		spark = new T.Color(0xffc371),
		glint = new T.Color(0xe9bcff);
	// Three short-lived puffs per car share the existing smoke atlas and draw.
	const trails = Array.from({ length: 4 }, () => ({
		last: -Infinity, next: 0,
		puffs: Array.from({ length: 3 }, () => ({ born: -Infinity, origin: new T.Vector3(), scale: 0 })),
	}));
	const vapour = Array.from({ length: 4 }, () => ({
		last: -Infinity, next: 0,
		motes: Array.from({ length: 6 }, () => ({
			born: -Infinity, origin: new T.Vector3(), velocity: new T.Vector3(),
		})),
	}));
	// The server updates the touching patch during a scrape. Keep only the four
	// recently observed *onset* origins so an old burst cannot follow the cars.
	const births = Array.from({length:4}, () => ({id:"", sec:-Infinity, point:new T.Vector3(), frame:new T.Quaternion(), nx:0, nz:0}));
	const usedEvents = new Set<string>();
	let count = 0,
		chipCount = 0;
	function sprite(
		camera: T.Camera,
		tile: number,
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		roll: number,
		tint: T.Color,
		alpha: number,
	) {
		stamp.position
			.set(x, y, z)
			.applyQuaternion(anchor.quaternion)
			.add(anchor.position);
		stamp.quaternion.copy(camera.quaternion);
		stamp.rotateZ(roll);
		stamp.scale.set(w, h, 1);
		stamp.updateMatrix();
		mesh.setMatrixAt(count, stamp.matrix);
		mesh.setColorAt(count, tint);
		data.setXY(count++, tile, alpha);
	}
	return {
		begin() {
			count = chipCount = 0;
			usedEvents.clear();
		},
		exhaust(slot: number, seconds: number, powered: boolean, axle: T.Object3D, camera: T.Camera, reduced: boolean) {
			const trail = vapour[slot];
			if (seconds < trail.last || reduced) {
				for (const mote of trail.motes) mote.born = -Infinity;
				trail.last = -Infinity;
			}
			if (reduced) return;
			if (powered && seconds - trail.last >= .045) {
				const i = trail.next, side = i % 2 ? 1 : -1;
				trail.next = (i + 1) % trail.motes.length;
				const mote = trail.motes[i];
				mote.origin.set(side * .38, .338, 2.24).applyQuaternion(axle.quaternion).add(axle.position);
				mote.velocity.set(side * (.26 + .09 * i), .34 + .05 * i, 3.4 + .22 * i).applyQuaternion(axle.quaternion);
				mote.born = trail.last = seconds;
			}
			anchor.quaternion.identity();
			for (const mote of trail.motes) {
				const age = seconds - mote.born, t = age / .27;
				if (t < 0 || t >= 1) continue;
				anchor.position.copy(mote.origin).addScaledVector(mote.velocity, age);
				sprite(camera, 1, 0, 0, 0, .33 * (1 - .65 * t), .22 * (1 - .65 * t), t * .4, exhaustTints[slot], .84 * (1 - t));
			}
		},
		vehicle(source: object, seconds: number, camera: T.Camera, reduced: boolean) {
			const event = (source as { lastContact?: ContactMark }).lastContact;
			if (!event) return;
			const age = seconds - event.seconds;
			const rub = reduced ? 0 : scrapeLevel(event, seconds);
			if (age < -.001 || (age >= .46 && !rub) || usedEvents.has(event.id)) return;
			usedEvents.add(event.id);
			place(anchor, event.distance, event.x * 4.3, .41);
			// Continuous sparks belong to the live point, not the car origin. Between
			// samples they peel backwards along the body's track-relative tangent.
			if (rub > 0) {
				for (let i=0; i < (rub > .45 ? 3 : 1); i++) {
					const phase = (Math.max(0,age)*11 + i/3) % 1;
					const travel = phase * (.2 + .65*rub);
					const sign = event.normalX < 0 ? -1 : 1;
					sprite(camera,1, event.normalX*.06 + event.normalZ*travel*sign,
						.025 + .14*Math.sin(phase*Math.PI), -event.normalZ*.06 + Math.abs(event.normalX)*travel,
						.16+.18*rub, .045+.025*rub, sign*(.25+.4*phase), spark, rub*(1-phase)*.9);
				}
			}
			if (age >= .46 || event.strength < impactFloor) return;
			let birth = births.find(x=>x.id===event.id && x.sec===event.seconds);
			if (!birth) {
				// Never invent a fresh impact at a travelling patch observed only after onset.
				if ((event.touchSeconds ?? event.seconds) - event.seconds > .075) return;
				birth = births.reduce((old,x)=>x.sec<old.sec ? x : old);
				birth.id=event.id; birth.sec=event.seconds; birth.nx=event.normalX; birth.nz=-event.normalZ;
				birth.point.copy(anchor.position); birth.frame.copy(anchor.quaternion);
			}
			anchor.position.copy(birth.point); anchor.quaternion.copy(birth.frame);
			const t = Math.max(0, age) / .46, speed = .6 + .8 * event.strength;
			const nx = birth.nx, nz = birth.nz;
			const sparks = reduced ? 1 : event.strength >= .65 ? 6 : event.strength >= .32 ? 4 : 2;
			for (let i = 0; i < sparks; i++) {
				const angle = Math.sin(i * 1.7 + .43), kick = (.2 + t * (1.4 + .21 * i)) * speed;
				const dx = nx * .57 - nz * angle, dz = nz * .57 + nx * angle;
				sprite(camera, 1, dx * kick, .03 + Math.max(0, (.45 + .14 * i) * 4 * t * (1-t) - .33*t), dz * kick,
					(.26 + .045*i)*(1-.52*t), .14, angle * 1.3, spark, (1-t)*(reduced ? .55 : .96));
			}
			if (!reduced && event.strength > .36 && t < .9) {
				anchor.updateMatrix();
				for (let i = 0; i < 2; i++) {
					const drift = (i ? 1 : -1) * (.08 + .65*t);
					stamp.position.set(nx * t * 1.35 - nz * drift, -.08 + (3.2 + i)*age - 8.6*age*age, nz*t*1.35 + nx*drift);
					stamp.rotation.set(t*7, t*(i ? 9 : -7), .5+t*5);
					stamp.scale.set(.095, .037, .16).multiplyScalar(Math.min(1,(.9-t)*5));
					stamp.updateMatrix();
					stamp.matrix.premultiply(anchor.matrix);
					chips.setColorAt(chipCount, metal);
					chips.setMatrixAt(chipCount++, stamp.matrix);
				}
			}
			if (!reduced && event.strength >= .32) for (let i=0;i<(event.strength >= .65 ? 2 : 1);i++) {
				const side=(i ? 1 : -1)*.22;
				sprite(camera,0,nx*t*.92-nz*side,.08+t*.5,nz*t*.92+nx*side,
					.43+t*1.15,.3+t*.67,side*(1+t),smoke,(1-t)*(.23+.15*event.strength));
			}
		},
		tyres(slot: number, seconds: number, scrub: number, axle: T.Object3D, camera: T.Camera, reduced: boolean) {
			const trail = trails[slot];
			if (seconds < trail.last || reduced) {
				for (const puff of trail.puffs) puff.born = -Infinity;
				trail.last = -Infinity;
			}
			if (reduced) return;
			if (scrub > 0.48 && seconds - trail.last >= 0.095) {
				const puff = trail.puffs[trail.next];
				trail.next = (trail.next + 1) % trail.puffs.length;
				const side = Math.floor(seconds / 0.095) % 2 ? 0.805 : -0.805;
				puff.origin.set(side, 0.12, 1.44).applyQuaternion(axle.quaternion).add(axle.position);
				puff.scale = scrub;
				puff.born = trail.last = seconds;
			}
			anchor.quaternion.identity();
			for (const puff of trail.puffs) {
				const age = seconds - puff.born;
				if (age < 0 || age >= 0.28) continue;
				const t = age / 0.28;
				anchor.position.copy(puff.origin);
				sprite(camera, 0, 0, age * 0.75, 0, 0.34 + t * 0.8, 0.24 + t * 0.52,
					t * 0.28, smoke, puff.scale * (1 - t) * 0.38);
			}
		},
		emit(
			state: ContactState,
			distance: number,
			camera: T.Camera,
			reducedMotion: boolean,
		) {
			const gate = activeContact(state);
			if (gate && Math.abs(distance - gate.distance) < 60) {
				const t = T.MathUtils.clamp(
					(impactSeconds - state.impact) / impactSeconds,
					0,
					1,
				);
				place(anchor, gate.distance, gate.lane * 4.3, 0.22);
				if (!reducedMotion) {
					anchor.updateMatrix();
					for (let i = 0; i < 4; i++) {
						const side = i % 2 ? 1 : -1;
						const age = t * impactSeconds;
						const shrink = Math.min(1, 5 * (1 - t));
						stamp.position.set(
							side * (0.32 + i * 0.15 + age * 2.1) +
								state.impactSide * age * 0.6,
							Math.max(-0.14, 0.38 + age * (2.5 + i * 0.43) - 5.7 * age * age),
							0.18 - age * (1.7 + i * 0.47),
						);
						stamp.rotation.set(
							age * (4 + i),
							side * age * 3,
							side * (0.32 + age * 6),
						);
						stamp.scale
							.set(0.24 + i * 0.085, 0.15, 0.065)
							.multiplyScalar(shrink);
						stamp.updateMatrix();
						stamp.matrix.premultiply(anchor.matrix);
						chips.setColorAt(chipCount, i % 2 ? reflector : orange);
						chips.setMatrixAt(chipCount++, stamp.matrix);
					}
				}
				for (let i = 0; i < (reducedMotion ? 1 : 3); i++) {
					const side = reducedMotion ? 0 : i - 1;
					sprite(
						camera,
						0,
						side * (0.59 + t * 0.62),
						0.22 + t * 0.64,
						0.79 + t * (1.2 + i * 0.3),
						0.8 + t * 1.7,
						0.58 + t * 0.83,
						side * 0.16,
						smoke,
						(1 - t) * 0.65,
					);
				}
				if (t < 0.55 && !reducedMotion)
					for (let i = 0; i < 5; i++) {
						const phi = i * 2.4;
						sprite(
							camera,
							1,
							Math.cos(phi) * (0.57 + t * 2.3),
							0.62 + Math.sin((Math.PI * t) / 0.55) * (0.48 + 0.09 * i),
							0.89 + Math.sin(phi) * t * 0.45,
							0.54 + t * 0.25,
							0.44,
							phi,
							spark,
							(1 - t / 0.55) * 0.96,
						);
					}
			}
			const pickup = activePickup(state);
			if (pickup) {
				const t = T.MathUtils.clamp((0.65 - state.pickupFlash) / 0.65, 0, 1);
				place(anchor, pickup.distance, pickup.lane * 4.3, 1.16);
				for (let i = 0; i < (reducedMotion ? 2 : 4); i++) {
					const a = i * Math.PI * 0.5 + 0.26;
					sprite(
						camera,
						1,
						Math.cos(a) * (0.83 + 0.82 * t),
						0.16 + t * 0.8 + Math.sin(a) * (0.55 + 0.55 * t),
						0,
						0.72 - t * 0.25,
						0.57,
						i * 0.76,
						glint,
						(1 - t) * 0.96,
					);
				}
			}
		},
		end() {
			chips.count = chipCount;
			chips.visible = chipCount > 0;
			if (chipCount) {
				chips.instanceMatrix.needsUpdate = true;
				if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
			}
			mesh.count = count;
			mesh.visible = count > 0;
			if (count) {
				mesh.instanceMatrix.needsUpdate = true;
				if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
				data.needsUpdate = true;
			}
		},
		dispose() {
			chips.dispose();
			mesh.dispose();
		},
	};
}
