import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Socket } from 'socket.io-client';
import {
  AlertTriangle, ArrowLeft, Check, Copy, Crown, Gamepad2, Globe, Lock, LogOut, Maximize, Minimize, Pause, Play,
  RotateCcw, Share2, Trophy, UserX, Users, Wifi, WifiOff,
} from 'lucide-react';
import { GAMES, PLAYER_COLORS, getGame, type MatchResultRow, type PlayerInput, type PublicPlayer, type RoomSnapshot } from '@shared/catalog';
import { call, createSocket } from '../lib/socket';
import { getSettings, joinBase } from '../lib/settings';
import { sfx } from '../lib/sfx';
import { recordMatchForAchievements, type Achievement } from '../lib/achievements';
import { QRCodeImage } from '../components/QRCode';
import { GameArt } from '../components/GameArt';
import { ModeBadge, playersLabel } from '../components/GameCard';
import { GAME_LOADERS, GAME_MOODS } from '../games/registry';
import { music } from '../lib/music';
import type { GameInstance } from '../games/types';
import NotFound from './NotFound';

const SESSION_KEY = 'partyplay:host';
type Phase = 'setup' | 'connecting' | 'lobby' | 'playing' | 'results';
type Toast = { id: number; text: string; tone: 'info' | 'warn' | 'good' };

export default function Host() {
  const { gameId = '' } = useParams();
  const nav = useNavigate();
  const initialGame = getGame(gameId);
  const [socket] = useState<Socket>(() => createSocket());
  const [phase, setPhase] = useState<Phase>('connecting');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [hostToken, setHostToken] = useState('');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(socket.connected);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [results, setResults] = useState<{ rows: MatchResultRow[]; unlocked: Achievement[] } | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const tokenRef = useRef('');
  tokenRef.current = hostToken;

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  // ---- socket wiring ----
  useEffect(() => {
    const onConnect = async () => {
      setConnected(true);
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        try {
          const s = JSON.parse(saved);
          const res = await call<{ room: RoomSnapshot }>(socket, 'host:resume', s);
          setHostToken(s.hostToken);
          setRoom(res.room);
          // a page reload loses the running game, so return everyone to the lobby
          if (res.room.status !== 'lobby') await call(socket, 'host:toLobby', { hostToken: s.hostToken }).catch(() => {});
          setPhase((p) => (p === 'playing' || p === 'results' ? p : 'lobby'));
          return;
        } catch {
          sessionStorage.removeItem(SESSION_KEY);
        }
      }
      setPhase((p) => (p === 'connecting' ? 'setup' : p));
    };
    const onDisconnect = () => setConnected(false);
    const onUpdate = (snap: RoomSnapshot) => setRoom(snap);
    const onJoined = (p: { name: string }) => { sfx.join(); toast(`${p.name} joined`, 'good'); };
    const onClosed = (d: { reason: string }) => { sessionStorage.removeItem(SESSION_KEY); setRoom(null); setPhase('setup'); setError(d.reason); };
    const onReplaced = () => { setError('This room was opened in another tab.'); setPhase('setup'); setRoom(null); };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:update', onUpdate);
    socket.on('player:joined', onJoined);
    socket.on('room:closed', onClosed);
    socket.on('host:replaced', onReplaced);
    if (socket.connected) onConnect();
    const failTimer = setTimeout(() => { if (!socket.connected) { setPhase('setup'); setError('Cannot reach the game server. Is it running?'); } }, 6000);
    return () => {
      clearTimeout(failTimer);
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('room:update', onUpdate);
      socket.off('player:joined', onJoined); socket.off('room:closed', onClosed); socket.off('host:replaced', onReplaced);
    };
  }, [socket, toast]);
  // StrictMode-safe: reopen if a previous cleanup closed it
  useEffect(() => { if (!socket.connected) socket.connect(); return () => { socket.close(); }; }, [socket]);

  // player connection notifications
  const prevPlayers = useRef<PublicPlayer[]>([]);
  useEffect(() => {
    const prev = new Map(prevPlayers.current.map((p) => [p.id, p]));
    for (const p of room?.players ?? []) {
      const o = prev.get(p.id);
      if (o && o.connected && !p.connected) { toast(`${p.name} disconnected — waiting to reconnect`, 'warn'); sfx.leave(); }
      if (o && !o.connected && p.connected) toast(`${p.name} reconnected`, 'good');
    }
    const ids = new Set(room?.players.map((p) => p.id));
    for (const o of prevPlayers.current) if (!ids.has(o.id)) toast(`${o.name} left`, 'warn');
    prevPlayers.current = room?.players ?? [];
  }, [room?.players, toast]);

  // ---- actions ----
  const createRoom = async (maxPlayers: number, visibility: 'public' | 'private') => {
    setError('');
    sfx.unlock();
    try {
      const res = await call<{ code: string; hostToken: string; room: RoomSnapshot }>(socket, 'host:create', { gameId, maxPlayers, visibility });
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: res.code, hostToken: res.hostToken }));
      setHostToken(res.hostToken);
      setRoom(res.room);
      setPhase('lobby');
    } catch (e) { setError((e as Error).message); }
  };
  const act = async (event: string, extra: object = {}) => {
    try { await call(socket, event, { hostToken: tokenRef.current, ...extra }); return true; }
    catch (e) { toast((e as Error).message, 'warn'); return false; }
  };
  const start = async () => {
    sfx.unlock();
    if (await act('host:start')) {
      setResults(null);
      setMatchKey((k) => k + 1);
      setPhase('playing');
      if (getSettings().autoFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };
  const leave = async () => {
    socket.emit('host:close', { hostToken: tokenRef.current });
    sessionStorage.removeItem(SESSION_KEY);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    nav('/games');
  };
  const onFinish = async (rows: Omit<MatchResultRow, 'name' | 'slot'>[]) => {
    const named: MatchResultRow[] = rows.map((r) => {
      const p = room?.players.find((x) => x.id === r.playerId);
      return { ...r, name: p?.name ?? 'Player', slot: p?.slot ?? 0 };
    });
    music.stop();
    await act('host:end', { results: rows });
    const unlocked = room ? recordMatchForAchievements(room.gameId, named) : [];
    setResults({ rows: named, unlocked });
    setPhase('results');
    sfx.win();
  };
  const backToLobby = async () => { await act('host:toLobby'); setPhase('lobby'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  const playAgain = async () => { if (await act('host:toLobby')) await start(); };

  if (!initialGame && phase === 'setup' && !room) return <NotFound />;

  const game = room ? getGame(room.gameId)! : initialGame!;

  return (
    <div className="min-h-screen bg-bg">
      <Toasts toasts={toasts} />
      {phase === 'connecting' && <Center><div className="text-muted animate-pulse">Connecting to the game server…</div></Center>}
      {phase === 'setup' && game && <Setup game={game} onCreate={createRoom} error={error} connected={connected} />}
      {phase === 'lobby' && room && (
        <Lobby room={room} connected={connected} onStart={start} onLeave={leave}
          onKick={(id) => act('host:kick', { playerId: id })}
          onSetGame={(id) => act('host:setGame', { gameId: id })}
          onVisibility={(v) => act('host:visibility', { visibility: v })} />
      )}
      {(phase === 'playing' || phase === 'results') && room && (
        <GameStage key={matchKey} socket={socket} room={room} hostToken={hostToken} onFinish={onFinish} onQuit={backToLobby}
          onRestart={async () => { await act('host:toLobby'); await start(); }} paused={phase === 'results'} />
      )}
      {phase === 'results' && results && room && (
        <Results game={getGame(room.gameId)!} results={results} onAgain={playAgain} onLobby={backToLobby} onExit={leave} />
      )}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen grid place-items-center p-6">{children}</div>;
}

function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 items-center pointer-events-none" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`rise rounded-xl border px-4 py-2.5 text-sm font-medium shadow-xl bg-bg2 ${t.tone === 'warn' ? 'border-[#F3C96B]/60' : t.tone === 'good' ? 'border-lime/60' : 'border-line'}`}>{t.text}</div>
      ))}
    </div>
  );
}

// ---------------- Setup ----------------
function Setup({ game, onCreate, error, connected }: { game: ReturnType<typeof getGame> & {}; onCreate: (n: number, v: 'public' | 'private') => void; error: string; connected: boolean }) {
  const [players, setPlayers] = useState(game.maxPlayers);
  const [vis, setVis] = useState<'public' | 'private'>('private');
  const [busy, setBusy] = useState(false);
  if (game.status !== 'playable') {
    return <Center><div className="card p-8 max-w-md text-center"><h1 className="font-display text-2xl font-bold">{game.title} is in development</h1><Link to="/games" className="btn-primary mt-6">Back to the arcade</Link></div></Center>;
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link to={`/games/${game.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> {game.title}</Link>
      <div className="card overflow-hidden mt-6">
        <div className="aspect-[16/6]"><GameArt game={game} /></div>
        <div className="p-6 sm:p-8 space-y-8">
          <div>
            <h1 className="font-display text-3xl font-bold">Host {game.title}</h1>
            <div className="flex gap-2 mt-3"><ModeBadge mode={game.screenMode} /><span className="chip"><Users size={12} /> {playersLabel(game)}</span></div>
          </div>
          <div>
            <div className="font-semibold mb-3">How many players?</div>
            <div className="flex gap-2">
              {Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, i) => game.minPlayers + i).map((n) => (
                <button key={n} onClick={() => setPlayers(n)} className={`h-14 w-14 rounded-xl border-2 font-display text-xl font-bold transition ${players === n ? 'border-lime bg-lime text-bg' : 'border-line hover:border-steel'}`}>{n}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="font-semibold mb-3">Room type</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {([['private', Lock, 'Private', 'Only people who see your screen or code can join.'], ['public', Globe, 'Public', 'Listed on the homepage so anyone can drop in.']] as const).map(([v, Icon, t, d]) => (
                <button key={v} onClick={() => setVis(v)} className={`text-left rounded-xl border-2 p-4 transition ${vis === v ? 'border-lime bg-lime/5' : 'border-line hover:border-steel'}`}>
                  <div className="flex items-center gap-2 font-semibold"><Icon size={16} /> {t}</div>
                  <div className="text-sm text-muted mt-1">{d}</div>
                </button>
              ))}
            </div>
          </div>
          {error && <div className="rounded-xl border border-[#F37B6B]/50 bg-[#F37B6B]/10 p-3 text-sm flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> {error}</div>}
          <button className="btn-primary w-full text-base" disabled={busy || !connected} onClick={async () => { setBusy(true); await onCreate(players, vis); setBusy(false); }}>
            <Gamepad2 size={18} /> {connected ? (busy ? 'Creating room…' : 'Create room') : 'Waiting for server…'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Lobby ----------------
function Lobby({ room, connected, onStart, onLeave, onKick, onSetGame, onVisibility }: {
  room: RoomSnapshot; connected: boolean; onStart: () => void; onLeave: () => void;
  onKick: (id: string) => void; onSetGame: (id: string) => void; onVisibility: (v: 'public' | 'private') => void;
}) {
  const game = getGame(room.gameId)!;
  const joinUrl = `${joinBase()}/play/${room.code}`;
  const [copied, setCopied] = useState(false);
  const isLocal = /^(localhost|127\.|\[::1\])/.test(new URL(joinBase()).hostname);
  const connectedCount = room.players.filter((p) => p.connected).length;
  const canStart = connectedCount >= game.minPlayers;
  const copy = async () => { try { await navigator.clipboard.writeText(joinUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* */ } };
  const share = async () => { if (navigator.share) navigator.share({ title: 'Join my PartyPlay room', text: `Room ${room.code}`, url: joinUrl }).catch(() => {}); else copy(); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Enter' && canStart) onStart(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [canStart, onStart]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 lg:py-10">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <span className={`chip ${connected ? '' : 'border-[#F37B6B]'}`}>{connected ? <Wifi size={12} className="text-lime" /> : <WifiOff size={12} />} {connected ? 'Server connected' : 'Reconnecting…'}</span>
          <span className="chip">{room.visibility === 'public' ? <Globe size={12} /> : <Lock size={12} />} {room.visibility === 'public' ? 'Public' : 'Private'} room</span>
        </div>
        <button className="btn-ghost py-2 text-sm" onClick={onLeave}><LogOut size={16} /> Leave room</button>
      </div>
      <div className="grid lg:grid-cols-5 gap-6">
        {/* Join panel */}
        <div className="lg:col-span-2 card p-6 sm:p-8 flex flex-col items-center text-center">
          <div className="text-sm text-muted uppercase tracking-widest font-semibold">Scan to join</div>
          <div className="mt-4 p-3 rounded-3xl bg-ink"><QRCodeImage value={joinUrl} size={240} /></div>
          <div className="mt-6 text-sm text-muted">or go to <span className="text-ink font-medium">{new URL(joinBase()).host}/join</span> and enter</div>
          <div className="font-display text-5xl sm:text-6xl font-bold tracking-wider mt-2 text-lime">{room.code}</div>
          <div className="mt-6 flex gap-2">
            <button className="btn-ghost py-2 text-sm" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}</button>
            <button className="btn-ghost py-2 text-sm" onClick={share}><Share2 size={16} /> Invite friends</button>
          </div>
          {isLocal && (
            <div className="mt-6 rounded-xl border border-[#F3C96B]/50 bg-[#F3C96B]/10 p-3 text-xs text-left flex gap-2">
              <AlertTriangle size={16} className="shrink-0 text-[#F3C96B]" />
              <span>This screen is on <b>localhost</b>, which phones can't open. Open PartyPlay using this computer's network address, or set it in <Link to="/settings" className="underline">Settings → Join link address</Link>.</span>
            </div>
          )}
        </div>
        {/* Players + game */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-bold">Players</h2>
              <span className="chip"><Users size={12} /> {room.players.length}/{room.maxPlayers}</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {Array.from({ length: room.maxPlayers }, (_, slot) => {
                const p = room.players.find((x) => x.slot === slot);
                const color = PLAYER_COLORS[slot];
                return p ? (
                  <div key={slot} className="pop rounded-xl border-2 p-4 flex items-center gap-3 bg-bg" style={{ borderColor: `${color}88` }}>
                    <span className="grid h-11 w-11 place-items-center rounded-xl font-display font-bold text-bg" style={{ background: color }}>P{slot + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate flex items-center gap-1.5">{slot === 0 && <Crown size={14} className="text-[#F3C96B]" />}{p.name}</div>
                      <div className={`text-xs flex items-center gap-1 ${p.connected ? 'text-lime' : 'text-[#F3C96B]'}`}>
                        <span className={`h-2 w-2 rounded-full ${p.connected ? 'bg-lime' : 'bg-[#F3C96B] animate-pulse'}`} /> {p.connected ? 'Connected' : 'Reconnecting…'}
                      </div>
                    </div>
                    <button onClick={() => onKick(p.id)} className="p-2 rounded-lg text-muted hover:text-[#F37B6B] hover:bg-bg3" title={`Remove ${p.name}`} aria-label={`Remove ${p.name}`}><UserX size={18} /></button>
                  </div>
                ) : (
                  <div key={slot} className="rounded-xl border-2 border-dashed border-line p-4 flex items-center gap-3 text-muted">
                    <span className="grid h-11 w-11 place-items-center rounded-xl border-2 border-dashed font-display font-bold" style={{ borderColor: `${color}55`, color: `${color}aa` }}>P{slot + 1}</span>
                    <span className="text-sm">Waiting for player…</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="card p-6">
            <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
              <h2 className="font-display text-xl font-bold">Game</h2>
              <div className="flex gap-1 rounded-xl bg-bg p-1 border border-line">
                {(['private', 'public'] as const).map((v) => (
                  <button key={v} onClick={() => onVisibility(v)} className={`px-3 py-1.5 rounded-lg text-sm capitalize ${room.visibility === v ? 'bg-bg3 text-ink' : 'text-muted'}`}>{v}</button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {GAMES.filter((g) => g.status === 'playable').map((g) => {
                const fits = room.players.length <= g.maxPlayers;
                return (
                  <button key={g.id} disabled={!fits} title={fits ? undefined : `${g.title} supports up to ${g.maxPlayers} players`}
                    onClick={() => g.id !== room.gameId && onSetGame(g.id)}
                    className={`text-left rounded-xl border-2 overflow-hidden transition disabled:opacity-40 ${g.id === room.gameId ? 'border-lime' : 'border-line hover:border-steel'}`}>
                    <div className="aspect-[16/8]"><GameArt game={g} /></div>
                    <div className="px-2.5 py-2"><div className="font-semibold text-sm truncate">{g.title}</div><div className="text-[11px] text-muted">{playersLabel(g)}</div></div>
                  </button>
                );
              })}
            </div>
            <button className="btn-primary w-full mt-6 text-lg py-4" disabled={!canStart || !connected} onClick={onStart}>
              <Play size={20} /> {canStart ? `Start ${game.title}` : `Need ${game.minPlayers - connectedCount} more player${game.minPlayers - connectedCount > 1 ? 's' : ''}`}
            </button>
            {canStart && <p className="text-xs text-muted text-center mt-2">Press Enter to start</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------- Game stage ----------------
function GameStage({ socket, room, hostToken, onFinish, onQuit, onRestart, paused: externallyPaused }: {
  socket: Socket; room: RoomSnapshot; hostToken: string; onFinish: (r: Omit<MatchResultRow, 'name' | 'slot'>[]) => void;
  onQuit: () => void; onRestart: () => void; paused: boolean;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const instRef = useRef<GameInstance | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [paused, setPaused] = useState(false);
  const [fs, setFs] = useState(!!document.fullscreenElement);
  const game = getGame(room.gameId)!;
  const knownPlayers = useRef(new Set(room.players.map((p) => p.id)));
  const startPlayers = useMemo(() => room.players, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    let cancelled = false;
    let inst: GameInstance | null = null;
    const timers: number[] = [];
    const loader = GAME_LOADERS[room.gameId];
    if (!loader) { setLoadError('This game is not available.'); return; }
    loader()
      .then((mod) => mod.create({
        parent: mountRef.current!,
        players: startPlayers,
        showFps: getSettings().showFps,
        signal: (playerId, kind, opts) => socket.emit('host:signal', { hostToken, playerId, kind, ...opts }),
        finish: (rows) => finishRef.current(rows),
      }))
      .then((i) => {
        if (cancelled) { i.destroy(); return; }
        inst = i;
        instRef.current = i;
        setLoading(false);
        // platform countdown
        [3, 2, 1, 0].forEach((n, k) => timers.push(window.setTimeout(() => {
          setCount(n);
          if (n > 0) sfx.tick(); else { sfx.go(); i.start(); music.start(GAME_MOODS[room.gameId] ?? 'run'); }
        }, k * 800)));
        timers.push(window.setTimeout(() => setCount(null), 4 * 800));
      })
      .catch((e) => { console.error(e); setLoadError('The game failed to load. Check your connection and try again.'); });
    const onInput = (d: { p: string } & PlayerInput) => instRef.current?.input(d.p, d);
    const onStatus = (d: { playerId: string; connected: boolean }) => instRef.current?.playerConnection(d.playerId, d.connected);
    const onLeft = (d: { playerId: string }) => instRef.current?.playerLeft(d.playerId);
    socket.on('input', onInput);
    socket.on('player:status', onStatus);
    socket.on('player:left', onLeft);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      socket.off('input', onInput); socket.off('player:status', onStatus); socket.off('player:left', onLeft);
      inst?.destroy();
      instRef.current = null;
      music.stop();
    };
  }, [socket, room.gameId, hostToken, startPlayers]);

  // late joiners & kicked players
  useEffect(() => {
    const ids = new Set(room.players.map((p) => p.id));
    for (const p of room.players) if (!knownPlayers.current.has(p.id)) { knownPlayers.current.add(p.id); instRef.current?.playerJoined(p); }
    for (const id of [...knownPlayers.current]) if (!ids.has(id)) { knownPlayers.current.delete(id); instRef.current?.playerLeft(id); }
  }, [room.players]);

  const togglePause = useCallback(() => {
    if (!instRef.current || count !== null || externallyPaused) return;
    setPaused((p) => { if (p) { instRef.current!.resume(); music.resume(); } else { instRef.current!.pause(); music.pause(); } return !p; });
  }, [count, externallyPaused]);
  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); };
  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') togglePause(); if (e.key === 'f' || e.key === 'F') toggleFs(); };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('fullscreenchange', onFs); window.removeEventListener('keydown', onKey); };
  }, [togglePause]);

  return (
    <div className="fixed inset-0 z-40 bg-bg">
      <div ref={mountRef} className="absolute inset-0" />
      {loading && !loadError && <div className="absolute inset-0 grid place-items-center text-muted"><div className="text-center"><div className="font-display text-3xl font-bold text-ink">{game.title}</div><div className="mt-2 animate-pulse">Loading game…</div></div></div>}
      {loadError && <div className="absolute inset-0 grid place-items-center"><div className="card p-6 text-center"><p>{loadError}</p><button className="btn-primary mt-4" onClick={onQuit}>Back to lobby</button></div></div>}
      {count !== null && (
        <div className="absolute inset-0 grid place-items-center pointer-events-none z-10">
          <div key={count} className="pop font-display font-bold text-[22vmin] leading-none" style={{ color: count === 0 ? '#B8F36B' : '#EEF2FF', textShadow: '0 8px 40px #000a' }}>{count === 0 ? 'GO!' : count}</div>
        </div>
      )}
      {/* toolbar */}
      {!externallyPaused && (
        <div className="absolute bottom-4 right-4 z-20 flex gap-2 opacity-60 hover:opacity-100 transition">
          <button className="btn-ghost p-2.5" onClick={togglePause} title="Pause (P / Esc)" aria-label="Pause"><Pause size={18} /></button>
          <button className="btn-ghost p-2.5" onClick={toggleFs} title="Fullscreen (F)" aria-label="Toggle fullscreen">{fs ? <Minimize size={18} /> : <Maximize size={18} />}</button>
        </div>
      )}
      {paused && !externallyPaused && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-bg/70 backdrop-blur-sm">
          <div className="card p-8 w-80 text-center space-y-3">
            <div className="font-display text-3xl font-bold mb-4">Paused</div>
            <button className="btn-primary w-full" onClick={togglePause}><Play size={18} /> Resume</button>
            <button className="btn-ghost w-full" onClick={onRestart}><RotateCcw size={18} /> Restart match</button>
            <button className="btn-ghost w-full" onClick={onQuit}><ArrowLeft size={18} /> Quit to lobby</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Results ----------------
function Results({ game, results, onAgain, onLobby, onExit }: { game: NonNullable<ReturnType<typeof getGame>>; results: { rows: MatchResultRow[]; unlocked: Achievement[] }; onAgain: () => void; onLobby: () => void; onExit: () => void }) {
  const winner = results.rows[0];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 backdrop-blur p-4">
      <div className="card p-6 sm:p-10 w-full max-w-xl rise">
        <div className="text-center">
          <Trophy size={44} className="mx-auto text-[#F3C96B]" />
          <div className="text-muted mt-3 text-sm uppercase tracking-widest">{game.title} — results</div>
          {winner && <div className="font-display text-4xl font-bold mt-1" style={{ color: PLAYER_COLORS[winner.slot] }}>{winner.name} wins!</div>}
        </div>
        <ol className="mt-8 space-y-2">
          {results.rows.map((r) => (
            <li key={r.playerId} className="flex items-center gap-3 rounded-xl bg-bg p-3">
              <span className="font-display text-xl font-bold w-8 text-center">{r.place}</span>
              <span className="h-8 w-8 rounded-lg" style={{ background: PLAYER_COLORS[r.slot] }} />
              <span className="flex-1 font-semibold">{r.name}</span>
              {r.timeMs && <span className="text-muted text-sm font-mono">{(r.timeMs / 1000).toFixed(1)}s</span>}
              <span className="font-display font-bold text-lg">{r.score}</span>
            </li>
          ))}
        </ol>
        {results.unlocked.length > 0 && (
          <div className="mt-6 rounded-xl border border-lime/40 bg-lime/5 p-3 text-sm">
            <b className="text-lime">Achievement unlocked:</b> {results.unlocked.map((a) => a.title).join(', ')}
          </div>
        )}
        <div className="mt-8 grid sm:grid-cols-3 gap-2">
          <button className="btn-primary" onClick={onAgain}><RotateCcw size={18} /> Play again</button>
          <button className="btn-ghost" onClick={onLobby}><Users size={18} /> Lobby</button>
          <button className="btn-ghost" onClick={onExit}><LogOut size={18} /> Arcade</button>
        </div>
      </div>
    </div>
  );
}
