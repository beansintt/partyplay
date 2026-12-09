import { Link } from 'react-router-dom';
import { Columns2, Monitor, Users } from 'lucide-react';
import type { GameMeta } from '@shared/catalog';
import { GameArt } from './GameArt';

export function ModeBadge({ mode }: { mode: GameMeta['screenMode'] }) {
  return mode === 'split' ? (
    <span className="chip"><Columns2 size={12} /> Split-screen</span>
  ) : (
    <span className="chip"><Monitor size={12} /> Shared-screen</span>
  );
}

export function playersLabel(g: GameMeta) {
  return g.minPlayers === g.maxPlayers ? `${g.maxPlayers} players` : `${g.minPlayers}–${g.maxPlayers} players`;
}

export function GameCard({ game, size = 'md' }: { game: GameMeta; size?: 'md' | 'lg' }) {
  const soon = game.status !== 'playable';
  return (
    <Link
      to={`/games/${game.id}`}
      className="group card overflow-hidden flex flex-col transition hover:-translate-y-0.5 hover:border-steel focus-visible:outline-2 focus-visible:outline-lime"
    >
      <div className={`relative ${size === 'lg' ? 'aspect-[16/8]' : 'aspect-video'} overflow-hidden`}>
        <GameArt game={game} className="transition duration-500 group-hover:scale-[1.03]" />
        {soon && <span className="absolute top-3 left-3 chip bg-bg/90">In development</span>}
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold">{game.title}</h3>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: game.accent }} />
        </div>
        <p className="text-sm text-muted line-clamp-2">{game.tagline}</p>
        <div className="mt-auto pt-2 flex flex-wrap gap-1.5">
          <span className="chip"><Users size={12} /> {playersLabel(game)}</span>
          <ModeBadge mode={game.screenMode} />
          <span className="chip">{game.categories[0]}</span>
        </div>
      </div>
    </Link>
  );
}
