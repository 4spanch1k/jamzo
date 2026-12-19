// Injected only by vite.capture.config.ts. Keep the same renderer, assets,
// race state and HUD. Inspection cameras are explicitly labelled non-gameplay.
import * as T from "three";
import { textureInventory } from "./texture-inventory";
import type { Race } from "../../../games/almaty-rush/src/race";

type Place = (o: T.Object3D, m: number, x: number, y: number) => void;
export type EvidenceView =
	"gameplay" | "inspection-car" | "inspection-architecture";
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
	calls: number;
	triangles: number;
	textureCount: number;
	geometryCount: number;
}
declare global {
	interface Window {
		jamzoEvidence?: {
			read(): FrameFacts;
			textureInventory(): ReturnType<typeof textureInventory>;
			inspect(view: EvidenceView): void;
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
) {
	let view: EvidenceView = "gameplay";
	let usedFov = camera.fov;
	window.jamzoEvidence = {
		textureInventory: () => textureInventory(scene),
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
			} else {
				place(eye, 9, -5.8, 3.25);
				place(target, 30, 18.2, 2.7);
				lens.fov = 52;
			}
			lens.position.copy(eye.position);
			lens.lookAt(target.position);
			lens.updateProjectionMatrix();
			usedFov = lens.fov;
			renderer.render(scene, lens);
		},
	};
}
