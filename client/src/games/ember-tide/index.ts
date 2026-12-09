import Phaser from 'phaser';
import type { PlayerInput, PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, dust, flash, floatText, makeFxTextures, ring } from '../fx';
import { COLS, LEVELS, ROWS, TS } from './levels';

const W = COLS * TS, H = ROWS * TS;
const RUN = 230, JUMP = 600, GRAV = 1650;
type Element = 'ember' | 'tide';
const EL = {
  ember: { color: 0xf28c28, light: 0xf3c93b, name: 'Ember', hex: '#F28C28', gem: 'R', door: 'D', deadly: ['b', 'g'] },
  tide: { color: 0x4d9de0, light: 0x6bc9f3, name: 'Tide', hex: '#6BC9F3', gem: 'B', door: 'E', deadly: ['r', 'g'] },
} as const;

interface Hero {
  info: PublicPlayer;
  el: Element;
  sprite: Phaser.Physics.Arcade.Sprite;
  aura: Phaser.GameObjects.Particles.ParticleEmitter;
  tag: Phaser.GameObjects.Text;
  spawn: { x: number; y: number };
  gems: number;
  deaths: number;
  dead: boolean;
  atDoor: boolean;
  connected: boolean;
  lastGround: number;
  wasGround: boolean;
}

class EmberTideScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  heroes = new Map<string, Hero>();
  levelIdx = 0;
  grid: string[] = [];
  world!: Phaser.GameObjects.Container;
  solids!: Phaser.Physics.Arcade.StaticGroup;
  gates!: Phaser.Physics.Arcade.StaticGroup;
  bridge!: Phaser.Physics.Arcade.StaticGroup;
  gateImgs: Phaser.GameObjects.Image[] = [];
  bridgeImgs: Phaser.GameObjects.Image[] = [];
  gems: { x: number; y: number; el: Element; img: Phaser.GameObjects.Image }[] = [];
  plates: { x: number; y: number; img: Phaser.GameObjects.Image; down: boolean }[] = [];
  doors: Record<Element, { x: number; y: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image } | null> = { ember: null, tide: null };
  lever: { x: number; y: number; img: Phaser.GameObjects.Image; on: boolean } | null = null;
  gatesOpen = false;
  started = false;
  transitioning = false;
  ended = false;
  elapsed = 0;
  colliders: Phaser.Physics.Arcade.Collider[] = [];
  poolEvents: Phaser.Time.TimerEvent[] = [];
  hud!: Phaser.GameObjects.Text;
  hint!: Phaser.GameObjects.Text;
  banner!: Phaser.GameObjects.Text;

  constructor() { super('ember-tide'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // stone with moss
    g.fillStyle(0x2a3557).fillRect(0, 0, TS, TS);
    g.fillStyle(0x34416a).fillRect(2, 2, 17, 17).fillRect(21, 2, 17, 17).fillRect(2, 21, 11, 17).fillRect(15, 21, 23, 17);
    g.fillStyle(0x1c2742, 0.6).fillRect(0, TS - 3, TS, 3);
    g.generateTexture('et-stone', TS, TS); g.clear();
    g.fillStyle(0x2a3557).fillRect(0, 0, TS, TS);
    g.fillStyle(0x34416a).fillRect(2, 8, 17, 12).fillRect(21, 8, 17, 12).fillRect(2, 22, 36, 16);
    g.fillStyle(0x3b8a52).fillRect(0, 0, TS, 6); g.fillStyle(0x5bb36f).fillRect(0, 0, TS, 3).fillRect(6, 6, 4, 4).fillRect(26, 6, 5, 3);
    g.generateTexture('et-stone-top', TS, TS); g.clear();
    // pools (liquid on top of stone)
    const pool = (key: string, c: number, hi: number) => {
      g.fillStyle(0x2a3557).fillRect(0, 0, TS, TS);
      g.fillStyle(c).fillRect(0, 4, TS, 20);
      g.fillStyle(hi).fillRect(0, 4, TS, 5);
      g.fillStyle(0xffffff, 0.35).fillRect(6, 6, 8, 2).fillRect(24, 10, 6, 2);
      g.generateTexture(key, TS, TS); g.clear();
    };
    pool('et-r', 0xe2452c, 0xf3c93b); pool('et-b', 0x2f7fd6, 0x6bc9f3); pool('et-g', 0x3bb273, 0xb8f36b);
    // gate & bridge
    g.fillStyle(0x6384a5).fillRect(6, 0, 28, TS); g.fillStyle(0x9fc0e0).fillRect(10, 0, 4, TS).fillRect(26, 0, 4, TS);
    g.lineStyle(3, 0x1c2742).strokeRect(6, 0, 28, TS);
    g.generateTexture('et-gate', TS, TS); g.clear();
    g.fillStyle(0xa8763a).fillRect(0, 0, TS, 12); g.fillStyle(0xd9a35b).fillRect(0, 0, TS, 4); g.fillStyle(0x6b4a1a).fillRect(4, 12, 4, 8).fillRect(32, 12, 4, 8);
    g.generateTexture('et-bridge', TS, 20); g.clear();
    // plate, lever, gems, doors
    g.fillStyle(0x9fc0e0).fillRoundedRect(4, 30, 32, 10, 3); g.fillStyle(0xeef2ff).fillRect(8, 30, 24, 3);
    g.generateTexture('et-plate', TS, TS); g.clear();
    g.fillStyle(0x6384a5).fillRoundedRect(8, 30, 24, 10, 3); g.lineStyle(5, 0x9ba8c3).lineBetween(20, 32, 30, 12); g.fillStyle(0xf25f5c).fillCircle(30, 12, 6);
    g.generateTexture('et-lever-off', TS, TS); g.clear();
    g.fillStyle(0x6384a5).fillRoundedRect(8, 30, 24, 10, 3); g.lineStyle(5, 0x9ba8c3).lineBetween(20, 32, 10, 12); g.fillStyle(0xb8f36b).fillCircle(10, 12, 6);
    g.generateTexture('et-lever-on', TS, TS); g.clear();
    for (const el of ['ember', 'tide'] as const) {
      const c = EL[el].color, l = EL[el].light;
      g.fillStyle(c).fillPoints([{ x: 14, y: 2 }, { x: 26, y: 14 }, { x: 14, y: 28 }, { x: 2, y: 14 }], true);
      g.fillStyle(l).fillPoints([{ x: 14, y: 6 }, { x: 20, y: 13 }, { x: 14, y: 13 }, { x: 8, y: 13 }], true);
      g.fillStyle(0xffffff, 0.8).fillRect(10, 9, 3, 3);
      g.generateTexture(`et-gem-${el}`, 28, 30); g.clear();
      // door: arch with symbol
      g.fillStyle(0x141d33).fillRoundedRect(2, 2, 52, 78, { tl: 26, tr: 26, bl: 0, br: 0 });
      g.lineStyle(5, c).strokeRoundedRect(2, 2, 52, 78, { tl: 26, tr: 26, bl: 0, br: 0 });
      g.fillStyle(c, 0.25).fillRoundedRect(8, 8, 40, 72, { tl: 20, tr: 20, bl: 0, br: 0 });
      if (el === 'ember') g.fillStyle(l).fillTriangle(28, 22, 18, 48, 38, 48).fillStyle(c).fillTriangle(28, 32, 22, 48, 34, 48);
      else { g.fillStyle(l).fillCircle(28, 42, 10).fillTriangle(28, 22, 19, 40, 37, 40); }
      g.generateTexture(`et-door-${el}`, 56, 82); g.clear();
      // hero: two frames (idle/jump)
      for (const frame of ['idle', 'run', 'jump']) {
        const legOff = frame === 'run' ? 3 : 0;
        g.fillStyle(Phaser.Display.Color.IntegerToColor(c).darken(30).color).fillRect(7, 32 - legOff, 6, 8 + legOff).fillRect(19, 32 + legOff - 3, 6, 8 - legOff + 3);
        g.fillStyle(c).fillRoundedRect(4, 14, 24, 22, 8);
        if (el === 'ember') { // flame hair
          g.fillStyle(l).fillTriangle(4, 18, 10, 0, 14, 16).fillTriangle(10, 16, 18, -2, 22, 16).fillTriangle(18, 16, 27, 2, 28, 18);
          g.fillStyle(c).fillTriangle(8, 18, 12, 6, 16, 16).fillTriangle(16, 16, 20, 4, 24, 16);
        } else { // droplet crest
          g.fillStyle(l).fillTriangle(16, -2, 6, 16, 26, 16);
          g.fillStyle(c).fillTriangle(16, 6, 10, 16, 22, 16);
        }
        g.fillStyle(0xffffff).fillCircle(19, 23, 4).fillCircle(27, 23, 3.5);
        g.fillStyle(0x0b1020).fillCircle(20, 24, 2).fillCircle(28, 24, 1.8);
        g.fillStyle(0xffffff, 0.3).fillRoundedRect(7, 16, 9, 5, 2);
        g.generateTexture(`et-${el}-${frame}`, 32, 40); g.clear();
      }
    }
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.makeTextures();
    this.cameras.main.setBackgroundColor('#0b1020');
    // temple backdrop
    const bg = this.add.graphics().setDepth(-20);
    for (let y = 0; y < H; y += 40) for (let x = (y / 40) % 2 ? 0 : -20; x < W; x += 40) bg.fillStyle(0x141d33).fillRect(x + 1, y + 1, 38, 38);
    for (const [x, y] of [[200, 160], [640, 120], [1080, 160], [420, 520], [860, 520]]) {
      const t = this.add.image(x, y, 'fx-dot').setTint(0xf3c96b).setScale(5).setAlpha(0.12).setBlendMode(Phaser.BlendModes.ADD).setDepth(-19);
      this.tweens.add({ targets: t, alpha: 0.2, scale: 5.5, duration: 900 + Math.random() * 600, yoyo: true, repeat: -1 });
    }
    this.physics.world.gravity.y = GRAV;
    this.physics.world.setBounds(0, 0, W, H);
    this.world = this.add.container(0, 0);
    this.hud = this.add.text(14, 6, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '18px', fontStyle: 'bold', color: '#EEF2FF' }).setDepth(60);
    this.hint = this.add.text(W / 2, H - 22, '', { fontFamily: 'Inter, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#9BA8C3' }).setOrigin(0.5).setDepth(60);
    this.banner = this.add.text(W / 2, H * 0.42, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '64px', fontStyle: 'bold', color: '#F3C96B', stroke: '#0b1020', strokeThickness: 12 }).setOrigin(0.5).setDepth(70).setAlpha(0);
    for (const p of this.ctx.players) this.handleJoin(p);
    this.loadLevel(0);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.onReady();
  }

  fit() { const cam = this.cameras.main; cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H)); cam.centerOn(W / 2, H / 2); }

  loadLevel(i: number) {
    this.levelIdx = i;
    const L = LEVELS[i];
    this.grid = L.grid;
    this.world.removeAll(true);
    this.colliders.forEach((c) => c.destroy());
    this.colliders = [];
    this.poolEvents.forEach((e) => e.remove());
    this.poolEvents = [];
    [this.solids, this.gates, this.bridge].forEach((grp) => grp?.clear(true, true));
    this.gems.forEach((gm) => gm.img.destroy());
    this.plates.forEach((p) => p.img.destroy());
    (['ember', 'tide'] as const).forEach((el) => { this.doors[el]?.img.destroy(); this.doors[el]?.glow.destroy(); this.doors[el] = null; });
    this.lever?.img.destroy(); this.lever = null;
    this.gateImgs = []; this.bridgeImgs = []; this.gems = []; this.plates = [];
    this.gatesOpen = false;
    this.solids = this.physics.add.staticGroup();
    this.gates = this.physics.add.staticGroup();
    this.bridge = this.physics.add.staticGroup();
    const spawns: Record<Element, { x: number; y: number }> = { ember: { x: 100, y: 600 }, tide: { x: 200, y: 600 } };
    for (let y = 0; y < ROWS; y++) {
      // merge horizontal runs of solid tiles into one body (no seams to snag on)
      let runStart = -1;
      for (let x = 0; x <= COLS; x++) {
        const ch = x < COLS ? this.grid[y][x] : '.';
        const solid = ch === '#' || ch === 'r' || ch === 'b' || ch === 'g';
        if (solid && runStart < 0) runStart = x;
        if (!solid && runStart >= 0) {
          const z = this.add.zone(runStart * TS, y * TS, (x - runStart) * TS, TS).setOrigin(0, 0);
          this.solids.add(z);
          runStart = -1;
        }
        if (x >= COLS) continue;
        const cx = x * TS + TS / 2, cy = y * TS + TS / 2;
        if (ch === '#') {
          const above = y > 0 ? this.grid[y - 1][x] : '#';
          this.world.add(this.add.image(cx, cy, above === '#' || above === 'r' || above === 'b' || above === 'g' ? 'et-stone' : 'et-stone-top'));
        }
        if (ch === 'r' || ch === 'b' || ch === 'g') {
          const img = this.add.image(cx, cy, `et-${ch}`);
          this.world.add(img);
          const glow = this.add.image(cx, cy - 8, 'fx-dot').setTint(ch === 'r' ? 0xf28c28 : ch === 'b' ? 0x6bc9f3 : 0xb8f36b).setScale(1.6).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
          this.world.add(glow);
          this.tweens.add({ targets: glow, alpha: 0.6, duration: 600 + (x % 3) * 200, yoyo: true, repeat: -1 });
          if (Math.random() < 0.5) this.poolEvents.push(this.time.addEvent({ delay: 400 + Math.random() * 800, loop: true, callback: () => { if (this.grid === L.grid) dust(this, cx + Phaser.Math.Between(-12, 12), cy - 14, ch === 'r' ? 0xf3c96b : ch === 'b' ? 0xbfeaff : 0xb8f36b, 1, -90); } }));
        }
        if (ch === 'a') {
          const img = this.add.image(cx, cy, 'et-gate').setDepth(3);
          this.gateImgs.push(img);
          const z = this.add.zone(x * TS, y * TS, TS, TS).setOrigin(0, 0);
          this.gates.add(z);
        }
        if (ch === 'l') {
          const img = this.add.image(cx, y * TS + 10, 'et-bridge').setDepth(3).setAlpha(0.15);
          this.bridgeImgs.push(img);
          const z = this.add.zone(x * TS, y * TS, TS, 14).setOrigin(0, 0);
          this.bridge.add(z);
        }
        if (ch === 'R' || ch === 'B') {
          const el: Element = ch === 'R' ? 'ember' : 'tide';
          const img = this.add.image(cx, cy, `et-gem-${el}`).setDepth(4);
          this.tweens.add({ targets: img, y: cy - 5, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: x * 40 });
          this.gems.push({ x: cx, y: cy, el, img });
        }
        if (ch === '1') this.plates.push({ x: cx, y: cy, img: this.add.image(cx, cy, 'et-plate').setDepth(3), down: false });
        if (ch === 'L') this.lever = { x: cx, y: cy, img: this.add.image(cx, cy, 'et-lever-off').setDepth(3), on: false };
        if (ch === 'D' || ch === 'E') {
          const el: Element = ch === 'D' ? 'ember' : 'tide';
          const img = this.add.image(cx, (y + 1) * TS, `et-door-${el}`).setOrigin(0.5, 1).setDepth(2);
          const glow = this.add.image(cx, y * TS, 'fx-dot').setTint(EL[el].color).setScale(3).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(1);
          this.doors[el] = { x: cx, y: (y + 1) * TS, img, glow };
        }
        if (ch === 'F') spawns.ember = { x: cx, y: cy };
        if (ch === 'W') spawns.tide = { x: cx, y: cy };
      }
    }
    this.solids.refresh(); this.gates.refresh(); this.bridge.refresh();
    this.setBridge(false);
    for (const h of this.heroes.values()) {
      h.spawn = spawns[h.el];
      h.sprite.setPosition(h.spawn.x, h.spawn.y).setVelocity(0, 0).setAlpha(1);
      h.dead = false; h.atDoor = false;
      this.colliders.push(this.physics.add.collider(h.sprite, this.solids), this.physics.add.collider(h.sprite, this.gates), this.physics.add.collider(h.sprite, this.bridge));
    }
    const heroes = [...this.heroes.values()];
    if (heroes.length === 2) this.colliders.push(this.physics.add.collider(heroes[0].sprite, heroes[1].sprite));
    this.hint.setText(L.hint);
    this.showBanner(`${i + 1}. ${L.name}`, '#F3C96B');
  }

  setBridge(on: boolean) {
    this.bridge.getChildren().forEach((z) => ((z as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody).enable = on);
    this.bridgeImgs.forEach((img, i) => this.tweens.add({ targets: img, alpha: on ? 1 : 0.15, y: on ? img.y : img.y, duration: 200, delay: i * 50 }));
  }

  setGates(open: boolean) {
    if (open === this.gatesOpen) return;
    this.gatesOpen = open;
    this.gates.getChildren().forEach((z) => ((z as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody).enable = !open);
    this.gateImgs.forEach((img) => this.tweens.add({ targets: img, scaleY: open ? 0.08 : 1, alpha: open ? 0.4 : 1, duration: 180 }));
    sfx.lock();
  }

  showBanner(text: string, color: string) {
    this.banner.setText(text).setColor(color).setAlpha(0).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 1, scale: 1, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1500, duration: 300 });
  }

  // ---------- players ----------
  handleJoin(info: PublicPlayer) {
    if (this.heroes.has(info.id) || this.heroes.size >= 2) return;
    const taken = new Set([...this.heroes.values()].map((h) => h.el));
    const el: Element = !taken.has('ember') && (info.slot % 2 === 0 || taken.has('tide')) ? 'ember' : 'tide';
    const sprite = this.physics.add.sprite(100, 600, `et-${el}-idle`).setDepth(10);
    sprite.setSize(22, 34).setOffset(5, 6).setCollideWorldBounds(true).setMaxVelocity(RUN + 40, 1000);
    const aura = this.add.particles(0, 0, 'fx-dot', el === 'ember'
      ? { follow: sprite, followOffset: { x: 0, y: -16 }, lifespan: 450, frequency: 40, speedY: { min: -80, max: -30 }, speedX: { min: -15, max: 15 }, scale: { start: 0.55, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xf3c93b, 0xf28c28, 0xf25f5c], blendMode: Phaser.BlendModes.ADD }
      : { follow: sprite, followOffset: { x: 0, y: -14 }, lifespan: 500, frequency: 90, speedY: { min: 10, max: 60 }, speedX: { min: -20, max: 20 }, scale: { start: 0.35, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: [0x6bc9f3, 0xbfeaff], gravityY: 300, blendMode: Phaser.BlendModes.ADD }).setDepth(9);
    const tag = this.add.text(0, 0, `${info.name}`, { fontFamily: 'Inter, sans-serif', fontSize: '12px', fontStyle: 'bold', color: EL[el].hex, stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(11);
    const h: Hero = { info, el, sprite, aura, tag, spawn: { x: 100, y: 600 }, gems: 0, deaths: 0, dead: false, atDoor: false, connected: info.connected, lastGround: 0, wasGround: false };
    this.heroes.set(info.id, h);
    this.ctx.signal(info.id, 'toast', { text: `You are ${EL[el].name}!` });
    if (this.grid.length) this.loadLevel(this.levelIdx);
  }
  handleLeave(pid: string) {
    const h = this.heroes.get(pid);
    if (!h) return;
    h.sprite.destroy(); h.aura.destroy(); h.tag.destroy();
    this.heroes.delete(pid);
    this.inputs.clear(pid);
    if (this.started && !this.ended && this.heroes.size < 2) this.endMatch(false);
  }
  handleConnection(pid: string, connected: boolean) { this.inputs.clear(pid); const h = this.heroes.get(pid); if (h) { h.connected = connected; h.sprite.setAlpha(connected ? 1 : 0.5); } }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  begin() { this.started = true; for (const h of this.heroes.values()) this.ctx.signal(h.info.id, 'toast', { text: `You are ${EL[h.el].name}!` }); }

  tileAt(px: number, py: number) {
    const x = Math.floor(px / TS), y = Math.floor(py / TS);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
    return this.grid[y][x];
  }

  update(_t: number, delta: number) {
    const now = this.time.now;
    if (this.started && !this.ended && !this.transitioning) this.elapsed += delta;
    // plates
    let anyPressed = false;
    for (const p of this.plates) {
      const down = [...this.heroes.values()].some((h) => !h.dead && Math.abs(h.sprite.x - p.x) < 24 && Math.abs(h.sprite.y + 17 - (p.y + 20)) < 14);
      if (down !== p.down) { p.down = down; p.img.setY(p.y + (down ? 5 : 0)); if (down) { sfx.blip(); ring(this, p.x, p.y + 18, 0x9fc0e0, 0.8, 200); } }
      anyPressed ||= down;
    }
    const insideGate = [...this.heroes.values()].some((h) => this.tileAt(h.sprite.x, h.sprite.y) === 'a');
    this.setGates(anyPressed || insideGate);
    // lever (one touch raises the bridge for good)
    if (this.lever && !this.lever.on && [...this.heroes.values()].some((h) => Phaser.Math.Distance.Between(h.sprite.x, h.sprite.y, this.lever!.x, this.lever!.y) < 30)) {
      this.lever.on = true;
      this.lever.img.setTexture('et-lever-on');
      this.setBridge(true);
      sfx.powerup();
      ring(this, this.lever.x, this.lever.y, 0xb8f36b, 2, 300);
      floatText(this, this.lever.x, this.lever.y - 30, 'Bridge up!', '#B8F36B', 20);
    }

    for (const h of this.heroes.values()) {
      const s = h.sprite;
      const body = s.body as Phaser.Physics.Arcade.Body;
      h.tag.setPosition(s.x, s.y - 26);
      if (h.dead) continue;
      const pid = h.info.id;
      const can = this.started && !this.transitioning && !this.ended && h.connected;
      const dir = can ? (this.inputs.down(pid, 'right') ? 1 : 0) - (this.inputs.down(pid, 'left') ? 1 : 0) : 0;
      body.setVelocityX(Phaser.Math.Linear(body.velocity.x, dir * RUN, 0.35));
      const grounded = body.blocked.down || body.touching.down;
      if (grounded) h.lastGround = now;
      if (grounded && !h.wasGround) { dust(this, s.x, s.y + 18, EL[h.el].light, 4); sfx.land(); }
      h.wasGround = grounded;
      if (can && this.inputs.consume(pid, 'jump') && now - h.lastGround < 110) { body.setVelocityY(-JUMP); h.lastGround = -1e9; sfx.jump(); }
      if (!this.inputs.down(pid, 'jump') && body.velocity.y < -200) body.setVelocityY(body.velocity.y * 0.85);
      if (dir) s.setFlipX(dir < 0);
      s.setTexture(`et-${h.el}-${!grounded ? 'jump' : Math.abs(body.velocity.x) > 30 && Math.floor(now / 120) % 2 ? 'run' : 'idle'}`);
      // hazards: check the tiles under both feet
      if (grounded) {
        for (const fx of [s.x - 9, s.x + 9]) {
          const t = this.tileAt(fx, s.y + 22);
          if ((EL[h.el].deadly as readonly string[]).includes(t)) { this.die(h, t); break; }
        }
      }
      // gems
      for (const gm of this.gems) {
        if (gm.el !== h.el || !gm.img.active) continue;
        if (Phaser.Math.Distance.Between(s.x, s.y, gm.img.x, gm.img.y) < 26) {
          h.gems++;
          sfx.coin();
          burst(this, gm.img.x, gm.img.y, EL[h.el].light, { count: 14, speed: 180, life: 450 });
          ring(this, gm.img.x, gm.img.y, EL[h.el].color, 1, 220);
          gm.img.destroy();
        }
      }
      // doors
      const d = this.doors[h.el];
      h.atDoor = !!d && grounded && Math.abs(s.x - d.x) < 22 && Math.abs(s.y + 17 - d.y) < 10;
      if (d) d.glow.setAlpha(h.atDoor ? 0.6 : 0);
    }
    const heroes = [...this.heroes.values()];
    if (this.started && !this.transitioning && !this.ended && heroes.length === 2 && heroes.every((h) => h.atDoor)) this.levelDone();
    const gemsLeft = this.gems.filter((g) => g.img.active).length;
    const s = Math.floor(this.elapsed / 1000);
    this.hud.setText(`${LEVELS[this.levelIdx].name}  ·  ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}  ·  gems left ${gemsLeft}  ·  deaths ${heroes.reduce((a, h) => a + h.deaths, 0)}`);
    if (heroes.length < 2 && this.started) this.hint.setText('Ember & Tide needs two players!');
  }

  die(h: Hero, tile: string) {
    h.dead = true;
    h.deaths++;
    const s = h.sprite;
    const col = tile === 'r' ? 0xf28c28 : tile === 'b' ? 0x6bc9f3 : 0xb8f36b;
    burst(this, s.x, s.y, col, { count: 30, speed: 260, life: 700, gravity: 300 });
    burst(this, s.x, s.y, EL[h.el].color, { count: 16, speed: 200, life: 500, tex: 'fx-px' });
    sfx.hurt();
    this.cameras.main.shake(140, 0.006);
    s.setVelocity(0, 0).setAlpha(0);
    (s.body as Phaser.Physics.Arcade.Body).enable = false;
    h.aura.stop();
    this.ctx.signal(h.info.id, 'vibrate', { ms: 250 });
    this.ctx.signal(h.info.id, 'toast', { text: tile === 'g' ? 'Goo is deadly to both!' : h.el === 'ember' ? 'Ember can’t swim!' : 'Tide evaporated!' });
    this.time.delayedCall(900, () => {
      if (!s.active) return;
      s.setPosition(h.spawn.x, h.spawn.y).setAlpha(1);
      (s.body as Phaser.Physics.Arcade.Body).enable = true;
      h.aura.start();
      h.dead = false;
      ring(this, s.x, s.y, EL[h.el].color, 1.5, 300);
    });
  }

  levelDone() {
    this.transitioning = true;
    sfx.win();
    flash(this, 0xf3c96b, 150);
    for (const h of this.heroes.values()) {
      const d = this.doors[h.el]!;
      burst(this, d.x, d.y - 40, EL[h.el].light, { count: 40, speed: 300, life: 800 });
      this.tweens.add({ targets: h.sprite, alpha: 0, scale: 0.5, duration: 400 });
    }
    music.setIntensity((this.levelIdx + 1) / LEVELS.length);
    if (this.levelIdx + 1 >= LEVELS.length) return this.endMatch(true);
    this.showBanner('LEVEL COMPLETE!', '#B8F36B');
    this.time.delayedCall(1800, () => {
      for (const h of this.heroes.values()) h.sprite.setScale(1);
      this.loadLevel(this.levelIdx + 1);
      this.transitioning = false;
    });
  }

  endMatch(victory: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.banner.setText(victory ? 'TEMPLE CLEARED!' : 'GAME OVER').setColor(victory ? '#B8F36B' : '#F25F5C');
    this.tweens.killTweensOf(this.banner);
    this.banner.setAlpha(1).setScale(1);
    if (!victory) sfx.lose();
    const heroes = [...this.heroes.values()];
    const timeBonus = victory ? Math.max(0, 300 - Math.round(this.elapsed / 1000)) : 0;
    const list = heroes.sort((a, b) => (b.gems * 20 - b.deaths * 15) - (a.gems * 20 - a.deaths * 15));
    this.time.delayedCall(2000, () => this.ctx.finish(list.map((h, i) => ({
      playerId: h.info.id, place: i + 1,
      score: Math.max(0, h.gems * 20 - h.deaths * 15 + timeBonus + (victory ? 100 : this.levelIdx * 30)),
      timeMs: victory ? Math.round(this.elapsed) : undefined, stats: { gems: h.gems, deaths: h.deaths },
    }))));
  }
}

const EmberTide: GameModule = { create: (ctx) => bootScene(ctx, new EmberTideScene(), 'ember-tide', GRAV) };
export default EmberTide;
