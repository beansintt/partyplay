import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { InputState, type GameContext, type GameInstance, type GameModule } from '../types';
import { buildLevel, TILE, WORLD_H, type LevelData } from './level';
import { makeHud } from './hud';
import { burst as fxBurst, dust, makeFxTextures, ring, sparks } from '../fx';

const RUN_SPEED = 230;
const ACCEL = 1600;
const JUMP_V = 560;
const GRAVITY = 1400;
const DASH_V = 520;
const DASH_MS = 220;
const DASH_COOLDOWN = 1500;
const COYOTE_MS = 100;
const BUFFER_MS = 130;
const FINISH_GRACE_MS = 20000;
const TIME_LIMIT_MS = 4 * 60_000;

interface Runner {
  info: PublicPlayer;
  sprite: Phaser.Physics.Arcade.Sprite;
  tag: Phaser.GameObjects.Text;
  coins: number;
  checkpoint: { x: number; y: number; index: number };
  finished: boolean;
  finishMs: number;
  place: number;
  lastGround: number;
  jumpBufferedAt: number;
  dashUntil: number;
  dashReadyAt: number;
  invulnUntil: number;
  facing: 1 | -1;
  wasGrounded: boolean;
  connected: boolean;
}

class PixelRunScene extends Phaser.Scene {
  ctx!: GameContext;
  level!: LevelData;
  runners = new Map<string, Runner>();
  inputs = new InputState();
  solids!: Phaser.Physics.Arcade.StaticGroup;
  movers!: Phaser.Physics.Arcade.Group;
  saws: { obj: Phaser.GameObjects.Image; radius: number; path?: { ax: number; ay: number; bx: number; by: number; speed: number; t: number } }[] = [];
  coins!: Phaser.Physics.Arcade.StaticGroup;
  runnerGroup!: Phaser.Physics.Arcade.Group;
  started = false;
  startedAt = 0;
  elapsed = 0;
  firstFinishAt = 0;
  ended = false;
  nextPlace = 1;
  hud!: ReturnType<typeof makeHud>;
  fpsText?: Phaser.GameObjects.Text;
  camZoom = 1;
  hudTimer = 0;

  constructor() {
    super('pixel-run');
  }

  onReady?: () => void;
  init(data: { ctx: GameContext; onReady: () => void }) {
    this.ctx = data.ctx;
    this.onReady = data.onReady;
  }

  preload() {
    this.makeTextures();
  }

  // ---------- Procedural art ----------
  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // grass-topped ground tile
    g.fillStyle(0x2a3557).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x34416a).fillRect(0, 0, TILE, 4).fillRect(4, 14, 6, 4).fillRect(20, 24, 6, 4);
    g.generateTexture('dirt', TILE, TILE);
    g.clear();
    g.fillStyle(0x2a3557).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x7fcf3f).fillRect(0, 0, TILE, 8);
    g.fillStyle(0xb8f36b).fillRect(0, 0, TILE, 4);
    g.fillStyle(0x34416a).fillRect(6, 18, 6, 4).fillRect(22, 26, 5, 3);
    g.generateTexture('grass', TILE, TILE);
    g.clear();
    // moving platform
    g.fillStyle(0x6384a5).fillRoundedRect(0, 0, TILE * 3, 16, 6);
    g.fillStyle(0x9fc0e0).fillRect(6, 3, TILE * 3 - 12, 3);
    g.generateTexture('mover', TILE * 3, 16);
    g.clear();
    // coin
    g.fillStyle(0xf3c96b).fillCircle(9, 9, 9);
    g.fillStyle(0xffe7a8).fillCircle(7, 7, 4);
    g.fillStyle(0xc99a35).fillRect(8, 4, 2, 10);
    g.generateTexture('coin', 18, 18);
    g.clear();
    // saw
    const R = 22;
    g.fillStyle(0xd8dde8);
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 2 === 0 ? R : R - 6;
      pts.push({ x: R + Math.cos(a) * r, y: R + Math.sin(a) * r });
    }
    g.fillPoints(pts, true);
    g.fillStyle(0x8a93a8).fillCircle(R, R, 8);
    g.fillStyle(0x0b1020).fillCircle(R, R, 3);
    g.generateTexture('saw', R * 2, R * 2);
    g.clear();
    // flags
    for (const [key, color] of [['flag', 0x6384a5], ['flag-on', 0xb8f36b]] as const) {
      g.fillStyle(0xd8dde8).fillRect(2, 0, 4, 64);
      g.fillStyle(color).fillTriangle(6, 4, 34, 14, 6, 26);
      g.generateTexture(key, 36, 64);
      g.clear();
    }
    // finish banner
    for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) {
      g.fillStyle((x + y) % 2 ? 0x0b1020 : 0xeef2ff).fillRect(8 + x * 12, y * 12, 12, 12);
    }
    g.fillStyle(0xd8dde8).fillRect(0, 0, 8, 160);
    g.generateTexture('finish', 32, 160);
    g.clear();
    // runners: 4 colours x 3 frames (idle, run, jump)
    PLAYER_COLORS.forEach((hex, i) => {
      const c = Phaser.Display.Color.HexStringToColor(hex).color;
      const dark = Phaser.Display.Color.IntegerToColor(c).darken(35).color;
      const frames: [string, number, number][] = [['idle', 0, 0], ['run', 3, -3], ['jump', -2, 2]];
      for (const [name, l1, l2] of frames) {
        g.fillStyle(dark).fillRect(6, 24 + Math.max(0, l1), 6, 6 - Math.max(0, l1)).fillRect(16, 24 + Math.max(0, l2), 6, 6 - Math.max(0, l2));
        g.fillStyle(c).fillRoundedRect(2, 2, 24, 24, 7);
        g.fillStyle(0xffffff, 0.25).fillRoundedRect(5, 4, 12, 5, 3);
        g.fillStyle(0x0b1020).fillRect(14, 10, 4, 6).fillRect(20, 10, 4, 6);
        g.fillStyle(0xffffff).fillRect(15, 11, 2, 2).fillRect(21, 11, 2, 2);
        g.generateTexture(`p${i}-${name}`, 28, 30);
        g.clear();
      }
    });
    // background hills
    g.fillStyle(0x141d33);
    g.fillEllipse(200, 260, 520, 300).fillEllipse(620, 280, 600, 260).fillEllipse(1000, 250, 500, 320);
    g.generateTexture('hills-far', 1200, 300);
    g.clear();
    g.fillStyle(0x1c2742);
    g.fillEllipse(150, 260, 380, 200).fillEllipse(500, 270, 420, 180).fillEllipse(860, 255, 380, 220);
    g.generateTexture('hills-near', 1000, 300);
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.level = buildLevel();
    const L = this.level;
    this.physics.world.setBounds(0, -400, L.width, WORLD_H + 800);
    this.physics.world.gravity.y = GRAVITY;
    this.cameras.main.setBackgroundColor('#0b1020');
    this.cameras.main.setBounds(0, -200, L.width, WORLD_H + 200);

    // parallax background
    for (let i = 0; i < 12; i++) {
      this.add.circle(Phaser.Math.Between(0, 2400), Phaser.Math.Between(-150, 300), Phaser.Math.Between(1, 2), 0x9ba8c3, 0.5).setScrollFactor(0.1, 0.05);
    }
    for (let x = -200; x < L.width; x += 1100) this.add.image(x, WORLD_H - 260, 'hills-far').setOrigin(0, 0.5).setScrollFactor(0.25, 0.4);
    for (let x = -100; x < L.width; x += 950) this.add.image(x, WORLD_H - 170, 'hills-near').setOrigin(0, 0.5).setScrollFactor(0.5, 0.7);

    // ground
    this.solids = this.physics.add.staticGroup();
    for (const b of L.blocks) {
      const top = this.add.tileSprite(b.x, b.y, b.w, TILE, 'grass').setOrigin(0, 0);
      const body = b.h > TILE ? this.add.tileSprite(b.x, b.y + TILE, b.w, b.h - TILE, 'dirt').setOrigin(0, 0) : null;
      const zone = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0, 0);
      this.solids.add(zone);
      void top; void body;
    }
    this.solids.refresh();

    // moving platforms (velocity-driven so riders are carried)
    this.movers = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const m of L.movers) {
      const p = this.movers.create(m.x, m.y, 'mover') as Phaser.Physics.Arcade.Image;
      p.setData('m', m);
      (p.body as Phaser.Physics.Arcade.Body).setImmovable(true).setAllowGravity(false);
      (p.body as Phaser.Physics.Arcade.Body).checkCollision.down = false;
      (p.body as Phaser.Physics.Arcade.Body).checkCollision.left = false;
      (p.body as Phaser.Physics.Arcade.Body).checkCollision.right = false;
      p.setVelocity(m.axis === 'x' ? m.speed : 0, m.axis === 'y' ? m.speed : 0);
    }

    // saws
    for (const s of L.saws) {
      const obj = this.add.image(s.x, s.y, 'saw');
      this.saws.push({ obj, radius: 18, path: s.to ? { ax: s.x, ay: s.y, bx: s.to.x, by: s.to.y, speed: s.speed ?? 1, t: 0 } : undefined });
    }

    // coins
    this.coins = this.physics.add.staticGroup();
    for (const c of L.coins) {
      const coin = this.coins.create(c.x, c.y, 'coin') as Phaser.Physics.Arcade.Image;
      (coin.body as Phaser.Physics.Arcade.StaticBody).setCircle(9);
      this.tweens.add({ targets: coin, y: c.y - 4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: (c.x % 500) });
    }

    // checkpoints & finish
    L.checkpoints.forEach((cp, i) => {
      if (i === 0) return;
      const f = this.add.image(cp.x, cp.y, 'flag').setOrigin(0, 1);
      f.setData('cp', i);
      cp.sprite = f;
    });
    this.add.image(L.finishX, L.finishY, 'finish').setOrigin(0, 1);
    this.add.text(L.finishX + 16, L.finishY - 178, 'FINISH', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '22px', color: '#B8F36B', fontStyle: 'bold' }).setOrigin(0.5);

    this.runnerGroup = this.physics.add.group();
    this.physics.add.collider(this.runnerGroup, this.solids);
    this.physics.add.collider(this.runnerGroup, this.movers);
    this.physics.add.collider(this.runnerGroup, this.runnerGroup);
    this.physics.add.overlap(this.runnerGroup, this.coins, (r, c) => this.collectCoin(r as Phaser.Physics.Arcade.Sprite, c as Phaser.Physics.Arcade.Image));

    for (const p of this.ctx.players) this.addRunner(p);

    this.hud = makeHud(this.ctx.parent);
    if (this.ctx.showFps) this.fpsText = this.add.text(8, 8, '', { fontSize: '12px', color: '#9BA8C3' }).setScrollFactor(0).setDepth(100);

    this.scale.on('resize', () => this.updateCamera(true));
    this.updateCamera(true);
    this.hud.render(this.hudState());
    this.onReady?.();
  }

  addRunner(info: PublicPlayer) {
    if (this.runners.has(info.id)) return;
    const best = this.bestCheckpoint();
    const spawnX = best.x + 10 + info.slot * 30;
    const sprite = this.physics.add.sprite(spawnX, best.y - 40, `p${info.slot % 4}-idle`);
    sprite.setSize(22, 26).setOffset(3, 4).setCollideWorldBounds(false).setDepth(10);
    (sprite.body as Phaser.Physics.Arcade.Body).setMaxVelocity(DASH_V + 50, 1100);
    sprite.setData('pid', info.id);
    this.runnerGroup.add(sprite);
    const tag = this.add
      .text(spawnX, best.y - 70, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '13px', color: PLAYER_COLORS[info.slot % 4], fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setDepth(11);
    this.runners.set(info.id, {
      info, sprite, tag, coins: 0, checkpoint: { ...best }, finished: false, finishMs: 0, place: 0,
      lastGround: 0, jumpBufferedAt: -1e9, dashUntil: 0, dashReadyAt: 0, invulnUntil: 0, facing: 1, wasGrounded: false, connected: info.connected,
    });
  }

  bestCheckpoint() {
    let best = { x: this.level.checkpoints[0].x, y: this.level.checkpoints[0].y, index: 0 };
    for (const r of this.runners.values()) if (r.checkpoint.index > best.index) best = { ...r.checkpoint };
    return best;
  }

  collectCoin(rs: Phaser.Physics.Arcade.Sprite, coin: Phaser.Physics.Arcade.Image) {
    const r = this.runners.get(rs.getData('pid'));
    if (!r || !coin.active) return;
    coin.disableBody(true, true);
    r.coins++;
    sfx.coin();
    fxBurst(this, coin.x, coin.y, 0xf3c96b, { count: 10, speed: 160, life: 400, scale: 0.6 });
    ring(this, coin.x, coin.y, 0xf3c96b, 0.8, 250);
    const t = this.add.text(coin.x, coin.y - 10, '+10', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '16px', color: '#F3C96B', fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, y: t.y - 34, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  respawn(r: Runner, reason: 'fall' | 'saw' | 'behind') {
    if (reason === 'saw') { fxBurst(this, r.sprite.x, r.sprite.y, PLAYER_COLORS[r.info.slot % 4], { count: 24, speed: 300, life: 600, tex: 'fx-px', scale: 1.2, gravity: 600 }); sparks(this, r.sprite.x, r.sprite.y, 0xffffff, -90, 120, 12); }
    const cp = reason === 'behind' ? this.bestCheckpoint() : r.checkpoint;
    if (reason === 'behind') r.checkpoint = { ...cp };
    r.sprite.setPosition(cp.x + 10 + r.info.slot * 24, cp.y - 40);
    r.sprite.setVelocity(0, 0);
    r.invulnUntil = this.time.now + 1200;
    ring(this, r.sprite.x, r.sprite.y, PLAYER_COLORS[r.info.slot % 4], 1.4, 300);
    if (reason !== 'behind') {
      sfx.hit();
      this.cameras.main.shake(120, 0.004);
      this.ctx.signal(r.info.id, 'vibrate', { ms: 120 });
    } else {
      this.ctx.signal(r.info.id, 'toast', { text: 'Catching you up!' });
    }
  }

  begin() {
    this.started = true;
    this.startedAt = this.time.now;
  }

  // ---------- Main loop ----------
  update(_gameTime: number, delta: number) {
    // scene clock pauses with the scene, unlike the game loop clock
    const time = this.time.now;
    const dt = delta / 1000;
    if (this.fpsText) this.fpsText.setText(`${Math.round(this.game.loop.actualFps)} fps`);

    // moving platforms bounce between bounds
    for (const p of this.movers.getChildren() as Phaser.Physics.Arcade.Image[]) {
      const m = p.getData('m');
      const body = p.body as Phaser.Physics.Arcade.Body;
      if (m.axis === 'x') {
        if (p.x <= m.min && body.velocity.x < 0) body.setVelocityX(Math.abs(m.speed));
        if (p.x >= m.max && body.velocity.x > 0) body.setVelocityX(-Math.abs(m.speed));
      } else {
        if (p.y <= m.min && body.velocity.y < 0) body.setVelocityY(Math.abs(m.speed));
        if (p.y >= m.max && body.velocity.y > 0) body.setVelocityY(-Math.abs(m.speed));
      }
    }
    // saws spin & patrol
    for (const s of this.saws) {
      s.obj.rotation += 6 * dt;
      if (s.path) {
        s.path.t += dt * s.path.speed;
        const k = (Math.sin(s.path.t) + 1) / 2;
        s.obj.setPosition(Phaser.Math.Linear(s.path.ax, s.path.bx, k), Phaser.Math.Linear(s.path.ay, s.path.by, k));
      }
    }

    if (this.started && !this.ended) this.elapsed += delta;

    for (const r of this.runners.values()) this.updateRunner(r, time);

    this.updateCamera(false);
    this.checkEnd(time);
    this.hudTimer += delta;
    if (this.hudTimer > 100) { this.hudTimer = 0; this.hud.render(this.hudState()); }
  }

  updateRunner(r: Runner, time: number) {
    const s = r.sprite;
    const body = s.body as Phaser.Physics.Arcade.Body;
    const pid = r.info.id;
    const grounded = body.blocked.down || body.touching.down;
    if (grounded) r.lastGround = time;
    if (grounded && !r.wasGrounded) {
      this.tweens.add({ targets: s, scaleY: 0.8, scaleX: 1.18, duration: 70, yoyo: true });
      dust(this, s.x, s.y + 14, 0x9ba8c3, 6);
      sfx.land();
    }
    if (grounded && Math.abs(body.velocity.x) > 160 && time - ((r as any).lastDust ?? 0) > 110) { (r as any).lastDust = time; dust(this, s.x - r.facing * 8, s.y + 14, 0x9ba8c3, 1, r.facing > 0 ? -150 : -30); }
    r.wasGrounded = grounded;

    r.tag.setPosition(s.x, s.y - 18);
    s.setAlpha(time < r.invulnUntil ? (Math.floor(time / 80) % 2 ? 0.35 : 1) : r.connected ? 1 : 0.45);

    if (r.finished) {
      body.setAccelerationX(0);
      body.setVelocityX(body.velocity.x * 0.9);
      if (grounded && Math.random() < 0.02) body.setVelocityY(-300); // celebration hops
      s.setTexture(`p${r.info.slot % 4}-${grounded ? 'idle' : 'jump'}`);
      return;
    }

    const active = this.started && !this.ended && r.connected;
    const left = active && this.inputs.down(pid, 'left');
    const right = active && this.inputs.down(pid, 'right');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);

    if (time < r.dashUntil) {
      body.setAccelerationX(0);
      body.setVelocityX(r.facing * DASH_V);
      body.setVelocityY(Math.min(body.velocity.y, 60));
    } else if (dir !== 0) {
      r.facing = dir as 1 | -1;
      body.setAccelerationX(dir * ACCEL);
      if (Math.abs(body.velocity.x) > RUN_SPEED && Math.sign(body.velocity.x) === dir) body.setVelocityX(dir * RUN_SPEED);
    } else {
      body.setAccelerationX(0);
      body.setVelocityX(body.velocity.x * (grounded ? 0.75 : 0.95));
      if (Math.abs(body.velocity.x) < 8) body.setVelocityX(0);
    }

    if (active && this.inputs.consume(pid, 'jump')) r.jumpBufferedAt = time;
    if (time - r.jumpBufferedAt < BUFFER_MS && time - r.lastGround < COYOTE_MS) {
      body.setVelocityY(-JUMP_V);
      r.jumpBufferedAt = -1e9;
      r.lastGround = -1e9;
      sfx.jump();
      this.tweens.add({ targets: s, scaleY: 1.15, scaleX: 0.88, duration: 90, yoyo: true });
    }
    // variable jump height
    if (!this.inputs.down(pid, 'jump') && body.velocity.y < -200) body.setVelocityY(body.velocity.y * 0.82);

    if (active && this.inputs.consume(pid, 'action') && time >= r.dashReadyAt) {
      r.dashUntil = time + DASH_MS;
      r.dashReadyAt = time + DASH_COOLDOWN;
      sfx.dash();
      sparks(this, s.x, s.y, PLAYER_COLORS[r.info.slot % 4], r.facing > 0 ? 180 : 0, 25, 10, 300);
      const ghost = this.add.image(s.x, s.y, s.texture.key).setAlpha(0.4).setFlipX(s.flipX).setDepth(9);
      this.tweens.add({ targets: ghost, alpha: 0, duration: 250, onComplete: () => ghost.destroy() });
    }

    s.setFlipX(r.facing < 0);
    const frame = !grounded ? 'jump' : Math.abs(body.velocity.x) > 20 ? (Math.floor(time / 110) % 2 ? 'run' : 'idle') : 'idle';
    s.setTexture(`p${r.info.slot % 4}-${frame}`);

    // hazards
    if (s.y > WORLD_H + 120) this.respawn(r, 'fall');
    else if (time >= r.invulnUntil) {
      for (const saw of this.saws) {
        if (Phaser.Math.Distance.Between(s.x, s.y, saw.obj.x, saw.obj.y) < saw.radius + 11) {
          this.respawn(r, 'saw');
          break;
        }
      }
    }

    // checkpoints
    const cps = this.level.checkpoints;
    for (let i = r.checkpoint.index + 1; i < cps.length; i++) {
      if (s.x >= cps[i].x) {
        r.checkpoint = { x: cps[i].x, y: cps[i].y, index: i };
        cps[i].sprite?.setTexture('flag-on');
        if (cps[i].sprite) { ring(this, cps[i].x + 18, cps[i].y - 40, 0xb8f36b, 2.5, 450); fxBurst(this, cps[i].x + 18, cps[i].y - 50, 0xb8f36b, { count: 16, speed: 220, life: 600, gravity: 300 }); }
        sfx.checkpoint();
        this.ctx.signal(pid, 'toast', { text: 'Checkpoint!' });
      }
    }

    // finish
    if (this.started && s.x >= this.level.finishX + 8) {
      r.finished = true;
      r.finishMs = this.elapsed;
      r.place = this.nextPlace++;
      if (!this.firstFinishAt) this.firstFinishAt = time;
      sfx.win();
      this.ctx.signal(pid, 'toast', { text: `Finished #${r.place}!` });
      this.ctx.signal(pid, 'vibrate', { ms: 300 });
      this.burst(s.x, s.y, PLAYER_COLORS[r.info.slot % 4]);
    }
  }

  burst(x: number, y: number, color: string) {
    fxBurst(this, x, y, color, { count: 40, speed: 420, life: 1000, gravity: 500, tex: 'fx-px', scale: 1.4 });
    fxBurst(this, x, y, 0xffffff, { count: 20, speed: 260, life: 700 });
    ring(this, x, y, color, 4, 500);
    this.cameras.main.flash(120, 255, 255, 255);
  }

  /** Shared camera: frames every racing player; laggards get pulled forward. */
  updateCamera(instant: boolean) {
    const cam = this.cameras.main;
    const viewW = this.scale.width, viewH = this.scale.height;
    const baseZoom = viewH / 470;
    const racing = [...this.runners.values()].filter((r) => !r.finished && r.connected);
    const targets = racing.length ? racing : [...this.runners.values()];
    if (!targets.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const r of targets) {
      minX = Math.min(minX, r.sprite.x); maxX = Math.max(maxX, r.sprite.x);
      minY = Math.min(minY, r.sprite.y); maxY = Math.max(maxY, r.sprite.y);
    }
    const spanW = maxX - minX + 400, spanH = maxY - minY + 300;
    const fitZoom = Math.min(viewW / spanW, viewH / spanH);
    const zoom = Phaser.Math.Clamp(Math.min(baseZoom, fitZoom), baseZoom * 0.6, baseZoom * 1.1);
    this.camZoom = instant ? zoom : Phaser.Math.Linear(this.camZoom, zoom, 0.06);
    cam.setZoom(this.camZoom);
    const cx = (minX + maxX) / 2, cy = Math.min((minY + maxY) / 2, WORLD_H - viewH / this.camZoom / 2 + 40);
    if (instant) cam.centerOn(cx, cy);
    else cam.centerOn(Phaser.Math.Linear(cam.midPoint.x, cx, 0.1), Phaser.Math.Linear(cam.midPoint.y, cy, 0.1));

    // pull forward anyone that the camera can no longer fit
    if (this.started && racing.length > 1) {
      const maxSpan = viewW / (baseZoom * 0.6) - 120;
      const leaderX = Math.max(...racing.map((r) => r.sprite.x));
      for (const r of racing) if (leaderX - r.sprite.x > maxSpan) this.respawn(r, 'behind');
    }
  }

  checkEnd(time: number) {
    if (!this.started || this.ended) return;
    const all = [...this.runners.values()];
    const racing = all.filter((r) => !r.finished && r.connected);
    const allDone = all.length > 0 && racing.length === 0 && all.some((r) => r.finished);
    const graceOver = this.firstFinishAt > 0 && time - this.firstFinishAt > FINISH_GRACE_MS;
    const timeUp = this.elapsed > TIME_LIMIT_MS;
    if (allDone || graceOver || timeUp) this.endMatch();
  }

  endMatch() {
    this.ended = true;
    const bonus = [100, 60, 30, 10];
    const all = [...this.runners.values()];
    const unfinished = all.filter((r) => !r.finished).sort((a, b) => b.sprite.x - a.sprite.x);
    let place = this.nextPlace;
    for (const r of unfinished) r.place = place++;
    const results = all
      .sort((a, b) => a.place - b.place)
      .map((r) => ({
        playerId: r.info.id,
        place: r.place,
        score: r.coins * 10 + (r.finished ? bonus[r.place - 1] ?? 0 : 0),
        timeMs: r.finished ? Math.round(r.finishMs) : undefined,
        stats: { coins: r.coins },
      }));
    this.hud.render(this.hudState());
    this.time.delayedCall(1200, () => this.ctx.finish(results));
  }

  hudState() {
    const remaining = this.firstFinishAt && !this.ended ? Math.max(0, FINISH_GRACE_MS - (this.time.now - this.firstFinishAt)) : null;
    return {
      elapsed: this.elapsed,
      remaining,
      runners: [...this.runners.values()]
        .sort((a, b) => a.info.slot - b.info.slot)
        .map((r) => ({ name: r.info.name, slot: r.info.slot, coins: r.coins, finished: r.finished, place: r.place, connected: r.connected, progress: Phaser.Math.Clamp(r.sprite.x / this.level.finishX, 0, 1) })),
    };
  }
}

const PixelRun: GameModule = {
  create(ctx) {
    return new Promise<GameInstance>((resolve) => {
      const scene = new PixelRunScene();
      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: ctx.parent,
        backgroundColor: '#0b1020',
        pixelArt: false,
        scale: { mode: Phaser.Scale.RESIZE, width: ctx.parent.clientWidth || 1280, height: ctx.parent.clientHeight || 720 },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY }, debug: false } },
        fps: { target: 60 },
        scene: [],
        banner: false,
        audio: { noAudio: true },
      });
      game.events.once(Phaser.Core.Events.READY, () => {
        const onReady = () => {
          resolve({
            start: () => scene.begin(),
            input: (pid: string, input: PlayerInput) => scene.inputs.apply(pid, input),
            playerJoined: (p) => scene.addRunner(p),
            playerLeft: (pid) => {
              const r = scene.runners.get(pid);
              if (!r) return;
              scene.inputs.clear(pid);
              r.sprite.destroy();
              r.tag.destroy();
              scene.runners.delete(pid);
            },
            playerConnection: (pid, connected) => {
              const r = scene.runners.get(pid);
              scene.inputs.clear(pid);
              if (r) r.connected = connected;
            },
            pause: () => { scene.physics.pause(); scene.scene.pause(); },
            resume: () => { scene.scene.resume(); scene.physics.resume(); },
            destroy: () => { scene.hud?.destroy(); game.destroy(true); },
          });
        };
        game.scene.add('pixel-run', scene, true, { ctx, onReady });
      });
    });
  },
};

export default PixelRun;
