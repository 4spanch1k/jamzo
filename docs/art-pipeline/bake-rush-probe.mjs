// Rebuild the LDR paint probe with the *installed* Three.js GGX filter.
// pnpm install; CHROMIUM=/path/to/chrome node docs/art-pipeline/bake-rush-probe.mjs
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const art = path.join(root, "apps/web/public/rush-art");
const three = path.join(root, "apps/web/node_modules/three/build");
const files = new Map([
	[
		"/paint-reflection.webp",
		[path.join(art, "paint-reflection.webp"), "image/webp"],
	],
	...["three.module.js", "three.core.js"].map((name) => [
		"/" + name,
		[path.join(three, name), "text/javascript"],
	]),
]);
const server = createServer(async (req, res) => {
	if (req.url === "/") {
		res.setHeader("Content-Type", "text/html");
		res.end("<title>JAMZO probe bake</title>");
		return;
	}
	const hit = files.get(req.url);
	if (!hit) {
		res.writeHead(404).end();
		return;
	}
	try {
		res.setHeader("Content-Type", hit[1]);
		res.end(await readFile(hit[0]));
	} catch {
		res.writeHead(500).end();
	}
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
	browser = await chromium.launch({
		executablePath: process.env.CHROMIUM || undefined,
		args: [
			"--use-gl=angle",
			"--use-angle=swiftshader",
			"--enable-unsafe-swiftshader",
		],
	});
	const page = await browser.newPage();
	await page.goto("http://127.0.0.1:" + server.address().port);
	const { faces, size, mips } = await page.evaluate(async () => {
		const T = await import("./three.module.js");
		const renderer = new T.WebGLRenderer({ antialias: false });
		const source = await new T.TextureLoader().loadAsync(
			"./paint-reflection.webp",
		);
		source.colorSpace = T.SRGBColorSpace;
		source.mapping = T.EquirectangularReflectionMapping;
		const generated = new T.PMREMGenerator(renderer).fromEquirectangular(
			source,
		);
		const uniforms = {
			e: { value: generated.texture },
			lv: { value: 0 },
			side: { value: 0 },
		};
		const shader = new T.ShaderMaterial({
			uniforms,
			depthTest: false,
			depthWrite: false,
			vertexShader:
				"varying vec2 v; void main(){v=uv*2.-1.;gl_Position=vec4(position.xy,0.,1.);}",
			fragmentShader: `
varying vec2 v; uniform samplerCube e; uniform float lv; uniform int side;
void main(){
float s=v.x,t=v.y;
vec3 d= side==0? vec3(1,-t,-s) : side==1? vec3(-1,-t,s) : side==2? vec3(s,1,t) : side==3? vec3(s,-1,-t) : side==4? vec3(s,-t,1) : vec3(-s,-t,-1);
d.x = -d.x;
vec3 c=textureLod(e,d,lv).rgb;
gl_FragColor=vec4(mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c)),1.);
}`,
		});
		const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), shader);
		const scene = new T.Scene();
		scene.add(mesh);
		const camera = new T.Camera();
		const faces = [];
		for (let face = 0; face < 6; face++)
			for (let lod = 0; lod < 4; lod++) {
				const size = 64 >> lod;
				const rt = new T.WebGLRenderTarget(size, size);
				renderer.setRenderTarget(rt);
				uniforms.side.value = face;
				uniforms.lv.value = (lod * (generated.texture.mipmaps.length - 1)) / 3;
				renderer.render(scene, camera);
				const p = new Uint8Array(size * size * 4);
				renderer.readRenderTargetPixels(rt, 0, 0, size, size, p);
				faces.push(btoa(String.fromCharCode(...p)));
				rt.dispose();
			}
		return { faces, size: 64, mips: 4 };
	});
	// DDS header: RGBA8 with BGRA byte order, all six faces, manual mip chain.
	const header = Buffer.alloc(128);
	for (const [index, value] of Object.entries({
		0: 0x20534444,
		1: 124,
		2: 0x2100f,
		3: size,
		4: size,
		5: size * 4,
		7: mips,
		19: 32,
		20: 65,
		22: 32,
		23: 0xff0000,
		24: 0xff00,
		25: 0xff,
		26: 0xff000000,
		27: 0x401008,
		28: 0xfe00,
	}))
		header.writeUInt32LE(value, Number(index) * 4);
	const data = faces.map((base64) => {
		const bytes = Buffer.from(base64, "base64");
		for (let i = 0; i < bytes.length; i += 4)
			[bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
		return bytes;
	});
	await writeFile(
		path.join(art, "paint-reflection.dds"),
		Buffer.concat([header, ...data]),
	);
} finally {
	await browser?.close();
	server.close();
}
