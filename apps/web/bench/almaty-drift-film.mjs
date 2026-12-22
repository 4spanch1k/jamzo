// Burn only QA telemetry into a separate footer. No pixels of the actual scene are replaced.
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
const stamp = (t) => {
	const cs = Math.floor(t * 100 + 0.01);
	return (
		"0:00:" +
		String(Math.floor(cs / 100)).padStart(2, "0") +
		"." +
		String(cs % 100).padStart(2, "0")
	);
};
export async function encodeInspection(dir, out, rows) {
	const deg = (v) => ((v * 180) / Math.PI).toFixed(1).replace("-0.0", "0.0");
	const lines = rows.map((r, i) => {
		const label = r.active ? "DRIFT" : r.rewards ? "CLEAN EXIT +0.32s" : "GRIP";
		return (
			"Dialogue: 0," +
			stamp(i / 15) +
			"," +
			stamp((i + 1) / 15) +
			",R,,0,0,0,,{\\pos(12,386)}" +
			r.s.toFixed(0) +
			" m   " +
			label +
			"   |   slip " +
			deg(r.slip) +
			" deg   |   front rack " +
			deg(r.rack) +
			" deg"
		);
	});
	const ass =
		"[Script Info]\nScriptType: v4.00+\nPlayResX: 640\nPlayResY: 411\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: R,DejaVu Sans Mono,15,&H00F4ECE4,&H00FFFFFF,&H00FF0000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n" +
		lines.join("\n");
	const subtitle = join(dir, "label.ass");
	await writeFile(subtitle, ass);
	const vf =
		"pad=640:412:0:0:color=0x101820,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf:text='MODEL REPLAY  /  15 SAMPLES PER SIM SECOND  /  NOT REAL-TIME FPS':fontcolor=0xffdb86:fontsize=12:x=12:y=368,ass=" +
		subtitle;
	execFileSync("ffmpeg", [
		"-hide_banner",
		"-loglevel",
		"error",
		"-y",
		"-framerate",
		"15",
		"-i",
		join(dir, "%04d.jpg"),
		"-vf",
		vf,
		"-c:v",
		"libx264",
		"-preset",
		"fast",
		"-crf",
		"19",
		"-pix_fmt",
		"yuv420p",
		"-movflags",
		"+faststart",
		join(out, "model-inspection.mp4"),
	]);
}
