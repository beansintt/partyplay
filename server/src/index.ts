import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Server, type Socket } from 'socket.io';
import { GAMES, allowedInputs, getGame, type MatchResultRow, type PlayerInput } from '../../shared/catalog.ts';
import { RateLimiter, RoomManager, normalizeCode, type Room } from './rooms.ts';
import { JsonScoreStore } from './store.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_DIST = join(__dirname, '../../client/dist');

export function createPartyServer() {
  const app = express();
  app.disable('x-powered-by');
  const http = createServer(app);
  const io = new Server(http, {
    cors: { origin: process.env.CORS_ORIGIN?.split(',') ?? true },
    pingInterval: 5000, // connection heartbeat
    pingTimeout: 8000,
    maxHttpBufferSize: 16_000,
  });
  const rooms = new RoomManager();
  const store = new JsonScoreStore(process.env.SCORES_FILE ?? join(__dirname, '../data/scores.json'));

  // ---------------- REST API ----------------
  app.get('/api/health', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size }));
  app.get('/api/rooms/public', (_req, res) => res.json(rooms.publicRooms()));
  app.get('/api/rooms/:code', (req, res) => {
    const room = rooms.get(req.params.code);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const game = getGame(room.gameId)!;
    res.json({
      code: room.code,
      gameId: room.gameId,
      players: room.players.size,
      maxPlayers: room.maxPlayers,
      status: room.status,
      joinable: room.players.size < room.maxPlayers && (room.status === 'lobby' || game.lateJoin),
    });
  });
  app.get('/api/leaderboard', (req, res) => {
    const gameId = typeof req.query.game === 'string' && getGame(req.query.game) ? req.query.game : undefined;
    res.json({
      top: store.top(gameId, 25),
      fastest: gameId ? store.fastest(gameId, 10) : [],
      players: store.playerStats(),
      totals: store.totals(),
    });
  });

  if (existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST, { maxAge: '1h', index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(join(CLIENT_DIST, 'index.html'));
    });
  }

  // ---------------- Realtime ----------------
  const playersChannel = (code: string) => `room:${code}:players`;

  const broadcastRoom = (room: Room) => {
    const snap = rooms.snapshot(room);
    io.to(playersChannel(room.code)).emit('room:update', snap);
    if (room.hostSocketId) io.to(room.hostSocketId).emit('room:update', snap);
  };

  const closeRoom = (room: Room, reason: string) => {
    io.to(playersChannel(room.code)).emit('room:closed', { reason });
    io.in(playersChannel(room.code)).socketsLeave(playersChannel(room.code));
    rooms.rooms.delete(room.code);
  };

  type Ack = (res: { ok: true; [k: string]: unknown } | { ok: false; error: string }) => void;
  const safeAck = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => {});
  const fail = (ack: Ack, err: unknown) => ack({ ok: false, error: err instanceof Error ? err.message : String(err) });

  // light per-IP connection-rate limit for joins/creates
  const ipLimiters = new Map<string, RateLimiter>();
  const ipAllowed = (socket: Socket) => {
    const ip = (socket.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() || socket.handshake.address;
    let l = ipLimiters.get(ip);
    if (!l) ipLimiters.set(ip, (l = new RateLimiter(1, 20)));
    return l.take();
  };

  io.on('connection', (socket) => {
    const ctx: { role?: 'host' | 'player'; code?: string; playerId?: string } = {};
    const inputLimiter = new RateLimiter(120, 60); // controllers: up to 120 input events / sec
    const hostLimiter = new RateLimiter(60, 60);

    const hostRoom = (hostToken: unknown): Room | null => {
      if (ctx.role !== 'host' || !ctx.code) return null;
      const room = rooms.get(ctx.code);
      if (!room || !rooms.isHost(room, hostToken) || room.hostSocketId !== socket.id) return null;
      return room;
    };

    // ---------- HOST ----------
    socket.on('host:create', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      if (!ipAllowed(socket)) return fail(ack, 'Too many requests, slow down');
      try {
        const room = rooms.create({ ...(payload ?? {}), hostSocketId: socket.id });
        ctx.role = 'host';
        ctx.code = room.code;
        ack({ ok: true, code: room.code, hostToken: room.hostToken, room: rooms.snapshot(room) });
      } catch (e) {
        fail(ack, e);
      }
    });

    socket.on('host:resume', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = rooms.get(payload?.code);
      if (!room || !rooms.isHost(room, payload?.hostToken)) return fail(ack, 'Room expired');
      if (room.hostSocketId && room.hostSocketId !== socket.id) io.to(room.hostSocketId).emit('host:replaced');
      room.hostSocketId = socket.id;
      room.hostDisconnectedAt = null;
      ctx.role = 'host';
      ctx.code = room.code;
      rooms.touch(room);
      ack({ ok: true, room: rooms.snapshot(room) });
      broadcastRoom(room);
    });

    socket.on('host:kick', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      const p = typeof payload?.playerId === 'string' ? rooms.remove(room, payload.playerId) : undefined;
      if (!p) return fail(ack, 'No such player');
      if (p.socketId) {
        io.to(p.socketId).emit('kicked');
        io.sockets.sockets.get(p.socketId)?.leave(playersChannel(room.code));
      }
      ack({ ok: true });
      broadcastRoom(room);
    });

    socket.on('host:setGame', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      try {
        rooms.setGame(room, payload?.gameId);
        ack({ ok: true });
        broadcastRoom(room);
      } catch (e) {
        fail(ack, e);
      }
    });

    socket.on('host:visibility', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      room.visibility = payload?.visibility === 'public' ? 'public' : 'private';
      ack({ ok: true });
      broadcastRoom(room);
    });

    socket.on('host:start', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      const game = getGame(room.gameId)!;
      const connected = [...room.players.values()].filter((p) => p.connected).length;
      if (connected < game.minPlayers) return fail(ack, `${game.title} needs at least ${game.minPlayers} player${game.minPlayers > 1 ? 's' : ''}`);
      room.status = 'playing';
      rooms.touch(room);
      ack({ ok: true });
      broadcastRoom(room);
    });

    socket.on('host:end', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      if (room.status !== 'playing') return fail(ack, 'No game in progress');
      const rows: MatchResultRow[] = [];
      if (Array.isArray(payload?.results)) {
        for (const r of payload.results.slice(0, 4)) {
          const p = room.players.get(r?.playerId);
          if (!p) continue;
          rows.push({
            playerId: p.id,
            name: p.name,
            slot: p.slot,
            score: Math.max(0, Math.min(1_000_000, Math.round(Number(r.score) || 0))),
            place: Math.max(1, Math.min(4, Math.round(Number(r.place) || 4))),
            timeMs: Number.isFinite(r.timeMs) && r.timeMs > 0 ? Math.round(r.timeMs) : undefined,
          });
        }
      }
      if (rows.length) store.recordMatch(room.gameId, rows);
      room.status = 'results';
      rooms.touch(room);
      io.to(playersChannel(room.code)).emit('game:results', { gameId: room.gameId, results: rows });
      ack({ ok: true });
      broadcastRoom(room);
    });

    socket.on('host:toLobby', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = hostRoom(payload?.hostToken);
      if (!room) return fail(ack, 'Not authorized');
      room.status = 'lobby';
      rooms.touch(room);
      ack({ ok: true });
      broadcastRoom(room);
    });

    // Small messages from the game to one controller (e.g. vibrate, "Checkpoint!").
    socket.on('host:signal', (payload) => {
      if (!hostLimiter.take()) return;
      const room = hostRoom(payload?.hostToken);
      if (!room) return;
      const p = typeof payload?.playerId === 'string' ? room.players.get(payload.playerId) : undefined;
      const kind = payload?.kind;
      if (!p?.socketId || (kind !== 'vibrate' && kind !== 'toast' && kind !== 'phase')) return;
      const text = typeof payload?.text === 'string' ? payload.text.slice(0, 60) : undefined;
      const ms = Math.max(0, Math.min(400, Number(payload?.ms) || 0));
      io.to(p.socketId).emit('signal', { kind, text, ms });
    });

    socket.on('host:close', (payload) => {
      const room = hostRoom(payload?.hostToken);
      if (room) closeRoom(room, 'The host closed the room');
    });

    // ---------- PLAYER ----------
    const attachPlayer = (room: Room, playerId: string) => {
      ctx.role = 'player';
      ctx.code = room.code;
      ctx.playerId = playerId;
      socket.join(playersChannel(room.code));
    };

    socket.on('player:join', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      if (!ipAllowed(socket)) return fail(ack, 'Too many requests, slow down');
      const room = rooms.get(payload?.code);
      if (!room) return fail(ack, 'Room not found — check the code');
      try {
        const p = rooms.join(room, payload?.name, socket.id);
        attachPlayer(room, p.id);
        ack({ ok: true, playerId: p.id, token: p.token, slot: p.slot, name: p.name, room: rooms.snapshot(room) });
        broadcastRoom(room);
        if (room.hostSocketId) io.to(room.hostSocketId).emit('player:joined', { playerId: p.id, name: p.name, slot: p.slot });
      } catch (e) {
        fail(ack, e);
      }
    });

    socket.on('player:resume', (payload, ackRaw) => {
      const ack = safeAck(ackRaw);
      const room = rooms.get(payload?.code);
      if (!room) return fail(ack, 'Room expired');
      // kick any stale socket holding this identity
      const existing = typeof payload?.playerId === 'string' ? room.players.get(payload.playerId) : undefined;
      const oldSocket = existing?.socketId;
      const p = rooms.resumePlayer(room, payload?.playerId, payload?.token, socket.id);
      if (!p) return fail(ack, 'Session expired — please join again');
      if (oldSocket && oldSocket !== socket.id) io.sockets.sockets.get(oldSocket)?.disconnect(true);
      attachPlayer(room, p.id);
      ack({ ok: true, playerId: p.id, slot: p.slot, name: p.name, room: rooms.snapshot(room) });
      broadcastRoom(room);
      if (room.hostSocketId) io.to(room.hostSocketId).emit('player:status', { playerId: p.id, connected: true });
    });

    socket.on('player:input', (input: PlayerInput) => {
      if (ctx.role !== 'player' || !ctx.code || !ctx.playerId) return;
      if (!inputLimiter.take()) return;
      const room = rooms.rooms.get(ctx.code);
      if (!room || room.status !== 'playing' || !room.hostSocketId) return;
      const p = room.players.get(ctx.playerId);
      if (!p || p.socketId !== socket.id) return;
      const game = getGame(room.gameId)!;
      if (!input || typeof input.id !== 'string' || !allowedInputs(game).has(input.id)) return;
      let clean: PlayerInput;
      if (input.t === 'b') clean = { t: 'b', id: input.id, d: input.d === true };
      else if (input.t === 's') {
        const clamp = (v: unknown) => Math.max(-1, Math.min(1, Number(v) || 0));
        clean = { t: 's', id: input.id, x: clamp(input.x), y: clamp(input.y) };
      } else return;
      io.to(room.hostSocketId).volatile.emit('input', { p: p.id, ...clean });
    });

    socket.on('player:leave', () => {
      if (ctx.role !== 'player' || !ctx.code || !ctx.playerId) return;
      const room = rooms.rooms.get(ctx.code);
      if (room) {
        rooms.remove(room, ctx.playerId);
        if (room.hostSocketId) io.to(room.hostSocketId).emit('player:left', { playerId: ctx.playerId });
        broadcastRoom(room);
      }
      socket.leave(playersChannel(ctx.code));
      ctx.role = undefined;
    });

    // ---------- DISCONNECT ----------
    socket.on('disconnect', () => {
      if (!ctx.code) return;
      const room = rooms.rooms.get(ctx.code);
      if (!room) return;
      if (ctx.role === 'host' && room.hostSocketId === socket.id) {
        room.hostSocketId = null;
        room.hostDisconnectedAt = Date.now();
        io.to(playersChannel(room.code)).emit('host:status', { connected: false });
        broadcastRoom(room);
      } else if (ctx.role === 'player' && ctx.playerId) {
        const p = room.players.get(ctx.playerId);
        if (p && p.socketId === socket.id) {
          p.connected = false;
          p.socketId = null;
          p.disconnectedAt = Date.now();
          // host releases all held inputs for this player so nobody runs off a cliff
          if (room.hostSocketId) io.to(room.hostSocketId).emit('player:status', { playerId: p.id, connected: false });
          broadcastRoom(room);
        }
      }
    });
  });

  const sweeper = setInterval(() => {
    const { removedPlayers, closedRooms } = rooms.sweep();
    for (const room of closedRooms) {
      io.to(playersChannel(room.code)).emit('room:closed', { reason: 'The room expired' });
      if (room.hostSocketId) io.to(room.hostSocketId).emit('room:closed', { reason: 'The room expired' });
    }
    const touched = new Set<Room>();
    for (const { room, player } of removedPlayers) {
      if (room.hostSocketId) io.to(room.hostSocketId).emit('player:left', { playerId: player.id });
      touched.add(room);
    }
    touched.forEach(broadcastRoom);
    if (ipLimiters.size > 10_000) ipLimiters.clear();
  }, 5_000);
  sweeper.unref();

  return { app, http, io, rooms, store, close: () => { clearInterval(sweeper); io.close(); http.close(); } };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const { http } = createPartyServer();
  http.listen(PORT, () => {
    console.log(`[partyplay] server on http://localhost:${PORT}  (${GAMES.filter((g) => g.status === 'playable').length} playable games)`);
  });
}
