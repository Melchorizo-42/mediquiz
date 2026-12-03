import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

type SoundKind = "flip" | "correct" | "wrong" | "win" | "level" | "click";

interface SoundContextValue {
  enabled: boolean;
  toggle: () => void;
  play: (kind: SoundKind) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);
const STORAGE_KEY = "mediquiz-sound";

const NOTES: Record<SoundKind, Array<{ freq: number; at: number; duration: number; type: OscillatorType }>> = {
  flip: [{ freq: 520, at: 0, duration: 0.07, type: "sine" }],
  correct: [
    { freq: 660, at: 0, duration: 0.09, type: "sine" },
    { freq: 880, at: 0.09, duration: 0.13, type: "sine" },
  ],
  wrong: [
    { freq: 220, at: 0, duration: 0.12, type: "triangle" },
    { freq: 180, at: 0.1, duration: 0.16, type: "triangle" },
  ],
  win: [
    { freq: 523, at: 0, duration: 0.12, type: "sine" },
    { freq: 659, at: 0.11, duration: 0.12, type: "sine" },
    { freq: 784, at: 0.22, duration: 0.2, type: "sine" },
  ],
  level: [
    { freq: 392, at: 0, duration: 0.1, type: "sine" },
    { freq: 523, at: 0.09, duration: 0.1, type: "sine" },
    { freq: 659, at: 0.18, duration: 0.18, type: "sine" },
  ],
  click: [{ freq: 420, at: 0, duration: 0.04, type: "sine" }],
};

export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(STORAGE_KEY) !== "off");
  const audioRef = useRef<AudioContext | null>(null);

  const play = useCallback(
    (kind: SoundKind) => {
      if (!enabled) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioRef.current ??= new AudioCtx();
        const ctx = audioRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const now = ctx.currentTime;
        for (const note of NOTES[kind]) {
          const oscillator = ctx.createOscillator();
          const gain = ctx.createGain();
          oscillator.type = note.type;
          oscillator.frequency.value = note.freq;
          gain.gain.setValueAtTime(0.0001, now + note.at);
          gain.gain.exponentialRampToValueAtTime(0.06, now + note.at + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + note.at + note.duration);
          oscillator.connect(gain);
          gain.connect(ctx.destination);
          oscillator.start(now + note.at);
          oscillator.stop(now + note.at + note.duration + 0.02);
        }
      } catch {
        // El audio es opcional; si el navegador lo bloquea no afecta la app.
      }
    },
    [enabled],
  );

  const toggle = useCallback(() => {
    setEnabled((current) => {
      localStorage.setItem(STORAGE_KEY, current ? "off" : "on");
      return !current;
    });
  }, []);

  const value = useMemo(() => ({ enabled, toggle, play }), [enabled, toggle, play]);
  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const context = useContext(SoundContext);
  if (!context) throw new Error("useSound debe usarse dentro de SoundProvider");
  return context;
}
