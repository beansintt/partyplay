import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, flash, floatText, hitStop, makeFxTextures, ring, sparks, starfield, trail } from '../fx';
import { makeHud } from './hud';

const WW = 2400, WH = 1500;
const MAX_WAVES = 12;
const SHIP_ACCEL = 1500, SHIP_MAX = 330, SHIP_DRAG = 900;
const MAG = 24, RELOAD_MS = 1100;
const SPECIAL_CD = 12000;
const REVIVE_MS = 1800;

type EnemyKind = 'chaser' | 'swarm' | 'shooter' | 'tank';
const ENEMY: Record<EnemyKind, { hp: number; speed: number; score: number; color: number; radius: number }> = {
  chaser: { hp: 2, speed: 150, score: 10, color: 0xf25f5c, radius: 16 },
  swarm: { hp: 1, speed: 210, score: 5, color: 0xf3c93b, radius: 11 },
  shooter: { hp: 4, speed: 110, score: 25, color: 0x9b5de5, radius: 18 },
  tank: { hp: 16, speed: 60, score: 60, color: 0xf28c28, radius: 32 },
};
type PowerKind = 'rapid' | 'spread' | 'heal' | 'shield';
const POWER_COLORS: Record<PowerKind, number> = { rapid: 0xf3c93b, spread: 0x6bc9f3, heal: 0xb8f36b, shield: 0x9b5de5 };

interface Pilot {
  info: PublicPlayer;
  ship: Phaser.Physics.Arcade.Image;
  shieldFx: Phaser.GameObjects.Image;
  reviveRing: Phaser.GameObjects.Graphics;
  tag: Phaser.GameObjects.Text;
  engine: Phaser.GameObjects.Particles.ParticleEmitter;
  hp: number;
  ammo: number;
  reloadingUntil: number;
  nextShot: number;
  specialReadyAt: number;
  invulnUntil: number;
  rapidUntil: number;
  spreadUntil: number;
  shieldUntil: number;
  downed: boolean;
  reviveProgress: number;
  score: number;
  kills: number;
  connected: boolean;
  aim: number;
}

class SpaceScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  pilots = new Map<string, Pilot>();
  enemies!: Phaser.Physics.Arcade.Group;
  pBullets!: Phaser.Physics.Arcade.Group;
  eBullets!: Phaser.Physics.Arcade.Group;
  powerups!: Phaser.Physics.Arcade.Group;
  wave = 0;
  waveQueue: EnemyKind[] = [];
  nextSpawn = 0;
  waveClearAt = 0;
  started = false;
  ended = false;
  elapsed = 0;
  zoom = 1;
  hud!: ReturnType<typeof makeHud>;
  hudTimer = 0;
  banner!: Phaser.GameObjects.Text;

  constructor() { super('space-survival'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    PLAYER_COLORS.forEach((hex, i) => {
      const c = Phaser.Display.Color.HexStringToColor(hex).color;
      g.fillStyle(c).fillTriangle(40, 18, 4, 2, 4, 34);
      g.fillStyle(0x0b1020).fillTriangle(30, 18, 12, 10, 12, 26);
      g.fillStyle(c).fillCircle(20, 18, 4);
      g.fillStyle(0xffffff, 0.35).fillTriangle(40, 18, 8, 6, 14, 18);
      g.generateTexture(`ship${i}`, 42, 36);
      g.clear();
    });
    // enemies
    g.fillStyle(ENEMY.chaser.color).fillPoints([{ x: 18, y: 0 }, { x: 36, y: 18 }, { x: 18, y: 36 }, { x: 0, y: 18 }], true);
    g.fillStyle(0x0b1020).fillCircle(18, 18, 6); g.fillStyle(0xffffff).fillCircle(18, 18, 2);
    g.generateTexture('e-chaser', 36, 36); g.clear();
    g.fillStyle(ENEMY.swarm.color).fillTriangle(24, 12, 0, 0, 0, 24);
    g.generateTexture('e-swarm', 24, 24); g.clear();
    const hexPts = (cx: number, cy: number, r: number) => Array.from({ length: 6 }, (_, k) => ({ x: cx + Math.cos((k / 6) * Math.PI * 2) * r, y: cy + Math.sin((k / 6) * Math.PI * 2) * r }));
    g.fillStyle(ENEMY.shooter.color).fillPoints(hexPts(20, 20, 20), true);
    g.fillStyle(0x0b1020).fillPoints(hexPts(20, 20, 11), true); g.fillStyle(0xf36bc9).fillCircle(20, 20, 5);
    g.generateTexture('e-shooter', 40, 40); g.clear();
    g.fillStyle(ENEMY.tank.color).fillRoundedRect(0, 0, 68, 68, 14);
    g.fillStyle(0x0b1020).fillRoundedRect(12, 12, 44, 44, 10); g.fillStyle(0xf25f5c).fillCircle(34, 34, 12); g.fillStyle(0xffffff, 0.8).fillCircle(34, 34, 4);
    g.generateTexture('e-tank', 68, 68); g.clear();
    // bullets
    g.fillStyle(0xffffff).fillRoundedRect(0, 0, 18, 6, 3);
    g.generateTexture('b-player', 18, 6); g.clear();
    g.fillStyle(0xf36bc9).fillCircle(7, 7, 7); g.fillStyle(0xffffff).fillCircle(7, 7, 3);
    g.generateTexture('b-enemy', 14, 14); g.clear();
    // powerups
    (Object.keys(POWER_COLORS) as PowerKind[]).forEach((k) => {
      g.lineStyle(3, POWER_COLORS[k]).strokeCircle(18, 18, 16);
      g.fillStyle(POWER_COLORS[k], 0.25).fillCircle(18, 18, 16);
      g.fillStyle(POWER_COLORS[k]);
      if (k === 'rapid') g.fillTriangle(20, 6, 10, 20, 18, 20).fillTriangle(16, 30, 26, 16, 18, 16);
      if (k === 'spread') { g.fillRect(17, 8, 3, 20); g.fillTriangle(8, 12, 12, 10, 18, 26); g.fillTriangle(28, 12, 24, 10, 18, 26); }
      if (k === 'heal') g.fillRect(15, 8, 6, 20).fillRect(8, 15, 20, 6);
      if (k === 'shield') g.lineStyle(3, POWER_COLORS[k]).strokeCircle(18, 18, 8);
      g.generateTexture(`pw-${k}`, 36, 36); g.clear();
    });
    g.lineStyle(3, 0x9b5de5, 0.9).strokeCircle(32, 32, 30).fillStyle(0x9b5de5, 0.12).fillCircle(32, 32, 30);
    g.generateTexture('shield-bubble', 64, 64);
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.makeTextures();
    this.cameras.main.setBackgroundColor('#05070f');
    starfield(this, WW, WH, 3, 120);
    // nebula glows
    [[400, 300, 0x6384a5], [1900, 1100, 0x9b5de5], [1300, 600, 0x6bc9f3]].forEach(([x, y, c]) => {
      const n = this.add.image(x, y, 'fx-dot').setTint(c).setScale(40).setAlpha(0.08).setScrollFactor(0.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(-12);
      this.tweens.add({ targets: n, alpha: 0.13, duration: 4000, yoyo: true, repeat: -1 });
    });
    // arena border
    const border = this.add.graphics().setDepth(1);
    border.lineStyle(4, 0x6384a5, 0.6).strokeRoundedRect(0, 0, WW, WH, 30);
    border.lineStyle(14, 0x6384a5, 0.08).strokeRoundedRect(0, 0, WW, WH, 30);
    // grid
    const grid = this.add.graphics().setDepth(-5);
    grid.lineStyle(1, 0x1c2742, 0.6);
    for (let x = 0; x <= WW; x += 100) grid.lineBetween(x, 0, x, WH);
    for (let y = 0; y <= WH; y += 100) grid.lineBetween(0, y, WW, y);

    this.physics.world.setBounds(0, 0, WW, WH);
    this.enemies = this.physics.add.group();
    this.pBullets = this.physics.add.group({ maxSize: 260 });
    this.eBullets = this.physics.add.group({ maxSize: 200 });
    this.powerups = this.physics.add.group();

    this.physics.add.overlap(this.pBullets, this.enemies, (b, e) => this.bulletHitsEnemy(b as Phaser.Physics.Arcade.Image, e as Phaser.Physics.Arcade.Image));
    this.physics.add.collider(this.enemies, this.enemies);

    this.banner = this.add.text(0, 0, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '64px', fontStyle: 'bold', color: '#EEF2FF', stroke: '#05070f', strokeThickness: 10 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(100).setAlpha(0);

    for (const p of this.ctx.players) this.handleJoin(p);
    this.hud = makeHud(this.ctx.parent);
    this.scale.on('resize', () => this.updateCamera(true));
    this.updateCamera(true);
    this.onReady();
  }

  // ---------- players ----------
  handleJoin(info: PublicPlayer) {
    if (this.pilots.has(info.id)) return;
    const i = info.slot % 4;
    const a = (i / 4) * Math.PI * 2;
    const alive = [...this.pilots.values()].find((p) => !p.downed);
    const x = alive ? alive.ship.x + Math.cos(a) * 60 : WW / 2 + Math.cos(a) * 80;
    const y = alive ? alive.ship.y + Math.sin(a) * 60 : WH / 2 + Math.sin(a) * 80;
    const ship = this.physics.add.image(x, y, `ship${i}`).setDepth(10).setRotation(a + Math.PI).setScale(1.3);
    ship.setCircle(15, 6, 3).setDrag(SHIP_DRAG).setMaxVelocity(SHIP_MAX).setCollideWorldBounds(true);
    ship.setData('pid', info.id);
    const engine = trail(this, ship, PLAYER_COLORS[i], { scale: 0.45, life: 260, freq: 20 });
    const p: Pilot = {
      info, ship, engine,
      shieldFx: this.add.image(x, y, 'shield-bubble').setDepth(11).setVisible(false).setBlendMode(Phaser.BlendModes.ADD),
      reviveRing: this.add.graphics().setDepth(9),
      tag: this.add.text(x, y, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '13px', fontStyle: 'bold', color: PLAYER_COLORS[i], stroke: '#05070f', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(12),
      hp: 100, ammo: MAG, reloadingUntil: 0, nextShot: 0, specialReadyAt: 0, invulnUntil: 0, rapidUntil: 0, spreadUntil: 0, shieldUntil: 0,
      downed: false, reviveProgress: 0, score: 0, kills: 0, connected: info.connected, aim: a + Math.PI,
    };
    this.pilots.set(info.id, p);
    this.physics.add.overlap(ship, this.eBullets, (_s, b) => { (b as Phaser.Physics.Arcade.Image).disableBody(true, true); this.damage(p, 10, (b as Phaser.Physics.Arcade.Image).x, (b as Phaser.Physics.Arcade.Image).y); });
    this.physics.add.overlap(ship, this.enemies, (_s, e) => this.contact(p, e as Phaser.Physics.Arcade.Image));
    this.physics.add.overlap(ship, this.powerups, (_s, pw) => this.collect(p, pw as Phaser.Physics.Arcade.Image));
  }
  handleLeave(pid: string) {
    const p = this.pilots.get(pid);
    if (!p) return;
    p.engine.destroy(); p.ship.destroy(); p.shieldFx.destroy(); p.reviveRing.destroy(); p.tag.destroy();
    this.pilots.delete(pid);
    this.inputs.clear(pid);
    this.checkGameOver();
  }
  handleConnection(pid: string, connected: boolean) {
    this.inputs.clear(pid);
    const p = this.pilots.get(pid);
    if (p) { p.connected = connected; p.ship.setAlpha(connected ? 1 : 0.4); }
  }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  begin() { this.started = true; this.startWave(); }

  // ---------- waves ----------
  startWave() {
    this.wave++;
    const n = this.wave;
    const players = Math.max(1, this.pilots.size);
    const q: EnemyKind[] = [];
    const scale = 0.7 + players * 0.3;
    for (let k = 0; k < Math.round((5 + n * 3) * scale); k++) q.push('chaser');
    if (n >= 2) for (let k = 0; k < Math.round((n * 3) * scale); k++) q.push('swarm');
    if (n >= 3) for (let k = 0; k < Math.round((n - 1) * scale); k++) q.push('shooter');
    if (n >= 4 && n % 2 === 0) for (let k = 0; k < Math.floor(n / 4) * players; k++) q.push('tank');
    this.waveQueue = Phaser.Utils.Array.Shuffle(q);
    this.nextSpawn = this.time.now + 1200;
    this.waveClearAt = 0;
    music.setIntensity(n / MAX_WAVES);
    this.showBanner(n === MAX_WAVES ? 'FINAL WAVE' : `WAVE ${n}`, n === MAX_WAVES ? '#F25F5C' : '#EEF2FF');
    sfx.wave();
  }

  showBanner(text: string, color = '#EEF2FF') {
    this.banner.setText(text).setColor(color).setPosition(this.scale.width / 2, this.scale.height * 0.3).setScale(0.6).setAlpha(0);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 1, scale: 1, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1400, duration: 400 });
  }

  spawnEnemy(kind: EnemyKind) {
    // spawn just outside the camera view, inside the arena
    const cam = this.cameras.main;
    const v = cam.worldView;
    let x = 0, y = 0;
    for (let tries = 0; tries < 10; tries++) {
      const side = Phaser.Math.Between(0, 3);
      x = side === 0 ? v.x - 80 : side === 1 ? v.right + 80 : Phaser.Math.Between(v.x, v.right);
      y = side === 2 ? v.y - 80 : side === 3 ? v.bottom + 80 : Phaser.Math.Between(v.y, v.bottom);
      if (x > 40 && x < WW - 40 && y > 40 && y < WH - 40) break;
      x = Phaser.Math.Clamp(x, 60, WW - 60); y = Phaser.Math.Clamp(y, 60, WH - 60);
    }
    const def = ENEMY[kind];
    const e = this.physics.add.image(x, y, `e-${kind}`).setDepth(8);
    this.enemies.add(e); // add first: group defaults would overwrite body settings
    e.setCircle(def.radius, e.width / 2 - def.radius, e.height / 2 - def.radius);
    e.setData({ kind, hp: def.hp * (1 + (this.wave - 1) * 0.08), nextFire: this.time.now + Phaser.Math.Between(800, 2000), wob: Math.random() * 10 });
    e.setCollideWorldBounds(true);
    e.setScale(0);
    this.tweens.add({ targets: e, scale: 1, duration: 250, ease: 'Back.out' });
    ring(this, x, y, def.color, 1.2, 300);
  }

  // ---------- combat ----------
  fire(p: Pilot, now: number) {
    if (now < p.reloadingUntil || now < p.nextShot) return;
    if (p.ammo <= 0) { this.reload(p, now); sfx.empty(); return; }
    const rapid = now < p.rapidUntil;
    p.nextShot = now + (rapid ? 70 : 140);
    p.ammo--;
    const angles = now < p.spreadUntil ? [-0.2, 0, 0.2] : [0];
    for (const da of angles) {
      const ang = p.aim + da + Phaser.Math.FloatBetween(-0.03, 0.03);
      const b = this.pBullets.get(p.ship.x + Math.cos(ang) * 22, p.ship.y + Math.sin(ang) * 22, 'b-player') as Phaser.Physics.Arcade.Image | null;
      if (!b) continue;
      b.enableBody(true, b.x, b.y, true, true);
      b.setRotation(ang).setDepth(7).setTint(Phaser.Display.Color.HexStringToColor(PLAYER_COLORS[p.info.slot % 4]).color).setBlendMode(Phaser.BlendModes.ADD);
      (b.body as Phaser.Physics.Arcade.Body).setSize(10, 10).setAllowGravity(false);
      b.setVelocity(Math.cos(ang) * 900, Math.sin(ang) * 900);
      b.setData({ owner: p.info.id, dieAt: now + 900 });
    }
    // muzzle flash + recoil
    const mf = this.add.image(p.ship.x + Math.cos(p.aim) * 24, p.ship.y + Math.sin(p.aim) * 24, 'fx-dot').setScale(0.9).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setDepth(12);
    this.tweens.add({ targets: mf, scale: 0, alpha: 0, duration: 80, onComplete: () => mf.destroy() });
    p.ship.body!.velocity.x -= Math.cos(p.aim) * 12;
    p.ship.body!.velocity.y -= Math.sin(p.aim) * 12;
    sfx.laser();
    if (p.ammo === 0) this.reload(p, now);
  }

  reload(p: Pilot, now: number) {
    if (now < p.reloadingUntil || p.ammo === MAG) return;
    p.reloadingUntil = now + RELOAD_MS;
    sfx.reload();
    this.time.delayedCall(RELOAD_MS, () => { p.ammo = MAG; });
  }

  bulletHitsEnemy(b: Phaser.Physics.Arcade.Image, e: Phaser.Physics.Arcade.Image) {
    if (!b.active || !e.active) return;
    b.disableBody(true, true);
    const hp = e.getData('hp') - 1;
    e.setData('hp', hp);
    e.setTintFill(0xffffff);
    this.time.delayedCall(50, () => e.active && e.clearTint());
    sparks(this, b.x, b.y, ENEMY[e.getData('kind') as EnemyKind].color, Phaser.Math.RadToDeg(b.rotation) + 180, 40, 4, 250);
    const kb = 60 / (e.getData('kind') === 'tank' ? 4 : 1);
    e.body!.velocity.x += Math.cos(b.rotation) * kb;
    e.body!.velocity.y += Math.sin(b.rotation) * kb;
    if (hp <= 0) this.killEnemy(e, b.getData('owner'));
  }

  killEnemy(e: Phaser.Physics.Arcade.Image, ownerId?: string) {
    const kind = e.getData('kind') as EnemyKind;
    const def = ENEMY[kind];
    const big = kind === 'tank';
    burst(this, e.x, e.y, def.color, { count: big ? 50 : 16, speed: big ? 420 : 260, life: big ? 900 : 550, scale: big ? 1.2 : 0.8 });
    burst(this, e.x, e.y, 0xffffff, { count: big ? 14 : 5, speed: 120, life: 300, tex: 'fx-px', scale: 1 });
    ring(this, e.x, e.y, def.color, big ? 5 : 2, big ? 600 : 350);
    sfx.explode(big);
    if (big) { this.cameras.main.shake(250, 0.01); hitStop(this, 70); }
    else this.cameras.main.shake(60, 0.002);
    const owner = ownerId ? this.pilots.get(ownerId) : undefined;
    if (owner) {
      owner.score += def.score;
      owner.kills++;
      if (big || kind === 'shooter') floatText(this, e.x, e.y - 20, `+${def.score}`, PLAYER_COLORS[owner.info.slot % 4], big ? 26 : 18);
    }
    // power-up drops
    const dropChance = big ? 1 : kind === 'shooter' ? 0.35 : 0.06;
    if (Math.random() < dropChance) this.dropPower(e.x, e.y);
    e.destroy();
  }

  dropPower(x: number, y: number) {
    const anyHurt = [...this.pilots.values()].some((p) => p.hp < 60 || p.downed);
    const kinds: PowerKind[] = anyHurt ? ['heal', 'heal', 'rapid', 'spread', 'shield'] : ['rapid', 'spread', 'shield', 'heal'];
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    const pw = this.physics.add.image(x, y, `pw-${kind}`).setDepth(6);
    this.powerups.add(pw);
    pw.setData({ kind, dieAt: this.time.now + 12000 });
    this.tweens.add({ targets: pw, scale: { from: 0.9, to: 1.15 }, duration: 500, yoyo: true, repeat: -1 });
    const glow = this.add.image(x, y, 'fx-dot').setTint(POWER_COLORS[kind]).setScale(2.2).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(5);
    pw.setData('glow', glow);
  }

  collect(p: Pilot, pw: Phaser.Physics.Arcade.Image) {
    if (!pw.active || p.downed) return;
    const kind = pw.getData('kind') as PowerKind;
    const now = this.time.now;
    if (kind === 'heal') p.hp = Math.min(100, p.hp + 40);
    if (kind === 'rapid') p.rapidUntil = now + 8000;
    if (kind === 'spread') p.spreadUntil = now + 8000;
    if (kind === 'shield') p.shieldUntil = now + 6000;
    (pw.getData('glow') as Phaser.GameObjects.Image)?.destroy();
    ring(this, pw.x, pw.y, POWER_COLORS[kind], 2, 350);
    floatText(this, pw.x, pw.y - 20, kind.toUpperCase(), `#${POWER_COLORS[kind].toString(16).padStart(6, '0')}`, 20);
    pw.destroy();
    sfx.powerup();
    this.ctx.signal(p.info.id, 'toast', { text: kind === 'heal' ? '+40 HP' : `${kind[0].toUpperCase()}${kind.slice(1)}!` });
  }

  damage(p: Pilot, amount: number, fromX: number, fromY: number): boolean {
    const now = this.time.now;
    if (p.downed || now < p.invulnUntil) return false;
    if (now < p.shieldUntil) { ring(this, p.ship.x, p.ship.y, 0x9b5de5, 1.2, 200); sfx.block(); return true; }
    p.hp -= amount;
    p.invulnUntil = now + 500;
    const ang = Math.atan2(p.ship.y - fromY, p.ship.x - fromX);
    p.ship.setVelocity(Math.cos(ang) * 380, Math.sin(ang) * 380);
    sparks(this, p.ship.x, p.ship.y, PLAYER_COLORS[p.info.slot % 4], Phaser.Math.RadToDeg(ang), 60, 10);
    this.cameras.main.shake(120, 0.006);
    sfx.hurt();
    this.ctx.signal(p.info.id, 'vibrate', { ms: 90 });
    if (p.hp <= 0) this.down(p);
    return true;
  }

  contact(p: Pilot, e: Phaser.Physics.Arcade.Image) {
    const kind = e.getData('kind') as EnemyKind;
    if (!e.active) return;
    const hit = this.damage(p, kind === 'tank' ? 25 : kind === 'swarm' ? 8 : 15, e.x, e.y);
    if (hit && kind !== 'tank') this.killEnemy(e);
  }

  down(p: Pilot) {
    p.hp = 0;
    p.downed = true;
    p.reviveProgress = 0;
    p.ship.setVelocity(0, 0).setTint(0x4a5578);
    p.engine.stop();
    burst(this, p.ship.x, p.ship.y, PLAYER_COLORS[p.info.slot % 4], { count: 40, speed: 380, life: 800 });
    flash(this, 0xf25f5c, 150);
    sfx.explode(true);
    this.ctx.signal(p.info.id, 'toast', { text: 'Downed! Teammates can revive you' });
    this.ctx.signal(p.info.id, 'vibrate', { ms: 350 });
    this.checkGameOver();
  }

  special(p: Pilot, now: number) {
    if (now < p.specialReadyAt || p.downed) return;
    p.specialReadyAt = now + SPECIAL_CD;
    const R = 260;
    ring(this, p.ship.x, p.ship.y, PLAYER_COLORS[p.info.slot % 4], 9, 500);
    ring(this, p.ship.x, p.ship.y, 0xffffff, 6, 350);
    flash(this, PLAYER_COLORS[p.info.slot % 4], 120);
    sfx.shield();
    hitStop(this, 50);
    for (const b of this.eBullets.getChildren() as Phaser.Physics.Arcade.Image[]) {
      if (b.active && Phaser.Math.Distance.Between(b.x, b.y, p.ship.x, p.ship.y) < R * 1.3) { burst(this, b.x, b.y, 0xf36bc9, { count: 4, speed: 80, life: 250 }); b.disableBody(true, true); }
    }
    for (const e of [...this.enemies.getChildren()] as Phaser.Physics.Arcade.Image[]) {
      const d = Phaser.Math.Distance.Between(e.x, e.y, p.ship.x, p.ship.y);
      if (d < R) {
        const ang = Math.atan2(e.y - p.ship.y, e.x - p.ship.x);
        e.setVelocity(Math.cos(ang) * 600, Math.sin(ang) * 600);
        e.setData('hp', e.getData('hp') - 3);
        if (e.getData('hp') <= 0) this.killEnemy(e, p.info.id);
      }
    }
    p.shieldUntil = Math.max(p.shieldUntil, now + 1500);
  }

  // ---------- loop ----------
  update(_t: number, delta: number) {
    const now = this.time.now;
    const dt = delta / 1000;
    if (this.started && !this.ended) this.elapsed += delta;

    for (const p of this.pilots.values()) this.updatePilot(p, now, dt);
    this.updateEnemies(now);

    // bullets lifetime
    for (const b of this.pBullets.getChildren() as Phaser.Physics.Arcade.Image[]) if (b.active && (now > b.getData('dieAt') || b.x < 0 || b.x > WW || b.y < 0 || b.y > WH)) b.disableBody(true, true);
    for (const b of this.eBullets.getChildren() as Phaser.Physics.Arcade.Image[]) if (b.active && (now > b.getData('dieAt') || b.x < 0 || b.x > WW || b.y < 0 || b.y > WH)) b.disableBody(true, true);
    for (const pw of [...this.powerups.getChildren()] as Phaser.Physics.Arcade.Image[]) {
      const left = pw.getData('dieAt') - now;
      if (left < 3000) pw.setAlpha(Math.floor(now / 120) % 2 ? 0.3 : 1);
      if (left <= 0) { (pw.getData('glow') as Phaser.GameObjects.Image)?.destroy(); pw.destroy(); }
    }

    // spawning & wave progress
    if (this.started && !this.ended) {
      if (this.waveQueue.length && now >= this.nextSpawn) {
        const burstN = Math.min(this.waveQueue.length, this.wave >= 5 ? 3 : 2);
        for (let k = 0; k < burstN; k++) this.spawnEnemy(this.waveQueue.pop()!);
        this.nextSpawn = now + Math.max(350, 1100 - this.wave * 60);
      }
      if (!this.waveQueue.length && this.enemies.countActive() === 0) {
        if (!this.waveClearAt) {
          this.waveClearAt = now;
          if (this.wave >= MAX_WAVES) { this.endMatch(true); }
          else {
            this.showBanner('WAVE CLEARED', '#B8F36B');
            sfx.checkpoint();
            // revive everyone between waves with a little health
            for (const p of this.pilots.values()) if (p.downed) this.revive(p, 30);
            for (const p of this.pilots.values()) p.hp = Math.min(100, p.hp + 15);
          }
        } else if (now - this.waveClearAt > 2600 && !this.ended) this.startWave();
      }
    }

    this.updateCamera(false);
    this.hudTimer += delta;
    if (this.hudTimer > 100) { this.hudTimer = 0; this.hud.render(this.hudState(now)); }
  }

  updatePilot(p: Pilot, now: number, dt: number) {
    const s = p.ship;
    const pid = p.info.id;
    p.tag.setPosition(s.x, s.y - 26);
    p.shieldFx.setPosition(s.x, s.y).setVisible(now < p.shieldUntil && !p.downed).setScale(1 + Math.sin(now / 80) * 0.04);
    p.reviveRing.clear();
    if (p.downed) {
      s.setAcceleration(0, 0);
      s.rotation += dt * 0.6;
      // revive by teammates nearby
      const helpers = [...this.pilots.values()].filter((o) => o !== p && !o.downed && o.connected && Phaser.Math.Distance.Between(o.ship.x, o.ship.y, s.x, s.y) < 90);
      p.reviveProgress = helpers.length ? Math.min(REVIVE_MS, p.reviveProgress + dt * 1000 * helpers.length) : Math.max(0, p.reviveProgress - dt * 500);
      p.reviveRing.lineStyle(3, 0x26324f).strokeCircle(s.x, s.y, 44);
      p.reviveRing.lineStyle(5, 0xb8f36b).beginPath().arc(s.x, s.y, 44, -Math.PI / 2, -Math.PI / 2 + (p.reviveProgress / REVIVE_MS) * Math.PI * 2).strokePath();
      if (p.reviveProgress >= REVIVE_MS) this.revive(p, 40);
      return;
    }
    s.setAlpha(now < p.invulnUntil ? (Math.floor(now / 70) % 2 ? 0.4 : 1) : p.connected ? 1 : 0.4);
    if (!this.started || this.ended || !p.connected) { s.setAcceleration(0, 0); return; }
    const mv = this.inputs.stick(pid, 'move');
    const m = Math.hypot(mv.x, mv.y);
    if (m > 0.12) s.setAcceleration(mv.x * SHIP_ACCEL, mv.y * SHIP_ACCEL); else s.setAcceleration(0, 0);
    const aim = this.inputs.stick(pid, 'aim');
    const am = Math.hypot(aim.x, aim.y);
    if (am > 0.3) {
      p.aim = Math.atan2(aim.y, aim.x);
      this.fire(p, now);
    } else if (m > 0.2) p.aim = Phaser.Math.Angle.RotateTo(p.aim, Math.atan2(mv.y, mv.x), 0.15);
    s.setRotation(p.aim);
    if (this.inputs.consume(pid, 'reload')) this.reload(p, now);
    if (this.inputs.consume(pid, 'special')) this.special(p, now);
  }

  revive(p: Pilot, hp: number) {
    p.downed = false;
    p.hp = hp;
    p.invulnUntil = this.time.now + 1500;
    p.ship.clearTint();
    p.engine.start();
    ring(this, p.ship.x, p.ship.y, 0xb8f36b, 3, 500);
    burst(this, p.ship.x, p.ship.y, 0xb8f36b, { count: 20, speed: 200 });
    sfx.revive();
    this.ctx.signal(p.info.id, 'toast', { text: 'Revived!' });
  }

  nearestPilot(x: number, y: number) {
    let best: Pilot | null = null, bd = Infinity;
    for (const p of this.pilots.values()) {
      if (p.downed) continue;
      const d = Phaser.Math.Distance.Between(x, y, p.ship.x, p.ship.y);
      if (d < bd) { bd = d; best = p; }
    }
    return { p: best, d: bd };
  }

  updateEnemies(now: number) {
    const speedScale = 1 + (this.wave - 1) * 0.05;
    for (const e of this.enemies.getChildren() as Phaser.Physics.Arcade.Image[]) {
      if (!e.active) continue;
      const kind = e.getData('kind') as EnemyKind;
      const def = ENEMY[kind];
      const { p, d } = this.nearestPilot(e.x, e.y);
      if (!p) { e.setAcceleration(0, 0); continue; }
      const ang = Math.atan2(p.ship.y - e.y, p.ship.x - e.x);
      const sp = def.speed * speedScale;
      const body = e.body as Phaser.Physics.Arcade.Body;
      let tx = Math.cos(ang) * sp, ty = Math.sin(ang) * sp;
      if (kind === 'swarm') { const w = Math.sin(now / 200 + e.getData('wob')) * 0.9; tx += Math.cos(ang + Math.PI / 2) * sp * w; ty += Math.sin(ang + Math.PI / 2) * sp * w; }
      if (kind === 'shooter') {
        const pref = 380;
        const sgn = d > pref + 40 ? 1 : d < pref - 40 ? -1 : 0;
        tx = Math.cos(ang) * sp * sgn + Math.cos(ang + Math.PI / 2) * sp * 0.6;
        ty = Math.sin(ang) * sp * sgn + Math.sin(ang + Math.PI / 2) * sp * 0.6;
      }
      body.velocity.x = Phaser.Math.Linear(body.velocity.x, tx, 0.06);
      body.velocity.y = Phaser.Math.Linear(body.velocity.y, ty, 0.06);
      e.setRotation(kind === 'tank' ? e.rotation + 0.01 : ang);
      if ((kind === 'shooter' || kind === 'tank') && now >= e.getData('nextFire') && d < 900) {
        e.setData('nextFire', now + (kind === 'tank' ? 2800 : Math.max(900, 1800 - this.wave * 60)));
        const angles = kind === 'tank' ? Array.from({ length: 10 }, (_, k) => (k / 10) * Math.PI * 2 + now / 1000) : [ang];
        for (const a of angles) this.enemyShot(e.x, e.y, a, kind === 'tank' ? 220 : 300);
        e.setScale(1.15); this.tweens.add({ targets: e, scale: 1, duration: 120 });
        sfx.enemyShot();
      }
    }
  }

  enemyShot(x: number, y: number, ang: number, speed: number) {
    const b = this.eBullets.get(x, y, 'b-enemy') as Phaser.Physics.Arcade.Image | null;
    if (!b) return;
    b.enableBody(true, x, y, true, true);
    b.setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    (b.body as Phaser.Physics.Arcade.Body).setCircle(6, 1, 1);
    b.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    b.setData('dieAt', this.time.now + 4000);
  }

  updateCamera(instant: boolean) {
    const cam = this.cameras.main;
    const alive = [...this.pilots.values()].filter((p) => !p.downed);
    const list = alive.length ? alive : [...this.pilots.values()];
    if (!list.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of list) { minX = Math.min(minX, p.ship.x); maxX = Math.max(maxX, p.ship.x); minY = Math.min(minY, p.ship.y); maxY = Math.max(maxY, p.ship.y); }
    const vw = this.scale.width, vh = this.scale.height;
    const base = Math.min(vw / 1300, vh / 760);
    const fit = Math.min(vw / (maxX - minX + 700), vh / (maxY - minY + 500));
    const z = Phaser.Math.Clamp(fit, base * 0.55, base);
    this.zoom = instant ? z : Phaser.Math.Linear(this.zoom, z, 0.05);
    cam.setZoom(this.zoom);
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    cam.setBounds(-200, -200, WW + 400, WH + 400);
    if (instant) cam.centerOn(cx, cy); else cam.centerOn(Phaser.Math.Linear(cam.midPoint.x, cx, 0.08), Phaser.Math.Linear(cam.midPoint.y, cy, 0.08));
    // keep players inside the frame: pull any straggler toward the group
    if (alive.length > 1) {
      const maxSpanX = vw / (base * 0.55) - 160, maxSpanY = vh / (base * 0.55) - 160;
      const gx = alive.reduce((a, p) => a + p.ship.x, 0) / alive.length, gy = alive.reduce((a, p) => a + p.ship.y, 0) / alive.length;
      for (const p of alive) {
        if (Math.abs(p.ship.x - gx) > maxSpanX / 2) p.ship.body!.velocity.x += Math.sign(gx - p.ship.x) * 60;
        if (Math.abs(p.ship.y - gy) > maxSpanY / 2) p.ship.body!.velocity.y += Math.sign(gy - p.ship.y) * 60;
      }
    }
  }

  checkGameOver() {
    if (!this.started || this.ended) return;
    const list = [...this.pilots.values()];
    if (list.length && list.every((p) => p.downed)) this.endMatch(false);
  }

  endMatch(victory: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.showBanner(victory ? 'YOU SURVIVED!' : 'GAME OVER', victory ? '#B8F36B' : '#F25F5C');
    if (victory) { sfx.win(); for (let i = 0; i < 6; i++) this.time.delayedCall(i * 150, () => { const c = this.cameras.main.worldView; burst(this, Phaser.Math.Between(c.x, c.right), Phaser.Math.Between(c.y, c.bottom), PLAYER_COLORS[i % 4], { count: 40, speed: 400, life: 1000 }); }); }
    else sfx.lose();
    const bonus = victory ? 200 : this.wave * 10;
    const list = [...this.pilots.values()].sort((a, b) => b.score - a.score);
    this.time.delayedCall(2200, () => this.ctx.finish(list.map((p, i) => ({ playerId: p.info.id, place: i + 1, score: p.score + bonus, timeMs: victory ? Math.round(this.elapsed) : undefined, stats: { kills: p.kills, wave: this.wave } }))));
  }

  hudState(now: number) {
    return {
      wave: this.wave,
      maxWaves: MAX_WAVES,
      enemies: this.enemies.countActive() + this.waveQueue.length,
      pilots: [...this.pilots.values()].sort((a, b) => a.info.slot - b.info.slot).map((p) => ({
        name: p.info.name, slot: p.info.slot, hp: Math.max(0, p.hp), ammo: p.ammo, mag: MAG, reloading: now < p.reloadingUntil,
        special: Math.max(0, 1 - (p.specialReadyAt - now) / SPECIAL_CD), downed: p.downed, score: p.score, connected: p.connected,
        buffs: [now < p.rapidUntil && 'rapid', now < p.spreadUntil && 'spread', now < p.shieldUntil && 'shield'].filter(Boolean) as string[],
      })),
    };
  }

  cleanup() { this.hud?.destroy(); }
}

const SpaceSurvival: GameModule = { create: (ctx) => bootScene(ctx, new SpaceScene(), 'space-survival') };
export default SpaceSurvival;
