import { expect, it, vi } from "vitest";
import { audioTarget } from "./rush-audio-target";

it("submits only native float32 target or smoothing changes, including returns", () => {
	const submit = vi.fn<AudioParam["setTargetAtTime"]>();
	const set = audioTarget({ setTargetAtTime: submit } as unknown as AudioParam, 0.04);
	const level = 0.123456789;
	set(level, 1);
	set(level, 2);
	set(Math.fround(level), 3);
	set(level, 4, 0.016);
	set(level, 5, 0.016);
	set(0, 6, 0.016);
	set(level, 7);
	expect(submit.mock.calls).toEqual([
		[Math.fround(level), 1, 0.04],
		[Math.fround(level), 4, 0.016],
		[0, 6, 0.016],
		[Math.fround(level), 7, 0.04],
	]);
});
