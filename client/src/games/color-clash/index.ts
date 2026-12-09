import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, floatText, makeFxTextures, ring, flash } from '../fx';

const W = 1280, H = 720;
const ROUNDS = 10;
const COLS = 3, ROWS = 2;
const TILE_W = 250, TILE_H = 150, GAP = 26;

const PALETTE = [
  { name: 'RED', hex: '#F25F5C', sym: '●' },
  { name: 'BLUE', hex: '#4D9DE0', sym: '▲' },
  { name: 'GREEN', hex: '#3BB273', sym: '■' },
  { name: 'YELLOW', hex: '#F3C93B', sym: '◆' },
  { name: 'PURPLE', hex: '#9B5DE5', sym: '★' },
  { name: 'ORANGE', hex: '#F28C28', sym: '✚' },
] as const;
type ColorDef = (typeof PALETTE)[number];
const byName = (n: string) => PALETTE.find((c) => c.name === n)!;
const MIXES: [string, string, string][] = [['RED', 'YELLOW', 'ORANGE'], ['BLUE', 'YELLOW', 'GREEN'], ['RED', 'BLUE', 'PURPLE']];

type ChallengeKind = 'find' | 'mix' | 'ink' | 'word' | 'odd';
interface Challenge { kind: ChallengeKind; title: string; big: string; bigColor: string; tiles: { color: string; sym: string; label?: string }[]; answer: number }

interface Player {
  info: PublicPlayer;
  cursor: number;
  locked: boolean;
  lockedAt: number;
  score: number;
  shownScore: number;
  correct: number;
  streak: number;
  connected: boolean;
  frame: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Container;
  card: Phaser.GameObjects.Container;
  cardScore: Phaser.GameObjects.Text;
  cardStatus: Phaser.GameObjects.Text;
}

class ColorClashScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  players = new Map<string, Player>();
  tiles: Phaser.GameObjects.Container[] = [];
  challenge: Challenge | null = null;
  round = 0;
  phase: 'idle' | 'intro' | 'answer' | 'reveal' | 'done' = 'idle';
  answerStart = 0;
  answerMs = 7000;
  title!: Phaser.GameObjects.Text;
  big!: Phaser.GameObjects.Text;
  roundText!: Phaser.GameObjects.Text;
  timerBar!: Phaser.GameObjects.Graphics;
  root!: Phaser.GameObjects.Container;

  constructor() { super('color-clash'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  create() {
    makeFxTextures(this);
    this.cameras.main.setBackgroundColor('#0b1020');
    // drifting colour blobs for atmosphere
    PALETTE.forEach((c, i) => {
      const b = this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(0, H), 'fx-dot').setTint(Phaser.Display.Color.HexStringToColor(c.hex).color)
        .setScale(14 + i * 2).setAlpha(0.07).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: b, x: Phaser.Math.Between(0, W), y: Phaser.Math.Between(0, H), duration: 9000 + i * 1500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
    this.root = this.add.container(0, 0);
    this.roundText = this.add.text(W / 2, 34, '', { fontFamily: 'Inter, sans-serif', fontSize: '18px', color: '#9BA8C3', fontStyle: 'bold' }).setOrigin(0.5);
    this.title = this.add.text(W / 2, 78, 'Get ready…', { fontFamily: 'Inter, sans-serif', fontSize: '26px', color: '#EEF2FF', fontStyle: 'bold' }).setOrigin(0.5);
    this.big = this.add.text(W / 2, 150, 'COLOR CLASH', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '76px', color: '#B8F36B', fontStyle: 'bold', stroke: '#0b1020', strokeThickness: 10 }).setOrigin(0.5);
    this.timerBar = this.add.graphics();
    this.root.add([this.roundText, this.title, this.big, this.timerBar]);

    const gridW = COLS * TILE_W + (COLS - 1) * GAP;
    const x0 = (W - gridW) / 2 + TILE_W / 2;
    const y0 = 315;
    for (let i = 0; i < COLS * ROWS; i++) {
      const cx = x0 + (i % COLS) * (TILE_W + GAP);
      const cy = y0 + Math.floor(i / COLS) * (TILE_H + GAP);
      const c = this.add.container(cx, cy);
      const shadow = this.add.graphics().fillStyle(0x000000, 0.35).fillRoundedRect(-TILE_W / 2 + 4, -TILE_H / 2 + 8, TILE_W, TILE_H, 22);
      const bg = this.add.graphics();
      const sym = this.add.text(-TILE_W / 2 + 20, -TILE_H / 2 + 14, '', { fontSize: '22px', color: '#0b1020' }).setAlpha(0.45);
      const label = this.add.text(0, 0, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#0b1020' }).setOrigin(0.5);
      c.add([shadow, bg, sym, label]);
      c.setData({ bg, sym, label }).setScale(0);
      this.tiles.push(c);
      this.root.add(c);
    }
    for (const p of this.ctx.players) this.handleJoin(p);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.onReady();
  }

  fit() {
    const cam = this.cameras.main;
    cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H));
    cam.centerOn(W / 2, H / 2);
  }

  tileCenter(i: number) { const t = this.tiles[i]; return { x: t.x, y: t.y }; }

  // ---------- players ----------
  handleJoin(info: PublicPlayer) {
    if (this.players.has(info.id) || this.players.size >= 4) return;
    const color = Phaser.Display.Color.HexStringToColor(PLAYER_COLORS[info.slot % 4]).color;
    const frame = this.add.graphics().setDepth(20);
    const badgeBg = this.add.graphics().fillStyle(color).fillRoundedRect(-22, -14, 44, 28, 8);
    const badgeTxt = this.add.text(0, 0, `P${info.slot + 1}`, { fontFamily: 'Space Grotesk, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#0b1020' }).setOrigin(0.5);
    const badge = this.add.container(0, 0, [badgeBg, badgeTxt]).setDepth(21);
    const card = this.add.container(0, H - 62);
    const cardBg = this.add.graphics().fillStyle(0x141d33, 0.95).fillRoundedRect(-130, -38, 260, 76, 16).lineStyle(3, color, 0.9).strokeRoundedRect(-130, -38, 260, 76, 16);
    const name = this.add.text(-112, -22, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '18px', fontStyle: 'bold', color: PLAYER_COLORS[info.slot % 4] });
    const cardScore = this.add.text(112, -24, '0', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#EEF2FF' }).setOrigin(1, 0);
    const cardStatus = this.add.text(-112, 6, 'ready', { fontFamily: 'Inter, sans-serif', fontSize: '14px', color: '#9BA8C3' });
    card.add([cardBg, name, cardScore, cardStatus]);
    const p: Player = { info, cursor: info.slot % (COLS * ROWS), locked: false, lockedAt: 0, score: 0, shownScore: 0, correct: 0, streak: 0, connected: info.connected, frame, badge, card, cardScore, cardStatus };
    this.players.set(info.id, p);
    this.layoutCards();
    this.drawCursor(p, true);
  }

  layoutCards() {
    const list = [...this.players.values()].sort((a, b) => a.info.slot - b.info.slot);
    const span = 290;
    list.forEach((p, i) => p.card.setX(W / 2 + (i - (list.length - 1) / 2) * span));
  }

  drawCursor(p: Player, instant = false) {
    const { x, y } = this.tileCenter(p.cursor);
    const inset = -10 - p.info.slot * 7;
    const color = Phaser.Display.Color.HexStringToColor(PLAYER_COLORS[p.info.slot % 4]).color;
    p.frame.clear();
    p.frame.lineStyle(p.locked ? 7 : 5, color, p.connected ? 1 : 0.35);
    p.frame.strokeRoundedRect(-TILE_W / 2 + inset, -TILE_H / 2 + inset, TILE_W - inset * 2, TILE_H - inset * 2, 24);
    const bx = x - TILE_W / 2 + 30 + p.info.slot * 50, by = y + TILE_H / 2 + 4;
    if (instant) { p.frame.setPosition(x, y); p.badge.setPosition(bx, by); }
    else {
      this.tweens.add({ targets: p.frame, x, y, duration: 90, ease: 'Quad.out' });
      this.tweens.add({ targets: p.badge, x: bx, y: by, duration: 90, ease: 'Quad.out' });
    }
    p.frame.setVisible(this.phase === 'answer' || this.phase === 'reveal');
    p.badge.setVisible(this.phase === 'answer' || this.phase === 'reveal');
  }

  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }
  handleLeave(pid: string) {
    const p = this.players.get(pid);
    if (!p) return;
    p.frame.destroy(); p.badge.destroy(); p.card.destroy();
    this.players.delete(pid);
    this.inputs.clear(pid);
    this.layoutCards();
  }
  handleConnection(pid: string, connected: boolean) {
    this.inputs.clear(pid);
    const p = this.players.get(pid);
    if (p) { p.connected = connected; p.card.setAlpha(connected ? 1 : 0.5); this.drawCursor(p, true); }
  }

  // ---------- rounds ----------
  begin() { this.nextRound(); }

  makeChallenge(): Challenge {
    const r = this.round;
    const kinds: ChallengeKind[] = r <= 2 ? ['find', 'mix'] : r <= 5 ? ['find', 'mix', 'ink', 'word', 'odd'] : ['ink', 'word', 'odd', 'mix', 'ink'];
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    const shuffled = Phaser.Utils.Array.Shuffle([...PALETTE]) as ColorDef[];
    const tiles: Challenge['tiles'] = shuffled.map((c) => ({ color: c.hex as string, sym: c.sym as string }));
    const answerIdx = (name: string) => tiles.findIndex((t) => t.color === byName(name).hex);
    switch (kind) {
      case 'find': {
        const target = Phaser.Utils.Array.GetRandom(PALETTE as unknown as ColorDef[]);
        return { kind, title: 'Find this color', big: target.name, bigColor: '#EEF2FF', tiles, answer: answerIdx(target.name) };
      }
      case 'mix': {
        const [a, b, out] = Phaser.Utils.Array.GetRandom(MIXES);
        return { kind, title: 'Mix them!', big: `${a} + ${b}`, bigColor: '#EEF2FF', tiles, answer: answerIdx(out) };
      }
      case 'ink':
      case 'word': {
        const [word, ink] = Phaser.Utils.Array.Shuffle([...PALETTE]).slice(0, 2) as ColorDef[];
        // in later rounds, tiles carry misleading text labels too
        if (r >= 6) {
          const labels = Phaser.Utils.Array.Shuffle(PALETTE.map((c) => c.name));
          tiles.forEach((t, i) => (t.label = labels[i]));
        }
        return kind === 'ink'
          ? { kind, title: 'Pick the INK color — ignore the word!', big: word.name, bigColor: ink.hex, tiles, answer: answerIdx(ink.name) }
          : { kind, title: 'Pick what the WORD says — ignore the ink!', big: word.name, bigColor: ink.hex, tiles, answer: answerIdx(word.name) };
      }
      case 'odd': {
        const base = Phaser.Display.Color.HexStringToColor(Phaser.Utils.Array.GetRandom(PALETTE as unknown as ColorDef[]).hex);
        const delta = Math.max(14, 50 - r * 4);
        const oddCol = base.clone().lighten(delta / 2.2);
        const answer = Phaser.Math.Between(0, 5);
        const toHex = (c: Phaser.Display.Color) => `#${c.color.toString(16).padStart(6, '0')}`;
        return { kind, title: 'One of these is different…', big: 'ODD ONE OUT', bigColor: '#EEF2FF', tiles: tiles.map((_, i) => ({ color: i === answer ? toHex(oddCol) : toHex(base), sym: '' })), answer };
      }
    }
  }

  nextRound() {
    if (this.round >= ROUNDS) return this.finish();
    this.round++;
    this.phase = 'intro';
    this.answerMs = Math.max(3200, 7000 - (this.round - 1) * 420);
    music.setIntensity(this.round / ROUNDS);
    this.challenge = this.makeChallenge();
    const c = this.challenge;
    this.roundText.setText(`ROUND ${this.round} / ${ROUNDS}`);
    this.title.setText(c.title);
    this.big.setText(c.big).setColor(c.bigColor).setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: this.big, scale: 1, alpha: 1, duration: 320, ease: 'Back.out' });
    this.tweens.add({ targets: this.title, alpha: { from: 0, to: 1 }, y: { from: 64, to: 78 }, duration: 250 });
    sfx.tick();
    this.tiles.forEach((t, i) => {
      const def = c.tiles[i];
      const bg = t.getData('bg') as Phaser.GameObjects.Graphics, sym = t.getData('sym') as Phaser.GameObjects.Text, label = t.getData('label') as Phaser.GameObjects.Text;
      const col = Phaser.Display.Color.HexStringToColor(def.color).color;
      bg.clear().fillStyle(col).fillRoundedRect(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 22)
        .fillStyle(0xffffff, 0.16).fillRoundedRect(-TILE_W / 2 + 10, -TILE_H / 2 + 8, TILE_W - 20, 20, 10);
      sym.setText(def.sym);
      label.setText(def.label ?? '');
      t.setAlpha(1).setScale(0).setAngle(Phaser.Math.Between(-8, 8));
      this.tweens.add({ targets: t, scale: 1, angle: 0, duration: 380, delay: 120 + i * 55, ease: 'Back.out' });
    });
    for (const p of this.players.values()) { p.locked = false; p.cardStatus.setText('thinking…').setColor('#9BA8C3'); }
    this.time.delayedCall(560, () => {
      this.phase = 'answer';
      this.answerStart = this.time.now;
      for (const p of this.players.values()) { this.inputs.clear(p.info.id); this.drawCursor(p, true); }
    });
  }

  update(_t: number, delta: number) {
    // animate score counters
    for (const p of this.players.values()) {
      if (p.shownScore !== p.score) {
        const step = Math.ceil(Math.abs(p.score - p.shownScore) * Math.min(1, delta / 120));
        p.shownScore += Math.sign(p.score - p.shownScore) * Math.max(1, step);
        p.cardScore.setText(String(p.shownScore));
      }
    }
    if (this.phase !== 'answer') return;
    const now = this.time.now;
    for (const p of this.players.values()) {
      const pid = p.info.id;
      if (!p.connected) continue;
      if (!p.locked) {
        const col = p.cursor % COLS, row = Math.floor(p.cursor / COLS);
        let nc = col, nr = row;
        if (this.inputs.consume(pid, 'left')) nc = (col + COLS - 1) % COLS;
        if (this.inputs.consume(pid, 'right')) nc = (col + 1) % COLS;
        if (this.inputs.consume(pid, 'up')) nr = (row + ROWS - 1) % ROWS;
        if (this.inputs.consume(pid, 'down')) nr = (row + 1) % ROWS;
        const next = nr * COLS + nc;
        if (next !== p.cursor) { p.cursor = next; sfx.blip(); this.drawCursor(p); }
        if (this.inputs.consume(pid, 'select')) {
          p.locked = true;
          p.lockedAt = now - this.answerStart;
          sfx.lock();
          p.cardStatus.setText('locked in ✓').setColor(PLAYER_COLORS[p.info.slot % 4]);
          this.drawCursor(p);
          this.tweens.add({ targets: p.badge, scale: { from: 1.5, to: 1 }, duration: 200, ease: 'Back.out' });
          this.ctx.signal(pid, 'vibrate', { ms: 30 });
        }
      } else if (this.inputs.consume(pid, 'cancel')) {
        p.locked = false;
        p.cardStatus.setText('thinking…').setColor('#9BA8C3');
        this.drawCursor(p);
      }
      this.inputs.consume(pid, 'cancel');
    }
    const elapsed = now - this.answerStart;
    const k = Math.max(0, 1 - elapsed / this.answerMs);
    const barW = 620;
    const color = k > 0.5 ? 0xb8f36b : k > 0.25 ? 0xf3c96b : 0xf25f5c;
    this.timerBar.clear().fillStyle(0x26324f).fillRoundedRect(W / 2 - barW / 2, 205, barW, 10, 5).fillStyle(color).fillRoundedRect(W / 2 - barW / 2, 205, Math.max(10, barW * k), 10, 5);
    const active = [...this.players.values()].filter((p) => p.connected);
    if (elapsed >= this.answerMs || (active.length > 0 && active.every((p) => p.locked))) this.reveal();
  }

  reveal() {
    this.phase = 'reveal';
    const c = this.challenge!;
    const right = this.tiles[c.answer];
    this.tiles.forEach((t, i) => { if (i !== c.answer) this.tweens.add({ targets: t, alpha: 0.18, scale: 0.92, duration: 250 }); });
    this.tweens.add({ targets: right, scale: 1.1, duration: 180, yoyo: true, repeat: 1, ease: 'Sine.inOut' });
    ring(this, right.x, right.y, c.tiles[c.answer].color, 5, 600);
    const correct = [...this.players.values()].filter((p) => p.locked && p.cursor === c.answer).sort((a, b) => a.lockedAt - b.lockedAt);
    let anyRight = false;
    for (const p of this.players.values()) {
      const color = PLAYER_COLORS[p.info.slot % 4];
      if (p.locked && p.cursor === c.answer) {
        anyRight = true;
        const speed = Math.round(100 * (1 - p.lockedAt / this.answerMs));
        const first = correct[0] === p && correct.length > 1 ? 50 : 0;
        p.streak++;
        const streakBonus = p.streak >= 3 ? 25 : 0;
        const gain = 100 + speed + first + streakBonus;
        p.score += gain;
        p.correct++;
        floatText(this, p.card.x, p.card.y - 60, `+${gain}${first ? ' FIRST!' : ''}${streakBonus ? ' 🔥' : ''}`, color, 24);
        burst(this, right.x, right.y, color, { count: 22, speed: 320, life: 700 });
        p.cardStatus.setText(p.streak >= 3 ? `correct · ${p.streak} streak` : 'correct!').setColor('#B8F36B');
        this.ctx.signal(p.info.id, 'toast', { text: `+${gain}` });
        this.ctx.signal(p.info.id, 'vibrate', { ms: 60 });
      } else if (p.locked) {
        p.streak = 0;
        p.score = Math.max(0, p.score - 50);
        floatText(this, p.card.x, p.card.y - 60, '-50', '#F25F5C', 24);
        this.tweens.add({ targets: p.card, x: p.card.x + 8, duration: 50, yoyo: true, repeat: 3 });
        p.cardStatus.setText('wrong!').setColor('#F25F5C');
        this.ctx.signal(p.info.id, 'vibrate', { ms: 200 });
      } else {
        p.streak = 0;
        p.cardStatus.setText('too slow').setColor('#9BA8C3');
      }
    }
    if (anyRight) { sfx.correct(); flash(this, 0xffffff, 90); } else sfx.wrong();
    this.time.delayedCall(1900, () => {
      for (const p of this.players.values()) { p.frame.setVisible(false); p.badge.setVisible(false); }
      this.tiles.forEach((t) => this.tweens.add({ targets: t, scale: 0, duration: 200, ease: 'Back.in' }));
      this.time.delayedCall(260, () => this.nextRound());
    });
  }

  finish() {
    this.phase = 'done';
    const list = [...this.players.values()].sort((a, b) => b.score - a.score);
    this.title.setText('Final scores');
    if (list[0]) this.big.setText(`${list[0].info.name} wins!`).setColor(PLAYER_COLORS[list[0].info.slot % 4]);
    this.tweens.add({ targets: this.big, scale: { from: 0.4, to: 1 }, duration: 400, ease: 'Back.out' });
    for (let i = 0; i < 5; i++) this.time.delayedCall(i * 160, () => burst(this, Phaser.Math.Between(200, W - 200), Phaser.Math.Between(150, 400), PALETTE[i].hex, { count: 30, speed: 380, life: 900, gravity: 300 }));
    this.time.delayedCall(1600, () => this.ctx.finish(list.map((p, i) => ({ playerId: p.info.id, place: i + 1, score: p.score, stats: { correct: p.correct } }))));
  }
}

const ColorClash: GameModule = { create: (ctx) => bootScene(ctx, new ColorClashScene(), 'color-clash') };
export default ColorClash;
