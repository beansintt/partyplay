import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, dust, makeFxTextures, ring, sparks } from '../fx';
import { TRACKS, type TrackDef } from './tracks';

const LAPS = 3;
const MAX_SPEED = 540, ACCEL = 520, BRAKE = 950, REVERSE_MAX = 150;
const STEER = 2.7;
const OFFROAD_MAX = 0.42;
const BOOST_SPEED = 200, BOOST_MS = 900;
const FINISH_GRACE_MS = 25000;

interface Car {
  info: PublicPlayer;
  sprite: Phaser.GameObjects.Image;
  flame: Phaser.GameObjects.Particles.ParticleEmitter;
  cam: Phaser.Cameras.Scene2D.Camera | null;
  x: number; y: number; angle: number; vx: number; vy: number;
  idx: number; lap: number; halfway: boolean;
  finished: boolean; finishMs: number; place: number;
  driftMs: number; boostUntil: number; wasDrifting: boolean;
  offroad: boolean; wrongWay: number; connected: boolean;
  lookX: number; lookY: number;
  lastSkid: { x: number; y: number }[] | null;
  bestLapMs: number; lapStart: number;
}

class RaceScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  track!: TrackDef;
  path: Phaser.Math.Vector2[] = [];
  N = 0;
  cars = new Map<string, Car>();
  skids!: Phaser.GameObjects.Graphics;
  skidCount = 0;
  overview: Phaser.Cameras.Scene2D.Camera | null = null;
  started = false;
  ended = false;
  elapsed = 0;
  firstFinishAt = 0;
  nextPlace = 1;
  hud!: HTMLDivElement;
  hudTimer = 0;
  bounds = { w: 3200, h: 2100 };

  constructor() { super('mini-racers'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  // ---------- art ----------
  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    PLAYER_COLORS.forEach((hex, i) => {
      const c = Phaser.Display.Color.HexStringToColor(hex).color;
      const dark = Phaser.Display.Color.IntegerToColor(c).darken(30).color;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(3, 5, 46, 26, 8);
      g.fillStyle(0x0b1020).fillRect(6, 0, 11, 5).fillRect(32, 0, 11, 5).fillRect(6, 29, 11, 5).fillRect(32, 29, 11, 5);
      g.fillStyle(c).fillRoundedRect(0, 3, 48, 28, 8);
      g.fillStyle(dark).fillRoundedRect(4, 7, 14, 20, 4);
      g.fillStyle(0x0b1020).fillRoundedRect(22, 7, 14, 20, 5);
      g.fillStyle(0x6bc9f3, 0.5).fillRoundedRect(25, 9, 8, 16, 3);
      g.fillStyle(0xffffff, 0.3).fillRect(4, 5, 40, 3);
      g.fillStyle(0xfff6c8).fillRect(45, 6, 3, 6).fillRect(45, 22, 3, 6);
      g.fillStyle(0xf25f5c).fillRect(0, 7, 2, 5).fillRect(0, 22, 2, 5);
      g.generateTexture(`car${i}`, 50, 34);
      g.clear();
    });
    // tree
    g.fillStyle(0x000000, 0.3).fillCircle(26, 28, 22);
    g.fillStyle(0x1f4a2e).fillCircle(22, 22, 22);
    g.fillStyle(0x2c6a40).fillCircle(18, 18, 14);
    g.fillStyle(0x3b8a52).fillCircle(15, 14, 6);
    g.generateTexture('tree', 50, 50);
    g.clear();
    // tire stack
    for (const [x, y] of [[8, 8], [24, 8], [16, 22]]) { g.fillStyle(0x111111).fillCircle(x, y, 8); g.fillStyle(0x333333).fillCircle(x, y, 4); }
    g.generateTexture('tires', 32, 32);
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.makeTextures();
    this.track = Phaser.Utils.Array.GetRandom(TRACKS);
    const spline = new Phaser.Curves.Spline(this.track.points.map(([x, y]) => new Phaser.Math.Vector2(x, y)).concat([new Phaser.Math.Vector2(...this.track.points[0])]));
    this.path = spline.getSpacedPoints(420).slice(0, -1);
    this.N = this.path.length;
    this.cameras.main.setBackgroundColor(this.track.grass);
    this.drawTrack();
    this.skids = this.add.graphics().setDepth(2);
    this.ctx.players.forEach((p) => this.handleJoin(p));
    this.hud = document.createElement('div');
    this.hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#EEF2FF;z-index:5';
    this.ctx.parent.appendChild(this.hud);
    this.layoutCameras();
    this.scale.on('resize', () => this.layoutCameras());
    this.onReady();
  }

  drawTrack() {
    const g = this.add.graphics().setDepth(0);
    const W = this.track.width;
    // grass texture speckles
    for (let i = 0; i < 900; i++) g.fillStyle(Phaser.Display.Color.IntegerToColor(this.track.grass).lighten(Phaser.Math.Between(3, 10)).color, 0.6).fillCircle(Phaser.Math.Between(-200, this.bounds.w), Phaser.Math.Between(-200, this.bounds.h), Phaser.Math.Between(2, 6));
    const loop = [...this.path, this.path[0]];
    const stroke = (w: number, color: number, alpha = 1) => { g.lineStyle(w, color, alpha); g.beginPath(); g.moveTo(loop[0].x, loop[0].y); for (const p of loop) g.lineTo(p.x, p.y); g.closePath(); g.strokePath(); };
    stroke(W + 90, 0x0b1020, 0.25); // runoff shadow
    stroke(W + 60, 0x6b5a3e); // gravel run-off
    stroke(W + 22, 0xeef2ff); // curb base
    stroke(W, 0x2a3045); // asphalt
    stroke(W - 30, 0x2e3550, 0.6);
    // curbs: red stripes along both edges
    for (let i = 0; i < this.N; i += 2) {
      if ((i / 2) % 2) continue;
      const a = this.path[i], b = this.path[(i + 2) % this.N];
      const n = new Phaser.Math.Vector2(-(b.y - a.y), b.x - a.x).normalize();
      for (const side of [1, -1]) {
        const o = (W / 2 + 5) * side;
        g.lineStyle(11, 0xf25f5c).lineBetween(a.x + n.x * o, a.y + n.y * o, b.x + n.x * o, b.y + n.y * o);
      }
    }
    // centre dashes
    for (let i = 0; i < this.N; i += 6) {
      const a = this.path[i], b = this.path[(i + 2) % this.N];
      g.lineStyle(4, 0xeef2ff, 0.35).lineBetween(a.x, a.y, b.x, b.y);
    }
    // start/finish checker
    const p0 = this.path[0], p1 = this.path[1];
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const checker = this.add.container(p0.x, p0.y).setRotation(ang).setDepth(1);
    for (let r = 0; r < Math.ceil(W / 14); r++) for (let c = 0; c < 2; c++) checker.add(this.add.rectangle(c * 14 - 7, -W / 2 + r * 14 + 7, 14, 14, (r + c) % 2 ? 0x0b1020 : 0xeef2ff));
    // gantry + grandstand
    const n = new Phaser.Math.Vector2(-Math.sin(ang), Math.cos(ang));
    this.add.rectangle(p0.x - n.x * (W / 2 + 160), p0.y - n.y * (W / 2 + 160), 360, 90, 0x1c2742).setRotation(ang).setDepth(1).setStrokeStyle(4, 0x26324f);
    for (let k = 0; k < 24; k++) this.add.circle(p0.x - n.x * (W / 2 + 160) + Math.cos(ang) * (k * 14 - 160), p0.y - n.y * (W / 2 + 160) + Math.sin(ang) * (k * 14 - 160) + (k % 2) * 10 - 10, 5, Phaser.Display.Color.HexStringToColor(PLAYER_COLORS[k % 4]).color).setDepth(1);
    // trees & tires away from the road
    const minD = W / 2 + 90;
    for (let i = 0; i < 260; i++) {
      const x = Phaser.Math.Between(-150, this.bounds.w), y = Phaser.Math.Between(-150, this.bounds.h);
      if (this.distToTrack(x, y).d < minD + 30) continue;
      this.add.image(x, y, 'tree').setDepth(20).setScale(Phaser.Math.FloatBetween(0.8, 1.5)).setRotation(Math.random() * 6);
    }
    for (let i = 0; i < this.N; i += 35) {
      const a = this.path[i], b = this.path[(i + 4) % this.N], c = this.path[(i + 8) % this.N];
      const turn = Phaser.Math.Angle.Wrap(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
      if (Math.abs(turn) < 0.12) continue;
      const nn = new Phaser.Math.Vector2(-(b.y - a.y), b.x - a.x).normalize().scale(-Math.sign(turn) * (W / 2 + 70));
      this.add.image(b.x + nn.x, b.y + nn.y, 'tires').setDepth(3);
    }
  }

  /** Nearest path point; searches a window around `hint` when given. */
  distToTrack(x: number, y: number, hint?: number) {
    let best = 0, bd = Infinity;
    const N = this.N;
    if (hint === undefined) { for (let i = 0; i < N; i += 2) { const d = (this.path[i].x - x) ** 2 + (this.path[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } } }
    else for (let k = -25; k <= 25; k++) { const i = (hint + k + N) % N; const d = (this.path[i].x - x) ** 2 + (this.path[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    return { i: best, d: Math.sqrt(bd) };
  }

  // ---------- players ----------
  handleJoin(info: PublicPlayer) {
    if (this.cars.has(info.id) || this.cars.size >= 4) return;
    const k = info.slot % 4;
    const gi = (this.N - 4 - Math.floor(k / 2) * 5 + this.N) % this.N;
    const a = this.path[gi], b = this.path[(gi + 1) % this.N];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const n = new Phaser.Math.Vector2(-Math.sin(ang), Math.cos(ang)).scale(k % 2 ? 38 : -38);
    const x = a.x + n.x, y = a.y + n.y;
    const sprite = this.add.image(x, y, `car${k}`).setDepth(10).setRotation(ang);
    const flame = this.add.particles(0, 0, 'fx-dot', { lifespan: 220, frequency: 18, speed: { min: 40, max: 120 }, scale: { start: 0.9, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0x6bc9f3, 0xb8f36b, 0xffffff], blendMode: Phaser.BlendModes.ADD, emitting: false }).setDepth(9);
    const car: Car = {
      info, sprite, flame, cam: null, x, y, angle: ang, vx: 0, vy: 0, idx: gi, lap: 0, halfway: true, finished: false, finishMs: 0, place: 0,
      driftMs: 0, boostUntil: 0, wasDrifting: false, offroad: false, wrongWay: 0, connected: info.connected, lookX: 0, lookY: 0, lastSkid: null, bestLapMs: 0, lapStart: 0,
    };
    this.cars.set(info.id, car);
    if (this.hud) this.layoutCameras();
  }
  handleLeave(pid: string) {
    const c = this.cars.get(pid);
    if (!c) return;
    c.sprite.destroy(); c.flame.destroy();
    if (c.cam) this.cameras.remove(c.cam);
    this.cars.delete(pid);
    this.inputs.clear(pid);
    this.layoutCameras();
  }
  handleConnection(pid: string, connected: boolean) { this.inputs.clear(pid); const c = this.cars.get(pid); if (c) { c.connected = connected; c.sprite.setAlpha(connected ? 1 : 0.5); } }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  /** Split-screen: one camera per car, adapting to the player count. */
  layoutCameras() {
    const W = this.scale.width, H = this.scale.height;
    const list = [...this.cars.values()].sort((a, b) => a.info.slot - b.info.slot);
    for (const c of list) if (c.cam && c.cam !== this.cameras.main) { this.cameras.remove(c.cam); }
    if (this.overview) { this.cameras.remove(this.overview); this.overview = null; }
    const n = list.length;
    const rects: [number, number, number, number][] =
      n <= 1 ? [[0, 0, W, H]] :
      n === 2 ? [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]] :
      [[0, 0, W / 2, H / 2], [W / 2, 0, W / 2, H / 2], [0, H / 2, W / 2, H / 2], [W / 2, H / 2, W / 2, H / 2]];
    list.forEach((c, i) => {
      const [x, y, w, h] = rects[i];
      const cam = i === 0 ? this.cameras.main : this.cameras.add(x, y, w, h);
      cam.setViewport(x, y, w, h);
      cam.setBackgroundColor(this.track.grass);
      cam.setZoom(Math.max(0.55, Math.min(w, h) / 620));
      cam.centerOn(c.x, c.y);
      c.cam = cam;
    });
    if (n === 3) {
      const [x, y, w, h] = rects[3];
      this.overview = this.cameras.add(x, y, w, h).setBackgroundColor(0x0b1020);
      this.overview.setZoom(Math.min(w / (this.bounds.w + 200), h / (this.bounds.h + 200)));
      this.overview.centerOn(this.bounds.w / 2 - 100, this.bounds.h / 2 - 100);
    }
    this.renderHud(true);
  }

  begin() { this.started = true; for (const c of this.cars.values()) c.lapStart = 0; }

  // ---------- loop ----------
  update(_t: number, delta: number) {
    const dt = Math.min(delta, 34) / 1000;
    const now = this.time.now;
    if (this.started && !this.ended) this.elapsed += delta;
    for (const c of this.cars.values()) this.drive(c, dt, now);
    this.collideCars();
    for (const c of this.cars.values()) {
      c.sprite.setPosition(c.x, c.y).setRotation(c.angle);
      if (c.cam) {
        const sp = Math.hypot(c.vx, c.vy);
        c.lookX = Phaser.Math.Linear(c.lookX, (c.vx / MAX_SPEED) * 160, 0.05);
        c.lookY = Phaser.Math.Linear(c.lookY, (c.vy / MAX_SPEED) * 160, 0.05);
        const mid = c.cam.midPoint;
        c.cam.centerOn(Phaser.Math.Linear(mid.x, c.x + c.lookX, 0.2), Phaser.Math.Linear(mid.y, c.y + c.lookY, 0.2));
        const baseZ = Math.max(0.55, Math.min(c.cam.width, c.cam.height) / 620);
        c.cam.setZoom(Phaser.Math.Linear(c.cam.zoom, baseZ * (1.08 - (sp / MAX_SPEED) * 0.2), 0.04));
      }
    }
    this.checkEnd(now);
    this.hudTimer += delta;
    if (this.hudTimer > 100) { this.hudTimer = 0; this.renderHud(false); }
  }

  drive(c: Car, dt: number, now: number) {
    const pid = c.info.id;
    const active = this.started && !this.ended && !c.finished && c.connected;
    const left = active && this.inputs.down(pid, 'left');
    const right = active && this.inputs.down(pid, 'right');
    const gas = active && this.inputs.down(pid, 'gas');
    const brake = active && this.inputs.down(pid, 'brake');
    const drift = active && this.inputs.down(pid, 'drift');
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    let fwd = c.vx * fx + c.vy * fy;
    let lat = -c.vx * fy + c.vy * fx;
    const near = this.distToTrack(c.x, c.y, c.idx);
    c.offroad = near.d > this.track.width / 2 + 8;
    const boosting = now < c.boostUntil;
    const maxF = (c.offroad ? MAX_SPEED * OFFROAD_MAX : MAX_SPEED) + (boosting ? BOOST_SPEED : 0);

    if (gas) fwd += ACCEL * dt * (boosting ? 1.6 : 1);
    else if (brake) fwd -= (fwd > 0 ? BRAKE : ACCEL * 0.5) * dt;
    else fwd *= Math.pow(c.finished ? 0.4 : 0.7, dt);
    if (boosting) fwd = Math.max(fwd, MAX_SPEED * 0.9);
    fwd = Phaser.Math.Clamp(fwd, -REVERSE_MAX, maxF);
    if (c.offroad && fwd > maxF * 0.98) fwd *= Math.pow(0.2, dt);

    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    const speedFactor = Phaser.Math.Clamp(Math.abs(fwd) / 160, 0, 1);
    const drifting = drift && steer !== 0 && fwd > 220 && !c.offroad;
    c.angle += steer * STEER * (drifting ? 1.35 : 1) * speedFactor * Math.sign(fwd || 1) * dt;
    // tyre grip: lateral velocity bleeds off fast normally, slowly when drifting
    lat *= Math.pow(drifting ? 0.35 : 0.002, dt);
    if (drifting) lat += steer * -fwd * 0.9 * dt; // slide outward

    const nfx = Math.cos(c.angle), nfy = Math.sin(c.angle);
    c.vx = nfx * fwd - nfy * lat;
    c.vy = nfy * fwd + nfx * lat;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.x = Phaser.Math.Clamp(c.x, -100, this.bounds.w);
    c.y = Phaser.Math.Clamp(c.y, -100, this.bounds.h);

    // drift charge -> boost
    if (drifting) {
      c.driftMs += dt * 1000;
      this.skid(c);
      sfx.skid();
      if (c.driftMs > 700) c.flame.setParticleTint(c.driftMs > 1400 ? 0xf3c96b : 0x6bc9f3);
    } else {
      if (c.wasDrifting && c.driftMs > 700) {
        c.boostUntil = now + (c.driftMs > 1400 ? BOOST_MS * 1.5 : BOOST_MS);
        sfx.boost();
        ring(this, c.x, c.y, c.driftMs > 1400 ? 0xf3c96b : 0x6bc9f3, 1.6, 300);
        this.ctx.signal(pid, 'vibrate', { ms: 80 });
      }
      c.driftMs = 0;
      c.lastSkid = null;
    }
    c.wasDrifting = drifting;
    // effects
    const rearX = c.x - nfx * 26, rearY = c.y - nfy * 26;
    if (boosting) { c.flame.emitParticleAt(rearX, rearY, 2); }
    else if (drifting && c.driftMs > 700) c.flame.emitParticleAt(rearX, rearY, 1);
    if (c.offroad && Math.abs(fwd) > 80 && Math.random() < 0.5) dust(this, rearX, rearY, 0x8a7a56, 2, Phaser.Math.RadToDeg(c.angle) + 180);

    // progress / laps
    const prev = c.idx;
    c.idx = near.i;
    const N = this.N;
    if (Math.abs(c.idx - N / 2) < 20) c.halfway = true;
    if (prev > N - 40 && c.idx < 40 && c.halfway) {
      c.halfway = false;
      const lapMs = this.elapsed - c.lapStart;
      if (c.lap > 0 && (!c.bestLapMs || lapMs < c.bestLapMs)) c.bestLapMs = lapMs;
      c.lapStart = this.elapsed;
      c.lap++;
      if (c.lap > LAPS) this.finishCar(c);
      else if (c.lap > 1) {
        sfx.lap();
        this.ctx.signal(pid, 'toast', { text: c.lap === LAPS ? 'Final lap!' : `Lap ${c.lap}/${LAPS}` });
      }
    } else if (prev < 40 && c.idx > N - 40 && c.lap > 0) { /* reversed over the line */ }
    // wrong-way detection
    const a = this.path[c.idx], b = this.path[(c.idx + 3) % N];
    const trackAng = Math.atan2(b.y - a.y, b.x - a.x);
    const facingBack = Math.cos(Phaser.Math.Angle.Wrap(c.angle - trackAng)) < -0.3 && fwd > 60;
    c.wrongWay = facingBack ? c.wrongWay + dt : 0;
  }

  skid(c: Car) {
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    const pts = [-1, 1].map((s) => ({ x: c.x - fx * 18 - fy * 12 * s, y: c.y - fy * 18 + fx * 12 * s }));
    if (c.lastSkid) {
      pts.forEach((p, k) => this.skids.lineStyle(5, 0x0b1020, 0.35).lineBetween(c.lastSkid![k].x, c.lastSkid![k].y, p.x, p.y));
      this.skidCount++;
      if (this.skidCount > 2500) { this.skids.clear(); this.skidCount = 0; }
    }
    c.lastSkid = pts;
  }

  collideCars() {
    const list = [...this.cars.values()];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 40) {
        const nx = dx / d, ny = dy / d, push = (40 - d) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.6; a.vy += ny * rel * 0.6; b.vx -= nx * rel * 0.6; b.vy -= ny * rel * 0.6;
          if (rel < -80) { sfx.bump(); sparks(this, a.x + dx / 2, a.y + dy / 2, 0xf3c96b, Phaser.Math.RadToDeg(Math.atan2(ny, nx)) + 90, 80, 8, 260); this.ctx.signal(a.info.id, 'vibrate', { ms: 50 }); this.ctx.signal(b.info.id, 'vibrate', { ms: 50 }); }
        }
      }
    }
  }

  finishCar(c: Car) {
    c.finished = true;
    c.finishMs = this.elapsed;
    c.place = this.nextPlace++;
    if (!this.firstFinishAt) this.firstFinishAt = this.time.now;
    sfx.win();
    burst(this, c.x, c.y, PLAYER_COLORS[c.info.slot % 4], { count: 50, speed: 420, life: 1000 });
    this.ctx.signal(c.info.id, 'toast', { text: `Finished ${ordinal(c.place)}!` });
    music.setIntensity(1);
  }

  standings() {
    return [...this.cars.values()].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return a.place - b.place;
      const pa = a.lap * this.N + a.idx, pb = b.lap * this.N + b.idx;
      return pb - pa;
    });
  }

  checkEnd(now: number) {
    if (!this.started || this.ended) return;
    const list = [...this.cars.values()];
    const racing = list.filter((c) => !c.finished && c.connected);
    if ((list.some((c) => c.finished) && racing.length === 0) || (this.firstFinishAt && now - this.firstFinishAt > FINISH_GRACE_MS) || this.elapsed > 6 * 60_000) {
      this.ended = true;
      const order = this.standings();
      const bonus = [150, 90, 50, 20];
      this.time.delayedCall(1500, () => this.ctx.finish(order.map((c, i) => ({
        playerId: c.info.id, place: i + 1, score: (c.finished ? bonus[i] ?? 0 : 0) + Math.min(LAPS, Math.max(0, c.lap - 1)) * 20 + (c.bestLapMs ? Math.max(0, Math.round(60 - c.bestLapMs / 1000)) : 0),
        timeMs: c.finished ? Math.round(c.finishMs) : undefined, stats: { bestLapMs: Math.round(c.bestLapMs) },
      }))));
    }
  }

  renderHud(force: boolean) {
    if (!this.hud) return;
    const order = this.standings();
    const remaining = this.firstFinishAt && !this.ended ? Math.max(0, Math.ceil((FINISH_GRACE_MS - (this.time.now - this.firstFinishAt)) / 1000)) : null;
    const W = this.scale.width, H = this.scale.height;
    let html = '';
    for (const c of this.cars.values()) {
      if (!c.cam) continue;
      const col = PLAYER_COLORS[c.info.slot % 4];
      const pos = order.indexOf(c) + 1;
      const speed = Math.round(Math.hypot(c.vx, c.vy) / 4);
      const charge = Math.min(1, c.driftMs / 1400);
      const v = c.cam;
      html += `<div style="position:absolute;left:${v.x}px;top:${v.y}px;width:${v.width}px;height:${v.height}px;box-shadow:inset 0 0 0 3px #0b1020${this.cars.size > 1 ? `,inset 0 0 0 5px ${col}55` : ''}">
        <div style="position:absolute;top:12px;left:14px;display:flex;gap:10px;align-items:flex-end">
          <div style="font:700 44px/1 'Space Grotesk',sans-serif;color:${col};text-shadow:0 3px 0 #0b1020">${c.finished ? ordinal(c.place) : ordinal(pos)}</div>
          <div style="font-size:12px;color:#9BA8C3;line-height:1.3"><b style="color:#EEF2FF;font-size:14px">${esc(c.info.name)}</b><br>LAP <b style="color:#EEF2FF">${Math.min(LAPS, Math.max(1, c.lap))}</b>/${LAPS}</div>
        </div>
        <div style="position:absolute;bottom:12px;right:14px;text-align:right">
          <div style="font:700 30px/1 'Space Grotesk',sans-serif">${speed}<span style="font-size:12px;color:#9BA8C3"> km/h</span></div>
          <div style="margin-top:6px;width:120px;height:6px;border-radius:6px;background:#26324F;overflow:hidden"><div style="height:100%;width:${charge * 100}%;background:${charge >= 1 ? '#F3C96B' : charge >= 0.5 ? '#6BC9F3' : '#9BA8C3'}"></div></div>
          <div style="font-size:10px;color:#9BA8C3;margin-top:2px">DRIFT BOOST</div>
        </div>
        ${c.wrongWay > 0.8 ? `<div style="position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);font:700 34px 'Space Grotesk',sans-serif;color:#F25F5C;text-shadow:0 3px 0 #0b1020">WRONG WAY</div>` : ''}
        ${c.finished ? `<div style="position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);font:700 38px 'Space Grotesk',sans-serif;color:${col};text-shadow:0 3px 0 #0b1020">FINISHED ${ordinal(c.place)}</div>` : ''}
        ${!c.connected ? `<div style="position:absolute;inset:0;display:grid;place-items:center;background:#0b102099;font-weight:700">Reconnecting…</div>` : ''}
      </div>`;
    }
    html += `<div style="position:absolute;top:${this.cars.size >= 3 ? H / 2 - 16 : 12}px;left:${W / 2}px;transform:translateX(-50%);background:#0b1020e6;border:1px solid #26324F;border-radius:10px;padding:4px 12px;font:700 14px 'Space Grotesk',sans-serif;white-space:nowrap">
      ${esc(this.track.name)} · ${fmt(this.elapsed)}${remaining !== null ? ` · <span style="color:#F3C96B">ends in ${remaining}s</span>` : ''}</div>`;
    if (this.overview) html += `<div style="position:absolute;left:${this.overview.x + 12}px;top:${this.overview.y + 10}px;font:700 13px Inter;color:#9BA8C3">TRACK MAP</div>`;
    if (force || html !== this.hud.innerHTML) this.hud.innerHTML = html;
  }

  cleanup() { this.hud?.remove(); }
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const MiniRacers: GameModule = { create: (ctx) => bootScene(ctx, new RaceScene(), 'mini-racers') };
export default MiniRacers;
