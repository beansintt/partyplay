import type { MatchResultRow } from '@shared/catalog';

export interface Achievement { id: string; title: string; description: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-match', title: 'Press Start', description: 'Finish your first match on this screen.' },
  { id: 'full-house', title: 'Full House', description: 'Play a match with 4 players.' },
  { id: 'coin-100', title: 'Coin Hoarder', description: 'Score 150+ points in a single Pixel Run.' },
  { id: 'speedrun', title: 'Speedrunner', description: 'Finish Pixel Run in under 60 seconds.' },
  { id: 'brawler', title: 'Last Block Standing', description: 'Win a match of Battle Blocks.' },
  { id: 'regular', title: 'Party Regular', description: 'Play 10 matches on this screen.' },
];
const KEY = 'partyplay:achievements';
type Store = { unlocked: Record<string, number>; matches: number };
export function loadAchievements(): Store {
  try { return { unlocked: {}, matches: 0, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { unlocked: {}, matches: 0 }; }
}
/** Evaluate a finished match; returns newly unlocked achievements. */
export function recordMatchForAchievements(gameId: string, results: MatchResultRow[]): Achievement[] {
  const s = loadAchievements();
  s.matches++;
  const earn = new Set<string>(['first-match']);
  if (results.length >= 4) earn.add('full-house');
  if (s.matches >= 10) earn.add('regular');
  if (gameId === 'pixel-run') {
    if (results.some((r) => r.score >= 150)) earn.add('coin-100');
    if (results.some((r) => r.timeMs && r.timeMs < 60000)) earn.add('speedrun');
  }
  if (gameId === 'battle-blocks' && results.length > 1) earn.add('brawler');
  const fresh = ACHIEVEMENTS.filter((a) => earn.has(a.id) && !s.unlocked[a.id]);
  fresh.forEach((a) => (s.unlocked[a.id] = Date.now()));
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ }
  return fresh;
}
