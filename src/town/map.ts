// The town: a small plaza below the station with the shops round it, your apartment in
// the middle, a lane and the park below, and the railway along the top where trains go
// by. The world is a grid of 16 px tiles; you walk from tile to tile. Pure data and
// logic, no DOM, so it can be tested.

export const TILE = 16;

/**
 * The town, a row of characters per tile row. The station stands at the top of a
 * curved plaza with the shops round it, your apartment in the middle with the
 * restaurant and the cafe either side, a lane below them and the park below that.
 * Every door faces down, onto the tile below the building's front.
 *
 * '#' the railway, '.' grass, '=' paving (the plaza and the lane), ',' a park path,
 * 'f' flowers, 'T' a tree, 'L' a street lamp, 'B' the notice board, 'n' a bench,
 * 's' a signpost, '~' the pond, 'w' the stream, 'b' the footbridge over it, and a
 * capital letter for a building (see BUILDINGS).
 */
export const TOWN: readonly string[] = [
  '################################',
  'T.TT.T...T.T.SSSSSS.T..T...T..T.',
  '.f..f.fNNNNNfSSSSSSfOOOOOf..ff..',
  'TKKKKK.NNNNN.SSSSSS.OOOOO.PPPPPT',
  '.KKKKKTNNNNNTSSSSSSTOOOOOTPPPPP.',
  '.KKKKKfNNNNN.SSSSSS.OOOOOfPPPPP.',
  'TKKKKK.NNNNN========OOOOO.PPPPPT',
  '.KKKKK======L======L======PPPPP.',
  '.==============================.',
  '.=L============T=============L=.',
  '.==========B===================.',
  'T...RRRRR====HHHHH====CCCCC..T..',
  '..T.RRRRR====HHHHH====CCCCC...fT',
  '.f..RRRRR====HHHHH====CCCCC..f..',
  'T.f.RRRRR====HHHHH====CCCCC...T.',
  '...fRRRRR====HHHHH====CCCCC.f...',
  '================================',
  '================================',
  'Tf.f....f,,.~~~~~~..f,,...s.fT..',
  '.......n.,,T~~~~~~T..,,..n....f.',
  '..T......,,.~~~~~~...,,........T',
  '.f.......,,.ffwwff...,,.T..T....',
  'T........,,,,,bb,,,,,,,.........',
  '.....T..T.....ww...T......f...T.',
  'TTTTTTTTTTTTTTwwTTTTTTTTTTTTTTTT',
];

export const COLS = TOWN[0]!.length;
export const ROWS = TOWN.length;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;
/** The camera's view, in world pixels. It scrolls to follow you. */
export const VIEW_W = 320;
export const VIEW_H = 208;

/** A shop front is drawn in its own frame, GROUND pixels tall: roofs end at ROOF_BOTTOM, and the front's foot is at GROUND. */
export const ROOF_BOTTOM = 21;
export const GROUND = 80;

/** The lane below the apartment: two rows right across town, which passers-by walk along. */
export const LANE_ROW = 16;
/** The railway runs along the top row, behind the station. */
export const RAIL_ROW = 0;
/** The park's rows, where the sparrows peck about. */
export const PARK_ROWS = { from: 18, to: 23 };

export type DoorPlace = 'home' | 'cafe' | 'konbini' | 'pharmacy' | 'restaurant' | 'post' | 'station' | 'diner';
export type RoofRole = 'roofA' | 'roofB' | 'roofC' | 'roofD' | 'roofE' | 'roofF' | 'roofG';

export interface Building {
  id: 'home' | 'cafe' | 'konbini' | 'pharmacy' | 'restaurant' | 'post' | 'station' | 'diner';
  /** The letter that marks it in TOWN. */
  letter: string;
  /** Left edge, top edge and width in pixels; every front is GROUND pixels tall. */
  x: number;
  y: number;
  w: number;
  roof: RoofRole;
  /** Sign text as one dictionary word (looked up when clicked). */
  sign: string;
  /** The door's tile column; you go in from the tile below the front. */
  door?: { tx: number; place: DoorPlace };
}

export const BUILDINGS: Building[] = [
  { id: 'station', letter: 'S', x: 208, y: 16, w: 96, roof: 'roofE', sign: '駅', door: { tx: 15, place: 'station' } },
  { id: 'diner', letter: 'N', x: 112, y: 32, w: 80, roof: 'roofE', sign: '食堂', door: { tx: 9, place: 'diner' } },
  { id: 'post', letter: 'O', x: 320, y: 32, w: 80, roof: 'roofG', sign: '郵便局', door: { tx: 22, place: 'post' } },
  { id: 'konbini', letter: 'K', x: 16, y: 48, w: 80, roof: 'roofB', sign: 'コンビニ', door: { tx: 3, place: 'konbini' } },
  { id: 'pharmacy', letter: 'P', x: 416, y: 48, w: 80, roof: 'roofC', sign: '薬局', door: { tx: 28, place: 'pharmacy' } },
  { id: 'restaurant', letter: 'R', x: 64, y: 176, w: 80, roof: 'roofF', sign: 'レストラン', door: { tx: 6, place: 'restaurant' } },
  { id: 'home', letter: 'H', x: 208, y: 176, w: 80, roof: 'roofD', sign: 'アパート', door: { tx: 15, place: 'home' } },
  { id: 'cafe', letter: 'C', x: 352, y: 176, w: 80, roof: 'roofA', sign: 'カフェ', door: { tx: 24, place: 'cafe' } },
];

export type TileKind = 'block' | 'plaza' | 'grass' | 'dirt' | 'flowers' | 'fence' | 'tree' | 'bench' | 'pond' | 'signpost' | 'lamp' | 'rail' | 'stall' | 'board' | 'bridge';

export const SOLID: ReadonlySet<TileKind> = new Set(['block', 'fence', 'tree', 'bench', 'pond', 'signpost', 'lamp', 'rail', 'stall', 'board']);

const KIND: Record<string, TileKind> = {
  '#': 'rail', '.': 'grass', '=': 'plaza', ',': 'dirt', f: 'flowers', T: 'tree', L: 'lamp', B: 'board',
  n: 'bench', s: 'signpost', '~': 'pond', w: 'pond', b: 'bridge',
};

/** Every tile marked with this character in TOWN. */
function marked(ch: string): TilePos[] {
  const out: TilePos[] = [];
  TOWN.forEach((row, ty) => [...row].forEach((c, tx) => c === ch && out.push({ tx, ty })));
  return out;
}

/** The extent of the tiles marked with this character, in tiles. */
function extent(ch: string): { tx: number; ty: number; tw: number; th: number } {
  const at = marked(ch);
  const xs = at.map((p) => p.tx);
  const ys = at.map((p) => p.ty);
  const tx = Math.min(...xs);
  const ty = Math.min(...ys);
  return { tx, ty, tw: Math.max(...xs) - tx + 1, th: Math.max(...ys) - ty + 1 };
}

/** Street lamps (tiles). */
export const LAMPS: TilePos[] = marked('L');
export const POND = extent('~');
/** The stream running from the pond out of town, under the footbridge. */
export const STREAM = extent('w');
/** The bench the cat naps on. */
export const CAT_BENCH = { tx: 7, ty: 19 };
/** The notice board (掲示板) stands in the plaza by the apartment; you read it from the tile below. */
export const BOARD: TilePos = marked('B')[0]!;
export const BOARD_SPOT = { tx: BOARD.tx, ty: BOARD.ty + 1 };

export type StallId = 'kingyo' | 'takoyaki' | 'kakigoori';

/** Festival stalls (屋台) in the park: a counter two tiles wide on row ty, the keeper behind it on row ty - 1. */
export interface Stall {
  id: StallId;
  tx: number;
  ty: number;
  sign: string;
}

export const STALLS: Stall[] = [
  { id: 'kingyo', tx: 4, ty: 20, sign: '金魚すくい' },
  { id: 'takoyaki', tx: 23, ty: 19, sign: 'たこ焼き' },
  { id: 'kakigoori', tx: 28, ty: 21, sign: 'かき氷' },
];

/** Where you stand to be served at a stall: just in front of the counter's left half. */
export function stallSpot(s: Stall): TilePos {
  return { tx: s.tx, ty: s.ty + 1 };
}

/** The stall whose counter or keeper is on this tile. */
export function stallAt(tx: number, ty: number): Stall | null {
  return STALLS.find((s) => tx >= s.tx && tx <= s.tx + 1 && (ty === s.ty || ty === s.ty - 1)) ?? null;
}

/** The town on a festival day: the same, with the stalls up in the park. */
export function festivalGrid(grid: Grid): Grid {
  const g = grid.map((r) => [...r]);
  for (const s of STALLS)
    for (const [x, y] of [[s.tx, s.ty], [s.tx + 1, s.ty], [s.tx, s.ty - 1], [s.tx + 1, s.ty - 1]] as const) {
      if (g[y]![x] !== 'grass') throw new Error(`stall ${s.id} at ${x},${y} overlaps ${g[y]![x]}`);
      g[y]![x] = 'stall';
    }
  return g;
}

export type Grid = TileKind[][];

export function buildGrid(): Grid {
  return TOWN.map((row) => [...row].map((c) => KIND[c] ?? 'block'));
}

export function isSolid(grid: Grid, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
  return SOLID.has(grid[ty]![tx]!);
}

export interface TilePos {
  tx: number;
  ty: number;
}

/** The tile you stand on to go in through a building's door. */
export function doorSpot(b: Building): TilePos | null {
  return b.door ? { tx: b.door.tx, ty: (b.y + GROUND) / TILE } : null;
}

export function buildingFor(place: DoorPlace): Building {
  return BUILDINGS.find((b) => b.door?.place === place)!;
}

/** You start the day outside your front door. */
export const START: TilePos = { tx: 15, ty: 16 };

export const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
} as const;

export type Facing = keyof typeof DIRS;

export function facingTo(from: TilePos, to: TilePos): Facing {
  const dx = to.tx - from.tx;
  const dy = to.ty - from.ty;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

/**
 * Shortest walk from one tile to another (4-way), as the tiles to step on in order,
 * not counting the start. Null when there's no way there.
 */
export function findPath(blocked: (tx: number, ty: number) => boolean, from: TilePos, to: TilePos): TilePos[] | null {
  if (from.tx === to.tx && from.ty === to.ty) return [];
  if (blocked(to.tx, to.ty)) return null;
  const key = (x: number, y: number) => y * COLS + x;
  const prev = new Map<number, number>([[key(from.tx, from.ty), -1]]);
  const queue: TilePos[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!;
    for (const d of Object.values(DIRS)) {
      const nx = cur.tx + d.dx;
      const ny = cur.ty + d.dy;
      const k = key(nx, ny);
      if (prev.has(k) || blocked(nx, ny)) continue;
      prev.set(k, key(cur.tx, cur.ty));
      if (nx === to.tx && ny === to.ty) {
        const path: TilePos[] = [];
        for (let at = k; at !== key(from.tx, from.ty); at = prev.get(at)!) path.push({ tx: at % COLS, ty: Math.floor(at / COLS) });
        return path.reverse();
      }
      queue.push({ tx: nx, ty: ny });
    }
  }
  return null;
}

/** The neighbour walks the lane's lower row between these columns. */
export const NEIGHBOUR_ROUTE = { ty: LANE_ROW + 1, from: 1, to: 12, start: 5 };
