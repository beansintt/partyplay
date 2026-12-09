// Shared game catalog — imported by BOTH the server (validation) and the client (UI).
// Adding a new game: add an entry here, then register its implementation in
// client/src/games/registry.ts. The room/multiplayer system never needs to change.

export const BRAND = {
  name: 'PartyPlay',
  codePrefix: 'PP',
  tagline: 'One screen. Every phone. Everyone plays.',
} as const;

export type ScreenMode = 'shared' | 'split';
export type Category =
  | 'Platformer' | 'Racing' | 'Fighting' | 'Shooter' | 'Puzzle'
  | 'Party Games' | 'Survival' | 'Adventure' | 'Sports' | 'Strategy';

export const CATEGORIES: Category[] = [
  'Platformer', 'Racing', 'Fighting', 'Shooter', 'Puzzle',
  'Party Games', 'Survival', 'Adventure', 'Sports', 'Strategy',
];

/** A single on-phone control. `id` is what gets sent over the wire. */
export type ControlDef =
  | { kind: 'button'; id: string; label: string; icon?: string; area: 'left' | 'right' | 'center'; size?: 'lg' | 'md' | 'sm'; color?: string }
  | { kind: 'stick'; id: string; area: 'left' | 'right' };

export interface ControllerLayout {
  orientation: 'landscape' | 'any';
  controls: ControlDef[];
}

export interface GameMeta {
  id: string;
  title: string;
  tagline: string;
  description: string;
  howToPlay: string[];
  categories: Category[];
  minPlayers: number;
  maxPlayers: number;
  screenMode: ScreenMode;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  accent: string;
  status: 'playable' | 'in-development';
  lateJoin: boolean;
  addedAt: string; // ISO date
  popularity: number; // seeded ordering until real play counts accumulate
  controller: ControllerLayout;
}

const PLATFORMER_PAD: ControllerLayout = {
  orientation: 'landscape',
  controls: [
    { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'lg' },
    { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'lg' },
    { kind: 'button', id: 'action', label: 'Dash', area: 'right', size: 'md', color: '#6384A5' },
    { kind: 'button', id: 'jump', label: 'Jump', icon: 'up', area: 'right', size: 'lg', color: '#B8F36B' },
  ],
};

export const GAMES: GameMeta[] = [
  {
    id: 'pixel-run',
    title: 'Pixel Run',
    tagline: 'Race your friends across a pixel world.',
    description:
      'A side-scrolling platform race for up to four players on one shared screen. Jump gaps, dodge saw blades, ride moving platforms, grab coins and be the first across the finish flag.',
    howToPlay: [
      'Hold Left / Right to run.',
      'Tap Jump to jump — hold it for a higher jump.',
      'Dash gives a short burst of speed (cooldown 1.5s).',
      'Touch a flag to save a checkpoint. Fall or fall behind and you respawn there.',
      'Coins are +10 points. Finishing 1st/2nd/3rd/4th gives +100/+60/+30/+10.',
    ],
    categories: ['Platformer', 'Party Games'],
    minPlayers: 1,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Easy',
    accent: '#B8F36B',
    status: 'playable',
    lateJoin: true,
    addedAt: '2026-12-09',
    popularity: 100,
    controller: PLATFORMER_PAD,
  },
  {
    id: 'battle-blocks',
    title: 'Battle Blocks',
    tagline: 'Push, punch and survive the shrinking arena.',
    description:
      'A chaotic top-down arena brawler. Shove your friends off the edge, block their hits and be the last block standing. Best of three rounds.',
    howToPlay: [
      'Use the joystick to move around the arena.',
      'Punch knocks nearby players back. Block halves knockback.',
      'Fall off the edge and you are out for the round.',
      'Last block standing wins the round. First to 2 round wins takes the match.',
    ],
    categories: ['Party Games', 'Fighting'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Easy',
    accent: '#F37B6B',
    status: 'playable',
    lateJoin: false,
    addedAt: '2026-12-09',
    popularity: 90,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'stick', id: 'move', area: 'left' },
        { kind: 'button', id: 'block', label: 'Block', area: 'right', size: 'md', color: '#6384A5' },
        { kind: 'button', id: 'attack', label: 'Punch', area: 'right', size: 'lg', color: '#F37B6B' },
      ],
    },
  },
  {
    id: 'mini-racers',
    title: 'Mini Racers',
    tagline: 'Top-down kart racing with split-screen views.',
    description:
      'Tiny cars, tight corners and drifting. Each player gets their own camera on a split screen. Three laps, original tracks.',
    howToPlay: ['Steer left and right.', 'Hold Gas to accelerate, Brake to slow down.', 'Hold Drift while turning to slide through corners.'],
    categories: ['Racing', 'Sports'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'split',
    difficulty: 'Medium',
    accent: '#F3C96B',
    status: 'in-development',
    lateJoin: false,
    addedAt: '2026-12-09',
    popularity: 80,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'lg' },
        { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'lg' },
        { kind: 'button', id: 'drift', label: 'Drift', area: 'center', size: 'sm' },
        { kind: 'button', id: 'brake', label: 'Brake', area: 'right', size: 'md', color: '#6384A5' },
        { kind: 'button', id: 'gas', label: 'Gas', area: 'right', size: 'lg', color: '#B8F36B' },
      ],
    },
  },
  {
    id: 'space-survival',
    title: 'Space Survival',
    tagline: 'Hold the line against endless waves together.',
    description: 'A co-op twin-stick shooter in deep space. Share power-ups, revive teammates and survive escalating enemy waves.',
    howToPlay: ['Move with the left stick.', 'Aim with the right stick — you fire automatically while aiming.', 'Special triggers a shield burst.'],
    categories: ['Survival', 'Shooter'],
    minPlayers: 1,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Hard',
    accent: '#8B7BF3',
    status: 'in-development',
    lateJoin: true,
    addedAt: '2026-12-09',
    popularity: 75,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'stick', id: 'move', area: 'left' },
        { kind: 'stick', id: 'aim', area: 'right' },
        { kind: 'button', id: 'special', label: 'Special', area: 'center', size: 'sm' },
        { kind: 'button', id: 'reload', label: 'Reload', area: 'center', size: 'sm' },
      ],
    },
  },
  {
    id: 'arena-fighters',
    title: 'Arena Fighters',
    tagline: 'One-on-one combos, blocks and specials.',
    description: 'A two-player head-to-head fighter with two original characters, combo strings, blocking and a best-of-three round system.',
    howToPlay: ['Move with the D-pad.', 'Chain Attack presses for combos.', 'Hold Block to guard.', 'Special uses your charged meter.'],
    categories: ['Fighting'],
    minPlayers: 2,
    maxPlayers: 2,
    screenMode: 'shared',
    difficulty: 'Medium',
    accent: '#6BC9F3',
    status: 'in-development',
    lateJoin: false,
    addedAt: '2026-12-09',
    popularity: 70,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'stick', id: 'move', area: 'left' },
        { kind: 'button', id: 'block', label: 'Block', area: 'right', size: 'md', color: '#6384A5' },
        { kind: 'button', id: 'special', label: 'Special', area: 'right', size: 'md', color: '#8B7BF3' },
        { kind: 'button', id: 'attack', label: 'Attack', area: 'right', size: 'lg', color: '#F37B6B' },
      ],
    },
  },
  {
    id: 'color-clash',
    title: 'Color Clash',
    tagline: 'Match the color faster than your friends.',
    description: 'A rapid-fire reaction party game. Randomized color challenges get faster every round. Fastest correct answer scores the most.',
    howToPlay: ['Watch the main screen for the challenge.', 'Move the cursor with the D-pad and press Select.', 'Wrong answers cost points!'],
    categories: ['Puzzle', 'Party Games'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Easy',
    accent: '#F36BC9',
    status: 'in-development',
    lateJoin: false,
    addedAt: '2026-12-09',
    popularity: 65,
    controller: {
      orientation: 'any',
      controls: [
        { kind: 'button', id: 'up', label: 'Up', icon: 'up', area: 'left', size: 'md' },
        { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'md' },
        { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'md' },
        { kind: 'button', id: 'down', label: 'Down', icon: 'down', area: 'left', size: 'md' },
        { kind: 'button', id: 'cancel', label: 'Cancel', area: 'right', size: 'md', color: '#6384A5' },
        { kind: 'button', id: 'select', label: 'Select', area: 'right', size: 'lg', color: '#B8F36B' },
      ],
    },
  },
];

export const getGame = (id: string): GameMeta | undefined => GAMES.find((g) => g.id === id);

/** All input ids a game's controller may legally send. Used for server-side validation. */
export const allowedInputs = (game: GameMeta): Set<string> => new Set(game.controller.controls.map((c) => c.id));

// ---- Wire protocol types (shared) ----
export type PlayerInput =
  | { t: 'b'; id: string; d: boolean } // button down/up
  | { t: 's'; id: string; x: number; y: number }; // stick, -1..1

export interface PublicPlayer {
  id: string;
  name: string;
  slot: number; // 0-3
  connected: boolean;
}

export type RoomStatus = 'lobby' | 'playing' | 'results';

export interface RoomSnapshot {
  code: string;
  gameId: string;
  visibility: 'public' | 'private';
  maxPlayers: number;
  status: RoomStatus;
  hostConnected: boolean;
  players: PublicPlayer[];
}

export interface MatchResultRow {
  playerId: string;
  name: string;
  slot: number;
  score: number;
  place: number;
  timeMs?: number;
  stats?: Record<string, number>;
}

export const PLAYER_COLORS = ['#B8F36B', '#6BC9F3', '#F3C96B', '#F36BC9'];
