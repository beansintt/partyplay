import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { InputState, type GameContext, type GameInstance, type GameModule } from '../types';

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

  constructor() { super('battle-blocks'); }
  onReady?: () => void;
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  create() {
    this.cameras.main.setBackgroundColor('#0b1020');
    this.add.circle(0, 0, ARENA_R + 40, 0x141d33).setStrokeStyle(2, 0x26324f);
    this.arena = this.add.circle(0, 0, ARENA_R, 0x1c2742);
    this.ring = this.add.circle(0, 0, ARENA_R).setStrokeStyle(4, 0xb8f36b, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.add.rectangle(Math.cos(a) * 140, Math.sin(a) * 140, 8, 8, 0x26324f);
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
    this.physics.add.existing(body);
    const phys = body.body as Phaser.Physics.Arcade.Body;
    phys.setCircle(20).setDrag(900).setMaxVelocity(900).setBounce(0.6);
    const fist = this.add.circle(0, 0, 9, 0xeef2ff).setDepth(11).setVisible(false);
    const tag = this.add.text(0, 0, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '14px', color: PLAYER_COLORS[info.slot % 4], fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(12);
    const f: Fighter = { info, body, phys, tag, alive: false, wins: 0, knockouts: 0, punchReadyAt: 0, facing: new Phaser.Math.Vector2(1, 0), connected: info.connected, fist };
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
    this.ring.setRadius(ARENA_R);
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
      }
    }
    for (const f of this.fighters.values()) {
      f.tag.setPosition(f.body.x, f.body.y - 26).setVisible(f.alive);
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
      f.body.setStrokeStyle(blocking ? 5 : 3, blocking ? 0x6384a5 : 0x0b1020);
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
    sfx.punch();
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
      this.cameras.main.shake(80, blocked ? 0.002 : 0.006);
      this.ctx.signal(o.info.id, 'vibrate', { ms: blocked ? 40 : 120 });
      const fx = this.add.circle(o.body.x, o.body.y, 10, 0xeef2ff, 0.7).setDepth(20);
      this.tweens.add({ targets: fx, scale: 3, alpha: 0, duration: 250, onComplete: () => fx.destroy() });
    }
  }

  knockOut(f: Fighter) {
    f.alive = false;
    f.phys.setVelocity(0, 0).setAcceleration(0, 0);
    f.phys.enable = false;
    sfx.hit();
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
    f.body.destroy(); f.tag.destroy(); f.fist.destroy();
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
