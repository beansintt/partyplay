// Leaderboard persistence. Uses a local JSON file by default so the project runs
// with zero setup. Swap this module for a Postgres/Supabase implementation in
// production — the rest of the server only depends on the ScoreStore interface.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { MatchResultRow } from '../../shared/catalog.ts';

export interface ScoreEntry {
  gameId: string;
  name: string;
  score: number;
  timeMs?: number;
  place: number;
  players: number;
  at: number;
}

export interface ScoreStore {
  recordMatch(gameId: string, rows: MatchResultRow[]): void;
  top(gameId?: string, limit?: number): ScoreEntry[];
  fastest(gameId: string, limit?: number): ScoreEntry[];
  playerStats(): { name: string; matches: number; wins: number; totalScore: number; best: number }[];
  totals(): { matches: number; byGame: Record<string, number> };
}

export class JsonScoreStore implements ScoreStore {
  private entries: ScoreEntry[] = [];
  private matches: { gameId: string; at: number }[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(private file: string) {
    try {
      if (existsSync(file)) {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        this.entries = Array.isArray(data.entries) ? data.entries : [];
        this.matches = Array.isArray(data.matches) ? data.matches : [];
      }
    } catch (err) {
      console.warn('[store] could not read leaderboard file, starting empty:', (err as Error).message);
    }
  }

  private persist() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        mkdirSync(dirname(this.file), { recursive: true });
        writeFileSync(this.file, JSON.stringify({ entries: this.entries.slice(-20000), matches: this.matches.slice(-20000) }));
      } catch (err) {
        console.warn('[store] write failed:', (err as Error).message);
      }
    }, 500);
  }

  recordMatch(gameId: string, rows: MatchResultRow[]) {
    const at = Date.now();
    this.matches.push({ gameId, at });
    for (const r of rows) {
      this.entries.push({ gameId, name: r.name, score: r.score, timeMs: r.timeMs, place: r.place, players: rows.length, at });
    }
    this.persist();
  }

  top(gameId?: string, limit = 20) {
    return this.entries
      .filter((e) => !gameId || e.gameId === gameId)
      .sort((a, b) => b.score - a.score || a.at - b.at)
      .slice(0, limit);
  }

  fastest(gameId: string, limit = 10) {
    return this.entries
      .filter((e) => e.gameId === gameId && typeof e.timeMs === 'number' && e.timeMs > 0)
      .sort((a, b) => a.timeMs! - b.timeMs!)
      .slice(0, limit);
  }

  playerStats() {
    const m = new Map<string, { name: string; matches: number; wins: number; totalScore: number; best: number }>();
    for (const e of this.entries) {
      const key = e.name.toLowerCase();
      const s = m.get(key) ?? { name: e.name, matches: 0, wins: 0, totalScore: 0, best: 0 };
      s.matches++;
      if (e.place === 1 && e.players > 1) s.wins++;
      s.totalScore += e.score;
      s.best = Math.max(s.best, e.score);
      m.set(key, s);
    }
    return [...m.values()].sort((a, b) => b.totalScore - a.totalScore).slice(0, 50);
  }

  totals() {
    const byGame: Record<string, number> = {};
    for (const x of this.matches) byGame[x.gameId] = (byGame[x.gameId] ?? 0) + 1;
    return { matches: this.matches.length, byGame };
  }
}
