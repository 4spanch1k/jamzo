import * as T from "three";

// Four original streamline enamel liveries on one sheet. Panel seams, glazing
// and race numbers follow the shell UVs; no transparent label per contestant.
export function rocketLiveries(
	colors: readonly string[],
	names: readonly string[],
) {
	const size = 512,
		canvas = document.createElement("canvas");
	canvas.width = canvas.height = size * 2;
	const c = canvas.getContext("2d");
	if (!c) throw new Error("No 2D context for Rocket Rush livery");
	for (let i = 0; i < 4; i++) {
		c.save();
		c.translate((i % 2) * size, Math.floor(i / 2) * size);
		c.beginPath();
		c.rect(0, 0, size, size);
		c.clip();
		c.fillStyle = "#f1e8d4";
		c.fillRect(0, 0, size, size);

		// Stamped enamel panels catch a narrow rolled edge, not a uniform noisy grid.
		for (let row = 0; row < 4; row++) {
			const y = row * 126 + 9;
			c.fillStyle = "#bdb5a8";
			c.fillRect(0, y, size, 1);
			c.fillStyle = "#fff8e7";
			c.fillRect(0, y + 1, size, 1);
			for (let x = (row % 2) * 47 - 62; x < 512; x += 96) {
				c.fillStyle = "#c7c0af";
				c.fillRect(x, y + 3, 1, 121);
				c.fillRect(x + 3, y + 4, 2, 2);
				c.fillRect(x + 3, y + 119, 2, 2);
			}
		}
		const fill = (path: string, paint: string | CanvasGradient) => {
			c.fillStyle = paint;
			c.fill(new Path2D(path));
		};
		// A swept enamel saddle wraps around the front to the two side fins.
		const sweep =
			"M0 238 C85 235 111 186 181 133 Q256 74 331 133 C401 186 427 235 512 238 L512 345 C416 345 373 257 318 230 Q256 193 194 230 C139 257 96 345 0 345Z";
		fill(sweep, colors[i]);
		c.lineWidth = 2;
		c.strokeStyle = "#bf9358";
		c.stroke(new Path2D(sweep));
		const glass = c.createLinearGradient(0, 64, 0, 199);
		glass.addColorStop(0, "#253d59");
		glass.addColorStop(0.34, "#628993");
		glass.addColorStop(0.42, "#b4b5a8");
		glass.addColorStop(0.47, "#39505f");
		glass.addColorStop(0.65, "#152838");
		glass.addColorStop(1, "#091922");
		const window =
			"M165 107 Q168 92 188 87 Q256 65 324 87 Q344 92 347 107 L337 156 Q334 166 320 171 Q256 198 192 171 Q178 166 175 156Z";
		c.lineWidth = 10;
		c.strokeStyle = "#647178";
		c.stroke(new Path2D(window));
		c.lineWidth = 5;
		c.strokeStyle = "#d9be87";
		c.stroke(new Path2D(window));
		fill(window, glass);
		for (const x of [207, 305]) {
			c.strokeStyle = "#22313c";
			c.lineWidth = 5;
			c.beginPath();
			c.moveTo(x, 82);
			c.lineTo(x + (x < 256 ? 4 : -4), 177);
			c.stroke();
		}
		c.fillStyle = "#101f30";
		c.textAlign = "center";
		c.textBaseline = "middle";
		c.font = "bold 68px sans-serif";
		c.fillText(`0${i + 1}`, 256, 296);
		c.font = "bold 14px sans-serif";
		c.fillText(names[i], 256, 340);
		for (let t = 0; t < 3; t++) {
			const y = 355 + t * 5,
				half = 31 - t * 6;
			c.fillStyle = t === 1 ? "#b78244" : "#48535c";
			c.fillRect(256 - half, y, half * 2, 2);
		}
		c.fillStyle = "#60707a";
		c.fillRect(0, 405, 512, 3);
		c.fillStyle = "#b59769";
		c.fillRect(0, 410, 512, 4);
		c.fillStyle = "#354651";
		c.fillRect(0, 427, 512, 85);
		for (let x = 0; x < 512; x += 8) {
			c.fillStyle = "#6d7b7e";
			c.fillRect(x, 428, 2, 77);
			c.fillStyle = "#24323a";
			c.fillRect(x + 2, 429, 1, 77);
		}
		c.restore();
	}
	const texture = new T.CanvasTexture(canvas);
	texture.colorSpace = T.SRGBColorSpace;
	return texture;
}

export function positionLivery(geometry: T.BufferGeometry, index: number) {
	// Put the seam at the back. LatheGeometry's default v uses profile index;
	// physical height avoids stretching the markings across differently spaced rings.
	geometry.rotateY(Math.PI);
	const uv = geometry.getAttribute("uv"),
		pos = geometry.getAttribute("position");
	for (let k = 0; k < uv.count; k++) {
		const y = T.MathUtils.clamp((pos.getY(k) - 0.65) / 6.8, 0, 1);
		// Texel-centre inset prevents adjacent liveries bleeding into the seam.
		uv.setXY(
			k,
			((index % 2) * 512 + 0.5 + 511 * uv.getX(k)) / 1024,
			((1 - Math.floor(index / 2)) * 512 + 0.5 + 511 * y) / 1024,
		);
	}
}
