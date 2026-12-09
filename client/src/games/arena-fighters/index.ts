import Phaser from 'phaser';
import type { PlayerInput, PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, dust, flash, floatText, hitStop, makeFxTextures, ring, sparks } from '../fx';

const W = 1280, H = 720, FLOOR = 610, LEFT = 70, RIGHT = W - 70;
const GRAV = 2300;
const ROUND_MS = 60_000;
const WINS = 2;

interface CharDef { name: string; body: number; dark: number; accent: number; speed: number; jump: number; hp: number; power: number; special: 'bolt' | 'quake' }
const CHARS: CharDef[] = [
  { name: 'VOLT', body: 0xb8f36b, dark: 0x6fa83a, accent: 0x6bc9f3, speed: 310, jump: 860, hp: 100, power: 1, special: 'bolt' },
  { name: 'BRICK', body: 0xf37b6b, dark: 0xb04f42, accent: 0xf3c96b, speed: 235, jump: 760, hp: 115, power: 1.25, special: 'quake' },
];

type MoveId = 'jab1' | 'jab2' | 'heavy' | 'sweep' | 'air' | 'special';
interface Move { dur: number; active: [number, number]; dmg: number; range: number; height: [number, number]; knock: number; stun: number; lift?: number; knockdown?: boolean }
const MOVES: Record<MoveId, Move> = {
  jab1: { dur: 220, active: [60, 130], dmg: 5, range: 82, height: [-120, -70], knock: 120, stun: 230 },
  jab2: { dur: 240, active: [60, 140], dmg: 6, range: 86, height: [-120, -70], knock: 160, stun: 260 },
  heavy: { dur: 420, active: [150, 260], dmg: 12, range: 100, height: [-110, -40], knock: 560, stun: 520, lift: 420 },
  sweep: { dur: 380, active: [110, 220], dmg: 8, range: 105, height: [-40, 0], knock: 220, stun: 600, knockdown: true },
  air: { dur: 360, active: [60, 300], dmg: 9, range: 80, height: [-80, 0], knock: 300, stun: 380 },
  special: { dur: 420, active: [160, 180], dmg: 0, range: 0, height: [0, 0], knock: 0, stun: 0 },
};

type State = 'idle' | 'walk' | 'jump' | 'crouch' | 'attack' | 'block' | 'hurt' | 'down' | 'ko' | 'win';

interface Fighter {
  info: PublicPlayer;
  def: CharDef;
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  parts: Record<'torso' | 'head' | 'fa' | 'ba' | 'fl' | 'bl', Phaser.GameObjects.Container>;
  shadow: Phaser.GameObjects.Ellipse;
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  state: State;
  stateT: number;
  move: MoveId | null;
  moveHit: boolean;
  comboStep: number;
  comboWindowUntil: number;
  hp: number; shownHp: number;
  meter: number;
  wins: number;
  stunUntil: number;
  comboCount: number;
  comboTimer: number;
  dmgDealt: number;
  connected: boolean;
  grounded: boolean;
}

interface Projectile { owner: Fighter; obj: Phaser.GameObjects.Container; x: number; y: number; vx: number; kind: 'bolt' | 'quake'; trail?: Phaser.GameObjects.Particles.ParticleEmitter }

class FightScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  hudG!: Phaser.GameObjects.Graphics;
  timerText!: Phaser.GameObjects.Text;
  nameTexts: Phaser.GameObjects.Text[] = [];
  comboTexts: Phaser.GameObjects.Text[] = [];
  banner!: Phaser.GameObjects.Text;
  sub!: Phaser.GameObjects.Text;
  round = 0;
  roundTime = ROUND_MS;
  live = false;
  ended = false;
  crowd: Phaser.GameObjects.Arc[] = [];

  constructor() { super('arena-fighters'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  create() {
    makeFxTextures(this);
    this.drawStage();
    this.ctx.players.slice(0, 2).forEach((p) => this.handleJoin(p));
    this.hudG = this.add.graphics().setDepth(80);
    this.timerText = this.add.text(W / 2, 52, '60', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '44px', fontStyle: 'bold', color: '#EEF2FF', stroke: '#0b1020', strokeThickness: 8 }).setOrigin(0.5).setDepth(81);
    this.banner = this.add.text(W / 2, H * 0.38, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '96px', fontStyle: 'bold', color: '#EEF2FF', stroke: '#0b1020', strokeThickness: 14 }).setOrigin(0.5).setDepth(90);
    this.sub = this.add.text(W / 2, H * 0.38 + 80, '', { fontFamily: 'Inter, sans-serif', fontSize: '24px', fontStyle: 'bold', color: '#9BA8C3', stroke: '#0b1020', strokeThickness: 6 }).setOrigin(0.5).setDepth(90);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.drawHud();
    this.onReady();
  }

  fit() {
    const cam = this.cameras.main;
    cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H));
    cam.centerOn(W / 2, H / 2);
  }

  drawStage() {
    this.cameras.main.setBackgroundColor('#0b1020');
    const g = this.add.graphics().setDepth(-20);
    // back wall gradient bands
    for (let i = 0; i < 12; i++) g.fillStyle(Phaser.Display.Color.GetColor(14 + i, 20 + i * 1.5, 38 + i * 2), 1).fillRect(-200, i * 50, W + 400, 52);
    // stadium light beams
    [[200, 0x6bc9f3], [640, 0xb8f36b], [1080, 0xf37b6b]].forEach(([x, c], i) => {
      const beam = this.add.triangle(x, 0, 0, 0, -160, FLOOR, 160, FLOOR, c, 0.06).setOrigin(0, 0).setDepth(-18).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: beam, angle: { from: -6, to: 6 }, duration: 3000 + i * 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.add.image(x, 8, 'fx-dot').setTint(c).setScale(3).setAlpha(0.8).setDepth(-17).setBlendMode(Phaser.BlendModes.ADD);
    });
    // crowd silhouettes
    for (let i = 0; i < 70; i++) {
      const x = (i / 70) * (W + 100) - 50 + Phaser.Math.Between(-6, 6);
      const y = FLOOR - 170 + (i % 3) * 18;
      const head = this.add.circle(x, y, 11, 0x141d33).setDepth(-15);
      this.add.rectangle(x, y + 30, 26, 40, 0x141d33).setDepth(-15);
      this.crowd.push(head);
    }
    // barrier + floor
    g.fillStyle(0x1c2742).fillRect(-200, FLOOR - 120, W + 400, 26);
    g.fillStyle(0x6384a5, 0.5).fillRect(-200, FLOOR - 120, W + 400, 3);
    const fl = this.add.graphics().setDepth(-14);
    fl.fillStyle(0x1c2742).fillRect(-200, FLOOR, W + 400, H - FLOOR + 200);
    fl.fillStyle(0x26324f).fillRect(-200, FLOOR, W + 400, 6);
    for (let x = -200; x < W + 200; x += 80) fl.lineStyle(2, 0x26324f, 0.6).lineBetween(x, FLOOR + 6, W / 2 + (x - W / 2) * 1.6, H + 60);
    fl.fillStyle(0xb8f36b, 0.08).fillEllipse(W / 2, FLOOR + 50, 700, 60);
  }

  // ---------- fighters ----------
  buildFighter(def: CharDef) {
    const limb = (w: number, h: number, color: number, pivotTop = true) => {
      const c = this.add.container(0, 0);
      const r = this.add.rectangle(0, pivotTop ? h / 2 : -h / 2, w, h, color).setStrokeStyle(3, 0x0b1020);
      c.add(r);
      return c;
    };
    const body = this.add.container(0, 0);
    const bl = limb(16, 48, def.dark); bl.setPosition(-6, -48);
    const ba = limb(14, 44, def.dark); ba.setPosition(-8, -98);
    const fl = limb(16, 48, def.body); fl.setPosition(6, -48);
    const fa = limb(14, 44, def.body); fa.setPosition(10, -98);
    fa.add(this.add.rectangle(0, 46, 18, 16, def.accent).setStrokeStyle(3, 0x0b1020)); // glove
    ba.add(this.add.rectangle(0, 46, 18, 16, Phaser.Display.Color.IntegerToColor(def.accent).darken(25).color).setStrokeStyle(3, 0x0b1020));
    const torso = this.add.container(0, -48);
    torso.add(this.add.rectangle(0, -26, 40, 56, def.body).setStrokeStyle(3, 0x0b1020));
    torso.add(this.add.rectangle(0, -6, 40, 10, def.accent).setStrokeStyle(2, 0x0b1020)); // belt
    torso.add(this.add.rectangle(-6, -38, 18, 8, 0xffffff, 0.25));
    const head = this.add.container(2, -124);
    head.add(this.add.rectangle(0, 0, 34, 32, def.body).setStrokeStyle(3, 0x0b1020));
    head.add(this.add.rectangle(0, -8, 36, 8, def.accent).setStrokeStyle(2, 0x0b1020)); // headband
    head.add(this.add.rectangle(9, 3, 6, 8, 0x0b1020));
    head.add(this.add.rectangle(10, 2, 2, 3, 0xffffff));
    body.add([ba, bl, torso, head, fl, fa]);
    return { body, parts: { torso, head, fa, ba, fl, bl } };
  }

  handleJoin(info: PublicPlayer) {
    if (this.fighters.length >= 2 || this.fighters.some((f) => f.info.id === info.id)) return;
    const idx = this.fighters.length;
    const def = CHARS[idx];
    const { body, parts } = this.buildFighter(def);
    const root = this.add.container(0, 0, [body]).setDepth(10);
    const shadow = this.add.ellipse(0, FLOOR + 4, 90, 16, 0x000000, 0.4).setDepth(5);
    const f: Fighter = {
      info, def, root, body, parts, shadow, x: idx === 0 ? 380 : W - 380, y: FLOOR, vx: 0, vy: 0, facing: idx === 0 ? 1 : -1,
      state: 'idle', stateT: 0, move: null, moveHit: false, comboStep: 0, comboWindowUntil: 0, hp: def.hp, shownHp: def.hp, meter: 0, wins: 0,
      stunUntil: 0, comboCount: 0, comboTimer: 0, dmgDealt: 0, connected: info.connected, grounded: true,
    };
    this.fighters.push(f);
    this.nameTexts.push(this.add.text(idx === 0 ? 60 : W - 60, 22, `${info.name} · ${def.name}`, { fontFamily: 'Inter, sans-serif', fontSize: '18px', fontStyle: 'bold', color: `#${def.body.toString(16)}`, stroke: '#0b1020', strokeThickness: 5 }).setOrigin(idx === 0 ? 0 : 1, 0).setDepth(81));
    this.comboTexts.push(this.add.text(idx === 0 ? 70 : W - 70, 160, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '34px', fontStyle: 'bold', color: '#F3C96B', stroke: '#0b1020', strokeThickness: 8 }).setOrigin(idx === 0 ? 0 : 1, 0).setDepth(81));
    this.pose(f, 0);
  }
  handleLeave(pid: string) {
    const f = this.fighters.find((x) => x.info.id === pid);
    if (!f) return;
    this.inputs.clear(pid);
    if (!this.ended && this.live) { const other = this.fighters.find((x) => x !== f); if (other) { other.wins = WINS; this.finish(); } }
  }
  handleConnection(pid: string, connected: boolean) {
    this.inputs.clear(pid);
    const f = this.fighters.find((x) => x.info.id === pid);
    if (f) { f.connected = connected; f.root.setAlpha(connected ? 1 : 0.5); }
  }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  begin() { this.startRound(); }

  startRound() {
    this.round++;
    this.roundTime = ROUND_MS;
    this.fighters.forEach((f, i) => {
      Object.assign(f, { x: i === 0 ? 380 : W - 380, y: FLOOR, vx: 0, vy: 0, facing: i === 0 ? 1 : -1, state: 'idle', move: null, hp: f.def.hp, shownHp: f.def.hp, stunUntil: 0, comboCount: 0 });
      f.root.setRotation(0);
      f.body.setScale(1);
    });
    this.projectiles.forEach((p) => { p.trail?.destroy(); p.obj.destroy(); });
    this.projectiles = [];
    this.banner.setText(`ROUND ${this.round}`).setScale(0.5).setAlpha(0).setColor('#EEF2FF');
    this.sub.setText('');
    this.tweens.add({ targets: this.banner, scale: 1, alpha: 1, duration: 300, ease: 'Back.out' });
    sfx.tick();
    this.time.delayedCall(900, () => {
      this.banner.setText('FIGHT!').setColor('#F3C96B').setScale(1.4);
      this.tweens.add({ targets: this.banner, scale: 1, duration: 200 });
      sfx.go();
      flash(this, 0xffffff, 80);
      this.live = true;
      this.fighters.forEach((f) => this.inputs.clear(f.info.id));
      this.time.delayedCall(600, () => this.tweens.add({ targets: this.banner, alpha: 0, duration: 200 }));
    });
  }

  setState(f: Fighter, s: State) { if (f.state !== s) { f.state = s; f.stateT = 0; } }

  startMove(f: Fighter, m: MoveId) {
    f.move = m;
    f.moveHit = false;
    this.setState(f, 'attack');
    if (m === 'special') {
      f.meter -= 50;
      sfx.special();
      ring(this, f.x, f.y - 80, f.def.accent, 2, 300);
    } else sfx.swing();
  }

  update(_t: number, delta: number) {
    if ((this as any).__hitstop) return; // freeze-frame on impact
    const dt = Math.min(delta, 34) / 1000;
    const now = this.time.now;
    // crowd bounce
    this.crowd.forEach((c, i) => { c.y = FLOOR - 170 + (i % 3) * 18 - Math.abs(Math.sin(now / (180 + (i % 5) * 20) + i)) * (this.live ? 6 : 2); });
    if (this.live) {
      this.roundTime -= delta;
      if (this.roundTime <= 0) this.timeUp();
    }
    for (const f of this.fighters) this.updateFighter(f, dt, now);
    this.pushApart();
    for (const f of this.fighters) this.checkHits(f);
    this.updateProjectiles(dt);
    for (const f of this.fighters) {
      f.root.setPosition(f.x, f.y);
      f.body.setScale(f.facing, f.state === 'crouch' ? 0.78 : 1);
      f.shadow.setPosition(f.x, FLOOR + 4).setScale(Phaser.Math.Clamp(1 - (FLOOR - f.y) / 400, 0.4, 1));
      f.shownHp = Phaser.Math.Linear(f.shownHp, f.hp, 0.04);
      this.pose(f, now);
    }
    this.drawHud();
  }

  updateFighter(f: Fighter, dt: number, now: number) {
    const pid = f.info.id;
    const other = this.fighters.find((o) => o !== f);
    f.stateT += dt * 1000;
    const can = this.live && f.connected && f.state !== 'ko' && f.state !== 'win';
    const st = can ? this.inputs.stick(pid, 'move') : { x: 0, y: 0 };
    const blockHeld = can && this.inputs.down(pid, 'block');
    const atk = can && this.inputs.consume(pid, 'attack');
    const spc = can && this.inputs.consume(pid, 'special');
    f.grounded = f.y >= FLOOR - 0.5;

    if (f.state === 'hurt' || f.state === 'down') {
      if (now >= f.stunUntil && f.grounded) this.setState(f, 'idle');
    } else if (f.state === 'attack' && f.move) {
      const mv = MOVES[f.move];
      if (f.move === 'special' && f.stateT >= mv.active[0] && !f.moveHit) { f.moveHit = true; this.spawnProjectile(f); }
      if (f.stateT >= mv.dur) {
        if (f.move === 'jab1' || f.move === 'jab2') f.comboWindowUntil = now + 260;
        f.move = null;
        this.setState(f, f.grounded ? 'idle' : 'jump');
      }
      if (f.grounded && f.move !== 'air') f.vx *= 0.8;
    } else if (can) {
      if (other && f.grounded) f.facing = other.x >= f.x ? 1 : -1;
      if (blockHeld && f.grounded) { this.setState(f, 'block'); f.vx = 0; }
      else if (f.grounded) {
        if (st.y < -0.55 && f.state !== 'jump') { f.vy = -f.def.jump; f.vx = st.x * f.def.speed * 1.05; this.setState(f, 'jump'); sfx.jump(); dust(this, f.x, FLOOR, 0x9ba8c3, 6); }
        else if (st.y > 0.55) { this.setState(f, 'crouch'); f.vx = 0; }
        else if (Math.abs(st.x) > 0.2) { this.setState(f, 'walk'); f.vx = st.x * f.def.speed; }
        else { this.setState(f, 'idle'); f.vx = 0; }
      } else if (f.state !== 'jump') this.setState(f, 'jump');
      if (spc && f.meter >= 50 && f.grounded) this.startMove(f, 'special');
      else if (atk) {
        if (!f.grounded) this.startMove(f, 'air');
        else if (f.state === 'crouch') this.startMove(f, 'sweep');
        else {
          const next: MoveId = now < f.comboWindowUntil ? (f.comboStep === 1 ? 'jab2' : f.comboStep === 2 ? 'heavy' : 'jab1') : 'jab1';
          f.comboStep = next === 'jab1' ? 1 : next === 'jab2' ? 2 : 0;
          this.startMove(f, next);
          f.vx = f.facing * (next === 'heavy' ? 160 : 60);
        }
      }
    } else if (f.grounded && f.state !== 'ko' && f.state !== 'win') { f.vx *= 0.8; this.setState(f, 'idle'); }

    // physics
    f.vy += GRAV * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= FLOOR) {
      if (!f.grounded && f.vy > 300) { dust(this, f.x, FLOOR, 0x9ba8c3, 8); if (f.state !== 'ko') sfx.land(); }
      f.y = FLOOR; f.vy = 0;
      if (f.state === 'jump') this.setState(f, 'idle');
      if (f.state === 'ko') f.vx *= 0.85;
    }
    if (f.x < LEFT) { f.x = LEFT; f.vx = Math.max(0, f.vx); }
    if (f.x > RIGHT) { f.x = RIGHT; f.vx = Math.min(0, f.vx); }
    if (f.comboTimer > 0) { f.comboTimer -= dt * 1000; if (f.comboTimer <= 0) f.comboCount = 0; }
  }

  pushApart() {
    const [a, b] = this.fighters;
    if (!a || !b) return;
    const dx = b.x - a.x;
    if (Math.abs(dx) < 56 && Math.abs(a.y - b.y) < 120) {
      const push = (56 - Math.abs(dx)) / 2;
      const s = Math.sign(dx) || 1;
      a.x -= push * s; b.x += push * s;
    }
  }

  checkHits(f: Fighter) {
    if (f.state !== 'attack' || !f.move || f.move === 'special' || f.moveHit) return;
    const mv = MOVES[f.move];
    if (f.stateT < mv.active[0] || f.stateT > mv.active[1]) return;
    const o = this.fighters.find((x) => x !== f);
    if (!o || o.state === 'ko') return;
    const dx = (o.x - f.x) * f.facing;
    const top = f.y + mv.height[0], bot = f.y + mv.height[1];
    const oTop = o.y - (o.state === 'crouch' ? 100 : 140), oBot = o.y;
    if (dx > 0 && dx < mv.range + 24 && bot > oTop && top < oBot) {
      f.moveHit = true;
      this.applyHit(f, o, mv, f.move === 'heavy');
    }
  }

  applyHit(f: Fighter, o: Fighter, mv: Move, heavy: boolean, hitX?: number, hitY?: number) {
    const now = this.time.now;
    const x = hitX ?? (f.x + o.x) / 2 + f.facing * 10, y = hitY ?? o.y - 90;
    const blocking = o.state === 'block' && o.facing === -f.facing;
    const dmg = Math.round(mv.dmg * f.def.power * (blocking ? 0.15 : 1));
    o.hp = Math.max(0, o.hp - dmg);
    f.dmgDealt += dmg;
    f.meter = Math.min(100, f.meter + (blocking ? 4 : 12));
    o.meter = Math.min(100, o.meter + (blocking ? 6 : 8));
    if (blocking) {
      o.vx = f.facing * mv.knock * 0.6;
      sparks(this, x, y, 0x6bc9f3, f.facing > 0 ? 180 : 0, 70, 8, 300);
      ring(this, x, y, 0x6bc9f3, 1, 180);
      sfx.block();
      hitStop(this, 35);
      this.ctx.signal(o.info.id, 'vibrate', { ms: 30 });
    } else {
      o.vx = f.facing * mv.knock;
      if (mv.lift) o.vy = -mv.lift;
      o.stunUntil = now + mv.stun;
      this.setState(o, mv.knockdown || mv.lift ? 'down' : 'hurt');
      o.move = null;
      sparks(this, x, y, 0xffffff, f.facing > 0 ? 0 : 180, 55, heavy ? 18 : 10, heavy ? 520 : 380);
      burst(this, x, y, f.def.accent, { count: heavy ? 16 : 8, speed: heavy ? 300 : 180, life: 350 });
      if (heavy) { ring(this, x, y, 0xffffff, 2.5, 250); sfx.heavy(); hitStop(this, 95); this.cameras.main.shake(160, 0.012); }
      else { sfx.punch(); hitStop(this, 55); this.cameras.main.shake(80, 0.005); }
      f.comboCount++;
      f.comboTimer = 900;
      const ti = this.fighters.indexOf(f);
      if (f.comboCount >= 2) {
        this.comboTexts[ti].setText(`${f.comboCount} HIT COMBO`).setScale(1.3).setAlpha(1);
        this.tweens.add({ targets: this.comboTexts[ti], scale: 1, duration: 150 });
        this.tweens.add({ targets: this.comboTexts[ti], alpha: 0, delay: 900, duration: 300 });
      }
      floatText(this, x, y - 30, String(dmg), heavy ? '#F3C96B' : '#EEF2FF', heavy ? 30 : 22);
      this.ctx.signal(o.info.id, 'vibrate', { ms: heavy ? 160 : 60 });
    }
    if (o.hp <= 0) this.ko(f, o);
  }

  spawnProjectile(f: Fighter) {
    const obj = this.add.container(f.x + f.facing * 60, f.def.special === 'bolt' ? f.y - 95 : FLOOR - 24).setDepth(30);
    if (f.def.special === 'bolt') {
      obj.add(this.add.image(0, 0, 'fx-dot').setTint(f.def.accent).setScale(2.6).setBlendMode(Phaser.BlendModes.ADD));
      obj.add(this.add.image(0, 0, 'fx-dot').setTint(0xffffff).setScale(1.2).setBlendMode(Phaser.BlendModes.ADD));
    } else {
      obj.add(this.add.ellipse(0, 0, 80, 56, f.def.accent, 0.5).setBlendMode(Phaser.BlendModes.ADD));
      obj.add(this.add.ellipse(0, 6, 46, 30, 0xffffff, 0.6).setBlendMode(Phaser.BlendModes.ADD));
    }
    const pr: Projectile = { owner: f, obj, x: obj.x, y: obj.y, vx: f.facing * (f.def.special === 'bolt' ? 900 : 560), kind: f.def.special };
    pr.trail = this.add.particles(0, 0, 'fx-dot', { follow: obj, lifespan: 260, frequency: 16, scale: { start: f.def.special === 'bolt' ? 1.2 : 1.6, end: 0 }, alpha: { start: 0.7, end: 0 }, tint: f.def.accent, blendMode: Phaser.BlendModes.ADD }).setDepth(29);
    this.projectiles.push(pr);
    flash(this, f.def.accent, 80);
  }

  updateProjectiles(dt: number) {
    for (const pr of [...this.projectiles]) {
      pr.x += pr.vx * dt;
      pr.obj.setPosition(pr.x, pr.y);
      if (pr.kind === 'quake') { pr.obj.setScale(1, 1 + Math.sin(this.time.now / 40) * 0.15); if (Math.random() < 0.3) dust(this, pr.x, FLOOR, 0xf3c96b, 2); }
      const o = this.fighters.find((x) => x !== pr.owner);
      let done = pr.x < -50 || pr.x > W + 50;
      if (o && o.state !== 'ko' && Math.abs(o.x - pr.x) < 40) {
        const inHeight = pr.kind === 'quake' ? o.y > FLOOR - 60 : o.state !== 'crouch' && pr.y > o.y - 150 && pr.y < o.y;
        if (inHeight) {
          this.applyHit(pr.owner, o, { dur: 0, active: [0, 0], dmg: pr.kind === 'bolt' ? 13 : 16, range: 0, height: [0, 0], knock: 420, stun: 520, lift: pr.kind === 'quake' ? 560 : 260 }, true, pr.x, pr.y);
          burst(this, pr.x, pr.y, pr.owner.def.accent, { count: 30, speed: 360, life: 600 });
          done = true;
        }
      }
      if (done) { pr.trail?.destroy(); pr.obj.destroy(); this.projectiles.splice(this.projectiles.indexOf(pr), 1); }
    }
  }

  ko(winner: Fighter, loser: Fighter) {
    if (!this.live) return;
    this.live = false;
    this.setState(loser, 'ko');
    loser.vy = -520; loser.vx = winner.facing * 380;
    sfx.ko();
    flash(this, 0xffffff, 200);
    this.cameras.main.shake(300, 0.015);
    // slow motion finish
    this.time.timeScale = 0.35;
    this.tweens.timeScale = 0.35;
    this.banner.setText('K.O.!').setColor('#F25F5C').setScale(2).setAlpha(1);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 300, ease: 'Back.out' });
    setTimeout(() => { this.time.timeScale = 1; this.tweens.timeScale = 1; this.roundOver(winner); }, 1300);
  }

  timeUp() {
    if (!this.live) return;
    this.live = false;
    const [a, b] = this.fighters;
    const winner = !b ? a : a.hp / a.def.hp === b.hp / b.def.hp ? null : a.hp / a.def.hp > b.hp / b.def.hp ? a : b;
    this.banner.setText('TIME!').setColor('#F3C96B').setAlpha(1).setScale(1);
    sfx.tick();
    this.time.delayedCall(900, () => this.roundOver(winner));
  }

  roundOver(winner: Fighter | null) {
    if (winner) {
      winner.wins++;
      this.setState(winner, 'win');
      winner.vy = -500;
      this.banner.setText(`${winner.info.name} WINS`).setColor(`#${winner.def.body.toString(16)}`).setAlpha(1).setScale(0.6);
      this.tweens.add({ targets: this.banner, scale: 1, duration: 300, ease: 'Back.out' });
      burst(this, winner.x, winner.y - 100, winner.def.body, { count: 40, speed: 420, life: 1000, gravity: 400 });
      sfx.win();
      this.ctx.signal(winner.info.id, 'toast', { text: 'Round won!' });
    } else this.banner.setText('DRAW').setColor('#EEF2FF').setAlpha(1);
    this.sub.setText(this.fighters.map((f) => `${f.info.name} ${f.wins}`).join('  —  '));
    music.setIntensity(Math.min(1, this.round / 3));
    if (this.fighters.some((f) => f.wins >= WINS)) this.time.delayedCall(2600, () => this.finish());
    else this.time.delayedCall(2600, () => this.startRound());
  }

  finish() {
    if (this.ended) return;
    this.ended = true;
    this.live = false;
    const sorted = [...this.fighters].sort((a, b) => b.wins - a.wins || b.dmgDealt - a.dmgDealt);
    this.ctx.finish(sorted.map((f, i) => ({ playerId: f.info.id, place: i + 1, score: f.wins * 100 + f.dmgDealt, stats: { rounds: f.wins, damage: f.dmgDealt } })));
  }

  // ---------- procedural animation ----------
  pose(f: Fighter, now: number) {
    const P = f.parts;
    const t = f.stateT;
    let fa = 0.15, ba = -0.1, fl = 0.05, bl = -0.05, lean = 0, bob = Math.sin(now / 220) * 2, headR = 0;
    let rootRot = 0;
    switch (f.state) {
      case 'idle': fa = -1.3 + Math.sin(now / 220) * 0.05; ba = -1.0; fl = -0.15; bl = 0.2; break; // guard stance
      case 'walk': { const s = Math.sin(t / 90); fl = s * 0.55; bl = -s * 0.55; fa = -1.2 + s * 0.15; ba = -0.9 - s * 0.15; bob = Math.abs(s) * -4; break; }
      case 'jump': fl = -1.0; bl = 0.6; fa = -2.2; ba = -1.8; bob = 0; break;
      case 'crouch': fa = -1.4; ba = -1.0; fl = -0.6; bl = 0.6; break;
      case 'block': fa = -2.7; ba = -2.4; lean = -0.08; fl = -0.2; bl = 0.25; break;
      case 'hurt': lean = -0.35; fa = 0.6; ba = 0.5; headR = 0.3; fl = 0.2; bl = -0.2; break;
      case 'down': rootRot = 0; lean = -0.55; fa = 0.9; ba = 0.8; headR = 0.4; fl = -0.6; bl = 0.4; break;
      case 'ko': rootRot = -f.facing * Math.min(1.45, t / 250); fa = 1.2; ba = 1.0; break;
      case 'win': { const s = Math.sin(now / 120); fa = -3.0 + s * 0.2; ba = -0.4; bob = -Math.abs(s) * 6; break; }
      case 'attack': {
        const m = f.move!;
        const mv = MOVES[m];
        const k = Phaser.Math.Clamp(t / mv.active[1], 0, 1);
        const ext = t < mv.active[1] ? Phaser.Math.Easing.Cubic.Out(k) : 1 - Phaser.Math.Clamp((t - mv.active[1]) / (mv.dur - mv.active[1]), 0, 1);
        if (m === 'jab1') { fa = Phaser.Math.Linear(-1.3, -1.62, ext); ba = -1.0; lean = 0.14 * ext; fl = -0.2; bl = 0.3; }
        else if (m === 'jab2') { ba = Phaser.Math.Linear(-1.0, -1.62, ext); fa = -1.2; lean = 0.18 * ext; fl = -0.2; bl = 0.3; }
        else if (m === 'heavy') { const wind = t < mv.active[0] ? t / mv.active[0] : 0; fl = Phaser.Math.Linear(0, -1.75, ext) + wind * 0.4; bl = 0.25; lean = -0.25 * ext + wind * 0.15; fa = -1.6; ba = -0.4; }
        else if (m === 'sweep') { fl = Phaser.Math.Linear(-0.6, -1.5, ext); bl = 0.9; fa = -1.0; ba = 0.4; lean = 0.2; }
        else if (m === 'air') { fl = -1.55 * ext - 0.4; bl = 0.8; fa = -2.0; ba = -1.6; lean = 0.15; }
        else if (m === 'special') { fa = Phaser.Math.Linear(-0.5, -1.57, ext); ba = Phaser.Math.Linear(-0.5, -1.5, ext); lean = 0.2 * ext; fl = -0.3; bl = 0.4; }
        break;
      }
    }
    P.fa.setRotation(fa); P.ba.setRotation(ba); P.fl.setRotation(fl); P.bl.setRotation(bl);
    P.torso.setRotation(lean); P.head.setRotation(headR + lean * 0.5);
    P.head.setPosition(2 + Math.sin(lean) * 76, -124 + bob + (1 - Math.cos(lean)) * 20);
    P.torso.y = -48 + bob * 0.5;
    P.fa.setPosition(10 + Math.sin(lean) * 50, -98 + bob); P.ba.setPosition(-8 + Math.sin(lean) * 50, -98 + bob);
    f.root.setRotation(rootRot);
    if (f.state === 'hurt' || f.state === 'down') f.body.setAlpha(Math.floor(now / 50) % 2 ? 0.75 : 1); else f.body.setAlpha(1);
  }

  drawHud() {
    const g = this.hudG;
    g.clear();
    const barW = 470, barH = 26, y = 50;
    this.fighters.forEach((f, i) => {
      const left = i === 0;
      const x0 = left ? 60 : W - 60 - barW;
      const pct = f.hp / f.def.hp, shown = f.shownHp / f.def.hp;
      g.fillStyle(0x0b1020, 0.9).fillRoundedRect(x0 - 4, y - 4, barW + 8, barH + 8, 8);
      g.fillStyle(0x26324f).fillRoundedRect(x0, y, barW, barH, 6);
      const sx = left ? x0 + barW * (1 - shown) : x0;
      g.fillStyle(0xf25f5c).fillRoundedRect(sx, y, barW * shown, barH, 6);
      const hx = left ? x0 + barW * (1 - pct) : x0;
      const col = pct > 0.5 ? f.def.body : pct > 0.25 ? 0xf3c96b : 0xf25f5c;
      if (pct > 0) g.fillStyle(col).fillRoundedRect(hx, y, barW * pct, barH, 6);
      g.fillStyle(0xffffff, 0.2).fillRect(hx, y + 3, barW * pct, 5);
      // meter
      const mW = 220, my = y + barH + 12;
      const mx0 = left ? x0 : x0 + barW - mW;
      g.fillStyle(0x26324f).fillRoundedRect(mx0, my, mW, 10, 5);
      g.fillStyle(f.meter >= 50 ? f.def.accent : 0x6384a5).fillRoundedRect(left ? mx0 : mx0 + mW * (1 - f.meter / 100), my, mW * (f.meter / 100), 10, 5);
      g.lineStyle(2, 0x0b1020).lineBetween(mx0 + mW / 2, my, mx0 + mW / 2, my + 10);
      // round pips
      for (let k = 0; k < WINS; k++) {
        const px = left ? x0 + barW - 14 - k * 26 : x0 + 14 + k * 26;
        g.fillStyle(k < f.wins ? 0xf3c96b : 0x26324f).fillCircle(px, my + 26, 8);
        g.lineStyle(2, 0x0b1020).strokeCircle(px, my + 26, 8);
      }
    });
    this.timerText.setText(String(Math.max(0, Math.ceil(this.roundTime / 1000))));
    this.timerText.setColor(this.roundTime < 10_000 ? '#F25F5C' : '#EEF2FF');
  }
}

const ArenaFighters: GameModule = { create: (ctx) => bootScene(ctx, new FightScene(), 'arena-fighters') };
export default ArenaFighters;
