import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { CATEGORIES, GAMES } from '@shared/catalog';
import { GameCard } from '../components/GameCard';

const SORTS = { popular: 'Pinaka-patok', newest: 'Pinakabago', az: 'A–Z', players: 'Pinakamaraming players' } as const;

export default function Library() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = (params.get('sort') ?? 'popular') as keyof typeof SORTS;
  const players = Number(params.get('players') ?? 0);
  const playableOnly = params.get('playable') === '1';
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let l = GAMES.filter((g) =>
      (!needle || `${g.title} ${g.tagline} ${g.description} ${g.categories.join(' ')}`.toLowerCase().includes(needle)) &&
      (!category || g.categories.includes(category as any)) &&
      (!players || (g.minPlayers <= players && g.maxPlayers >= players)) &&
      (!playableOnly || g.status === 'playable'));
    l = [...l].sort((a, b) =>
      sort === 'newest' ? b.addedAt.localeCompare(a.addedAt) || b.popularity - a.popularity
      : sort === 'az' ? a.title.localeCompare(b.title)
      : sort === 'players' ? b.maxPlayers - a.maxPlayers || b.popularity - a.popularity
      : b.popularity - a.popularity);
    return l;
  }, [q, category, sort, players, playableOnly]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="meme-text text-5xl sm:text-6xl">Mga Laro</h1>
      <p className="text-muted mt-2">Original na multiplayer games. Cellphone mo ang controller sa lahat ng 'to.</p>

      <div className="mt-8 flex flex-col lg:flex-row gap-3">
        <label className="relative flex-1">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-11" placeholder="Hanapin ang laro…" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Search games" />
        </label>
        <select className="input lg:w-48" value={players} onChange={(e) => set('players', e.target.value === '0' ? '' : e.target.value)} aria-label="Player count">
          <option value="0">Kahit ilang players</option>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} player{n > 1 ? 's' : ''}</option>)}
        </select>
        <select className="input lg:w-52" value={sort} onChange={(e) => set('sort', e.target.value === 'popular' ? '' : e.target.value)} aria-label="Sort">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 items-center">
        <button onClick={() => set('category', '')} className={`rounded-full px-3 py-1.5 text-sm border transition ${!category ? 'bg-lime text-bg border-lime font-semibold' : 'border-line text-muted hover:text-ink'}`}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => set('category', category === c ? '' : c)} className={`rounded-full px-3 py-1.5 text-sm border transition ${category === c ? 'bg-lime text-bg border-lime font-semibold' : 'border-line text-muted hover:text-ink'}`}>{c}</button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted cursor-pointer">
          <input type="checkbox" checked={playableOnly} onChange={(e) => set('playable', e.target.checked ? '1' : '')} className="accent-lime" /> Pwede nang laruin
        </label>
      </div>

      <div className="mt-8 text-sm text-muted">{list.length} laro</div>
      {list.length ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((g) => <GameCard key={g.id} game={g} />)}</div>
      ) : (
        <div className="mt-3 card p-10 text-center text-muted">
          Walang tugma, lodi. Iba naman i-try.
          <button className="block mx-auto mt-4 btn-ghost" onClick={() => setParams({}, { replace: true })}><X size={16} /> I-clear</button>
        </div>
      )}
    </div>
  );
}
