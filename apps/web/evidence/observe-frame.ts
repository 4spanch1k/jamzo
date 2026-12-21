// Injected only by vite.capture.config.ts. Keep the same renderer, assets,
// race state and HUD. Inspection cameras are explicitly labelled non-gameplay.
import * as T from "three";
import { lapLength, gates, type Race } from "../../../games/almaty-rush/src/race";
import { textureInventory } from "./texture-inventory";

type Place = (o: T.Object3D, m: number, x: number, y: number) => void;
export type EvidenceView =
	| "gameplay"
	| "inspection-car"
	| "inspection-architecture"
	| "inspection-reverse";
export interface FrameFacts {
	view: EvidenceView;
	lapLength: number;
	firstCentreGate: number;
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
	suspension: { pitchRad: number; rollRad: number; heaveM: number; tyreHeightsM: number[] };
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
			hits: number,
			impact: number,
		) => void;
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
	chassis: T.Object3D,
	tyreHeights: T.Vector4,
) {
	// Optional live recording callback, after the real WebGL draw and before
	// the compositor discards the default framebuffer. This file is QA-build only.
	window.jamzoPresented?.(
		renderer.domElement,
		race.distance,
		race.seconds,
		race.turbo,
		race.hits,
		race.impact,
	);
	let view: EvidenceView = "gameplay";
	let usedFov = camera.fov;
	let usedCamera = camera;
	window.jamzoEvidence = {
		textureInventory: () => textureInventory(scene),
		read() {
			const gl = renderer.getContext();
			const canvas = renderer.domElement;
			const rect = canvas.getBoundingClientRect();
			return {
				view,
				lapLength,
				firstCentreGate: gates.find(g => g.lane===0)!.distance,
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
				suspension: { pitchRad: chassis.rotation.x, rollRad: chassis.rotation.z, heaveM: chassis.position.y, tyreHeightsM: tyreHeights.toArray() },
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
			renderer.render(scene, lens);
		},
	};
}
