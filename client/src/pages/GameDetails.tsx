import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Gamepad2, Gauge, Hammer, Smartphone, Users } from 'lucide-react';
import { getGame } from '@shared/catalog';
import { GameArt } from '../components/GameArt';
import { ModeBadge, playersLabel } from '../components/GameCard';
import { ControllerPad } from '../components/ControllerPad';
import NotFound from './NotFound';

export default function GameDetails() {
  const { id = '' } = useParams();
  const game = getGame(id);
  if (!game) return <NotFound />;
  const playable = game.status === 'playable';
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <Link to="/games" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Arcade</Link>
      <div className="mt-6 grid lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3 space-y-6">
          <div className="card overflow-hidden aspect-video"><GameArt game={game} /></div>
          <div className="card p-6">
            <h2 className="font-display text-xl font-bold mb-4">How to play</h2>
            <ol className="space-y-3">
              {game.howToPlay.map((s, i) => (
                <li key={i} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-bg3 text-xs font-bold text-lime">{i + 1}</span><span className="text-muted">{s}</span></li>
              ))}
            </ol>
          </div>
          <div className="card p-6">
            <h2 className="font-display text-xl font-bold mb-1 flex items-center gap-2"><Smartphone size={20} /> Phone controller</h2>
            <p className="text-sm text-muted mb-4">This is exactly what appears on each player's phone{game.controller.orientation === 'landscape' ? ' (best held sideways)' : ''}.</p>
            <div className="rounded-2xl border border-line bg-bg aspect-[2/1] max-w-xl mx-auto overflow-hidden">
              <ControllerPad layout={game.controller} preview accent={game.accent} />
            </div>
          </div>
        </div>
        <aside className="lg:col-span-2">
          <div className="card p-6 lg:sticky lg:top-24 space-y-5">
            <div>
              <div className="flex flex-wrap gap-1.5 mb-3">{game.categories.map((c) => <span key={c} className="chip">{c}</span>)}</div>
              <h1 className="font-display text-3xl font-bold">{game.title}</h1>
              <p className="text-muted mt-2">{game.description}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-bg p-3"><dt className="text-muted flex items-center gap-1"><Users size={14} /> Players</dt><dd className="font-semibold mt-1">{playersLabel(game)}</dd></div>
              <div className="rounded-xl bg-bg p-3"><dt className="text-muted flex items-center gap-1"><Gauge size={14} /> Difficulty</dt><dd className="font-semibold mt-1">{game.difficulty}</dd></div>
              <div className="rounded-xl bg-bg p-3 col-span-2"><dt className="text-muted mb-1">Screen mode</dt><dd><ModeBadge mode={game.screenMode} /></dd></div>
            </dl>
            {playable ? (
              <Link to={`/host/${game.id}`} className="btn-primary w-full text-base"><Gamepad2 size={18} /> Play on this screen</Link>
            ) : (
              <div className="rounded-xl border border-line bg-bg p-4 text-sm text-muted flex gap-3"><Hammer size={18} className="shrink-0 text-lime" /> {game.title} is in development. Its controller and rules are final; the game itself is coming next.</div>
            )}
            <p className="text-xs text-muted">Hosting creates a room with a QR code. Players join from their phones — no app needed.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
