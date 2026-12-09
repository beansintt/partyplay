import type { Mood } from '../lib/music';
import type { GameModule } from './types';

// Lazy loaders: each game (and Phaser itself) is only downloaded when a match starts.
export const GAME_LOADERS: Record<string, () => Promise<GameModule>> = {
  'pixel-run': () => import('./pixel-run').then((m) => m.default),
  'battle-blocks': () => import('./battle-blocks').then((m) => m.default),
  'mini-racers': () => import('./mini-racers').then((m) => m.default),
  'space-survival': () => import('./space-survival').then((m) => m.default),
  'arena-fighters': () => import('./arena-fighters').then((m) => m.default),
  'color-clash': () => import('./color-clash').then((m) => m.default),
  'head-ball': () => import('./head-ball').then((m) => m.default),
  'frost-feast': () => import('./frost-feast').then((m) => m.default),
  'ember-tide': () => import('./ember-tide').then((m) => m.default),
};

/** Background music mood per game. */
export const GAME_MOODS: Record<string, Mood> = {
  'pixel-run': 'run',
  'battle-blocks': 'brawl',
  'mini-racers': 'race',
  'space-survival': 'space',
  'arena-fighters': 'fight',
  'color-clash': 'puzzle',
  'head-ball': 'stadium',
  'frost-feast': 'frost',
  'ember-tide': 'temple',
};
