import Phaser from 'phaser';
import { PLAYER_COLORS, type PlayerInput, type PublicPlayer } from '@shared/catalog';
import { sfx } from '../../lib/sfx';
import { music } from '../../lib/music';
import { InputState, type GameContext, type GameModule } from '../types';
import { bootScene, type PlatformScene } from '../boot';
import { burst, flash, floatText, makeFxTextures, ring } from '../fx';

const T = 56;
// '#' wall  'i' ice  '.' floor  'P' player spawn  'b' blob  'c' chaser  's' smasher
const LEVELS: { name: string; map: string[]; fruits: string[] }[] = [
  {
    name: 'Snowy Courtyard',
    fruits: ['banana', 'grape'],
    map: [
      '#################',
      '#P.....b.......P#',
      '#.##.iiiiiii.##.#',
      '#.#...........#.#',
      '#.#.##.###.##.#.#',
      '#.....i...i.....#',
      '#.#.##.###.##.#.#',
      '#.#...........#.#',
      '#.##.iiiiiii.##.#',
      '#P......b......P#',
      '#################',
    ],
  },
  {
    name: 'Glacier Halls',
    fruits: ['cherry', 'banana', 'grape'],
    map: [
      '#################',
      '#P..i.......i..P#',
      '#.#.i.##.##.i.#.#',
      '#...i...c...i...#',
      '##.####.#.####.##',
      '#.......b.......#',
      '##.####.#.####.##',
      '#...i.......i...#',
      '#.#.i.##.##.i.#.#',
      '#P..i...b...i..P#',
      '#################',
    ],
  },
  {
    name: 'Frozen Fortress',
    fruits: ['melon', 'cherry', 'grape'],
    map: [
      '#################',
      '#P.............P#',
      '#.iiiii###iiiii.#',
      '#.i...#...#...i.#',
      '#.i.c.#.s.#.b.i.#',
      '#.i...........i.#',
      '#.i.###...###.i.#',
      '#.i...#.c.#...i.#',
      '#.iiiii###iiiii.#',
      '#P......b......P#',
      '#################',
    ],
  },
];
const FRUIT_COLORS: Record<string, number> = { banana: 0xf3c93b, grape: 0x9b5de5, cherry: 0xf25f5c, melon: 0x3bb273 };
const DIRS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

interface Scoop {
  info: PublicPlayer;
  cx: number; cy: number; // grid cell
  dir: [number, number];
  sprite: Phaser.GameObjects.Container;
  moving: boolean;
  down: boolean;
  score: number;
  fruits: number;
  connected: boolean;
  spawn: [number, number];
}
interface Monster { kind: 'blob' | 'chaser' | 'smasher'; cx: number; cy: number; dir: [number, number]; sprite: Phaser.GameObjects.Container; moving: boolean; stepMs: number }

class FrostScene extends Phaser.Scene implements PlatformScene {
  ctx!: GameContext;
  onReady!: () => void;
  inputs = new InputState();
  level = 0;
  wave = 0;
  cols = 17; rows = 11;
  walls: boolean[][] = [];
  ice: (Phaser.GameObjects.Image | null)[][] = [];
  fruit: (Phaser.GameObjects.Image | null)[][] = [];
  scoops = new Map<string, Scoop>();
  monsters: Monster[] = [];
  spawns: [number, number][] = [];
  layer!: Phaser.GameObjects.Container;
  started = false;
  busy = false; // between waves / levels
  ended = false;
  elapsed = 0;
  hud!: Phaser.GameObjects.Text;
  banner!: Phaser.GameObjects.Text;

  constructor() { super('frost-feast'); }
  init(d: { ctx: GameContext; onReady: () => void }) { this.ctx = d.ctx; this.onReady = d.onReady; }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // floor
    g.fillStyle(0xcfe4f5).fillRect(0, 0, T, T); g.fillStyle(0xdcecf9).fillRect(2, 2, T - 4, T - 4);
    g.fillStyle(0xffffff, 0.5).fillRect(8, 8, 10, 3).fillRect(34, 36, 8, 3);
    g.generateTexture('ff-floor', T, T); g.clear();
    // wall
    g.fillStyle(0x26324f).fillRect(0, 0, T, T); g.fillStyle(0x344368).fillRect(3, 3, T - 6, T - 10);
    g.fillStyle(0x6384a5, 0.6).fillRect(3, 3, T - 6, 6); g.fillStyle(0x1c2742).fillRect(0, T - 7, T, 7);
    g.fillStyle(0xeef2ff, 0.9).fillRoundedRect(0, 0, T, 9, 4); // snow cap
    g.generateTexture('ff-wall', T, T); g.clear();
    // ice block
    g.fillStyle(0x6bc9f3, 0.55).fillRoundedRect(3, 3, T - 6, T - 6, 8);
    g.lineStyle(3, 0xbfeaff, 0.95).strokeRoundedRect(3, 3, T - 6, T - 6, 8);
    g.fillStyle(0xffffff, 0.7).fillTriangle(10, 10, 26, 10, 10, 26);
    g.fillStyle(0xffffff, 0.35).fillRect(T - 18, T - 16, 6, 6);
    g.generateTexture('ff-ice', T, T); g.clear();
    // fruits
    g.lineStyle(11, 0xd9a21b).beginPath().arc(28, 20, 17, Phaser.Math.DegToRad(25), Phaser.Math.DegToRad(155), false).strokePath();
    g.lineStyle(7, 0xf3c93b).beginPath().arc(28, 19, 17, Phaser.Math.DegToRad(28), Phaser.Math.DegToRad(152), false).strokePath();
    g.lineStyle(2, 0xfff3b0).beginPath().arc(28, 17, 17, Phaser.Math.DegToRad(50), Phaser.Math.DegToRad(130), false).strokePath();
    g.fillStyle(0x6b4a1a).fillRect(41, 25, 5, 5).fillRect(10, 25, 5, 5);
    g.generateTexture('ff-banana', T, T); g.clear();
    for (const [x, y] of [[22, 22], [34, 22], [28, 30], [16, 30], [40, 30], [22, 38], [34, 38], [28, 45]]) { g.fillStyle(0x7a3fc4).fillCircle(x, y, 7); g.fillStyle(0xb58cf0).fillCircle(x - 2, y - 2, 2.5); }
    g.fillStyle(0x3bb273).fillRect(27, 10, 3, 8);
    g.generateTexture('ff-grape', T, T); g.clear();
    g.lineStyle(3, 0x3bb273).lineBetween(20, 34, 30, 12).lineBetween(38, 36, 30, 12);
    for (const [x, y] of [[19, 38], [38, 40]]) { g.fillStyle(0xd9363e).fillCircle(x, y, 10); g.fillStyle(0xff9a9a).fillCircle(x - 3, y - 3, 3); }
    g.generateTexture('ff-cherry', T, T); g.clear();
    g.fillStyle(0x2c8a4f).fillCircle(28, 30, 19); g.fillStyle(0x3bb273).fillCircle(28, 30, 15);
    g.lineStyle(3, 0x1f6b3a); for (let k = -2; k <= 2; k++) g.lineBetween(28 + k * 6, 14, 28 + k * 7, 46);
    g.fillStyle(0xffffff, 0.35).fillCircle(21, 22, 4);
    g.generateTexture('ff-melon', T, T); g.clear();
    // scoops (ice cream) per player colour
    PLAYER_COLORS.forEach((hex, i) => {
      const c = Phaser.Display.Color.HexStringToColor(hex).color;
      g.fillStyle(0xd9a35b).fillTriangle(16, 30, 40, 30, 28, 54);
      g.lineStyle(2, 0xa8763a); g.lineBetween(20, 34, 32, 50); g.lineBetween(36, 34, 24, 50);
      g.fillStyle(c).fillCircle(28, 24, 16).fillCircle(16, 30, 7).fillCircle(40, 30, 7).fillCircle(28, 31, 9);
      g.fillStyle(0xffffff, 0.45).fillCircle(22, 17, 5);
      g.fillStyle(0x0b1020).fillCircle(23, 25, 3).fillCircle(33, 25, 3);
      g.fillStyle(0xf25f5c).fillCircle(28, 8, 5);
      g.generateTexture(`ff-scoop${i}`, T, T); g.clear();
    });
    // monsters
    const monster = (key: string, body: number, horn: boolean) => {
      g.fillStyle(0x000000, 0.2).fillEllipse(28, 50, 36, 8);
      g.fillStyle(body).fillRoundedRect(10, 12, 36, 38, 14);
      g.fillStyle(Phaser.Display.Color.IntegerToColor(body).lighten(20).color).fillRoundedRect(14, 15, 14, 8, 4);
      g.fillStyle(0xffffff).fillCircle(21, 28, 6).fillCircle(35, 28, 6);
      g.fillStyle(0x0b1020).fillCircle(22, 29, 3).fillCircle(36, 29, 3);
      g.fillStyle(0x0b1020).fillRect(20, 40, 16, 3);
      g.fillStyle(0xffffff).fillTriangle(22, 40, 25, 40, 23.5, 44).fillTriangle(31, 40, 34, 40, 32.5, 44);
      if (horn) { g.fillStyle(0xeef2ff).fillTriangle(12, 16, 18, 14, 10, 4).fillTriangle(44, 16, 38, 14, 46, 4); }
      g.generateTexture(key, T, T); g.clear();
    };
    monster('ff-blob', 0x3bb273, false);
    monster('ff-chaser', 0xf28c28, false);
    monster('ff-smasher', 0x9b5de5, true);
    g.destroy();
  }

  create() {
    makeFxTextures(this);
    this.makeTextures();
    this.cameras.main.setBackgroundColor('#0b1020');
    // falling snow
    this.add.particles(0, -20, 'fx-dot', { x: { min: -100, max: this.cols * T + 100 }, lifespan: 6000, speedY: { min: 30, max: 70 }, speedX: { min: -15, max: 15 }, scale: { min: 0.1, max: 0.25 }, alpha: { start: 0.8, end: 0 }, frequency: 90 }).setDepth(50);
    this.layer = this.add.container(0, 0);
    this.hud = this.add.text(0, -34, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#EEF2FF' }).setDepth(60);
    this.banner = this.add.text(this.cols * T / 2, this.rows * T / 2, '', { fontFamily: 'Space Grotesk, sans-serif', fontSize: '64px', fontStyle: 'bold', color: '#EEF2FF', stroke: '#0b1020', strokeThickness: 12 }).setOrigin(0.5).setDepth(70).setAlpha(0);
    for (const p of this.ctx.players) this.handleJoin(p);
    this.loadLevel(0);
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.onReady();
  }

  fit() {
    const cam = this.cameras.main;
    const w = this.cols * T, h = this.rows * T + 50;
    cam.setZoom(Math.min(this.scale.width / (w + 40), this.scale.height / (h + 40)));
    cam.centerOn(w / 2, h / 2 - 25);
  }

  px(c: number) { return c * T + T / 2; }

  loadLevel(n: number) {
    this.level = n;
    this.wave = 0;
    this.layer.removeAll(true);
    this.ice.flat().forEach((i) => i?.destroy());
    this.fruit.flat().forEach((f) => { if (f) { this.tweens.killTweensOf(f); f.destroy(); } });
    this.monsters.forEach((m) => m.sprite.destroy());
    this.monsters = [];
    const L = LEVELS[n];
    this.rows = L.map.length; this.cols = L.map[0].length;
    this.walls = []; this.ice = []; this.fruit = []; this.spawns = [];
    for (let y = 0; y < this.rows; y++) {
      this.walls.push([]); this.ice.push([]); this.fruit.push([]);
      for (let x = 0; x < this.cols; x++) {
        const ch = L.map[y][x];
        this.walls[y].push(ch === '#');
        this.ice[y].push(null); this.fruit[y].push(null);
        this.layer.add(this.add.image(this.px(x), this.px(y), ch === '#' ? 'ff-wall' : 'ff-floor'));
        if (ch === 'i') this.placeIce(x, y, false);
        if (ch === 'P') this.spawns.push([x, y]);
        if (ch === 'b' || ch === 'c' || ch === 's') this.addMonster(ch === 'b' ? 'blob' : ch === 'c' ? 'chaser' : 'smasher', x, y);
      }
    }
    // place / revive scoops
    [...this.scoops.values()].forEach((s, i) => {
      const [x, y] = this.spawns[s.info.slot % this.spawns.length] ?? this.spawns[i % this.spawns.length];
      s.spawn = [x, y];
      this.revive(s, true);
    });
    this.spawnWave();
  }

  placeIce(x: number, y: number, animate = true) {
    const img = this.add.image(this.px(x), this.px(y), 'ff-ice').setDepth(5);
    this.ice[y][x] = img;
    if (animate) { img.setScale(0.2); this.tweens.add({ targets: img, scale: 1, duration: 140, ease: 'Back.out' }); }
  }

  breakIce(x: number, y: number) {
    const img = this.ice[y][x];
    if (!img) return;
    this.ice[y][x] = null;
    burst(this, img.x, img.y, 0xbfeaff, { count: 8, speed: 180, life: 400, tex: 'fx-px', scale: 0.9 });
    this.tweens.add({ targets: img, scale: 1.3, alpha: 0, duration: 120, onComplete: () => img.destroy() });
  }

  spawnWave() {
    const L = LEVELS[this.level];
    const kind = L.fruits[this.wave];
    const free: [number, number][] = [];
    for (let y = 1; y < this.rows - 1; y++) for (let x = 1; x < this.cols - 1; x++) {
      if (this.walls[y][x] || this.fruit[y][x]) continue;
      if ([...this.scoops.values()].some((s) => s.cx === x && s.cy === y)) continue;
      if (this.monsters.some((m) => m.cx === x && m.cy === y)) continue;
      free.push([x, y]);
    }
    const count = Math.min(free.length, 14 + this.level * 2);
    Phaser.Utils.Array.Shuffle(free).slice(0, count).forEach(([x, y], i) => {
      const f = this.add.image(this.px(x), this.px(y), `ff-${kind}`).setDepth(4).setScale(0);
      this.fruit[y][x] = f;
      this.tweens.add({ targets: f, scale: 0.85, duration: 260, delay: i * 40, ease: 'Back.out' });
      this.tweens.add({ targets: f, y: f.y - 3, duration: 700, yoyo: true, repeat: -1, delay: 300 + (i % 5) * 120, ease: 'Sine.inOut' });
    });
    this.showBanner(this.wave === 0 ? LEVELS[this.level].name : `Wave ${this.wave + 1}: ${kind}s!`, '#EEF2FF');
  }

  showBanner(text: string, color: string) {
    this.banner.setText(text).setColor(color).setScale(0.5).setAlpha(0);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 1, scale: 1, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1300, duration: 300 });
  }

  addMonster(kind: Monster['kind'], x: number, y: number) {
    const sprite = this.add.container(this.px(x), this.px(y), [this.add.image(0, 0, `ff-${kind}`)]).setDepth(8);
    this.tweens.add({ targets: sprite.list[0], scaleY: 0.92, scaleX: 1.06, duration: 300, yoyo: true, repeat: -1 });
    this.monsters.push({ kind, cx: x, cy: y, dir: [1, 0], sprite, moving: false, stepMs: kind === 'blob' ? 300 : kind === 'chaser' ? 360 : 420 });
  }

  // ---------- players ----------
  handleJoin(info: PublicPlayer) {
    if (this.scoops.has(info.id)) return;
    const sprite = this.add.container(0, 0, [
      this.add.ellipse(0, 22, 30, 8, 0x000000, 0.2),
      this.add.image(0, 0, `ff-scoop${info.slot % 4}`),
      this.add.text(0, -34, info.name, { fontFamily: 'Inter, sans-serif', fontSize: '12px', fontStyle: 'bold', color: PLAYER_COLORS[info.slot % 4], stroke: '#0b1020', strokeThickness: 4 }).setOrigin(0.5),
    ]).setDepth(9);
    const sp = this.spawns.length ? this.spawns[info.slot % this.spawns.length] : [1, 1] as [number, number];
    const s: Scoop = { info, cx: sp[0], cy: sp[1], dir: [0, 1], sprite, moving: false, down: false, score: 0, fruits: 0, connected: info.connected, spawn: sp };
    sprite.setPosition(this.px(s.cx), this.px(s.cy));
    this.scoops.set(info.id, s);
  }
  handleLeave(pid: string) { const s = this.scoops.get(pid); if (s) { s.sprite.destroy(); this.scoops.delete(pid); this.inputs.clear(pid); this.checkLose(); } }
  handleConnection(pid: string, connected: boolean) { this.inputs.clear(pid); const s = this.scoops.get(pid); if (s) { s.connected = connected; s.sprite.setAlpha(connected ? 1 : 0.5); } }
  handleInput(pid: string, i: PlayerInput) { this.inputs.apply(pid, i); }

  begin() { this.started = true; }

  blocked(x: number, y: number) { return x < 0 || y < 0 || x >= this.cols || y >= this.rows || this.walls[y][x] || !!this.ice[y][x]; }

  update(_t: number, delta: number) {
    if (this.started && !this.ended) this.elapsed += delta;
    const now = this.time.now;
    for (const s of this.scoops.values()) {
      const pid = s.info.id;
      const img = s.sprite.list[1] as Phaser.GameObjects.Image;
      img.setFlipX(s.dir[0] < 0);
      if (s.down) continue;
      if (!this.started || this.busy || this.ended || !s.connected) continue;
      if (this.inputs.consume(pid, 'action')) this.iceAction(s);
      if (s.moving) continue;
      const dirName = (['up', 'down', 'left', 'right'] as const).find((d) => this.inputs.down(pid, d));
      if (!dirName) { this.inputs.consume(pid, 'up'); this.inputs.consume(pid, 'down'); this.inputs.consume(pid, 'left'); this.inputs.consume(pid, 'right'); continue; }
      const d = DIRS[dirName];
      s.dir = d;
      const nx = s.cx + d[0], ny = s.cy + d[1];
      if (this.blocked(nx, ny)) continue;
      s.moving = true;
      s.cx = nx; s.cy = ny;
      this.tweens.add({ targets: s.sprite, x: this.px(nx), y: this.px(ny), duration: 150, onComplete: () => { s.moving = false; this.collect(s); } });
      this.tweens.add({ targets: img, scaleY: 0.9, duration: 75, yoyo: true });
    }
    for (const m of this.monsters) if (!m.moving && this.started && !this.busy && !this.ended) this.stepMonster(m);
    // collisions (using drawn positions so mid-step contacts count)
    for (const s of this.scoops.values()) {
      if (s.down) continue;
      for (const m of this.monsters) if (Phaser.Math.Distance.Between(s.sprite.x, s.sprite.y, m.sprite.x, m.sprite.y) < T * 0.6) { this.melt(s); break; }
    }
    const total = [...this.scoops.values()].reduce((a, s) => a + s.score, 0);
    const left = this.fruit.flat().filter(Boolean).length;
    this.hud.setText(`LEVEL ${this.level + 1}/${LEVELS.length}  ·  ${left} fruit left  ·  TEAM SCORE ${total}`);
    void now;
  }

  iceAction(s: Scoop) {
    const [dx, dy] = s.dir;
    let x = s.cx + dx, y = s.cy + dy;
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    if (this.ice[y][x]) {
      // break the whole line of ice
      let k = 0;
      while (x >= 0 && y >= 0 && x < this.cols && y < this.rows && this.ice[y][x]) {
        const bx = x, by = y;
        this.time.delayedCall(k * 45, () => this.breakIce(bx, by));
        x += dx; y += dy; k++;
      }
      sfx.block();
      this.cameras.main.shake(60, 0.003);
    } else {
      // build a line of ice until something is in the way
      let k = 0;
      while (!this.blocked(x, y) && !this.fruit[y][x] && !this.monsters.some((m) => m.cx === x && m.cy === y) && ![...this.scoops.values()].some((o) => !o.down && o.cx === x && o.cy === y)) {
        const bx = x, by = y;
        this.ice[by][bx] = this.add.image(-999, -999, 'ff-ice').setVisible(false); // reserve now so lines don't overlap
        this.time.delayedCall(k * 45, () => { this.ice[by][bx]?.destroy(); this.placeIce(bx, by); });
        x += dx; y += dy; k++;
      }
      if (k) { sfx.shield(); ring(this, this.px(s.cx), this.px(s.cy), PLAYER_COLORS[s.info.slot % 4], 0.8, 200); }
    }
  }

  collect(s: Scoop) {
    const f = this.fruit[s.cy][s.cx];
    if (!f || s.down) return;
    this.fruit[s.cy][s.cx] = null;
    s.score += 10; s.fruits++;
    sfx.coin();
    burst(this, f.x, f.y, PLAYER_COLORS[s.info.slot % 4], { count: 10, speed: 160, life: 400 });
    this.tweens.killTweensOf(f);
    this.tweens.add({ targets: f, scale: 1.4, alpha: 0, duration: 180, onComplete: () => f.destroy() });
    if (!this.fruit.flat().some(Boolean)) this.waveDone();
  }

  waveDone() {
    this.busy = true;
    const L = LEVELS[this.level];
    sfx.checkpoint();
    // revive downed teammates at the end of every wave
    for (const s of this.scoops.values()) if (s.down) this.time.delayedCall(400, () => this.revive(s, false));
    if (this.wave + 1 < L.fruits.length) {
      this.wave++;
      this.time.delayedCall(800, () => { this.spawnWave(); this.busy = false; });
    } else if (this.level + 1 < LEVELS.length) {
      for (const s of this.scoops.values()) s.score += 50;
      this.showBanner('LEVEL CLEAR!', '#B8F36B');
      flash(this, 0xb8f36b, 150);
      music.setIntensity((this.level + 1) / LEVELS.length);
      this.time.delayedCall(2000, () => { this.loadLevel(this.level + 1); this.busy = false; });
    } else this.endMatch(true);
  }

  revive(s: Scoop, silent: boolean) {
    s.down = false;
    s.cx = s.spawn[0]; s.cy = s.spawn[1];
    if (this.ice[s.cy]?.[s.cx]) this.breakIce(s.cx, s.cy);
    this.tweens.killTweensOf(s.sprite);
    s.moving = false;
    s.sprite.setPosition(this.px(s.cx), this.px(s.cy)).setAlpha(s.connected ? 1 : 0.5).setScale(1).setAngle(0);
    if (!silent) { sfx.revive(); ring(this, s.sprite.x, s.sprite.y, 0xb8f36b, 1.6, 300); this.ctx.signal(s.info.id, 'toast', { text: 'Back in the game!' }); }
  }

  melt(s: Scoop) {
    s.down = true;
    sfx.hurt();
    burst(this, s.sprite.x, s.sprite.y, PLAYER_COLORS[s.info.slot % 4], { count: 18, speed: 200, life: 500 });
    this.tweens.killTweensOf(s.sprite);
    this.tweens.add({ targets: s.sprite, scaleY: 0.2, scaleX: 1.4, alpha: 0.35, duration: 400 });
    this.ctx.signal(s.info.id, 'vibrate', { ms: 250 });
    this.ctx.signal(s.info.id, 'toast', { text: 'Melted! Back next wave' });
    this.checkLose();
  }

  checkLose() {
    if (!this.started || this.ended) return;
    const list = [...this.scoops.values()];
    if (list.length && list.every((s) => s.down)) this.endMatch(false);
  }

  stepMonster(m: Monster) {
    const opts = Object.values(DIRS).filter(([dx, dy]) => !this.blocked(m.cx + dx, m.cy + dy) && !this.monsters.some((o) => o !== m && o.cx === m.cx + dx && o.cy === m.cy + dy));
    let d: [number, number] | null = null;
    if (m.kind !== 'blob') d = this.pathToward(m);
    if (!d && opts.length) {
      const straight = opts.find(([dx, dy]) => dx === m.dir[0] && dy === m.dir[1]);
      const notBack = opts.filter(([dx, dy]) => !(dx === -m.dir[0] && dy === -m.dir[1]));
      d = straight && Math.random() < 0.7 ? straight : Phaser.Utils.Array.GetRandom(notBack.length ? notBack : opts);
    }
    // smashers chew through ice when they are stuck
    if (m.kind === 'smasher' && (!d || Math.random() < 0.08)) {
      const [dx, dy] = m.dir;
      if (this.ice[m.cy + dy]?.[m.cx + dx]) { this.breakIce(m.cx + dx, m.cy + dy); sfx.punch(); this.cameras.main.shake(60, 0.004); m.moving = true; this.time.delayedCall(m.stepMs, () => (m.moving = false)); return; }
    }
    if (!d) { m.moving = true; this.time.delayedCall(200, () => (m.moving = false)); return; }
    m.dir = d;
    m.cx += d[0]; m.cy += d[1];
    m.moving = true;
    (m.sprite.list[0] as Phaser.GameObjects.Image).setFlipX(d[0] < 0);
    const speedUp = 1 - this.level * 0.08;
    this.tweens.add({ targets: m.sprite, x: this.px(m.cx), y: this.px(m.cy), duration: m.stepMs * speedUp, onComplete: () => (m.moving = false) });
  }

  /** BFS through open cells (ice blocks it) to the nearest active scoop. */
  pathToward(m: Monster): [number, number] | null {
    const targets = new Set([...this.scoops.values()].filter((s) => !s.down).map((s) => s.cy * 100 + s.cx));
    if (!targets.size) return null;
    const prev = new Map<number, number>();
    const start = m.cy * 100 + m.cx;
    const q = [start];
    prev.set(start, -1);
    while (q.length) {
      const cur = q.shift()!;
      if (targets.has(cur) && cur !== start) {
        let c = cur;
        while (prev.get(c) !== start) c = prev.get(c)!;
        return [(c % 100) - m.cx, Math.floor(c / 100) - m.cy];
      }
      const cx = cur % 100, cy = Math.floor(cur / 100);
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = cx + dx, ny = cy + dy, k = ny * 100 + nx;
        if (prev.has(k) || this.blocked(nx, ny)) continue;
        prev.set(k, cur);
        q.push(k);
      }
    }
    return null;
  }

  endMatch(victory: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.showBanner(victory ? 'ALL CLEAR!' : 'ALL MELTED!', victory ? '#B8F36B' : '#F25F5C');
    this.tweens.killTweensOf(this.banner);
    this.banner.setAlpha(1).setScale(1);
    if (victory) { sfx.win(); for (let i = 0; i < 5; i++) this.time.delayedCall(i * 160, () => burst(this, Phaser.Math.Between(100, this.cols * T - 100), Phaser.Math.Between(80, this.rows * T - 80), PLAYER_COLORS[i % 4], { count: 40, speed: 380, life: 900, gravity: 300 })); }
    else sfx.lose();
    const list = [...this.scoops.values()].sort((a, b) => b.score - a.score);
    floatText(this, this.cols * T / 2, this.rows * T / 2 + 70, victory ? `Cleared in ${Math.round(this.elapsed / 1000)}s` : `Reached level ${this.level + 1}`, '#EEF2FF', 26);
    this.time.delayedCall(2200, () => this.ctx.finish(list.map((s, i) => ({ playerId: s.info.id, place: i + 1, score: s.score + (victory ? 150 : this.level * 30), timeMs: victory ? Math.round(this.elapsed) : undefined, stats: { fruits: s.fruits } }))));
  }
}

const FrostFeast: GameModule = { create: (ctx) => bootScene(ctx, new FrostScene(), 'frost-feast') };
export default FrostFeast;
