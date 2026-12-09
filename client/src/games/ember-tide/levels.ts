// Ember & Tide levels, built with a tiny drawing API so every row stays aligned.
// Grid: 32 x 18 tiles of 40px (fits a 1280x720 screen exactly).
export const COLS = 32, ROWS = 18, TS = 40;

// '#' stone  'r' lava (hurts Tide)  'b' water (hurts Ember)  'g' goo (hurts both)
// 'R' ember gem  'B' tide gem  'D' ember door  'E' tide door  '1' pressure plate
// 'a' gate (open while any plate is pressed)  'L' lever  'l' bridge (solid while lever is on)
// 'F' ember spawn  'W' tide spawn
export interface LevelDef { name: string; hint: string; grid: string[] }

function blank(): string[][] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'));
  for (let x = 0; x < COLS; x++) { g[0][x] = '#'; g[ROWS - 1][x] = '#'; }
  for (let y = 0; y < ROWS; y++) { g[y][0] = '#'; g[y][COLS - 1] = '#'; }
  return g;
}
const fill = (g: string[][], x0: number, x1: number, y0: number, y1: number, ch: string) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch; };
const put = (g: string[][], x: number, y: number, ch: string) => { g[y][x] = ch; };

/** Shared skeleton: four tiers (surfaces on rows 17, 13, 9, 5) joined by 2-tile steps. */
function skeleton() {
  const g = blank();
  fill(g, 1, 25, 13, 13, '#'); // tier 2
  fill(g, 27, 28, 15, 16, '#'); // step up from the ground floor
  fill(g, 6, 30, 9, 9, '#'); // tier 3
  fill(g, 2, 3, 11, 12, '#'); // step up from tier 2
  fill(g, 1, 25, 5, 5, '#'); // tier 4 (exits)
  fill(g, 28, 29, 7, 8, '#'); // step up from tier 3
  put(g, 3, 4, 'D'); put(g, 6, 4, 'E'); // doors on the top tier
  put(g, 3, 16, 'F'); put(g, 6, 16, 'W');
  return g;
}

function level1(): string[] {
  const g = skeleton();
  fill(g, 10, 11, 13, 13, 'r'); // lava: only Ember walks through
  fill(g, 17, 18, 13, 13, 'b'); // water: only Tide walks through
  fill(g, 15, 16, 9, 9, 'g'); // goo: jump it together
  put(g, 10, 11, 'R'); put(g, 17, 11, 'B'); put(g, 15, 7, 'R'); put(g, 16, 7, 'B');
  put(g, 12, 16, 'R'); put(g, 20, 16, 'B'); put(g, 12, 3, 'R'); put(g, 14, 3, 'B');
  return g.map((r) => r.join(''));
}

function level2(): string[] {
  const g = skeleton();
  fill(g, 8, 9, 13, 13, 'b'); fill(g, 14, 15, 13, 13, 'r');
  fill(g, 10, 12, 17, 17, 'r'); fill(g, 18, 20, 17, 17, 'b'); // ground-floor pools
  // gate on tier 3 with a plate on each side: hold it open for each other
  fill(g, 24, 24, 6, 8, 'a');
  put(g, 19, 8, '1'); put(g, 27, 8, '1');
  put(g, 11, 15, 'R'); put(g, 19, 15, 'B'); put(g, 8, 11, 'B'); put(g, 14, 11, 'R');
  put(g, 22, 7, 'R'); put(g, 26, 7, 'B'); put(g, 10, 3, 'R'); put(g, 16, 3, 'B');
  return g.map((r) => r.join(''));
}

function level3(): string[] {
  const g = skeleton();
  // a wide goo pit on tier 2 with a lever-controlled bridge over it
  fill(g, 8, 15, 13, 13, 'g');
  fill(g, 8, 15, 12, 12, 'l');
  put(g, 20, 12, 'L');
  fill(g, 10, 11, 17, 17, 'b'); fill(g, 17, 18, 17, 17, 'r');
  fill(g, 24, 24, 6, 8, 'a'); put(g, 19, 8, '1'); put(g, 27, 8, '1');
  fill(g, 12, 13, 5, 5, 'r'); fill(g, 18, 19, 5, 5, 'b'); // final stretch: swap sides
  put(g, 10, 15, 'B'); put(g, 17, 15, 'R'); put(g, 9, 10, 'R'); put(g, 14, 10, 'B');
  put(g, 12, 3, 'R'); put(g, 18, 3, 'B'); put(g, 22, 7, 'B'); put(g, 26, 7, 'R');
  return g.map((r) => r.join(''));
}

export const LEVELS: LevelDef[] = [
  { name: 'The Crossing', hint: 'Ember walks on lava, Tide walks on water. Nobody touches green goo!', grid: level1() },
  { name: 'Hold the Door', hint: 'Stand on a plate to open the gate for your partner.', grid: level2() },
  { name: 'The Bridge', hint: 'Touch the lever to raise the bridge over the goo.', grid: level3() },
];
