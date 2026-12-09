import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, dust, flash, floatText, hitStop, makeFxTextures, ring, sparks } from '../fx';

const W = 1280, H = 720, GROUND = 620;
const GOAL_W = 70, GOAL_H = 190, CROSSBAR = GROUND - GOAL_H;
const MATCH_MS = 120_000, GOALS_TO_WIN = 5;
const RUN = 330, JUMP = 760;
const TEAM_COLORS = [0x6bc9f3, 0xf37b6b];

interface Baller {
  info: PublicPlayer;
  team: 0 | 1;
  head: Phaser.Physics.Arcade.Image;
  shoe: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Text;
  facing: 1 | -1;
  kickT: number; // ms remaining in kick animation
  kickCd: number;
  goals: number;
  touches: number;
  connected: boolean;
  spawnX: number;
}

class HeadBallScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  ballers = new Map<string, Baller>();
  ball!: Phaser.Physics.Arcade.Image;
  ballShadow!: Phaser.GameObjects.Ellipse;
  heads!: Phaser.Physics.Arcade.Group;
  score: [number, number] = [0, 0];
  timeLeft = MATCH_MS;
  live = false;
  ended = false;
  lastTouch: Baller | null = null;
  scoreText!: Phaser.GameObjects.Text;
  timeText!: Phaser.GameObjects.Text;
  banner!: Phaser.GameObjects.Text;
  crowd: Phaser.GameObjects.Arc[] = [];
  nets: Phaser.GameObjects.Graphics[] = [];

  constructor() { super('head-ball'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // ball: white with dark pentagons
    g.fillStyle(0xeef2ff).fillCircle(20, 20, 20);
    g.fillStyle(0x0b1020);
    const pent = (cx: number, cy: number, r: number) => g.fillPoints(Array.from({ length: 5 }, (_, k) => ({ x: cx + Math.cos(-Math.PI / 2 + (k * 2 * Math.PI) / 5) * r, y: cy + Math.sin(-Math.PI / 2 + (k * 2 * Math.PI) / 5) * r })), true);
    pent(20, 20, 6); pent(20, 4, 4); pent(5, 15, 4); pent(35, 15, 4); pent(10, 33, 4); pent(30, 33, 4);
    g.fillStyle(0xffffff, 0.5).fillCircle(13, 12, 4);
    g.generateTexture('hb-ball', 40, 40);
    g.clear();
    PLAYER_COLORS.forEach((hex, i) => {
      const c = Phaser.Display.Color.HexStringToColor(hex).color;
      const team = TEAM_COLORS[i % 2];
      // big head facing right
      g.fillStyle(0x000000, 0.25).fillCircle(38, 40, 34);
      g.fillStyle(c).fillCircle(36, 36, 34);
      g.fillStyle(team).fillRect(4, 10, 64, 12); // headband in team color
      g.fillStyle(0xffffff).fillCircle(50, 34, 10).fillCircle(28, 34, 9);
      g.fillStyle(0x0b1020).fillCircle(54, 35, 5).fillCircle(31, 35, 4.5);
      g.fillStyle(0x0b1020).fillRoundedRect(38, 52, 22, 6, 3); // grin
      g.fillStyle(0xffffff, 0.3).fillCircle(20, 22, 8);
      g.generateTexture(`hb-head${i}`, 74, 74);
      g.clear();
      g.fillStyle(team).fillRoundedRect(0, 4, 40, 16, 7);
      g.fillStyle(0xeef2ff).fillRect(4, 16, 32, 4);
      g.fillStyle(0x0b1020).fillRect(6, 20, 6, 3).fillRect(20, 20, 6, 3);
      g.generateTexture(`hb-shoe${i}`, 40, 24);
      g.clear();
    });
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.makeTextures();
    this.drawStadium();
    this.physics.world.setBounds(0, -400, W, GROUND + 400);
    this.heads = this.physics.add.group();
    // goals: crossbars are solid
    const bars = this.physics.add.staticGroup();
    for (const x of [GOAL_W / 2, W - GOAL_W / 2]) {
      const bar = this.add.rectangle(x, CROSSBAR, GOAL_W + 10, 12, 0xeef2ff);
      bars.add(bar);
    }
    this.ball = this.physics.add.image(W / 2, 300, 'hb-ball').setDepth(20);
    this.ball.setCircle(20).setBounce(0.78).setCollideWorldBounds(true).setDrag(60, 0).setMaxVelocity(1300);
    (this.ball.body as Phaser.Physics.Arcade.Body).setGravityY(-300); // ball floats a bit more than players
    this.ballShadow = this.add.ellipse(W / 2, GROUND + 6, 44, 10, 0x000000, 0.35).setDepth(5);
    this.physics.add.collider(this.ball, bars, () => { sfx.block(); this.cameras.main.shake(80, 0.004); });
    this.physics.add.collider(this.heads, bars);
    this.physics.add.collider(this.heads, this.heads);
    this.physics.add.collider(this.ball, this.heads, (_b, h) => this.headHit(h as Phaser.Physics.Arcade.Image));

    this.scoreText = this.add.text(W / 2, 40, '0 — 0', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '48px', fontStyle: 'bold', color: '#EEF2FF', stroke: '#0b1020', strokeThickness: 8 }).setOrigin(0.5).setDepth(50);
    this.timeText = this.add.text(W / 2, 86, '2:00', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#9BA8C3', stroke: '#0b1020', strokeThickness: 5 }).setOrigin(0.5).setDepth(50);
    this.add.text(W / 2 - 150, 40, 'BLUE', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#6BC9F3', stroke: '#0b1020', strokeThickness: 6 }).setOrigin(1, 0.5).setDepth(50);
    this.add.text(W / 2 + 150, 40, 'RED', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#F37B6B', stroke: '#0b1020', strokeThickness: 6 }).setOrigin(0, 0.5).setDepth(50);
    this.banner = this.add.text(W / 2, H * 0.38, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '110px', fontStyle: 'bold', color: '#F3C96B', stroke: '#0b1020', strokeThickness: 14 }).setOrigin(0.5).setDepth(60).setAlpha(0);

    for (const p of this.ctx.players) this.handleJoin(p);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.kickoff(null);
    this.onReady();
  }

  drawStadium() {
    this.cameras.main.setBackgroundColor('#0b1020');
    const g = this.add.graphics().setDepth(-20);
    for (let i = 0; i < 10; i++) g.fillStyle(Phaser.Display.Color.GetColor(12 + i, 18 + i * 2, 36 + i * 2)).fillRect(-100, i * 45, W + 200, 46);
    // stands with crowd
    g.fillStyle(0x141d33).fillRect(-100, 250, W + 200, 230);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 46; i++) {
      const x = i * 29 + (row % 2) * 14, y = 280 + row * 40;
      const team = x < W / 2 ? 0x6bc9f3 : 0xf37b6b;
      const c = this.add.circle(x, y, 9, Math.random() < 0.35 ? team : 0x26324f).setDepth(-19);
      this.crowd.push(c);
    }
    // floodlights
    for (const x of [140, W - 140]) {
      this.add.rectangle(x, 120, 8, 200, 0x26324f).setDepth(-19);
      this.add.rectangle(x, 30, 90, 30, 0x1c2742).setDepth(-19).setStrokeStyle(2, 0x26324f);
      for (let k = -1; k <= 1; k++) this.add.image(x + k * 26, 30, 'fx-dot').setScale(1.4).setTint(0xfff6c8).setBlendMode(Phaser.BlendModes.ADD).setDepth(-18);
      this.add.triangle(x, 30, 0, 0, -260, GROUND, 260, GROUND, 0xfff6c8, 0.04).setOrigin(0, 0).setDepth(-17).setBlendMode(Phaser.BlendModes.ADD);
    }
    // ad boards + pitch
    g.fillStyle(0x1c2742).fillRect(-100, 480, W + 200, 40);
    const ads = ['PARTYPLAY', 'SCAN • PLAY', 'HEAD BALL', 'PARTYPLAY'];
    ads.forEach((t, i) => this.add.text(160 + i * 320, 500, t, { fontFamily: 'Space Grotesk, sans-serif', fontSize: '20px', fontStyle: 'bold', color: i % 2 ? '#6BC9F3' : '#B8F36B' }).setOrigin(0.5).setDepth(-16).setAlpha(0.8));
    const p = this.add.graphics().setDepth(-15);
    for (let i = 0; i < 8; i++) p.fillStyle(i % 2 ? 0x2f7a46 : 0x2a6e3f).fillRect(-100 + i * 185, 520, 185, H - 520 + 100);
    p.fillStyle(0x0b1020, 0.25).fillRect(-100, 520, W + 200, 14);
    p.lineStyle(4, 0xffffff, 0.6).lineBetween(W / 2, 520, W / 2, GROUND).strokeEllipse(W / 2, GROUND - 10, 240, 40);
    p.lineStyle(4, 0xffffff, 0.6).lineBetween(0, GROUND, W, GROUND);
    // goals (net drawn behind players, posts in front)
    for (const side of [0, 1]) {
      const x0 = side === 0 ? 0 : W - GOAL_W;
      const net = this.add.graphics().setDepth(-14);
      net.fillStyle(0xeef2ff, 0.06).fillRect(x0, CROSSBAR, GOAL_W, GOAL_H);
      net.lineStyle(1, 0xeef2ff, 0.35);
      for (let x = 0; x <= GOAL_W; x += 12) net.lineBetween(x0 + x, CROSSBAR, x0 + x, GROUND);
      for (let y = 0; y <= GOAL_H; y += 12) net.lineBetween(x0, CROSSBAR + y, x0 + GOAL_W, CROSSBAR + y);
      this.nets.push(net);
      const postX = side === 0 ? GOAL_W : W - GOAL_W;
      this.add.rectangle(postX, CROSSBAR + GOAL_H / 2, 8, GOAL_H, 0xeef2ff).setDepth(30);
    }
  }

  fit() { const cam = this.cameras.main; cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H)); cam.centerOn(W / 2, H / 2); }

  handleJoin(info: PublicPlayer) {
    if (this.ballers.has(info.id)) return;
    const team = (info.slot % 2) as 0 | 1;
    const sameTeam = [...this.ballers.values()].filter((b) => b.team === team).length;
    const spawnX = team === 0 ? 300 - sameTeam * 140 + 140 : W - 300 + sameTeam * 140 - 140;
    const head = this.physics.add.image(spawnX, GROUND - 40, `hb-head${info.slot % 4}`).setDepth(15);
    this.heads.add(head); // add first: group defaults would overwrite body settings
    head.setCircle(32, 4, 4).setCollideWorldBounds(true).setBounce(0.05).setDragX(1800).setMaxVelocity(RUN + 50, 1400).setMass(3);
    head.setData('pid', info.id);
    const b: Baller = {
      info, team, head, facing: team === 0 ? 1 : -1, kickT: 0, kickCd: 0, goals: 0, touches: 0, connected: info.connected, spawnX,
      shoe: this.add.image(spawnX, GROUND, `hb-shoe${info.slot % 4}`).setDepth(16),
      tag: this.add.text(spawnX, GROUND - 100, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '14px', fontStyle: 'bold', color: PLAYER_COLORS[info.slot % 4], stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5).setDepth(17),
    };
    this.ballers.set(info.id, b);
  }
  handleLeave(pid: string) {
    const b = this.ballers.get(pid);
    if (!b) return;
    b.head.destroy(); b.shoe.destroy(); b.tag.destroy();
    this.ballers.delete(pid);
    this.inputs.clear(pid);
  }
  handleConnection(pid: string, connected: boolean) { this.inputs.clear(pid); const b = this.ballers.get(pid); if (b) { b.connected = connected; b.head.setAlpha(connected ? 1 : 0.5); } }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  begin() { this.live = true; this.whistle(); }

  whistle() { sfx.go(); }

  kickoff(scoredBy: 0 | 1 | null) {
    this.ball.setPosition(W / 2, 260).setVelocity(scoredBy === null ? 0 : scoredBy === 0 ? 120 : -120, -100).setAngularVelocity(0);
    for (const b of this.ballers.values()) { b.head.setPosition(b.spawnX, GROUND - 40).setVelocity(0, 0); b.facing = b.team === 0 ? 1 : -1; }
    ring(this, W / 2, 260, 0xffffff, 2, 300);
  }

  headHit(h: Phaser.Physics.Arcade.Image) {
    const b = this.ballers.get(h.getData('pid'));
    if (!b) return;
    b.touches++;
    this.lastTouch = b;
    const v = this.ball.body!.velocity;
    // headers get a little extra pop
    if (this.ball.y < h.y - 10) { v.y = Math.min(v.y, -420); v.x += b.facing * 140; sfx.punch(); }
    else sfx.bump();
    sparks(this, this.ball.x, this.ball.y, 0xffffff, Phaser.Math.RadToDeg(Math.atan2(v.y, v.x)), 40, 5, 220);
  }

  kick(b: Baller) {
    if (b.kickCd > 0) return;
    b.kickT = 220;
    b.kickCd = 320;
    sfx.swing();
    const footX = b.head.x + b.facing * 34, footY = b.head.y + 32;
    const d = Phaser.Math.Distance.Between(footX, footY, this.ball.x, this.ball.y);
    if (d < 62) {
      const airborne = b.head.y < GROUND - 60;
      const vx = b.facing * (airborne ? 980 : 840);
      const vy = airborne ? 120 : -520; // volleys drive low, ground kicks lift
      this.ball.setVelocity(vx, vy).setAngularVelocity(b.facing * 900);
      this.lastTouch = b;
      b.touches++;
      sfx.heavy();
      hitStop(this, 50);
      sparks(this, this.ball.x, this.ball.y, PLAYER_COLORS[b.info.slot % 4], b.facing > 0 ? 0 : 180, 35, 12, 480);
      ring(this, this.ball.x, this.ball.y, 0xffffff, 1.4, 200);
      this.cameras.main.shake(90, 0.006);
      this.ctx.signal(b.info.id, 'vibrate', { ms: 40 });
    }
  }

  update(_t: number, delta: number) {
    const now = this.time.now;
    this.crowd.forEach((c, i) => { c.y = 280 + Math.floor(i / 46) * 40 - Math.abs(Math.sin(now / (200 + (i % 7) * 15) + i)) * (this.live ? 5 : 1.5); });
    if (this.live) {
      this.timeLeft -= delta;
      if (this.timeLeft <= 0) this.endMatch();
    }
    for (const b of this.ballers.values()) {
      const pid = b.info.id;
      const body = b.head.body as Phaser.Physics.Arcade.Body;
      const can = this.live && b.connected;
      const left = can && this.inputs.down(pid, 'left'), right = can && this.inputs.down(pid, 'right');
      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      if (dir) { body.setVelocityX(dir * RUN); b.facing = dir as 1 | -1; }
      const grounded = body.blocked.down || body.touching.down;
      if (can && this.inputs.consume(pid, 'jump') && grounded) { body.setVelocityY(-JUMP); sfx.jump(); dust(this, b.head.x, GROUND, 0x8fbf8f, 6); }
      if (can && this.inputs.consume(pid, 'kick')) this.kick(b);
      b.kickT = Math.max(0, b.kickT - delta);
      b.kickCd = Math.max(0, b.kickCd - delta);
      b.head.setFlipX(b.facing < 0);
      const swing = b.kickT > 0 ? Math.sin((1 - b.kickT / 220) * Math.PI) : 0;
      b.shoe.setPosition(b.head.x + b.facing * (16 + swing * 30), b.head.y + 38 - swing * 16).setFlipX(b.facing < 0).setRotation(-b.facing * swing * 0.9);
      b.tag.setPosition(b.head.x, b.head.y - 50);
    }
    // ball
    this.ball.rotation += (this.ball.body!.velocity.x / 20) * (delta / 1000);
    this.ballShadow.setPosition(this.ball.x, GROUND + 6).setScale(Phaser.Math.Clamp(1 - (GROUND - this.ball.y) / 500, 0.3, 1));
    if (this.live) this.checkGoal();
    this.scoreText.setText(`${this.score[0]} — ${this.score[1]}`);
    const s = Math.max(0, Math.ceil(this.timeLeft / 1000));
    this.timeText.setText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`).setColor(s <= 10 ? '#F25F5C' : '#9BA8C3');
  }

  checkGoal() {
    const bx = this.ball.x, by = this.ball.y;
    let scorer: 0 | 1 | null = null;
    if (bx < GOAL_W - 16 && by > CROSSBAR + 10) scorer = 1; // into the left goal -> red scores
    if (bx > W - GOAL_W + 16 && by > CROSSBAR + 10) scorer = 0;
    if (scorer === null) return;
    this.live = false;
    this.score[scorer]++;
    const credit = this.lastTouch && this.lastTouch.team === scorer ? this.lastTouch : [...this.ballers.values()].find((b) => b.team === scorer);
    if (credit) { credit.goals++; this.ctx.signal(credit.info.id, 'toast', { text: 'GOAL!' }); this.ctx.signal(credit.info.id, 'vibrate', { ms: 300 }); }
    const net = this.nets[scorer === 1 ? 0 : 1];
    this.tweens.add({ targets: net, scaleX: 1.03, duration: 80, yoyo: true, repeat: 3 });
    burst(this, bx, by, TEAM_COLORS[scorer], { count: 60, speed: 500, life: 1100, gravity: 500, tex: 'fx-px', scale: 1.4 });
    ring(this, bx, by, 0xffffff, 6, 600);
    flash(this, TEAM_COLORS[scorer], 180);
    this.cameras.main.shake(300, 0.012);
    sfx.win();
    music.setIntensity(Math.max(...this.score) / GOALS_TO_WIN);
    this.banner.setText('GOAL!').setColor(scorer === 0 ? '#6BC9F3' : '#F37B6B').setAlpha(1).setScale(0.4);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 350, ease: 'Back.out' });
    if (credit) floatText(this, W / 2, H * 0.38 + 90, credit.info.name, PLAYER_COLORS[credit.info.slot % 4], 32);
    this.physics.world.timeScale = 3; // slow motion celebration (Arcade: higher = slower)
    setTimeout(() => {
      this.physics.world.timeScale = 1;
      this.tweens.add({ targets: this.banner, alpha: 0, duration: 250 });
      if (this.score[scorer] >= GOALS_TO_WIN) return this.endMatch();
      this.kickoff(scorer);
      this.time.delayedCall(700, () => { this.live = true; this.whistle(); });
    }, 1900);
  }

  endMatch() {
    if (this.ended) return;
    this.ended = true;
    this.live = false;
    const winTeam = this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1;
    this.banner.setText(winTeam === null ? 'DRAW!' : `${winTeam === 0 ? 'BLUE' : 'RED'} WINS!`).setColor(winTeam === null ? '#EEF2FF' : winTeam === 0 ? '#6BC9F3' : '#F37B6B').setAlpha(1).setScale(0.5);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 350, ease: 'Back.out' });
    sfx.win();
    const list = [...this.ballers.values()].sort((a, b) => {
      const wa = winTeam === null ? 0 : a.team === winTeam ? 1 : 0, wb = winTeam === null ? 0 : b.team === winTeam ? 1 : 0;
      return wb - wa || b.goals - a.goals || b.touches - a.touches;
    });
    this.time.delayedCall(2200, () => this.ctx.finish(list.map((b, i) => ({
      playerId: b.info.id, place: i + 1,
      score: (winTeam === b.team ? 150 : winTeam === null ? 60 : 0) + b.goals * 50 + Math.min(50, b.touches * 2),
      stats: { goals: b.goals },
    }))));
  }
}

const HeadBall: GameModule = { create: (ctx) => bootScene(ctx, new HeadBallScene(), 'head-ball', 1500) };
export default HeadBall;
