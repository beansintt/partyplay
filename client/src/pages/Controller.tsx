import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Socket } from 'socket.io-client';
import { Gamepad2, Loader2, LogOut, Maximize, RotateCw, Trophy, Wifi, WifiOff } from 'lucide-react';
import { BRAND, PLAYER_COLORS, getGame, type MatchResultRow, type PlayerInput, type RoomSnapshot } from '@shared/catalog';
import { call, createSocket } from '../lib/socket';
import { updateSettings, useSettings } from '../lib/settings';
import { ControllerPad } from '../components/ControllerPad';

type Session = { code: string; playerId: string; token: string };
const sessionKey = (code: string) => `partyplay:player:${code}`;
type View = 'checking' | 'name' | 'joined' | 'ended';

export default function Controller() {
  const { code: rawCode = '' } = useParams();
  const code = `${BRAND.codePrefix}-${rawCode.replace(/\D/g, '').slice(0, 4)}`;
  const settings = useSettings();
  const [socket] = useState<Socket>(() => createSocket());
  const [view, setView] = useState<View>('checking');
  const [connected, setConnected] = useState(false);
  const [hostOnline, setHostOnline] = useState(true);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [me, setMe] = useState<{ id: string; slot: number; name: string } | null>(null);
  const [name, setName] = useState(settings.displayName);
  const [error, setError] = useState('');
  const [endReason, setEndReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<MatchResultRow[] | null>(null);
  const [toast, setToast] = useState('');
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const meRef = useRef(me);
  meRef.current = me;

  // keep the screen awake while playing, where supported
  useEffect(() => {
    let lock: any;
    const req = () => (navigator as any).wakeLock?.request('screen').then((l: any) => (lock = l)).catch(() => {});
    req();
    const vis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release?.(); };
  }, []);
  useEffect(() => {
    const r = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  const resume = useCallback(async () => {
    const saved = localStorage.getItem(sessionKey(code));
    if (!saved) return false;
    try {
      const s: Session = JSON.parse(saved);
      const res = await call<{ playerId: string; slot: number; name: string; room: RoomSnapshot }>(socket, 'player:resume', s);
      setMe({ id: res.playerId, slot: res.slot, name: res.name });
      setRoom(res.room);
      setView('joined');
      return true;
    } catch {
      localStorage.removeItem(sessionKey(code));
      return false;
    }
  }, [socket, code]);

  useEffect(() => {
    const onConnect = async () => {
      setConnected(true);
      if (await resume()) return;
      if (meRef.current) { // we were in the room but our seat expired
        setMe(null); setView('ended'); setEndReason('Your seat expired while you were away. Join again to keep playing.');
        return;
      }
      try {
        const r = await fetch(`/api/rooms/${code}`);
        if (!r.ok) { setView('ended'); setEndReason(`Room ${code} doesn't exist or has expired.`); return; }
        const info = await r.json();
        if (!info.joinable) { setView('ended'); setEndReason(info.players >= info.maxPlayers ? 'This room is full.' : 'This game has already started. Wait for the next round.'); return; }
        setView('name');
      } catch { setView('name'); }
    };
    const onDisconnect = () => setConnected(false);
    const onUpdate = (snap: RoomSnapshot) => { setRoom(snap); setHostOnline(snap.hostConnected); if (snap.status === 'playing') setResults(null); };
    const onKicked = () => { localStorage.removeItem(sessionKey(code)); setMe(null); setView('ended'); setEndReason('The host removed you from the room.'); };
    const onClosed = (d: { reason: string }) => { localStorage.removeItem(sessionKey(code)); setMe(null); setView('ended'); setEndReason(d.reason); };
    const onResults = (d: { results: MatchResultRow[] }) => setResults(d.results);
    const onHost = (d: { connected: boolean }) => setHostOnline(d.connected);
    const onSignal = (d: { kind: string; text?: string; ms?: number }) => {
      if (d.kind === 'vibrate' && settingsRef.current.vibration) navigator.vibrate?.(d.ms ?? 50);
      if (d.kind === 'toast' && d.text) { setToast(d.text); window.setTimeout(() => setToast(''), 1600); }
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:update', onUpdate);
    socket.on('kicked', onKicked);
    socket.on('room:closed', onClosed);
    socket.on('game:results', onResults);
    socket.on('host:status', onHost);
    socket.on('signal', onSignal);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('room:update', onUpdate); socket.off('kicked', onKicked);
      socket.off('room:closed', onClosed); socket.off('game:results', onResults); socket.off('host:status', onHost); socket.off('signal', onSignal);
    };
  }, [socket, code, resume]);
  // StrictMode-safe: reopen if a previous cleanup closed it
  useEffect(() => { if (!socket.connected) socket.connect(); return () => { socket.close(); }; }, [socket]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await call<{ playerId: string; token: string; slot: number; name: string; room: RoomSnapshot }>(socket, 'player:join', { code, name });
      localStorage.setItem(sessionKey(code), JSON.stringify({ code, playerId: res.playerId, token: res.token }));
      updateSettings({ displayName: name.trim() });
      setMe({ id: res.playerId, slot: res.slot, name: res.name });
      setRoom(res.room);
      setView('joined');
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };

  const leave = () => {
    socket.emit('player:leave');
    localStorage.removeItem(sessionKey(code));
    setMe(null);
    setView('ended');
    setEndReason('You left the room.');
  };

  const send = useCallback((i: PlayerInput) => { socket.volatile.emit('player:input', i); }, [socket]);

  const color = me ? PLAYER_COLORS[me.slot] : '#B8F36B';
  const game = room ? getGame(room.gameId) : undefined;

  // ---------- views ----------
  if (view === 'checking') return <Shell><Loader2 className="animate-spin text-lime" size={32} /><p className="text-muted mt-3">Connecting to {code}…</p></Shell>;

  if (view === 'ended')
    return (
      <Shell>
        <Gamepad2 size={40} className="text-muted" />
        <p className="mt-4 text-center max-w-xs">{endReason}</p>
        <div className="mt-6 flex flex-col gap-2 w-full max-w-xs">
          <button className="btn-primary" onClick={() => { setError(''); setView('name'); }}>Join {code} again</button>
          <Link to="/join" className="btn-ghost">Enter another code</Link>
        </div>
      </Shell>
    );

  if (view === 'name')
    return (
      <Shell>
        <div className="w-full max-w-sm">
          <div className="text-center">
            <div className="font-display text-lg font-bold flex items-center justify-center gap-2"><Gamepad2 className="text-lime" /> {BRAND.name}</div>
            <div className="text-muted text-sm mt-1">Room <span className="font-mono text-ink">{code}</span></div>
          </div>
          <form onSubmit={join} className="mt-8 space-y-4">
            <label className="block">
              <span className="text-sm text-muted">Your name</span>
              <input className="input mt-1 text-lg" autoFocus maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vince" autoComplete="nickname" enterKeyHint="go" />
            </label>
            {error && <p className="text-sm text-[#F37B6B]">{error}</p>}
            <button className="btn-primary w-full text-lg py-4" disabled={busy || !name.trim() || !connected}>{busy ? 'Joining…' : connected ? 'Join game' : 'Connecting…'}</button>
          </form>
        </div>
      </Shell>
    );

  // joined
  const playing = room?.status === 'playing';
  return (
    <div className="controller-root bg-bg flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {/* status bar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-line/60 shrink-0" style={{ background: `${color}14` }}>
        <span className="grid h-8 w-8 place-items-center rounded-lg font-display font-bold text-bg text-sm" style={{ background: color }}>P{(me?.slot ?? 0) + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm truncate">{me?.name}</div>
          <div className="text-[11px] text-muted truncate">{game?.title ?? ''} · {code}</div>
        </div>
        <span className={`flex items-center gap-1 text-xs ${connected && hostOnline ? 'text-lime' : 'text-[#F3C96B]'}`}>
          {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
          {!connected ? 'Reconnecting' : !hostOnline ? 'Host offline' : 'Connected'}
        </span>
        {!document.fullscreenElement && document.documentElement.requestFullscreen && (
          <button onClick={() => document.documentElement.requestFullscreen().catch(() => {})} className="p-1.5 text-muted" aria-label="Fullscreen"><Maximize size={16} /></button>
        )}
        {!playing && <button onClick={leave} className="p-1.5 text-muted" aria-label="Leave room"><LogOut size={16} /></button>}
      </div>

      <div className="relative flex-1 min-h-0">
        {playing && game ? (
          <>
            <ControllerPad key={game.id} layout={game.controller} onInput={send} scale={settings.buttonScale} swapHands={settings.swapHands} vibrate={settings.vibration} accent={color} />
            {portrait && game.controller.orientation === 'landscape' && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2 chip pointer-events-none"><RotateCw size={12} /> Turn your phone sideways</div>
            )}
          </>
        ) : results && room?.status === 'results' ? (
          <div className="h-full overflow-y-auto p-6 flex flex-col items-center justify-center">
            <Trophy className="text-[#F3C96B]" size={36} />
            {(() => { const mine = results.find((r) => r.playerId === me?.id); return mine ? <div className="font-display text-3xl font-bold mt-2" style={{ color }}>{mine.place === 1 ? 'You won!' : `#${mine.place} place`}</div> : null; })()}
            <ol className="mt-4 w-full max-w-sm space-y-1.5">
              {results.map((r) => (
                <li key={r.playerId} className={`flex items-center gap-3 rounded-xl p-2.5 ${r.playerId === me?.id ? 'bg-bg3' : 'bg-bg2'}`}>
                  <span className="font-display font-bold w-5">{r.place}</span>
                  <span className="h-5 w-5 rounded" style={{ background: PLAYER_COLORS[r.slot] }} />
                  <span className="flex-1 truncate">{r.name}</span><span className="font-display font-bold">{r.score}</span>
                </li>
              ))}
            </ol>
            <p className="text-muted text-sm mt-4">Waiting for the host to start the next round…</p>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center">
            <div className="h-20 w-20 rounded-3xl grid place-items-center font-display text-3xl font-bold text-bg pop" style={{ background: color }}>P{(me?.slot ?? 0) + 1}</div>
            <div className="font-display text-2xl font-bold mt-4">You're in, {me?.name}!</div>
            <p className="text-muted mt-2">{hostOnline ? `Waiting for the host to start ${game?.title ?? 'the game'}…` : 'The host screen disconnected. Hang tight…'}</p>
            <div className="mt-4 flex gap-1.5">{room?.players.map((p) => <span key={p.id} className="chip" style={{ borderColor: `${PLAYER_COLORS[p.slot]}88` }}>{p.name}</span>)}</div>
            {game && <p className="text-xs text-muted mt-6 max-w-xs">{game.howToPlay[0]}</p>}
          </div>
        )}
        {toast && <div className="absolute top-3 left-1/2 -translate-x-1/2 pop rounded-xl px-4 py-2 font-display font-bold text-bg pointer-events-none" style={{ background: color }}>{toast}</div>}
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 bg-bg">{children}</div>;
}
