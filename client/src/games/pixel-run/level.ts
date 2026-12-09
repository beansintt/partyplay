// Pixel Run course, authored in tile units. Original level design.
export const TILE = 32;
export const ROWS = 18;
export const WORLD_H = ROWS * TILE; // 576

export interface Block { x: number; y: number; w: number; h: number }
export interface Mover { x: number; y: number; axis: 'x' | 'y'; min: number; max: number; speed: number }
export interface Saw { x: number; y: number; to?: { x: number; y: number }; speed?: number }
export interface Checkpoint { x: number; y: number; sprite?: Phaser.GameObjects.Image }
export interface LevelData {
  width: number;
  blocks: Block[];
  movers: Mover[];
  saws: Saw[];
  coins: { x: number; y: number }[];
  checkpoints: Checkpoint[];
  finishX: number;
  finishY: number;
}

const T = TILE;
/** top y (px) for a column of `h` tiles standing on the floor */
const top = (h: number) => WORLD_H - h * T;

export function buildLevel(): LevelData {
  const blocks: Block[] = [];
  const movers: Mover[] = [];
  const saws: Saw[] = [];
  const coins: { x: number; y: number }[] = [];
  const checkpoints: Checkpoint[] = [];

  const ground = (x0: number, x1: number, h: number) => blocks.push({ x: x0 * T, y: top(h), w: (x1 - x0) * T, h: h * T });
  const ledge = (x0: number, x1: number, h: number) => blocks.push({ x: x0 * T, y: top(h), w: (x1 - x0) * T, h: T });
  const coinRow = (x0: number, x1: number, h: number, step = 1) => { for (let x = x0; x <= x1; x += step) coins.push({ x: x * T + T / 2, y: top(h) - T / 2 }); };
  const coinArc = (x0: number, x1: number, h: number, peak: number) => {
    const n = x1 - x0;
    for (let i = 0; i <= n; i++) { const k = i / n; coins.push({ x: (x0 + i) * T + T / 2, y: top(h) - T / 2 - Math.sin(k * Math.PI) * peak * T }); }
  };
  const cp = (x: number, h: number) => checkpoints.push({ x: x * T, y: top(h) });

  // 1. Warm-up meadow
  cp(2, 4);
  ground(0, 30, 4);
  coinRow(10, 16, 4);
  ledge(18, 22, 7);
  coinRow(18, 21, 7);
  // 2. First gaps + rising saw
  coinArc(29, 35, 4, 2.5);
  ground(34, 52, 4);
  saws.push({ x: 44 * T, y: top(4) - 20, to: { x: 44 * T, y: top(4) - 150 }, speed: 1.6 });
  ledge(40, 43, 8);
  coinRow(40, 42, 8);
  // 3. Sky steps
  ledge(55, 58, 7);
  ledge(61, 64, 9);
  coinRow(61, 63, 9);
  ground(66, 82, 4);
  cp(68, 4);
  coinRow(72, 78, 4, 2);
  // 4. Ferry across the pit
  movers.push({ x: 86 * T, y: top(4) + 8, axis: 'x', min: 84 * T, max: 92 * T, speed: 110 });
  coinRow(86, 91, 6);
  ground(95, 110, 5);
  saws.push({ x: 100 * T, y: top(5) - 6 });
  saws.push({ x: 105 * T, y: top(5) - 6 });
  coinArc(99, 101, 5, 3);
  coinArc(104, 106, 5, 3);
  // 5. Fortress wall
  ground(113, 132, 4);
  ground(119, 122, 7);
  ledge(116, 118, 6);
  coinRow(119, 121, 7);
  cp(124, 4);
  // 6. Elevator shaft
  movers.push({ x: 136 * T, y: top(5), axis: 'y', min: top(9), max: top(3), speed: 90 });
  movers.push({ x: 141 * T, y: top(8), axis: 'y', min: top(10), max: top(4), speed: 110 });
  coinRow(136, 137, 10);
  coinRow(141, 142, 11);
  ground(145, 168, 4);
  saws.push({ x: 150 * T, y: top(4) - 22, to: { x: 163 * T, y: top(4) - 22 }, speed: 0.9 });
  ledge(153, 158, 8);
  coinRow(153, 157, 8);
  // 7. The staircase
  ground(171, 174, 5);
  ground(176, 179, 6);
  ground(181, 184, 7);
  cp(182, 7);
  coinArc(174, 176, 5, 2);
  coinArc(179, 181, 6, 2);
  // 8. Final ferry and sprint
  movers.push({ x: 188 * T, y: top(7) + 8, axis: 'x', min: 186 * T, max: 193 * T, speed: 140 });
  ground(197, 225, 4);
  coinRow(199, 210, 4, 2);
  saws.push({ x: 206 * T, y: top(4) - 6 });

  const finishX = 214 * T;
  return { width: 225 * T, blocks, movers, saws, coins, checkpoints, finishX, finishY: top(4) };
}
