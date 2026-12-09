import type { MatchResultRow, PlayerInput, PublicPlayer } from '@shared/catalog';

export interface GameContext {
  parent: HTMLElement;
  players: PublicPlayer[];
  /** Send a small message to a single phone (vibrate, toast). */
  signal: (playerId: string, kind: 'vibrate' | 'toast', opts?: { text?: string; ms?: number }) => void;
  /** Call exactly once when the match is over. */
  finish: (results: Omit<MatchResultRow, 'name' | 'slot'>[]) => void;
  showFps: boolean;
}

/** Every game implements this. The platform never reaches into game internals. */
export interface GameInstance {
  /** Called after the platform countdown completes. */
  start(): void;
  input(playerId: string, input: PlayerInput): void;
  playerJoined(player: PublicPlayer): void;
  playerLeft(playerId: string): void;
  /** Disconnected players must have all held inputs released. */
  playerConnection(playerId: string, connected: boolean): void;
  pause(): void;
  resume(): void;
  destroy(): void;
}

export interface GameModule {
  create(ctx: GameContext): Promise<GameInstance> | GameInstance;
}

/** Utility: tracks pressed buttons/stick values per player and clears them on disconnect. */
export class InputState {
  buttons = new Map<string, Set<string>>();
  sticks = new Map<string, Record<string, { x: number; y: number }>>();
  pressed = new Map<string, Set<string>>(); // edge-triggered presses since last consume
  apply(pid: string, i: PlayerInput) {
    if (i.t === 'b') {
      const set = this.buttons.get(pid) ?? new Set();
      if (i.d) {
        if (!set.has(i.id)) (this.pressed.get(pid) ?? this.pressed.set(pid, new Set()).get(pid)!).add(i.id);
        set.add(i.id);
      } else set.delete(i.id);
      this.buttons.set(pid, set);
    } else {
      const s = this.sticks.get(pid) ?? {};
      s[i.id] = { x: i.x, y: i.y };
      this.sticks.set(pid, s);
    }
  }
  down(pid: string, id: string) { return this.buttons.get(pid)?.has(id) ?? false; }
  stick(pid: string, id: string) { return this.sticks.get(pid)?.[id] ?? { x: 0, y: 0 }; }
  consume(pid: string, id: string) { return this.pressed.get(pid)?.delete(id) ?? false; }
  clear(pid: string) { this.buttons.delete(pid); this.sticks.delete(pid); this.pressed.delete(pid); }
}
