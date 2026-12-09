// Synthesized sound effects — no audio files to download.
// Everything routes through one master bus with a soft compressor so stacked
// effects (explosions + music + hits) never clip.
import { getSettings } from './settings';

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function audio(): { ctx: AudioContext; out: GainNode } {
  if (!ctx) {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    bus = ctx.createGain();
    bus.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return { ctx, out: bus! };
}

function noise(): AudioBuffer {
  const { ctx } = audio();
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

type Tone = { f: number; f2?: number; d: number; type?: OscillatorType; v?: number; delay?: number; attack?: number };
type Noise = { d: number; v?: number; delay?: number; filter?: BiquadFilterType; freq?: number; freq2?: number; q?: number };

const enabled = () => { const s = getSettings(); return s.sfx && s.masterVolume > 0; };
// throttle identical sounds so 30 bullets in a frame don't become a wall of noise
const lastPlayed = new Map<string, number>();
function throttled(key: string, minMs: number) {
  const now = performance.now();
  if (now - (lastPlayed.get(key) ?? 0) < minMs) return true;
  lastPlayed.set(key, now);
  return false;
}

function tones(list: Tone[]) {
  if (!enabled()) return;
  try {
    const { ctx, out } = audio();
    const vol = getSettings().masterVolume;
    for (const t of list) {
      const start = ctx.currentTime + (t.delay ?? 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = t.type ?? 'square';
      o.frequency.setValueAtTime(t.f, start);
      if (t.f2) o.frequency.exponentialRampToValueAtTime(t.f2, start + t.d);
      const v = (t.v ?? 0.12) * vol;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(v, start + (t.attack ?? 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, start + t.d);
      o.connect(g).connect(out);
      o.start(start);
      o.stop(start + t.d + 0.05);
    }
  } catch { /* audio unsupported */ }
}

function noises(list: Noise[]) {
  if (!enabled()) return;
  try {
    const { ctx, out } = audio();
    const vol = getSettings().masterVolume;
    for (const n of list) {
      const start = ctx.currentTime + (n.delay ?? 0);
      const src = ctx.createBufferSource();
      src.buffer = noise();
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = n.filter ?? 'lowpass';
      f.frequency.setValueAtTime(n.freq ?? 1200, start);
      if (n.freq2) f.frequency.exponentialRampToValueAtTime(n.freq2, start + n.d);
      f.Q.value = n.q ?? 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime((n.v ?? 0.2) * vol, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
      src.connect(f).connect(g).connect(out);
      src.start(start, Math.random() * 0.5);
      src.stop(start + n.d + 0.05);
    }
  } catch { /* */ }
}

export const sfx = {
  unlock: () => { try { audio(); } catch { /* */ } },
  // UI / platform
  tick: () => tones([{ f: 440, d: 0.14, v: 0.1, type: 'triangle' }, { f: 880, d: 0.08, v: 0.04, type: 'sine' }]),
  go: () => tones([{ f: 660, d: 0.12, v: 0.1 }, { f: 990, d: 0.4, v: 0.12, delay: 0.08 }, { f: 1320, d: 0.3, v: 0.05, type: 'sine', delay: 0.08 }]),
  join: () => tones([{ f: 660, d: 0.08, type: 'triangle', v: 0.15 }, { f: 990, d: 0.14, type: 'triangle', v: 0.15, delay: 0.08 }]),
  leave: () => tones([{ f: 440, f2: 220, d: 0.22, type: 'triangle', v: 0.12 }]),
  win: () => tones([523, 659, 784, 1047, 1319].map((f, i) => ({ f, d: i === 4 ? 0.6 : 0.2, v: 0.1, delay: i * 0.11, type: 'square' as OscillatorType }))
    .concat([523, 659, 784, 1047, 1319].map((f, i) => ({ f: f / 2, d: 0.2, v: 0.06, delay: i * 0.11, type: 'triangle' as OscillatorType })))),
  lose: () => tones([{ f: 392, d: 0.25, type: 'triangle' }, { f: 330, d: 0.25, type: 'triangle', delay: 0.22 }, { f: 262, f2: 196, d: 0.6, type: 'triangle', delay: 0.44 }]),
  blip: () => !throttled('blip', 40) && tones([{ f: 880, d: 0.04, v: 0.05, type: 'square' }]),
  // platformer
  jump: () => tones([{ f: 300, f2: 700, d: 0.13, v: 0.07 }]),
  land: () => !throttled('land', 80) && noises([{ d: 0.07, v: 0.12, freq: 500 }]),
  coin: () => tones([{ f: 988, d: 0.06, v: 0.07 }, { f: 1319, d: 0.16, v: 0.07, delay: 0.06 }]),
  dash: () => { tones([{ f: 220, f2: 90, d: 0.16, type: 'sawtooth', v: 0.05 }]); noises([{ d: 0.18, v: 0.12, filter: 'bandpass', freq: 2500, freq2: 600, q: 0.8 }]); },
  hit: () => { tones([{ f: 180, f2: 50, d: 0.25, type: 'sawtooth', v: 0.1 }]); noises([{ d: 0.15, v: 0.15, freq: 900 }]); },
  checkpoint: () => tones([{ f: 523, d: 0.09 }, { f: 659, d: 0.09, delay: 0.08 }, { f: 784, d: 0.18, delay: 0.16 }, { f: 1047, d: 0.25, v: 0.05, type: 'sine', delay: 0.16 }]),
  // combat
  punch: () => { noises([{ d: 0.08, v: 0.25, freq: 1800, freq2: 300 }]); tones([{ f: 140, f2: 55, d: 0.12, type: 'sine', v: 0.25 }]); },
  swing: () => !throttled('swing', 60) && noises([{ d: 0.12, v: 0.1, filter: 'bandpass', freq: 1500, freq2: 3500, q: 1.5 }]),
  block: () => { tones([{ f: 1400, d: 0.06, v: 0.06, type: 'square' }, { f: 2100, d: 0.1, v: 0.04, type: 'triangle' }]); noises([{ d: 0.05, v: 0.1, filter: 'highpass', freq: 3000 }]); },
  heavy: () => { noises([{ d: 0.2, v: 0.35, freq: 1200, freq2: 150 }]); tones([{ f: 110, f2: 40, d: 0.25, type: 'sine', v: 0.35 }]); },
  ko: () => { noises([{ d: 0.9, v: 0.35, freq: 2000, freq2: 80 }]); tones([{ f: 220, f2: 30, d: 0.9, type: 'sawtooth', v: 0.12 }]); },
  special: () => { tones([{ f: 200, f2: 1200, d: 0.35, type: 'sawtooth', v: 0.07 }, { f: 400, f2: 2400, d: 0.35, type: 'sine', v: 0.05 }]); noises([{ d: 0.4, v: 0.1, filter: 'bandpass', freq: 800, freq2: 4000 }]); },
  // shooter
  laser: () => !throttled('laser', 55) && tones([{ f: 1400, f2: 300, d: 0.09, type: 'square', v: 0.035 }]),
  enemyShot: () => !throttled('eshot', 90) && tones([{ f: 500, f2: 200, d: 0.12, type: 'sawtooth', v: 0.03 }]),
  explode: (big = false) => !throttled(big ? 'boomB' : 'boom', big ? 0 : 45) && (noises([{ d: big ? 0.9 : 0.4, v: big ? 0.45 : 0.25, freq: big ? 1800 : 2500, freq2: 60 }]), tones([{ f: big ? 90 : 140, f2: 30, d: big ? 0.6 : 0.3, type: 'sine', v: big ? 0.3 : 0.15 }])),
  powerup: () => tones([0, 1, 2, 3, 4].map((i) => ({ f: 440 * Math.pow(1.26, i), d: 0.1, v: 0.06, delay: i * 0.05, type: 'triangle' as OscillatorType }))),
  hurt: () => !throttled('hurt', 120) && (tones([{ f: 300, f2: 120, d: 0.15, type: 'square', v: 0.07 }]), noises([{ d: 0.1, v: 0.12, freq: 1500 }])),
  reload: () => { tones([{ f: 600, d: 0.04, v: 0.05 }, { f: 900, d: 0.05, v: 0.05, delay: 0.18 }]); noises([{ d: 0.05, v: 0.1, filter: 'highpass', freq: 2000, delay: 0.18 }]); },
  empty: () => !throttled('empty', 200) && tones([{ f: 200, d: 0.04, v: 0.05, type: 'square' }]),
  shield: () => { tones([{ f: 300, f2: 900, d: 0.4, type: 'sine', v: 0.12 }]); noises([{ d: 0.5, v: 0.15, filter: 'bandpass', freq: 600, freq2: 3000, q: 2 }]); },
  revive: () => tones([{ f: 392, d: 0.12, type: 'triangle' }, { f: 523, d: 0.12, type: 'triangle', delay: 0.1 }, { f: 784, d: 0.3, type: 'triangle', delay: 0.2 }]),
  wave: () => tones([{ f: 220, d: 0.3, type: 'sawtooth', v: 0.06 }, { f: 277, d: 0.3, type: 'sawtooth', v: 0.06, delay: 0.25 }, { f: 330, d: 0.5, type: 'sawtooth', v: 0.07, delay: 0.5 }]),
  // puzzle / party
  correct: () => tones([{ f: 784, d: 0.08, type: 'triangle', v: 0.12 }, { f: 1175, d: 0.22, type: 'triangle', v: 0.12, delay: 0.07 }]),
  wrong: () => tones([{ f: 180, d: 0.25, type: 'square', v: 0.06 }, { f: 170, d: 0.25, type: 'square', v: 0.06, delay: 0.01 }]),
  lock: () => tones([{ f: 520, d: 0.06, type: 'square', v: 0.05 }]),
  // racing
  lap: () => tones([{ f: 784, d: 0.1 }, { f: 988, d: 0.1, delay: 0.09 }, { f: 1175, d: 0.25, delay: 0.18 }]),
  boost: () => { noises([{ d: 0.5, v: 0.2, filter: 'bandpass', freq: 400, freq2: 2500, q: 1 }]); tones([{ f: 120, f2: 400, d: 0.4, type: 'sawtooth', v: 0.05 }]); },
  skid: () => !throttled('skid', 220) && noises([{ d: 0.22, v: 0.05, filter: 'bandpass', freq: 2200, q: 4 }]),
  bump: () => !throttled('bump', 150) && noises([{ d: 0.1, v: 0.2, freq: 700 }]),
};
