import { useEffect, useRef, useState } from "react";
import type { AlmatyCarView } from "../../../games/almaty-rush/src/room-game";
import type { Language } from "./locale";

type Sample = Pick<AlmatyCarView, "team" | "hits" | "turbo"> & { ms: number };
export function hapticCue(previous: Sample | null, sample: Sample): number | number[] | null {
	// A reconnect, team change or replay must not play an old collision.
	if (!previous || previous.team !== sample.team || sample.ms <= previous.ms || sample.ms - previous.ms > 650) return null;
	if (sample.hits > previous.hits) return [30, 18, 20];
	if (sample.turbo > 0 && previous.turbo <= 0) return 19;
	return null;
}

const labels = { ru: "Вибрация", kk: "Діріл", en: "Vibration" };
export function RushControllerHaptics({ car, ms, language }: { car?: AlmatyCarView; ms: number; language: Language }) {
	const [enabled, setEnabled] = useState(false);
	const prior = useRef<Sample | null>(null);
	const supported = typeof navigator.vibrate === "function";
	const hits = car?.hits, turbo = car?.turbo, team = car?.team;
	useEffect(() => {
		const next = team && hits !== undefined && turbo !== undefined ? { team, hits, turbo, ms } : null;
		const pulse = next ? hapticCue(prior.current, next) : null;
		prior.current = enabled ? next : null;
		if (enabled && supported && pulse && !document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate(pulse);
	}, [enabled, hits, turbo, team, ms, supported]);
	if (!supported) return null;
	return <button type="button" className="catalog-sound" aria-pressed={enabled} onClick={() => {
		if (enabled) navigator.vibrate(0);
		setEnabled(!enabled);
	}}>{labels[language]}</button>;
}
