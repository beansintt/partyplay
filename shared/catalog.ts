// Shared game catalog — imported by BOTH the server (validation) and the client (UI).
// Adding a new game: add an entry here, then register its implementation in
// client/src/games/registry.ts. The room/multiplayer system never needs to change.

export const BRAND = {
  name: 'PartyPlay',
  codePrefix: 'PP',
  tagline: 'Isang screen. Lahat ng cellphone. Laro na, tropa!',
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
      'Top-down racing where every player gets their own split-screen camera. Drift through corners to charge a boost, three laps on one of two original tracks.',
    howToPlay: ['Hold Gas to accelerate, Brake to slow down or reverse.', 'Steer with Left / Right.', 'Hold Drift while turning at speed to slide. Drift for a while then let go for a speed boost — blue is good, gold is better!', 'Grass slows you down. Three laps — first across the line wins.'],
    categories: ['Racing', 'Sports'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'split',
    difficulty: 'Medium',
    accent: '#F3C96B',
    status: 'playable',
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
    description: 'A co-op twin-stick shooter in deep space. Four enemy types, power-ups, shockwave specials and teammate revives — survive 12 escalating waves together.',
    howToPlay: ['Move with the left stick.', 'Aim with the right stick — you fire automatically while aiming.', 'Reload anytime; you auto-reload when empty.', 'Special fires a shockwave that clears bullets and blasts enemies away (12s cooldown).', 'Grab power-ups: rapid fire, spread shot, shield and repairs.', 'If a teammate goes down, fly close to them to revive. Survive 12 waves!'],
    categories: ['Survival', 'Shooter'],
    minPlayers: 1,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Hard',
    accent: '#8B7BF3',
    status: 'playable',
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
    description: 'A two-player head-to-head fighter starring Volt (fast) and Brick (heavy). Combo strings, blocking, specials, hit-stop impacts and a slow-motion K.O. finish. Best of three.',
    howToPlay: ['Move with the stick. Push up to jump, down to crouch.', 'Tap Attack up to three times for a jab-jab-kick combo.', 'Attack while crouching for a sweep, or in the air for a flying kick.', 'Hold Block while facing your opponent to take only chip damage.', 'Special costs half your meter: Volt fires a bolt, Brick sends a ground quake.', 'Best of three rounds, 60 seconds each.'],
    categories: ['Fighting'],
    minPlayers: 2,
    maxPlayers: 2,
    screenMode: 'shared',
    difficulty: 'Medium',
    accent: '#6BC9F3',
    status: 'playable',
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
    howToPlay: ['Read the challenge on the big screen — it changes every round.', 'Move your cursor with the D-pad and press Select to lock in. Cancel unlocks.', 'Faster correct answers score more; first correct gets a bonus.', 'Watch out for tricks: ink color vs. word, color mixing, odd one out.', 'Wrong answers cost 50 points. Ten rounds, getting faster.'],
    categories: ['Puzzle', 'Party Games'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Easy',
    accent: '#F36BC9',
    status: 'playable',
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
  {
    id: 'head-ball',
    title: 'Head Ball',
    tagline: 'Big heads, bigger kicks. 1v1 or 2v2 soccer.',
    description: 'Fast arcade soccer with oversized heads in a floodlit stadium. Head it, volley it, slam it into the net. Blue vs Red — first to five goals or the most after two minutes.',
    howToPlay: ['Run with Left / Right and Jump for headers.', 'Kick when the ball is at your feet — kicks on the ground lift the ball, kicks in the air drive it low.', 'Players 1 & 3 are Blue (left goal), 2 & 4 are Red.', 'First to 5 goals wins, otherwise the leader after 2:00.'],
    categories: ['Sports', 'Party Games'],
    minPlayers: 2,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Easy',
    accent: '#6BC9F3',
    status: 'playable',
    lateJoin: false,
    addedAt: '2026-12-10',
    popularity: 95,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'lg' },
        { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'lg' },
        { kind: 'button', id: 'jump', label: 'Jump', icon: 'up', area: 'right', size: 'md', color: '#6BC9F3' },
        { kind: 'button', id: 'kick', label: 'Kick', area: 'right', size: 'lg', color: '#B8F36B' },
      ],
    },
  },
  {
    id: 'frost-feast',
    title: 'Frost Feast',
    tagline: 'Build ice walls, grab the fruit, dodge the monsters.',
    description: 'A co-op ice maze for up to four ice-cream heroes. Freeze lines of ice to wall off monsters, smash them to open paths, and clear every wave of fruit across three frozen levels.',
    howToPlay: ['Move around the maze with the D-pad.', 'Press Ice to build a line of ice in front of you — or smash the line if there is already ice there.', 'Collect every fruit to bring the next wave.', 'Monsters melt you on touch; you are back when your team clears the wave.', 'Orange monsters hunt you, purple ones smash through ice!'],
    categories: ['Adventure', 'Puzzle'],
    minPlayers: 1,
    maxPlayers: 4,
    screenMode: 'shared',
    difficulty: 'Medium',
    accent: '#BFEAFF',
    status: 'playable',
    lateJoin: false,
    addedAt: '2026-12-10',
    popularity: 88,
    controller: {
      orientation: 'any',
      controls: [
        { kind: 'button', id: 'up', label: 'Up', icon: 'up', area: 'left', size: 'md' },
        { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'md' },
        { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'md' },
        { kind: 'button', id: 'down', label: 'Down', icon: 'down', area: 'left', size: 'md' },
        { kind: 'button', id: 'action', label: 'Ice', area: 'right', size: 'lg', color: '#6BC9F3' },
      ],
    },
  },
  {
    id: 'ember-tide',
    title: 'Ember & Tide',
    tagline: 'Two elements, one temple. Only teamwork gets you out.',
    description: 'A two-player co-op puzzle platformer. Ember walks through lava, Tide walks through water — and green goo stops you both. Hold gates open for each other, raise bridges, collect your colored gems and reach your exits together.',
    howToPlay: ['Player 1 is Ember (orange), player 2 is Tide (blue).', 'Ember is safe in lava but dies in water. Tide is the opposite. Goo kills both.', 'Collect gems of your own color.', 'Stand on plates to open gates for your partner; touch levers to raise bridges.', 'Both players must stand at their own door to finish a level. Three levels.'],
    categories: ['Adventure', 'Platformer', 'Puzzle'],
    minPlayers: 2,
    maxPlayers: 2,
    screenMode: 'shared',
    difficulty: 'Medium',
    accent: '#F28C28',
    status: 'playable',
    lateJoin: false,
    addedAt: '2026-12-10',
    popularity: 92,
    controller: {
      orientation: 'landscape',
      controls: [
        { kind: 'button', id: 'left', label: 'Left', icon: 'left', area: 'left', size: 'lg' },
        { kind: 'button', id: 'right', label: 'Right', icon: 'right', area: 'left', size: 'lg' },
        { kind: 'button', id: 'jump', label: 'Jump', icon: 'up', area: 'right', size: 'lg', color: '#F28C28' },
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
