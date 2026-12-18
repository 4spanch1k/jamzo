import * as T from "three";

// The print lives on the solid stage; no transparent decal, extra draw or animation loop.
export function paintMidwayDeck() {
	const canvas = document.createElement("canvas");
	canvas.width = 1024;
	canvas.height = 640;
	const p = canvas.getContext("2d");
	if (!p) return null;

	function ring(r: number, width: number, color: string) {
		if (!p) return;
		p.beginPath();
		p.arc(0, 0, r, 0, Math.PI * 2);
		p.lineWidth = width;
		p.strokeStyle = color;
		p.stroke();
	}
	const diamond = new Path2D("M 0 -7 L 4 0 L 0 7 L -4 0 Z");
	const scallop = new Path2D("M2 18 Q20 63 38 18 M3 79 Q20 103 37 79");
	const orbit = new Path2D(
		"M -95 0 Q -55 -40 -21 -22 Q -56 -27 -95 0 M 95 0 Q 55 40 21 22 Q 56 27 95 0",
	);
	for (let tile = 0; tile < 2; tile++) {
		p.save();
		p.translate(256 + 512 * tile, 256);
		p.fillStyle = tile ? "#554255" : "#945c67";
		p.fillRect(-256, -256, 512, 512);
		// Broad inlays read at projector distance; keep the inner run of the floor quiet.
		for (let i = 0; i < 24; i++) {
			p.rotate(Math.PI / 12);
			p.fillStyle = i % 2 ? "#b77c7a" : "#a46970";
			if (tile) p.fillStyle = i % 2 ? "#655365" : "#5b495f";
			p.beginPath();
			p.moveTo(0, -160);
			p.lineTo(-30, -244);
			p.lineTo(30, -244);
			p.closePath();
			p.fill();
			p.save();
			p.translate(0, -219);
			p.fillStyle = tile ? "#cbab88" : "#edbf9c";
			p.fill(diamond);
			p.restore();
		}
		ring(245, 4, "#e5bb8d");
		ring(237, 2, "#653b55");
		ring(205, 2, tile ? "#9b8080" : "#c88d84");
		if (tile) {
			// A compass-star inlaid into the gallery; dark enough not to challenge the held star.
			p.rotate(-Math.PI / 2);
			p.scale(0.83, 2.45);
			p.fillStyle = "#a88a75";
			p.fill(orbit);
			ring(49, 3, "#ab8b77");
			p.fillStyle = "#c49d72";
			const star = new Path2D(
				"M0 -48 Q5 -11 40 0 Q6 8 0 48 Q-7 9 -40 0 Q-7 -7 0 -48Z",
			);
			p.fill(star);
		}
		p.restore();
	}
	p.fillStyle = "#573446";
	p.fillRect(0, 512, 1024, 128);
	// Marquee rounding-board panels. Their wide scallops run around the actual cylinder wall.
	for (let i = 0; i < 24; i++) {
		p.save();
		p.translate((i * 1024) / 24, 518);
		p.scale(1024 / 24 / 40, 1);
		p.fillStyle = i % 2 ? "#543348" : "#614051";
		p.fillRect(1, 13, 38, 91);
		p.strokeStyle = "#c18a69";
		p.lineWidth = 2.2;
		p.stroke(scallop);
		p.translate(20, 61);
		p.fillStyle = i % 2 ? "#eac497" : "#c9a087";
		p.fill(diamond);
		p.restore();
	}
	p.fillStyle = "#b99172";
	p.fillRect(0, 518, 1024, 5);
	p.fillStyle = "#382b3e";
	p.fillRect(0, 631, 1024, 6);

	const map = new T.CanvasTexture(canvas);
	map.colorSpace = T.SRGBColorSpace;
	const enamel = new T.MeshStandardMaterial({ map, roughness: 0.64 });
	enamel.addEventListener("dispose", () => map.dispose());
	const disc = (tile: 0 | 1) => {
		const g = new T.CylinderGeometry(1, 1, 1, 80);
		const { normal, uv } = g.attributes;
		for (let i = 0; i < uv.count; i++) {
			const u = uv.getX(i),
				v = uv.getY(i);
			if (Math.abs(normal.getY(i)) > 0.9) {
				uv.setXY(
					i,
					(tile * 512 + 4 + u * 504) / 1024,
					1 - (508 - v * 504) / 640,
				);
			} else {
				uv.setXY(i, u, (6 + v * 116) / 640);
			}
		}
		return g;
	};
	return { floor: disc(0), gallery: disc(1), enamel };
}
