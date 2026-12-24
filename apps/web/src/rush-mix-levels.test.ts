import { expect, it } from "vitest";
import { channelGain, decodeMixSettings, mixChannels } from "./rush-mix-levels";
it("restores all seven buses, including zero levels and independent mute", () => {
	const config = decodeMixSettings(
		'{"master":{"volume":65},"opponents":{"muted":true},"collisions":{"volume":0}}',
	);
	expect(Object.keys(config)).toEqual(mixChannels);
	expect(config.master).toEqual({ volume: 65, muted: false });
	expect(channelGain(config.opponents)).toBe(0);
	expect(channelGain(config.collisions)).toBe(0);
	expect(channelGain(config.engine)).toBeGreaterThan(0.5);
	expect(decodeMixSettings(JSON.stringify(config))).toEqual(config);
});
it("uses safe defaults for malformed settings and clamps extreme gain", () => {
	const fallback = decodeMixSettings(null);
	for (const raw of ["[", "null", "false"])
		expect(decodeMixSettings(raw)).toEqual(fallback);
	expect(
		decodeMixSettings(
			'{"nitro":{"volume":200},"engine":{"volume":"90"},"interface":{"volume":-3}}',
		).nitro.volume,
	).toBe(100);
	expect(channelGain({ volume: 100, muted: false })).toBe(1);
});
