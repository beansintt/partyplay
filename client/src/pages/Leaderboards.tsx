import { useEffect, useState } from 'react';
import { Award, Clock, Lock, Medal, Trophy } from 'lucide-react';
import { GAMES, getGame } from '@shared/catalog';
import { ACHIEVEMENTS, loadAchievements } from '../lib/achievements';

type Entry = { gameId: string; name: string; score: number; timeMs?: number; place: number; players: number; at: number };
type Data = { top: Entry[]; fastest: Entry[]; players: { name: string; matches: number; wins: number; totalScore: number; best: number }[]; totals: { matches: number; byGame: Record<string, number> } };

const fmtTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
const playable = GAMES.filter((g) => g.status === 'playable');

export default function Leaderboards() {
  const [game, setGame] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null);
    fetch(`/api/leaderboard${game ? `?game=${game}` : ''}`).then((r) => r.json()).then(setData).catch(() => setError('Could not load leaderboards.'));
  }, [game]);
  const ach = loadAchievements();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="meme-text text-5xl sm:text-6xl flex items-center gap-3"><Trophy className="text-lime" size={44} /> Top Tropa</h1>
      <div className="mt-6 flex flex-wrap gap-2">
        {[{ id: '', title: 'Lahat' }, ...playable].map((g) => (
          <button key={g.id} onClick={() => setGame(g.id)} className={`rounded-full px-4 py-2 text-sm border transition ${game === g.id ? 'bg-lime text-bg border-lime font-semibold' : 'border-line text-muted hover:text-ink'}`}>{g.title}</button>
        ))}
      </div>
      {error && <p className="mt-6 text-muted">{error}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <h2 className="font-display text-lg font-bold mb-4 flex items-center gap-2"><Medal size={18} /> Pinakamataas na score</h2>
          {!data ? <div className="h-40 animate-pulse rounded-xl bg-bg3" /> : data.top.length === 0 ? (
            <p className="text-muted text-sm">Wala pang score. Tapusin ang isang laro para makasama dito!</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-muted text-left"><th className="pb-2 w-10">#</th><th className="pb-2">Player</th>{!game && <th className="pb-2">Game</th>}<th className="pb-2 text-right">Score</th></tr></thead>
              <tbody>{data.top.map((e, i) => (
                <tr key={i} className="border-t border-line/60">
                  <td className="py-2.5 font-display font-bold" style={{ color: ['#F3C96B', '#D8DDE8', '#E0A36B'][i] ?? '#9BA8C3' }}>{i + 1}</td>
                  <td className="py-2.5 font-medium">{e.name}</td>
                  {!game && <td className="py-2.5 text-muted">{getGame(e.gameId)?.title}</td>}
                  <td className="py-2.5 text-right font-display font-bold">{e.score.toLocaleString()}</td>
                </tr>))}
              </tbody>
            </table>
          )}
        </div>
        <div className="space-y-6">
          {game === 'pixel-run' && (
            <div className="card p-6">
              <h2 className="font-display text-lg font-bold mb-4 flex items-center gap-2"><Clock size={18} /> Pinakamabilis matapos</h2>
              {!data?.fastest.length ? <p className="text-muted text-sm">No finishes yet.</p> : (
                <ol className="space-y-2 text-sm">{data.fastest.map((e, i) => (
                  <li key={i} className="flex justify-between"><span><span className="text-muted mr-2">{i + 1}.</span>{e.name}</span><span className="font-mono">{fmtTime(e.timeMs!)}</span></li>))}
                </ol>
              )}
            </div>
          )}
          <div className="card p-6">
            <h2 className="font-display text-lg font-bold mb-4">Stats ng players</h2>
            {!data?.players.length ? <p className="text-muted text-sm">Stats appear after the first match.</p> : (
              <table className="w-full text-sm"><thead><tr className="text-muted text-left"><th className="pb-2">Player</th><th className="pb-2 text-right">Played</th><th className="pb-2 text-right">Wins</th><th className="pb-2 text-right">Best</th></tr></thead>
                <tbody>{data.players.slice(0, 10).map((p) => (
                  <tr key={p.name} className="border-t border-line/60"><td className="py-2">{p.name}</td><td className="py-2 text-right">{p.matches}</td><td className="py-2 text-right">{p.wins}</td><td className="py-2 text-right">{p.best}</td></tr>))}
                </tbody></table>
            )}
            {data && <p className="text-xs text-muted mt-4">{data.totals.matches} matches played on this server.</p>}
          </div>
        </div>
      </div>

      <h2 className="font-display text-2xl font-bold mt-14 mb-2 flex items-center gap-2"><Award className="text-lime" /> Achievements</h2>
      <p className="text-muted text-sm mb-6">Unlocked by matches hosted on this screen.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const at = ach.unlocked[a.id];
          return (
            <div key={a.id} className={`card p-4 flex gap-3 items-center ${at ? '' : 'opacity-60'}`}>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${at ? 'bg-lime text-bg' : 'bg-bg3 text-muted'}`}>{at ? <Award size={20} /> : <Lock size={18} />}</span>
              <div><div className="font-semibold">{a.title}</div><div className="text-xs text-muted">{a.description}</div>
                {at && <div className="text-xs text-lime mt-1">Unlocked {new Date(at).toLocaleDateString()}</div>}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
