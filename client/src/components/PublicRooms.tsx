import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Users } from 'lucide-react';
import { getGame } from '@shared/catalog';

type PubRoom = { code: string; gameId: string; players: number; maxPlayers: number };

export function PublicRooms() {
  const [rooms, setRooms] = useState<PubRoom[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/rooms/public').then((r) => r.json()).then((d) => { if (alive) { setRooms(d); setError(false); } }).catch(() => alive && setError(true));
    load();
    const t = setInterval(load, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (error) return <p className="text-muted text-sm">Could not reach the game server.</p>;
  if (!rooms) return <div className="h-20 card animate-pulse" />;
  if (!rooms.length)
    return (
      <div className="card p-6 text-center text-muted">
        No public rooms right now. <Link to="/games" className="text-lime font-semibold">Host one</Link> and set it to Public.
      </div>
    );
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rooms.map((r) => (
        <Link key={r.code} to={`/play/${r.code}`} className="card p-4 flex items-center gap-3 hover:border-lime transition">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-bg3 text-lime"><Radio size={18} /></span>
          <div className="flex-1">
            <div className="font-semibold">{getGame(r.gameId)?.title ?? r.gameId}</div>
            <div className="text-xs text-muted font-mono">{r.code}</div>
          </div>
          <span className="chip"><Users size={12} /> {r.players}/{r.maxPlayers}</span>
        </Link>
      ))}
    </div>
  );
}
