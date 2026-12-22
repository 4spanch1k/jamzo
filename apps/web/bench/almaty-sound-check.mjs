// Browser-native OfflineAudioContext exercising the production race mixer implementation.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
const bundle = await build({
	stdin: {
		contents: 'export {createRushMixer} from "./apps/web/src/rush-audio.tsx";',
		resolveDir: process.cwd(),
	},
	format: "iife",
	globalName: "RushMixerTest",
	bundle: true,
	write: false,
	define: { "process.env.NODE_ENV": '"production"' },
});
const browser = await chromium.launch({
	headless: true,
	executablePath: process.env.CHROMIUM || undefined,
});
try {
	const page = await browser.newPage();
	await page.addScriptTag({ content: bundle.outputFiles[0].text });
	const rows = await page.evaluate(async () => {
		const result = [];
		for (const team of ["blue", "red", "yellow", "green"]) {
			const sr = 24000,
				ctx = new OfflineAudioContext(1, sr * 2, sr),
				mix = RushMixerTest.createRushMixer(ctx);
			const base = {
				team,
				subject: 0,
				racing: true,
				speed: 30,
				turbo: 0,
				hits: 0,
				seconds: 2,
				distance: 554,
				scrub: 0,
			};
			mix.drive(base);
			const hold = ctx.suspend(1.15);
			const rendered = ctx.startRendering();
			await hold;
			mix.drive({
				...base,
				seconds: 2.2,
				distance: 580,
				turbo: 1.4,
				pickupCount: 1,
				contact: { seconds: 2.2, id: "qa-probe", kind: "rear", strength: 0.9 },
			});
			await ctx.resume();
			const data = (await rendered).getChannelData(0);
			let power = 0,
				peak = 0,
				strongHz = 0,
				strong = 0;
			for (const value of data) {
				power += value * value;
				peak = Math.max(peak, Math.abs(value));
			}
			// Estimate firing fundamental from settled engine audio, not configured RPM.
			for (let hz = 100; hz <= 400; hz++) {
				let re = 0,
					im = 0;
				for (let n = 0; n < 6000; n++) {
					const angle = (2 * Math.PI * hz * n) / sr,
						w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / 5999),
						v = w * data[n + sr / 2];
					re += v * Math.cos(angle);
					im += v * Math.sin(angle);
				}
				const p = re * re + im * im;
				if (p > strong) {
					strong = p;
					strongHz = hz;
				}
			}
			result.push({
				team,
				peak,
				rms: Math.sqrt(power / data.length),
				measuredMotorHz: strongHz,
			});
		}
		return result;
	});
	if (
		new Set(rows.map((r) => r.measuredMotorHz)).size !== 4 ||
		rows.some((r) => r.rms < 0.005 || r.peak >= 1)
	)
		throw Error(JSON.stringify(rows));
	const report = {
		browser: browser.version(),
		sampleRate: 24000,
		secondsPerVoice: 2,
		mode: "OfflineAudioContext renders, not microphone or hardware listening test",
		rows,
	};
	const out = resolve(process.env.OUT || "test-results/rush-sound.json");
	await mkdir(dirname(out), { recursive: true });
	await writeFile(out, JSON.stringify(report, null, 2));
	console.log(report);
} finally {
	await browser.close();
}
