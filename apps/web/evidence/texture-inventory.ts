// Approximate payload of distinct textures referenced by the current scene.
// No WebGL implementation reports reliable per-tab resident VRAM in bytes.
import * as T from "three";
export function textureInventory(scene: T.Scene) {
	const textures = new Set<T.Texture>();
	const visit = (v: unknown) => {
		if (v && (v as T.Texture).isTexture) textures.add(v as T.Texture);
	};
	visit(scene.environment);
	visit(scene.background);
	scene.traverse((o) => {
		const m = (o as T.Mesh).material;
		for (const mat of !m ? [] : Array.isArray(m) ? m : [m]) {
			for (const value of Object.values(mat)) visit(value);
			for (const u of Object.values((mat as T.ShaderMaterial).uniforms ?? {}))
				visit(u.value);
		}
		const lightMap = (o as T.DirectionalLight).shadow?.map;
		if (lightMap) visit(lightMap.texture);
	});
	type Image = {
		width?: number;
		height?: number;
		mipmaps?: Image[];
		data?: ArrayBufferView;
	};
	let estimatedBytes = 0,
		counted = 0,
		unknown = 0;
	for (const t of textures) {
		const b = (im: Image) => {
			const w = Math.floor(im.width ?? 0),
				h = Math.floor(im.height ?? 0);
			if (w < 1 || h < 1) throw Error("no dimensions");
			return T.TextureUtils.getByteLength(w, h, t.format, t.type);
		};
		const face = (im: Image) => {
			if (im.mipmaps?.length) return im.mipmaps.reduce((n, m) => n + b(m), 0);
			if (t.mipmaps?.length)
				return (t.mipmaps as Image[]).reduce((n, m) => n + b(m), 0);
			let w = im.width || 0,
				h = im.height || 0,
				sum = b(im);
			if (t.generateMipmaps)
				while (w > 1 || h > 1) {
					w = Math.max(1, w >> 1);
					h = Math.max(1, h >> 1);
					sum += b({ width: w, height: h });
				}
			return sum;
		};
		try {
			const src = t.image as Image | Image[];
			if (!src) throw Error("no source");
			const total = Array.isArray(src)
				? src.reduce((n, im) => n + face(im), 0)
				: face(src);
			if (!Number.isFinite(total) || total <= 0) throw Error("unknown size");
			estimatedBytes += total;
			counted++;
		} catch {
			unknown++;
		}
	}
	return {
		estimatedTexturePayloadBytes: estimatedBytes,
		countedTextures: counted,
		unmeasuredTextures: unknown,
		note: "Format × dimensions for scene-referenced texture mips/faces. Includes reachable color shadow render-target texture, not depth/MSAA, buffers, swapchain, driver overhead, CSS panorama or actual device VRAM.",
	};
}
