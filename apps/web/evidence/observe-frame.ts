// Injected only by vite.capture.config.ts. Keep the same renderer, assets,
// race state and HUD. Inspection cameras are explicitly labelled non-gameplay.
import * as T from "three";
import type { Race } from "../../../games/almaty-rush/src/race";
import { textureInventory } from "./texture-inventory";

type Place = (o: T.Object3D, m: number, x: number, y: number) => void;
export type EvidenceView =
	| "gameplay"
	| "inspection-car"
	| "inspection-architecture"
	| "inspection-reverse";
export interface FrameFacts {
	view: EvidenceView;
	drawingBuffer: number[];
	canvas: number[];
	css: number[];
	dpr: number;
	metres: number;
	seconds: number;
	turbo: number;
	fov: number;
	renderedFrame: number;
	cameraWorld: number[];
	vehicleWorld: number[];
	playerX: number;
	rivalDistances: number[];
	calls: number;
	triangles: number;
	textureCount: number;
	geometryCount: number;
}
declare global {
	interface Window {
		jamzoPresented?: (
			canvas: HTMLCanvasElement,
			metres: number,
			seconds: number,
			turbo: number,
		) => void;
		jamzoEvidence?: {
			read(): FrameFacts;
			textureInventory(): ReturnType<typeof textureInventory>;
			inspect(view: EvidenceView): void;
			traceAt(x: number, y: number): unknown;
		};
	}
}
export function observeEvidenceFrame(
	renderer: T.WebGLRenderer,
	scene: T.Scene,
	camera: T.PerspectiveCamera,
	race: Race,
	vehicle: T.Object3D,
	place: Place,
	prepareView: (lens: T.PerspectiveCamera) => void,
) {
	// Optional live recording callback, after the real WebGL draw and before
	// the compositor discards the default framebuffer. This file is QA-build only.
	window.jamzoPresented?.(
		renderer.domElement,
		race.distance,
		race.seconds,
		race.turbo,
	);
	let view: EvidenceView = "gameplay";
	let usedFov = camera.fov;
	let usedCamera = camera;
	window.jamzoEvidence = {
		textureInventory: () => textureInventory(scene),
		traceAt(x, y) {
			const ray = new T.Raycaster();
			ray.near = usedCamera.near;
			ray.far = 16;
			ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), usedCamera);
			const visible: T.Object3D[] = [];
			scene.traverseVisible((object) => {
				if ((object as T.Mesh).isMesh) visible.push(object);
			});
			return ray
				.intersectObjects(visible, false)
				.slice(0, 5)
				.map((hit) => {
					const object = hit.object as T.Mesh;
					const mats = Array.isArray(object.material)
						? object.material
						: [object.material];
					const m = mats[hit.face?.materialIndex ?? 0] ?? mats[0];
					let path = "";
					for (let o: T.Object3D | null = object; o; o = o.parent)
						path = (o.name || o.type) + "/" + path;
					return {
						path,
						instance: hit.instanceId,
						distance: hit.distance,
						material: m?.name || m?.type,
						color: (m as T.MeshStandardMaterial)?.color?.getHexString(),
						world: hit.point.toArray(),
						geometry: object.geometry.name || object.geometry.type,
						bounds: object.geometry.boundingBox
							?.getSize(new T.Vector3())
							.toArray(),
						opacity: m?.opacity,
						visible: object.visible,
					};
				});
		},
		read() {
			const gl = renderer.getContext();
			const canvas = renderer.domElement;
			const rect = canvas.getBoundingClientRect();
			return {
				view,
				drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
				canvas: [canvas.width, canvas.height],
				css: [rect.width, rect.height],
				dpr: devicePixelRatio,
				metres: race.distance,
				seconds: race.seconds,
				turbo: race.turbo,
				fov: usedFov,
				cameraWorld: usedCamera.matrixWorld.toArray(),
				vehicleWorld: vehicle.matrixWorld.toArray(),
				playerX: race.x,
				rivalDistances: race.rivals.map((r) => r.distance),
				renderedFrame: renderer.info.render.frame,
				calls: renderer.info.render.calls,
				triangles: renderer.info.render.triangles,
				textureCount: renderer.info.memory.textures,
				geometryCount: renderer.info.memory.geometries,
			};
		},
		inspect(next) {
			view = next;
			if (next === "gameplay") {
				usedFov = camera.fov;
				usedCamera = camera;
				prepareView(camera);
				renderer.render(scene, camera);
				return;
			}
			const lens = camera.clone();
			const eye = new T.Object3D(),
				target = new T.Object3D();
			if (next === "inspection-car") {
				const where = vehicle.getWorldPosition(new T.Vector3());
				eye.position
					.set(-4.7, 2, 5.8)
					.applyAxisAngle(new T.Vector3(0, 1, 0), vehicle.rotation.y)
					.add(where);
				target.position.copy(where);
				target.position.y += 0.68;
				lens.fov = 32;
			} else if (next === "inspection-reverse") {
				eye.position.copy(camera.position);
				target.position.copy(camera.getWorldDirection(new T.Vector3()));
				target.position
					.set(-target.position.x, target.position.y, -target.position.z)
					.add(eye.position);
			} else {
				place(eye, 9, -5.8, 3.25);
				place(target, 30, 18.2, 2.7);
				lens.fov = 52;
			}
			lens.position.copy(eye.position);
			lens.lookAt(target.position);
			lens.updateProjectionMatrix();
			usedFov = lens.fov;
			usedCamera = lens;
			prepareView(lens);
			renderer.render(scene, lens);
		},
	};
}
