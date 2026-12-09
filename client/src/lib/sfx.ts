// Tiny synthesized sound effects (no audio files to load).
import { getSettings } from './settings';

let ctx: AudioContext | null = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

type Tone = { f: number; f2?: number; d: number; type?: OscillatorType; v?: number; delay?: number };
function play(tones: Tone[]) {
  const s = getSettings();
  if (!s.sfx || s.masterVolume <= 0) return;
  try {
    const a = ac();
    for (const t of tones) {
      const start = a.currentTime + (t.delay ?? 0);
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = t.type ?? 'square';
      o.frequency.setValueAtTime(t.f, start);
      if (t.f2) o.frequency.exponentialRampToValueAtTime(t.f2, start + t.d);
      const vol = (t.v ?? 0.12) * s.masterVolume;
      g.gain.setValueAtTime(vol, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + t.d);
      o.connect(g).connect(a.destination);
      o.start(start);
      o.stop(start + t.d + 0.02);
    }
  } catch { /* audio unsupported */ }
}

export const sfx = {
  unlock: () => { try { ac(); } catch { /* */ } },
  jump: () => play([{ f: 320, f2: 640, d: 0.12, v: 0.08 }]),
  coin: () => play([{ f: 988, d: 0.06, v: 0.08 }, { f: 1319, d: 0.12, v: 0.08, delay: 0.06 }]),
  dash: () => play([{ f: 200, f2: 80, d: 0.15, type: 'sawtooth', v: 0.06 }]),
  hit: () => play([{ f: 160, f2: 60, d: 0.2, type: 'sawtooth', v: 0.1 }]),
  checkpoint: () => play([{ f: 523, d: 0.08 }, { f: 659, d: 0.08, delay: 0.08 }, { f: 784, d: 0.14, delay: 0.16 }]),
  tick: () => play([{ f: 440, d: 0.12, v: 0.1 }]),
  go: () => play([{ f: 880, d: 0.3, v: 0.12 }]),
  join: () => play([{ f: 660, d: 0.08, type: 'triangle', v: 0.15 }, { f: 990, d: 0.12, type: 'triangle', v: 0.15, delay: 0.08 }]),
  leave: () => play([{ f: 440, f2: 220, d: 0.2, type: 'triangle', v: 0.12 }]),
  win: () => play([523, 659, 784, 1047].map((f, i) => ({ f, d: 0.18, v: 0.1, delay: i * 0.12 }))),
  punch: () => play([{ f: 120, f2: 50, d: 0.12, type: 'square', v: 0.12 }]),
};
