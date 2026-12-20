import * as T from "three";
import { gates, pickups } from "../../../games/almaty-rush/src/race";

export type ContactState = {
	impact: number;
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
export function activeContact(driver: ContactState, distance: number) {
	if (driver.impact <= 0) return;
	// A remote presentation interpolates up to 100ms behind its authoritative state.
	return gates.find((g) => Math.abs(g.distance - distance) < 20);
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
	const data = new T.InstancedBufferAttribute(new Float32Array(4 * 12 * 2), 2);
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
	const mesh = new T.InstancedMesh(geometry, material, 4 * 12);
	mesh.name = "rush-contact-bursts";
	mesh.count = 0;
	mesh.visible = false;
	mesh.frustumCulled = false;
	mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
	scene.add(mesh);
	const stamp = new T.Object3D(),
		anchor = new T.Object3D();
	const smoke = new T.Color(0xd9c7bd),
		spark = new T.Color(0xffc371),
		glint = new T.Color(0xe9bcff);
	let count = 0;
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
			count = 0;
		},
		emit(
			state: ContactState,
			distance: number,
			camera: T.Camera,
			reducedMotion: boolean,
		) {
			const gate = activeContact(state, distance);
			if (gate) {
				const t = T.MathUtils.clamp((0.82 - state.impact) / 0.82, 0, 1);
				place(anchor, gate.distance, gate.lane * 4.3, 0.22);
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
			mesh.count = count;
			mesh.visible = count > 0;
			if (count) {
				mesh.instanceMatrix.needsUpdate = true;
				if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
				data.needsUpdate = true;
			}
		},
		dispose() {
			mesh.dispose();
		},
	};
}
