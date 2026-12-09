import type { GameModule } from './types';

// Lazy loaders: each game (and Phaser itself) is only downloaded when a match starts.
export const GAME_LOADERS: Record<string, () => Promise<GameModule>> = {
  'pixel-run': () => import('./pixel-run').then((m) => m.default),
  'battle-blocks': () => import('./battle-blocks').then((m) => m.default),
};
