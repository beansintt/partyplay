import { randomBytes, randomInt } from 'node:crypto';
import { BRAND, getGame, type PublicPlayer, type RoomSnapshot, type RoomStatus } from '../../shared/catalog.ts';

export interface Player {
  id: string;
  token: string;
  name: string;
  slot: number;
  socketId: string | null;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface Room {
  code: string;
  hostToken: string;
  hostSocketId: string | null;
  hostDisconnectedAt: number | null;
  gameId: string;
  visibility: 'public' | 'private';
  maxPlayers: number;
  status: RoomStatus;
  players: Map<string, Player>;
  createdAt: number;
  lastActivity: number;
}

export const LIMITS = {
  playerGraceMs: 90_000, // a disconnected player keeps their slot this long
  hostGraceMs: 180_000, // a disconnected host keeps the room this long
  roomIdleMs: 2 * 60 * 60_000, // rooms expire after 2h of inactivity
  maxRooms: 5_000,
};

const token = () => randomBytes(18).toString('base64url');

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // strip control chars & angle brackets, collapse whitespace
  const name = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return name.length >= 1 ? name : null;
}

export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.toUpperCase().replace(/[^0-9]/g, '');
  if (digits.length !== 4) return null;
  return `${BRAND.codePrefix}-${digits}`;
}

export class RoomManager {
  rooms = new Map<string, Room>();

  private newCode(): string {
    for (let i = 0; i < 200; i++) {
      const code = `${BRAND.codePrefix}-${randomInt(1000, 10000)}`;
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('No free room codes');
  }

  create(opts: { gameId: unknown; maxPlayers: unknown; visibility: unknown; hostSocketId: string }): Room {
    if (this.rooms.size >= LIMITS.maxRooms) throw new Error('Server is full, try again later');
    const game = typeof opts.gameId === 'string' ? getGame(opts.gameId) : undefined;
    if (!game) throw new Error('Unknown game');
    if (game.status !== 'playable') throw new Error('That game is still in development');
    const requested = Number(opts.maxPlayers);
    const maxPlayers = Number.isInteger(requested) ? Math.min(Math.max(requested, game.minPlayers), game.maxPlayers) : game.maxPlayers;
    const room: Room = {
      code: this.newCode(),
      hostToken: token(),
      hostSocketId: opts.hostSocketId,
      hostDisconnectedAt: null,
      gameId: game.id,
      visibility: opts.visibility === 'public' ? 'public' : 'private',
      maxPlayers,
      status: 'lobby',
      players: new Map(),
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    this.rooms.set(room.code, room);
    return room;
  }

  get(code: unknown): Room | undefined {
    const c = normalizeCode(code);
    return c ? this.rooms.get(c) : undefined;
  }

  touch(room: Room) {
    room.lastActivity = Date.now();
  }

  isHost(room: Room, hostToken: unknown) {
    return typeof hostToken === 'string' && hostToken === room.hostToken;
  }

  freeSlot(room: Room): number {
    const used = new Set([...room.players.values()].map((p) => p.slot));
    for (let s = 0; s < room.maxPlayers; s++) if (!used.has(s)) return s;
    return -1;
  }

  join(room: Room, rawName: unknown, socketId: string): Player {
    const name = sanitizeName(rawName);
    if (!name) throw new Error('Please enter a name (1–16 characters)');
    const game = getGame(room.gameId)!;
    if (room.status !== 'lobby' && !game.lateJoin) throw new Error('This game has already started');
    const slot = this.freeSlot(room);
    if (slot < 0) throw new Error('Room is full');
    // de-duplicate names inside the room
    let finalName = name;
    const taken = new Set([...room.players.values()].map((p) => p.name.toLowerCase()));
    for (let n = 2; taken.has(finalName.toLowerCase()); n++) finalName = `${name.slice(0, 13)} ${n}`;
    const player: Player = {
      id: token().slice(0, 10),
      token: token(),
      name: finalName,
      slot,
      socketId,
      connected: true,
      disconnectedAt: null,
    };
    room.players.set(player.id, player);
    this.touch(room);
    return player;
  }

  resumePlayer(room: Room, playerId: unknown, playerToken: unknown, socketId: string): Player | null {
    if (typeof playerId !== 'string') return null;
    const p = room.players.get(playerId);
    if (!p || p.token !== playerToken) return null;
    p.socketId = socketId;
    p.connected = true;
    p.disconnectedAt = null;
    this.touch(room);
    return p;
  }

  remove(room: Room, playerId: string): Player | undefined {
    const p = room.players.get(playerId);
    room.players.delete(playerId);
    this.touch(room);
    return p;
  }

  setGame(room: Room, gameId: unknown) {
    const game = typeof gameId === 'string' ? getGame(gameId) : undefined;
    if (!game || game.status !== 'playable') throw new Error('Unknown or unavailable game');
    if (room.status === 'playing') throw new Error('Finish the current game first');
    if (room.players.size > game.maxPlayers) throw new Error(`${game.title} supports at most ${game.maxPlayers} players`);
    room.gameId = game.id;
    room.maxPlayers = game.maxPlayers;
    room.status = 'lobby';
    this.touch(room);
  }

  snapshot(room: Room): RoomSnapshot {
    const players: PublicPlayer[] = [...room.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({ id: p.id, name: p.name, slot: p.slot, connected: p.connected }));
    return {
      code: room.code,
      gameId: room.gameId,
      visibility: room.visibility,
      maxPlayers: room.maxPlayers,
      status: room.status,
      hostConnected: room.hostSocketId !== null,
      players,
    };
  }

  publicRooms() {
    return [...this.rooms.values()]
      .filter((r) => r.visibility === 'public' && r.status === 'lobby' && r.hostSocketId && r.players.size < r.maxPlayers)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map((r) => ({ code: r.code, gameId: r.gameId, players: r.players.size, maxPlayers: r.maxPlayers }));
  }

  /** Remove expired players and rooms. Returns what changed so the socket layer can notify. */
  sweep(now = Date.now()) {
    const removedPlayers: { room: Room; player: Player }[] = [];
    const closedRooms: Room[] = [];
    for (const room of this.rooms.values()) {
      const hostGone = room.hostSocketId === null && room.hostDisconnectedAt !== null && now - room.hostDisconnectedAt > LIMITS.hostGraceMs;
      if (hostGone || now - room.lastActivity > LIMITS.roomIdleMs) {
        closedRooms.push(room);
        this.rooms.delete(room.code);
        continue;
      }
      for (const p of room.players.values()) {
        if (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt > LIMITS.playerGraceMs) {
          room.players.delete(p.id);
          removedPlayers.push({ room, player: p });
        }
      }
    }
    return { removedPlayers, closedRooms };
  }
}

/** Simple token bucket for per-socket rate limiting. */
export class RateLimiter {
  private tokens: number;
  private last = Date.now();
  constructor(private ratePerSec: number, private burst: number) {
    this.tokens = burst;
  }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.ratePerSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
