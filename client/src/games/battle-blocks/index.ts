import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { InputState, type GameContext, type GameInstance, type GameModule } from '../types';
import { burst, flash, hitStop, makeFxTextures, ring, sparks, trail } from '../fx';

const ARENA_R = 300;
const MIN_R = 150;
const SHRINK_AFTER_MS = 12000;
const MOVE_ACCEL = 1400;
const MAX_SPEED = 260;
const PUNCH_RANGE = 70;
const PUNCH_FORCE = 620;
const PUNCH_COOLDOWN = 450;
const WINS_NEEDED = 2;

interface Fighter {
  info: PublicPlayer;
  body: Phaser.GameObjects.Rectangle;
  face: Phaser.GameObjects.Container;
  shield: Phaser.GameObjects.Image;
  phys: Phaser.Physics.Arcade.Body;
  tag: Phaser.GameObjects.Text;
  alive: boolean;
  wins: number;
  knockouts: number;
  punchReadyAt: number;
  facing: Phaser.Math.Vector2;
  connected: boolean;
  fist: Phaser.GameObjects.Arc;
}

class BattleScene extends Phaser.Scene {
  ctx!: GameContext;
  inputs = new InputState();
  fighters = new Map<string, Fighter>();
  arena!: Phaser.GameObjects.Arc;
  ring!: Phaser.GameObjects.Arc;
  radius = ARENA_R;
  pillars: Phaser.GameObjects.Arc[] = [];
  started = false;
  roundActive = false;
  roundTime = 0;
  round = 0;
  ended = false;
  banner!: Phaser.GameObjects.Text;
  sub!: Phaser.GameObjects.Text;
  lastHitBy = new Map<string, string>();
  floor!: Phaser.GameObjects.Graphics;
  edgeLights: Phaser.GameObjects.Image[] = [];

  constructor() { super('battle-blocks'); }
  onReady?: () => void;
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  create() {
    makeFxTextures(this);
    this.cameras.main.setBackgroundColor('#0b1020');
    // void glow + floating debris
    this.add.image(0, 0, 'fx-dot').setTint(0x6384a5).setScale(38).setAlpha(0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = ARENA_R + 70 + Math.random() * 260;
      const d = this.add.rectangle(Math.cos(a) * r, Math.sin(a) * r, Phaser.Math.Between(4, 12), Phaser.Math.Between(4, 12), 0x26324f).setDepth(-4).setAngle(Math.random() * 90);
      this.tweens.add({ targets: d, angle: d.angle + 360, y: d.y + Phaser.Math.Between(-20, 20), duration: Phaser.Math.Between(6000, 14000), repeat: -1, yoyo: false });
    }
    this.add.circle(0, 14, ARENA_R + 40, 0x070a14).setDepth(-3); // platform depth
    this.add.circle(0, 0, ARENA_R + 40, 0x141d33).setStrokeStyle(2, 0x26324f).setDepth(-2);
    this.arena = this.add.circle(0, 0, ARENA_R, 0x1c2742).setDepth(-1);
    const floor = this.add.graphics().setDepth(-1);
    for (let r = 60; r < ARENA_R; r += 60) floor.lineStyle(2, 0x26324f, 0.7).strokeCircle(0, 0, r);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; floor.lineStyle(2, 0x26324f, 0.5).lineBetween(Math.cos(a) * 60, Math.sin(a) * 60, Math.cos(a) * ARENA_R, Math.sin(a) * ARENA_R); }
    floor.fillStyle(0xb8f36b, 0.06).fillCircle(0, 0, 60);
    this.floor = floor;
    this.ring = this.add.circle(0, 0, ARENA_R).setStrokeStyle(4, 0xb8f36b, 0.8);
    // edge lights that chase around the ring
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const l = this.add.image(Math.cos(a) * (ARENA_R + 22), Math.sin(a) * (ARENA_R + 22), 'fx-dot').setScale(0.5).setTint(0xb8f36b).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: l, alpha: { from: 1, to: 0.15 }, duration: 600, yoyo: true, repeat: -1, delay: i * 50 });
      this.edgeLights.push(l);
    }
    for (const [x, y] of [[-110, 0], [110, 0]]) {
      const p = this.add.circle(x, y, 24, 0x6384a5).setStrokeStyle(3, 0x9fc0e0);
      this.physics.add.existing(p, true);
      (p.body as Phaser.Physics.Arcade.StaticBody).setCircle(24);
      this.pillars.push(p);
    }
    this.banner = this.add.text(0, -40, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '56px', color: '#EEF2FF', fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 8 }).setOrigin(0.5).setDepth(50);
    this.sub = this.add.text(0, 20, '', { fontFamily: 'Inter, sans-serif', fontSize: '20px', color: '#9BA8C3', stroke: '#0b1020', strokeThickness: 6 }).setOrigin(0.5).setDepth(50);
    for (const p of this.ctx.players) this.addFighter(p);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.spawnAll();
    this.onReady?.();
  }

  fit() {
    const cam = this.cameras.main;
    cam.setZoom(Math.min(this.scale.width, this.scale.height) / (ARENA_R * 2 + 160));
    cam.centerOn(0, 0);
  }

  addFighter(info: PublicPlayer) {
    const color = Phaser.Display.Color.HexStringToColor(PLAYER_COLORS[info.slot % 4]).color;
    const body = this.add.rectangle(0, 0, 40, 40, color).setStrokeStyle(3, 0x0b1020).setDepth(10);
    const face = this.add.container(0, 0, [
      this.add.rectangle(-8, -10, 18, 5, 0xffffff, 0.3),
      this.add.rectangle(8, -6, 6, 9, 0x0b1020), this.add.rectangle(8, 6, 6, 9, 0x0b1020),
      this.add.rectangle(9, -7, 2, 3, 0xffffff), this.add.rectangle(9, 5, 2, 3, 0xffffff),
    ]).setDepth(10.5);
    const shield = this.add.image(0, 0, 'fx-ring').setTint(0x6bc9f3).setScale(0.95).setDepth(10.6).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    this.physics.add.existing(body);
    const phys = body.body as Phaser.Physics.Arcade.Body;
    phys.setCircle(20).setDrag(900).setMaxVelocity(900).setBounce(0.6);
    const fist = this.add.circle(0, 0, 9, 0xeef2ff).setDepth(11).setVisible(false);
    const tag = this.add.text(0, 0, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '14px', color: PLAYER_COLORS[info.slot % 4], fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(12);
    trail(this, body, PLAYER_COLORS[info.slot % 4], { scale: 0.7, life: 220, freq: 25 }).setDepth(9);
    const f: Fighter = { info, body, face, shield, phys, tag, alive: false, wins: 0, knockouts: 0, punchReadyAt: 0, facing: new Phaser.Math.Vector2(1, 0), connected: info.connected, fist };
    this.fighters.set(info.id, f);
    for (const other of this.fighters.values()) if (other !== f) this.physics.add.collider(body, other.body);
    for (const p of this.pillars) this.physics.add.collider(body, p);
  }

  spawnAll() {
    const list = [...this.fighters.values()];
    list.forEach((f, i) => {
      const a = (i / list.length) * Math.PI * 2 + Math.PI / 4;
      f.body.setPosition(Math.cos(a) * 190, Math.sin(a) * 190).setScale(1).setAlpha(1).setAngle(0);
      f.phys.reset(f.body.x, f.body.y);
      f.phys.enable = true;
      f.alive = true;
      f.facing.set(-Math.cos(a), -Math.sin(a));
    });
    this.radius = ARENA_R;
    this.arena.setRadius(ARENA_R);
    this.ring.setRadius(ARENA_R).setStrokeStyle(4, 0xb8f36b, 0.8);
    this.floor?.setScale(1);
    this.edgeLights.forEach((l, i) => { const a = (i / 24) * Math.PI * 2; l.setPosition(Math.cos(a) * (ARENA_R + 22), Math.sin(a) * (ARENA_R + 22)).setTint(0xb8f36b); });
    this.lastHitBy.clear();
  }

  startRound() {
    this.round++;
    this.roundTime = 0;
    this.roundActive = true;
    this.banner.setText(`Round ${this.round}`);
    this.sub.setText('Fight!');
    this.time.delayedCall(900, () => { this.banner.setText(''); this.sub.setText(''); });
  }

  begin() { this.started = true; this.startRound(); }

  update(_t: number, delta: number) {
    const now = this.time.now;
    if (this.roundActive) {
      this.roundTime += delta;
      if (this.roundTime > SHRINK_AFTER_MS && this.radius > MIN_R) {
        this.radius = Math.max(MIN_R, this.radius - delta * 0.012);
        this.arena.setRadius(this.radius);
        this.ring.setRadius(this.radius);
        this.ring.setStrokeStyle(4 + Math.sin(this.time.now / 90) * 2, 0xf25f5c, 0.9);
        const k = this.radius / ARENA_R;
        this.floor.setScale(k);
        this.edgeLights.forEach((l, i) => { const a = (i / 24) * Math.PI * 2; l.setPosition(Math.cos(a) * (this.radius + 22), Math.sin(a) * (this.radius + 22)).setTint(0xf25f5c); });
      }
    }
    for (const f of this.fighters.values()) {
      f.tag.setPosition(f.body.x, f.body.y - 26).setVisible(f.alive);
      f.face.setPosition(f.body.x, f.body.y).setRotation(f.body.rotation).setScale(f.body.scaleX).setAlpha(f.body.alpha);
      f.shield.setPosition(f.body.x, f.body.y);
      if (!f.alive) f.shield.setVisible(false);
      f.fist.setPosition(f.body.x + f.facing.x * 30, f.body.y + f.facing.y * 30);
      if (!f.alive) continue;
      const pid = f.info.id;
      const active = this.roundActive && f.connected;
      const blocking = active && this.inputs.down(pid, 'block');
      const st = active ? this.inputs.stick(pid, 'move') : { x: 0, y: 0 };
      const mag = Math.hypot(st.x, st.y);
      if (mag > 0.15) {
        f.facing.set(st.x / mag, st.y / mag);
        const accel = MOVE_ACCEL * (blocking ? 0.35 : 1);
        f.phys.setAcceleration(st.x * accel, st.y * accel);
      } else f.phys.setAcceleration(0, 0);
      const speed = f.phys.velocity.length();
      const cap = blocking ? MAX_SPEED * 0.4 : MAX_SPEED;
      if (speed > cap && f.phys.acceleration.length() > 0) f.phys.velocity.scale(Math.max(cap / speed, 0.96));
      f.body.setStrokeStyle(3, 0x0b1020);
      f.shield.setVisible(blocking).setScale(0.95 + Math.sin(this.time.now / 60) * 0.04);
      f.body.setAngle(Phaser.Math.RadToDeg(Math.atan2(f.facing.y, f.facing.x)));

      if (active && this.inputs.consume(pid, 'attack') && now >= f.punchReadyAt && !blocking) this.punch(f, now);

      // ring-out
      if (Math.hypot(f.body.x, f.body.y) > this.radius + 6) this.knockOut(f);
    }
  }

  punch(f: Fighter, now: number) {
    f.punchReadyAt = now + PUNCH_COOLDOWN;
    f.fist.setVisible(true);
    this.time.delayedCall(120, () => f.fist.setVisible(false));
    let landed = false;
    for (const o of this.fighters.values()) {
      if (o === f || !o.alive) continue;
      const dx = o.body.x - f.body.x, dy = o.body.y - f.body.y;
      const d = Math.hypot(dx, dy);
      if (d > PUNCH_RANGE + 20) continue;
      const dot = (dx * f.facing.x + dy * f.facing.y) / (d || 1);
      if (dot < 0.3) continue;
      const blocked = this.inputs.down(o.info.id, 'block') && o.connected;
      const force = blocked ? PUNCH_FORCE * 0.35 : PUNCH_FORCE;
      o.phys.velocity.add(new Phaser.Math.Vector2(dx / d, dy / d).scale(force));
      this.lastHitBy.set(o.info.id, f.info.id);
      landed = true;
      this.cameras.main.shake(80, blocked ? 0.002 : 0.008);
      sparks(this, (o.body.x + f.body.x) / 2, (o.body.y + f.body.y) / 2, blocked ? 0x6bc9f3 : 0xffffff, Phaser.Math.RadToDeg(Math.atan2(dy, dx)), 45, blocked ? 6 : 12);
      if (blocked) sfx.block(); else { sfx.punch(); hitStop(this, 60); }
      this.ctx.signal(o.info.id, 'vibrate', { ms: blocked ? 40 : 120 });
      ring(this, o.body.x, o.body.y, blocked ? 0x6bc9f3 : 0xeef2ff, 1.4, 250);
    }
    if (!landed) sfx.swing();
  }

  knockOut(f: Fighter) {
    f.alive = false;
    f.phys.setVelocity(0, 0).setAcceleration(0, 0);
    f.phys.enable = false;
    sfx.explode(false);
    burst(this, f.body.x, f.body.y, PLAYER_COLORS[f.info.slot % 4], { count: 36, speed: 360, life: 800, tex: 'fx-px', scale: 1.3 });
    ring(this, f.body.x, f.body.y, PLAYER_COLORS[f.info.slot % 4], 3, 400);
    flash(this, 0xffffff, 100);
    this.cameras.main.shake(200, 0.01);
    this.tweens.add({ targets: f.body, scale: 0.1, alpha: 0, angle: 360, duration: 500 });
    const by = this.lastHitBy.get(f.info.id);
    if (by) { const k = this.fighters.get(by); if (k) k.knockouts++; }
    this.ctx.signal(f.info.id, 'toast', { text: 'Knocked out!' });
    this.checkRoundEnd();
  }

  checkRoundEnd() {
    if (!this.roundActive) return;
    const alive = [...this.fighters.values()].filter((f) => f.alive);
    if (alive.length > 1) return;
    this.roundActive = false;
    const winner = alive[0];
    if (winner) {
      winner.wins++;
      sfx.win();
      burst(this, winner.body.x, winner.body.y, PLAYER_COLORS[winner.info.slot % 4], { count: 40, speed: 380, life: 900 });
      this.banner.setText(`${winner.info.name} wins!`).setColor(PLAYER_COLORS[winner.info.slot % 4]);
      this.ctx.signal(winner.info.id, 'toast', { text: 'Round won!' });
    } else this.banner.setText('Draw!').setColor('#EEF2FF');
    this.sub.setText([...this.fighters.values()].map((f) => `${f.info.name} ${f.wins}`).join('   ·   '));
    if (winner && winner.wins >= WINS_NEEDED) {
      this.time.delayedCall(2000, () => this.finish());
    } else {
      this.time.delayedCall(2200, () => { this.spawnAll(); this.startRound(); });
    }
  }

  finish() {
    if (this.ended) return;
    this.ended = true;
    const sorted = [...this.fighters.values()].sort((a, b) => b.wins - a.wins || b.knockouts - a.knockouts);
    this.ctx.finish(sorted.map((f, i) => ({ playerId: f.info.id, place: i + 1, score: f.wins * 100 + f.knockouts * 25, stats: { wins: f.wins, knockouts: f.knockouts } })));
  }

  removeFighter(pid: string) {
    const f = this.fighters.get(pid);
    if (!f) return;
    f.body.destroy(); f.tag.destroy(); f.fist.destroy(); f.face.destroy(); f.shield.destroy();
    this.fighters.delete(pid);
    this.inputs.clear(pid);
    if (this.fighters.size < 2 && this.started && !this.ended) this.finish();
    else this.checkRoundEnd();
  }
}

const BattleBlocks: GameModule = {
  create(ctx) {
    return new Promise<GameInstance>((resolve) => {
      const scene = new BattleScene();
      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: ctx.parent,
        backgroundColor: '#0b1020',
        scale: { mode: Phaser.Scale.RESIZE, width: ctx.parent.clientWidth || 1280, height: ctx.parent.clientHeight || 720 },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
        banner: false,
        audio: { noAudio: true },
        scene: [],
      });
      game.events.once(Phaser.Core.Events.READY, () => {
        const onReady = () => {
          resolve({
            start: () => scene.begin(),
            input: (pid: string, i: PlayerInput) => scene.inputs.apply(pid, i),
            playerJoined: () => { /* no late join in Battle Blocks */ },
            playerLeft: (pid) => scene.removeFighter(pid),
            playerConnection: (pid, connected) => {
              scene.inputs.clear(pid);
              const f = scene.fighters.get(pid);
              if (f) { f.connected = connected; f.body.setAlpha(connected ? 1 : 0.45); }
            },
            pause: () => { scene.physics.pause(); scene.scene.pause(); },
            resume: () => { scene.scene.resume(); scene.physics.resume(); },
            destroy: () => game.destroy(true),
          });
        };
        game.scene.add('battle-blocks', scene, true, { ctx, onReady });
      });
    });
  },
};
export default BattleBlocks;
