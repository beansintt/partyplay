// Shared Phaser visual effects: particle textures, bursts, sparks, rings,
// floating text, flashes, hit-stop and starfields. Every game uses these so the
// whole arcade feels consistent.
import Phaser from 'phaser';

const hex = (c: string | number) => (typeof c === 'number' ? c : Phaser.Display.Color.HexStringToColor(c).color);

export function makeFxTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('fx-dot')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // soft glow dot
  for (let r = 16; r > 0; r--) g.fillStyle(0xffffff, (1 - r / 16) * 0.22).fillCircle(16, 16, r);
  g.fillStyle(0xffffff, 1).fillCircle(16, 16, 4);
  g.generateTexture('fx-dot', 32, 32);
  g.clear();
  g.fillStyle(0xffffff).fillRect(0, 0, 6, 6);
  g.generateTexture('fx-px', 6, 6);
  g.clear();
  g.fillStyle(0xffffff).fillRect(0, 1, 14, 2);
  g.generateTexture('fx-streak', 14, 4);
  g.clear();
  g.lineStyle(3, 0xffffff).strokeCircle(32, 32, 29);
  g.generateTexture('fx-ring', 64, 64);
  g.clear();
  g.fillStyle(0xffffff, 0.5).fillCircle(8, 8, 8);
  g.fillStyle(0xffffff, 0.7).fillCircle(8, 8, 5);
  g.generateTexture('fx-smoke', 16, 16);
  g.destroy();
}

/** Radial burst of glowing particles. */
export function burst(scene: Phaser.Scene, x: number, y: number, color: string | number, opts: { count?: number; speed?: number; life?: number; scale?: number; gravity?: number; tex?: string; depth?: number } = {}) {
  const em = scene.add.particles(x, y, opts.tex ?? 'fx-dot', {
    speed: { min: (opts.speed ?? 220) * 0.3, max: opts.speed ?? 220 },
    angle: { min: 0, max: 360 },
    lifespan: { min: (opts.life ?? 600) * 0.5, max: opts.life ?? 600 },
    scale: { start: opts.scale ?? 0.8, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: hex(color),
    gravityY: opts.gravity ?? 0,
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  em.setDepth(opts.depth ?? 40);
  em.explode(opts.count ?? 18);
  scene.time.delayedCall((opts.life ?? 600) + 100, () => em.destroy());
}

/** Directional sparks (hits, landings). angle in degrees. */
export function sparks(scene: Phaser.Scene, x: number, y: number, color: string | number, angle: number, spread = 50, count = 10, speed = 380) {
  const em = scene.add.particles(x, y, 'fx-streak', {
    speed: { min: speed * 0.4, max: speed },
    angle: { min: angle - spread, max: angle + spread },
    lifespan: { min: 150, max: 320 },
    scale: { start: 1.2, end: 0.2 },
    alpha: { start: 1, end: 0 },
    rotate: { onEmit: (p?: Phaser.GameObjects.Particles.Particle) => (p ? Phaser.Math.RadToDeg(Math.atan2(p.velocityY, p.velocityX)) : 0) },
    tint: hex(color),
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  em.setDepth(45);
  em.explode(count);
  scene.time.delayedCall(450, () => em.destroy());
}

/** Expanding shockwave ring. */
export function ring(scene: Phaser.Scene, x: number, y: number, color: string | number, size = 2.5, duration = 400) {
  const r = scene.add.image(x, y, 'fx-ring').setTint(hex(color)).setScale(0.2).setDepth(44).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({ targets: r, scale: size, alpha: 0, duration, ease: 'Cubic.out', onComplete: () => r.destroy() });
}

/** Puff of dust (landing, off-road). */
export function dust(scene: Phaser.Scene, x: number, y: number, color: string | number = 0x9ba8c3, count = 6, dir = -90) {
  const em = scene.add.particles(x, y, 'fx-smoke', {
    speed: { min: 20, max: 90 },
    angle: { min: dir - 70, max: dir + 70 },
    lifespan: { min: 250, max: 500 },
    scale: { start: 0.9, end: 0.1 },
    alpha: { start: 0.5, end: 0 },
    tint: hex(color),
    emitting: false,
  });
  em.setDepth(8);
  em.explode(count);
  scene.time.delayedCall(600, () => em.destroy());
}

/** Floating score text that rises and fades. */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#EEF2FF', size = 18) {
  const t = scene.add.text(x, y, text, { fontFamily: 'Space Grotesk, Inter, sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#0b1020', strokeThickness: 5 })
    .setOrigin(0.5).setDepth(60).setScale(0.5);
  scene.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.out' });
  scene.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 250, duration: 550, onComplete: () => t.destroy() });
}

/** Freezes the scene's physics & tweens briefly — gives hits real weight. */
export function hitStop(scene: Phaser.Scene, ms = 60) {
  if ((scene as any).__hitstop) return;
  (scene as any).__hitstop = true;
  scene.physics?.world && scene.physics.pause();
  scene.tweens.timeScale = 0.05;
  setTimeout(() => {
    (scene as any).__hitstop = false;
    if (!scene.sys?.isActive()) return;
    scene.physics?.world && scene.physics.resume();
    scene.tweens.timeScale = 1;
  }, ms);
}

/** Full-screen colour flash on a camera. */
export function flash(scene: Phaser.Scene, color: string | number = 0xffffff, ms = 120, cam = scene.cameras.main) {
  const c = Phaser.Display.Color.IntegerToColor(hex(color));
  cam.flash(ms, c.red, c.green, c.blue);
}

/** Parallax starfield (space, night skies). */
export function starfield(scene: Phaser.Scene, w: number, h: number, layers = 3, perLayer = 70) {
  const objs: Phaser.GameObjects.Image[] = [];
  for (let l = 0; l < layers; l++) {
    const factor = 0.15 + l * 0.25;
    for (let i = 0; i < perLayer; i++) {
      const s = scene.add.image(Phaser.Math.Between(-w * 0.2, w * 1.2), Phaser.Math.Between(-h * 0.2, h * 1.2), 'fx-dot')
        .setScale(0.12 + l * 0.08).setAlpha(0.35 + l * 0.2).setScrollFactor(factor).setDepth(-10 + l);
      if (Math.random() < 0.15) scene.tweens.add({ targets: s, alpha: 0.1, duration: Phaser.Math.Between(600, 1600), yoyo: true, repeat: -1 });
      objs.push(s);
    }
  }
  return objs;
}

/** A trail emitter that follows a game object (engines, dashes). */
export function trail(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject & { x: number; y: number }, color: string | number, opts: { scale?: number; life?: number; freq?: number; speed?: number } = {}) {
  const em = scene.add.particles(0, 0, 'fx-dot', {
    follow: target,
    lifespan: opts.life ?? 300,
    frequency: opts.freq ?? 30,
    scale: { start: opts.scale ?? 0.5, end: 0 },
    alpha: { start: 0.7, end: 0 },
    speed: opts.speed ?? 10,
    tint: hex(color),
    blendMode: Phaser.BlendModes.ADD,
  });
  em.setDepth(5);
  return em;
}
