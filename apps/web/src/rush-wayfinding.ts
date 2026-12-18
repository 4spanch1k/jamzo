import * as T from "three";
import { lapLength } from "../../../games/almaty-rush/src/race";

type Place = (
	object: T.Object3D,
	meters: number,
	offset: number,
	height?: number,
) => void;

export function addRushWayfinding(scene: T.Scene, place: Place) {
	// One local sign atlas for the whole race. No fonts or images are fetched at runtime.
	const atlas = document.createElement("canvas");
	atlas.width = 1024;
	atlas.height = 512;
	const ctx = atlas.getContext("2d");
	if (!ctx) return;
	ctx.fillStyle = "#222036";
	ctx.fillRect(0, 0, 1024, 256);
	ctx.strokeStyle = "#ffa76c";
	ctx.lineWidth = 6;
	ctx.strokeRect(13, 13, 998, 230);
	ctx.beginPath();
	ctx.moveTo(48, 175);
	ctx.lineTo(109, 99);
	ctx.lineTo(131, 123);
	ctx.lineTo(186, 67);
	ctx.lineTo(275, 176);
	ctx.lineTo(223, 149);
	ctx.lineTo(186, 99);
	ctx.lineTo(158, 143);
	ctx.stroke();
	ctx.font = "italic 900 136px sans-serif";
	ctx.fillStyle = "#ffdcaa";
	ctx.fillText("АЛМАТЫ", 308, 174, 638);
	for (let side = 0; side < 2; side++) {
		ctx.save();
		ctx.translate(512, 256);
		if (side === 0) ctx.scale(-1, 1);
		ctx.fillStyle = "#211832";
		ctx.fillRect(0, 0, 512, 256);
		ctx.fillStyle = "#ffe1ff";
		ctx.shadowColor = "#fa43ff";
		ctx.shadowBlur = 22;
		for (const x of [25, 175, 325]) {
			ctx.beginPath();
			ctx.moveTo(x, 41);
			ctx.lineTo(x + 55, 41);
			ctx.lineTo(x + 153, 129);
			ctx.lineTo(x + 55, 215);
			ctx.lineTo(x, 215);
			ctx.lineTo(x + 93, 129);
			ctx.fill();
		}
		ctx.restore();
	}
	const map = new T.CanvasTexture(atlas);
	map.colorSpace = T.SRGBColorSpace;
	map.anisotropy = 4;
	const face = new T.MeshBasicMaterial({ map, toneMapped: false });
	const city: T.Matrix4[] = [],
		left: T.Matrix4[] = [],
		right: T.Matrix4[] = [],
		posts: T.Matrix4[] = [];
	const cursor = new T.Object3D(),
		ahead = new T.Object3D();
	function sign(m: number, side: number, wide: boolean, matrices: T.Matrix4[]) {
		const x = side * (wide ? 12 : 8.8),
			y = wide ? 3.5 : 1.8;
		const height = wide ? 1.8 : 1.3;
		place(cursor, m, x, y);
		cursor.rotation.y -= side * 0.38;
		cursor.scale.set(wide ? 7.2 : 2.6, height, 1);
		cursor.updateMatrix();
		matrices.push(cursor.matrix.clone());
		const poleHeight = y - height * 0.5;
		place(cursor, m, x, poleHeight * 0.5);
		cursor.scale.set(0.12, poleHeight, 0.12);
		cursor.updateMatrix();
		posts.push(cursor.matrix.clone());
	}
	// Low LED plates run along the inside face of both rails. They share the bend
	// sign batches and point along the race direction, not across the driving lane.
	for (let m = 3; m < lapLength; m += 16) {
		for (const side of [-1, 1]) {
			place(cursor, m, side * 7.17, 0.51);
			cursor.rotation.y -= side * Math.PI / 2;
			cursor.scale.set(3.4, 0.66, 1);
			cursor.updateMatrix();
			(side < 0 ? right : left).push(cursor.matrix.clone());
		}
	}
	for (const m of [29, 153]) sign(m, -1, true, city);
	for (let m = 48; m < lapLength; m += 22) {
		place(cursor, m, 0);
		place(ahead, m + 16, 0);
		const turn =
			T.MathUtils.euclideanModulo(
				ahead.rotation.y - cursor.rotation.y + Math.PI,
				Math.PI * 2,
			) - Math.PI;
		if (Math.abs(turn) < 0.04) continue;
		// Outside rail; the chevrons point into the approaching bend.
		sign(m, turn > 0 ? 1 : -1, false, turn > 0 ? left : right);
	}
	const mount = (
		geometry: T.BufferGeometry,
		material: T.Material,
		matrices: T.Matrix4[],
	) => {
		const batch = new T.InstancedMesh(geometry, material, matrices.length);
		for (const [index, matrix] of matrices.entries())
			batch.setMatrixAt(index, matrix);
		scene.add(batch);
	};
	function panel(matrices: T.Matrix4[], u: number, v: number, width: number) {
		const plane = new T.PlaneGeometry(1, 1);
		const uv = plane.getAttribute("uv");
		for (let i = 0; i < uv.count; i++)
			uv.setXY(i, u + uv.getX(i) * width, v + uv.getY(i) * 0.5);
		mount(plane, face, matrices);
	}
	panel(city, 0, 0.5, 1);
	panel(left, 0, 0, 0.5);
	panel(right, 0.5, 0, 0.5);
	mount(
		new T.BoxGeometry(1, 1, 1),
		new T.MeshStandardMaterial({ color: 0x363341, roughness: 0.82 }),
		posts,
	);
}
