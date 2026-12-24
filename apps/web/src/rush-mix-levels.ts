export const mixChannels = [
	"master",
	"engine",
	"opponents",
	"collisions",
	"environment",
	"nitro",
	"interface",
] as const;
export type MixChannel = (typeof mixChannels)[number];
export type MixLevel = { volume: number; muted: boolean };
export type MixSettings = Record<MixChannel, MixLevel>;
const defaults = {
	master: 85,
	engine: 90,
	opponents: 72,
	collisions: 80,
	environment: 55,
	nitro: 77,
	interface: 75,
};
export const settingsKey = "jamzo.almaty.audio.v7";
export function decodeMixSettings(raw: string | null): MixSettings {
	let value: Record<string, Partial<MixLevel>> | null = null;
	try {
		value = raw ? JSON.parse(raw) : null;
	} catch {
		/* damaged/old preferences */
	}
	return Object.fromEntries(
		mixChannels.map((name) => {
			const v = value?.[name];
			const volume =
				typeof v?.volume === "number" && Number.isFinite(v.volume)
					? Math.min(100, Math.max(0, v.volume))
					: defaults[name];
			return [name, { volume, muted: v?.muted === true }];
		}),
	) as MixSettings;
}
export const channelGain = (l: MixLevel) =>
	l.muted ? 0 : (l.volume / 100) ** 1.5;
