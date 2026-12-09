import Phaser from 'phaser';
import type { PlayerInput, PublicPlayer } from '@shared/catalog';
import type { GameContext, GameInstance } from './types';

/** Minimal interface each scene exposes to the platform. */
export interface PlatformScene extends Phaser.Scene {
  begin(): void;
  handleInput(pid: string, input: PlayerInput): void;
  handleJoin(p: PublicPlayer): void;
  handleLeave(pid: string): void;
  handleConnection(pid: string, connected: boolean): void;
  cleanup?(): void;
}

/**
 * Boots a Phaser game in the platform's stage element and resolves once the
 * scene has finished `create()` (the scene must call `data.onReady()`).
 */
export function bootScene(ctx: GameContext, scene: PlatformScene, key: string, gravityY = 0): Promise<GameInstance> {
  return new Promise((resolve) => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: ctx.parent,
      backgroundColor: '#0b1020',
      scale: { mode: Phaser.Scale.RESIZE, width: ctx.parent.clientWidth || 1280, height: ctx.parent.clientHeight || 720 },
      physics: { default: 'arcade', arcade: { gravity: { x: 0, y: gravityY } } },
      fps: { target: 60 },
      banner: false,
      audio: { noAudio: true },
      scene: [],
    });
    game.events.once(Phaser.Core.Events.READY, () => {
      const onReady = () => resolve({
        start: () => scene.begin(),
        input: (pid, i) => scene.handleInput(pid, i),
        playerJoined: (p) => scene.handleJoin(p),
        playerLeft: (pid) => scene.handleLeave(pid),
        playerConnection: (pid, c) => scene.handleConnection(pid, c),
        pause: () => { scene.physics?.world && scene.physics.pause(); scene.scene.pause(); },
        resume: () => { scene.scene.resume(); scene.physics?.world && scene.physics.resume(); },
        destroy: () => { try { scene.cleanup?.(); } catch { /* */ } game.destroy(true); },
      });
      game.scene.add(key, scene, false);
      (window as any).__partyScene = scene; // handy for debugging in devtools
      game.scene.start(key, { ctx, onReady });
    });
  });
}
