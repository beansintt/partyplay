// Procedural chiptune background music. Each game picks a mood; a lookahead
// scheduler plays drums, bass and an arpeggio built from a chord progression.
// No audio files, no licensing questions.
import { audio } from './sfx';
import { getSettings } from './settings';

export type Mood = 'run' | 'brawl' | 'space' | 'fight' | 'puzzle' | 'race' | 'stadium' | 'frost' | 'temple';

interface Track {
  bpm: number;
  root: number; // midi note
  minor: boolean;
  progression: number[]; // scale degrees (0-based), one per bar
  kick: string; snare: string; hat: string; // 16-step patterns, 'x' = hit
  bass: (number | null)[]; // chord-tone index per 16th (0 root,1 third,2 fifth,3 octave)
  arp: (number | null)[];
  lead: OscillatorType;
}

const TRACKS: Record<Mood, Track> = {
  run: { bpm: 132, root: 60, minor: false, progression: [0, 5, 3, 4], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', bass: [0, null, 0, null, 2, null, 0, null, 0, null, 0, 2, 3, null, 2, null], arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 2, 3, 2], lead: 'square' },
  brawl: { bpm: 140, root: 57, minor: true, progression: [0, 0, 5, 6], kick: 'x..x..x...x..x..', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx', bass: [0, 0, null, 0, null, 0, 2, null, 0, 0, null, 0, 3, null, 2, null], arp: [0, null, 2, null, 3, null, 2, null, 0, null, 2, null, 3, 2, 1, null], lead: 'square' },
  space: { bpm: 118, root: 50, minor: true, progression: [0, 5, 3, 6], kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.', bass: [0, null, null, 0, null, null, 0, null, 2, null, null, 2, null, null, 3, null], arp: [0, 2, 3, 2, 1, 2, 3, 2, 0, 2, 3, 2, 1, 2, 3, 2], lead: 'sawtooth' },
  fight: { bpm: 152, root: 52, minor: true, progression: [0, 3, 5, 4], kick: 'x...x..xx...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: [0, 0, 3, 0, 0, 2, 0, 1, 0, 0, 3, 0, 2, 1, 0, null], arp: [3, null, 2, null, 1, null, 0, null, 3, null, 2, null, 1, 2, 3, null], lead: 'square' },
  puzzle: { bpm: 120, root: 65, minor: false, progression: [0, 3, 4, 3], kick: 'x.....x...x.....', snare: '....x.......x...', hat: '..x...x...x...x.', bass: [0, null, null, null, 2, null, null, null, 3, null, null, null, 2, null, 1, null], arp: [0, null, 1, 2, null, 3, 2, null, 1, null, 2, 3, null, 2, 1, null], lead: 'triangle' },
  stadium: { bpm: 128, root: 57, minor: false, progression: [0, 4, 5, 3], kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: [0, null, 0, 2, null, 0, 3, null, 0, null, 0, 2, null, 3, 2, null], arp: [0, null, 2, null, 3, null, 2, 1, 0, null, 2, null, 3, 3, 2, null], lead: 'square' },
  frost: { bpm: 112, root: 62, minor: false, progression: [0, 5, 3, 4], kick: 'x.......x.......', snare: '........x.......', hat: '..x...x...x...x.', bass: [0, null, null, null, 2, null, null, null, 3, null, null, null, 2, null, null, null], arp: [0, 2, 3, 2, 1, 3, 2, 3, 0, 2, 3, 2, 1, 3, 2, 3], lead: 'triangle' },
  temple: { bpm: 104, root: 50, minor: true, progression: [0, 6, 5, 4], kick: 'x.....x...x.....', snare: '....x.......x...', hat: '..x.....x.x.....', bass: [0, null, null, 0, null, null, 2, null, 0, null, null, 0, null, 3, null, null], arp: [3, null, 2, null, 1, null, 0, null, 3, null, 2, 1, 2, null, null, null], lead: 'triangle' },
  race: { bpm: 164, root: 55, minor: false, progression: [0, 6, 5, 4], kick: 'x...x...x...x...', snare: '....x.......x.x.', hat: 'xxxxxxxxxxxxxxxx', bass: [0, 3, 0, 3, 0, 3, 0, 3, 2, 3, 2, 3, 1, 3, 1, 3], arp: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 0], lead: 'square' },
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class MusicPlayer {
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private track: Track | null = null;
  private gain: GainNode | null = null;
  private intensity = 0; // 0..1, adds layers

  start(mood: Mood) {
    this.stop();
    try {
      const { ctx, out } = audio();
      this.track = TRACKS[mood];
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(out);
      this.step = 0;
      this.nextTime = ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 25);
    } catch { /* no audio */ }
  }

  setIntensity(v: number) { this.intensity = Math.max(0, Math.min(1, v)); }

  pause() { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } }
  resume() {
    if (!this.track || this.timer !== null) return;
    const { ctx } = audio();
    this.nextTime = ctx.currentTime + 0.05;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    this.pause();
    if (this.gain) {
      const g = this.gain;
      try { g.gain.setTargetAtTime(0, audio().ctx.currentTime, 0.1); } catch { /* */ }
      setTimeout(() => g.disconnect(), 600);
    }
    this.gain = null;
    this.track = null;
  }

  private schedule() {
    if (!this.track || !this.gain) return;
    const { ctx } = audio();
    const s = getSettings();
    const target = s.music ? 0.55 * s.masterVolume : 0;
    this.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
    const stepDur = 60 / this.track.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      if (target > 0) this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private chordNote(bar: number, idx: number) {
    const t = this.track!;
    const scale = t.minor ? MINOR : MAJOR;
    const degree = t.progression[bar % t.progression.length];
    const tone = [0, 2, 4, 7][idx];
    const d = degree + tone;
    return t.root + scale[d % 7] + 12 * Math.floor(d / 7);
  }

  private playStep(step: number, time: number, dur: number) {
    const t = this.track!;
    const ctx = audio().ctx;
    const out = this.gain!;
    const i = step % 16;
    const bar = Math.floor(step / 16);
    const osc = (f: number, d: number, type: OscillatorType, v: number, f2?: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, time);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, time + d);
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + d);
      o.connect(g).connect(out);
      o.start(time);
      o.stop(time + d + 0.02);
    };
    const hit = (d: number, v: number, freq: number, type: BiquadFilterType) => {
      const src = ctx.createBufferSource();
      const len = Math.floor(ctx.sampleRate * d);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let k = 0; k < len; k++) data[k] = Math.random() * 2 - 1;
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + d);
      src.connect(f).connect(g).connect(out);
      src.start(time);
    };
    if (t.kick[i] === 'x') osc(150, 0.18, 'sine', 0.5, 40);
    if (t.snare[i] === 'x') hit(0.14, 0.18, 1800, 'bandpass');
    if (t.hat[i] === 'x' && (this.intensity > 0.3 || i % 2 === 0)) hit(0.04, 0.06, 7000, 'highpass');
    const b = t.bass[i];
    if (b !== null) osc(hz(this.chordNote(bar, b) - 24), dur * 1.8, 'triangle', 0.22);
    const a = t.arp[i];
    if (a !== null && (bar % 8 >= 2 || this.intensity > 0.5)) osc(hz(this.chordNote(bar, a) + 12), dur * 0.9, t.lead, 0.035);
  }
}

export const music = new MusicPlayer();
