export type CatalogCue = "tap" | "boost" | "drop" | "pass";

const tones = {
  tap: { wave: "sine", from: 510, to: 375, seconds: 0.045, pulse: 8 },
  boost: { wave: "triangle", from: 155, to: 740, seconds: 0.19, pulse: 25 },
  drop: { wave: "sine", from: 175, to: 55, seconds: 0.13, pulse: 32 },
  pass: { wave: "triangle", from: 490, to: 875, seconds: 0.09, pulse: 14 },
} as const;

export function createCatalogFeedback() {
  let enabled = false;
  let disposed = false;
  let context: AudioContext | undefined;
  let lastPlayed = -Infinity;

  function release() {
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined); // Closing never affects the round.
    }
    context = undefined;
    lastPlayed = -Infinity;
  }

  return {
    // Call directly from the sound toggle's click to unlock mobile Web Audio.
    setEnabled(next: boolean) {
      if (disposed || enabled === next) return;
      enabled = next;
      if (!next) {
        release();
        return;
      }
      if (typeof window === "undefined" || !window.AudioContext) return;
      try {
        context = new window.AudioContext();
        if (context.state === "suspended") {
          void context.resume().catch(() => undefined); // Silent play is supported.
        }
      } catch {
        context = undefined; // Haptics can still work without an audio device.
      }
    },
    play(cue: CatalogCue, haptics = true) {
      if (!enabled || disposed || typeof window === "undefined") return;
      const now = performance.now();
      if (now - lastPlayed < 100 || document.hidden) return;
      lastPlayed = now;
      const tone = tones[cue];
      if (haptics && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        navigator.vibrate?.(tone.pulse);
      }
      if (context?.state !== "running") return;
      const start = context.currentTime;
      const end = start + tone.seconds;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = tone.wave;
      oscillator.frequency.setValueAtTime(tone.from, start);
      oscillator.frequency.exponentialRampToValueAtTime(tone.to, end);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.048, start + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(envelope);
      envelope.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      release();
    },
  };
}
