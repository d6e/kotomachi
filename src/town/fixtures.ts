// Furniture and fittings for the insides of places: counters, stools, shelves, beds, the
// espresso machine and the rest, each drawn at a pixel position. All original art.

import { signBoard, type Measure, type SignSpot } from './art.ts';
import { genericKeepsake, KEEPSAKE_ART } from './itemart.ts';
import { TILE } from './map.ts';
import type { Role } from './palette.ts';
import { Buf, hash } from './pixels.ts';
import { cellAt, type RoomDef } from './rooms.ts';

/** A room's colours: its walls, and the counter if it has one. */
export interface Theme {
  wall: Role;
  wallSh: Role;
  counterTop: Role;
  counterFront: Role;
  counterBand: Role;
}

const ITEM_COLOURS: Role[] = ['roofA', 'roofB', 'roofC', 'stripe2', 'postRed', 'top2', 'flowerA', 'roofD', 'white'];

export function heartMark(b: Buf, x: number, y: number): void {
  b.rect(x, y, 2, 2, 'flowerA');
  b.rect(x + 3, y, 2, 2, 'flowerA');
  b.rect(x, y + 1, 5, 2, 'flowerA');
  b.rect(x + 1, y + 3, 3, 1, 'flowerA');
  b.set(x + 2, y + 4, 'petalSh');
}

/** A crane game: a lit glass case of plushies, the claw hanging over them, buttons below. */
export function crane(b: Buf, x: number, y: number, seed: number): void {
  b.ellipseShadow(x + 8, y + 15, 7, 1.6);
  const body = (['roofD', 'roofB', 'roofG', 'roofC'] as Role[])[seed % 4]!;
  b.box(x, y - 13, TILE, 28, body);
  b.rect(x + 1, y - 12, TILE - 2, 2, 'gold');
  b.box(x + 2, y - 9, TILE - 4, 14, 'glassHi');
  b.rect(x + 7, y - 8, 1, 4, 'out');
  b.rect(x + 5, y - 4, 5, 1, 'greySh');
  b.rect(x + 5, y - 3, 1, 2, 'greySh');
  b.rect(x + 9, y - 3, 1, 2, 'greySh');
  for (let i = 0; i < 3; i++) b.rect(x + 3 + i * 4, y + 1, 3, 3, ITEM_COLOURS[Math.floor(hash(seed, i, 7) * ITEM_COLOURS.length)]!);
  b.rect(x + 3, y + 8, 3, 2, 'flowerB');
  b.rect(x + 10, y + 8, 3, 2, 'roofA');
}

export function doormat(b: Buf, x: number, y: number): void {
  b.box(x + 1, y + 2, 14, 11, 'roofE');
  b.rect(x + 2, y + 3, 12, 1, 'roofEHi');
  // An arrow pointing out.
  b.rect(x + 7, y + 5, 2, 4, 'white');
  b.rect(x + 5, y + 8, 6, 1, 'white');
  b.rect(x + 6, y + 9, 4, 1, 'white');
}

export function wallShelf(b: Buf, x: number, y: number, seed: number): void {
  b.box(x, y - 11, TILE, 26, 'woodSh');
  for (let s = 0; s < 3; s++) {
    const sy = y - 9 + s * 8;
    b.rect(x + 1, sy, TILE - 2, 7, 'wood');
    for (let i = 0; i < 4; i++) {
      const role = ITEM_COLOURS[Math.floor(hash(seed, s * 4 + i, 3) * ITEM_COLOURS.length)]!;
      const ix = x + 2 + i * 3;
      const ih = 3 + Math.floor(hash(seed, i, s) * 3);
      b.rect(ix, sy + 6 - ih, 2, ih, role);
    }
    b.rect(x + 1, sy + 6, TILE - 2, 1, 'out');
  }
  for (let i = 1; i < TILE - 1; i++) b.shadow(x + i, y + 15);
}

export function island(b: Buf, x: number, y: number, n: number, seed: number): void {
  const w = n * TILE;
  b.ellipseShadow(x + w / 2, y + 14, w / 2, 2);
  b.box(x + 1, y, w - 2, 15, 'tileB');
  b.rect(x + 2, y + 1, w - 4, 5, 'white');
  // Goods along the top and on the front shelves.
  for (let i = 0; i < (w - 6) / 3; i++) {
    const role = ITEM_COLOURS[Math.floor(hash(seed, i, 4) * ITEM_COLOURS.length)]!;
    b.rect(x + 3 + i * 3, y + 2, 2, 3, role);
    const r2 = ITEM_COLOURS[Math.floor(hash(seed, i, 6) * ITEM_COLOURS.length)]!;
    b.rect(x + 3 + i * 3, y + 8, 2, 4, r2);
  }
  b.rect(x + 1, y + 6, w - 2, 1, 'out');
  b.rect(x + 1, y + 12, w - 2, 1, 'greySh');
}

export function fridge(b: Buf, x: number, y: number, seed: number): void {
  b.box(x, y - 11, TILE, 26, 'grey');
  b.box(x + 2, y - 9, TILE - 4, 21, 'glass');
  for (let s = 0; s < 3; s++) {
    const sy = y - 7 + s * 6;
    for (let i = 0; i < 3; i++) {
      const role = ITEM_COLOURS[Math.floor(hash(seed, s * 3 + i, 9) * ITEM_COLOURS.length)]!;
      b.rect(x + 4 + i * 3, sy, 2, 5, role);
    }
    b.rect(x + 3, sy + 5, TILE - 6, 1, 'glassSh');
  }
  b.set(x + 4, y - 10, 'glassHi');
  b.set(x + 5, y - 9, 'glassHi');
  for (let i = 1; i < TILE - 1; i++) b.shadow(x + i, y + 15);
}

export function espresso(b: Buf, x: number, y: number, leftEnd: boolean, rightEnd: boolean): void {
  // A back counter, with the coffee machine sitting on it.
  b.rect(x, y - 2, TILE, 17, 'woodSh');
  b.rect(x, y - 2, TILE, 3, 'woodHi');
  b.rect(x, y - 3, TILE, 1, 'out');
  b.rect(x, y + 14, TILE, 1, 'out');
  if (leftEnd) b.rect(x, y - 3, 1, 18, 'out');
  if (rightEnd) b.rect(x + TILE - 1, y - 3, 1, 18, 'out');
  b.rect(x + 3, y + 4, 10, 1, 'wood');
  if ((x / TILE) % 2) {
    b.box(x + 2, y - 15, 12, 13, 'grey');
    b.rect(x + 3, y - 14, 10, 2, 'greySh');
    b.rect(x + 5, y - 9, 2, 4, 'dark');
    b.rect(x + 9, y - 9, 2, 4, 'dark');
    b.box(x + 4, y - 5, 4, 3, 'white');
  } else {
    // Cups stacked up.
    for (let i = 0; i < 3; i++) b.box(x + 2 + i * 4, y - 7, 4, 5, 'white');
    b.box(x + 4, y - 11, 4, 5, 'white');
    b.box(x + 8, y - 11, 4, 5, 'white');
  }
}

export function ticketMachine(b: Buf, x: number, y: number): void {
  b.box(x + 1, y - 14, 14, 29, 'stationWall');
  b.rect(x + 2, y - 13, 12, 3, 'navy');
  b.box(x + 3, y - 8, 10, 8, 'glass');
  b.set(x + 4, y - 7, 'glassHi');
  for (let i = 0; i < 3; i++) b.rect(x + 3 + i * 4, y + 2, 2, 2, i === 1 ? 'top' : 'gold');
  b.rect(x + 5, y + 7, 6, 1, 'out');
  for (let i = 2; i < TILE - 2; i++) b.shadow(x + i, y + 15);
}

export function counter(front: Buf, base: Buf, x: number, y: number, n: number, t: Theme): void {
  const w = n * TILE;
  front.box(x, y - 6, w, 22, t.counterFront);
  front.rect(x + 1, y - 5, w - 2, 8, t.counterTop);
  front.rect(x + 1, y + 3, w - 2, 1, 'out');
  front.rect(x + 1, y + 6, w - 2, 2, t.counterBand);
  for (let i = 1; i < w - 1; i++) {
    base.shadow(x + i, y + 16);
    base.shadow(x + i, y + 17);
  }
}

/** A low round stool at the diner's counter, with a red seat. */
export function stool(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 14, 5, 1.6);
  b.rect(x + 7, y + 8, 2, 6, 'greySh');
  b.rect(x + 5, y + 13, 6, 1, 'greySh');
  b.box(x + 3, y + 4, 10, 5, 'roofA');
  b.rect(x + 4, y + 5, 8, 1, 'roofAHi');
}

/** The specials board (本日のおすすめ): a chalkboard on an easel. */
export function specialsBoard(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 15, 6, 1.5);
  b.rect(x + 3, y + 10, 1, 5, 'woodSh');
  b.rect(x + 12, y + 10, 1, 5, 'woodSh');
  b.box(x + 1, y - 6, 14, 17, 'wood');
  b.box(x + 2, y - 5, 12, 14, 'chalk');
  b.rect(x + 4, y - 3, 8, 1, 'white');
  b.rect(x + 4, y, 6, 1, 'flowerB');
  b.rect(x + 4, y + 3, 7, 1, 'white');
  b.rect(x + 4, y + 6, 4, 1, 'flowerA');
}

/** A little stand-up menu on the counter. */
export function menuStand(front: Buf, x: number, y: number): void {
  front.box(x + 4, y - 12, 9, 10, 'woodSh');
  front.rect(x + 5, y - 11, 7, 8, 'sign');
  front.rect(x + 6, y - 9, 5, 1, 'ink');
  front.rect(x + 6, y - 7, 4, 1, 'ink');
  front.rect(x + 6, y - 5, 5, 1, 'ink');
}

export function register(front: Buf, x: number, y: number): void {
  front.box(x + 2, y - 12, 12, 9, 'dark');
  front.rect(x + 4, y - 10, 8, 3, 'glass');
  front.rect(x + 3, y - 4, 10, 1, 'greySh');
}

export function table(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 14, 7, 2);
  b.rect(x + 3, y + 9, 2, 6, 'woodSh');
  b.rect(x + 11, y + 9, 2, 6, 'woodSh');
  b.box(x + 1, y + 2, 14, 9, 'wood');
  b.rect(x + 2, y + 3, 12, 2, 'woodHi');
  b.box(x + 5, y + 4, 5, 4, 'white');
  b.set(x + 7, y + 5, 'frame');
}

export function chair(b: Buf, x: number, y: number, facing: 'left' | 'right'): void {
  b.ellipseShadow(x + 8, y + 14, 5, 1.6);
  const bx = facing === 'right' ? x + 3 : x + 10;
  b.box(bx, y + 1, 3, 10, 'woodSh');
  b.box(x + 4, y + 7, 8, 4, 'wood');
  b.rect(x + 5, y + 11, 1, 3, 'woodSh');
  b.rect(x + 10, y + 11, 1, 3, 'woodSh');
}

export function plant(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 15, 5, 1.5);
  b.box(x + 4, y + 8, 8, 7, 'planter');
  b.rect(x + 5, y + 9, 6, 1, 'wood');
  const inside = (px: number, py: number) => (px - 7.5) ** 2 / 36 + (py - 6) ** 2 / 30 <= 1 && py < 11;
  b.shape(x + 1, y - 3, 14, 12, inside, (px, py) => (px + py < 9 ? 'leafHi' : px + py > 15 ? 'leafSh' : 'leaf'));
}

export function bench(b: Buf, x: number, y: number, n: number): void {
  const w = n * TILE;
  b.ellipseShadow(x + w / 2, y + 14, w / 2 - 1, 2);
  b.box(x + 1, y + 1, w - 2, 5, 'bench');
  b.box(x + 1, y + 6, w - 2, 4, 'benchSh');
  for (const lx of [x + 2, x + w - 5]) b.box(lx, y + 9, 3, 5, 'benchSh');
}

export function gate(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 15, 6, 1.5);
  b.box(x + 4, y - 4, 8, 19, 'stationWallSh');
  b.rect(x + 5, y - 3, 6, 4, 'grey');
  b.rect(x + 6, y - 2, 4, 2, 'glass');
  b.rect(x + 6, y + 4, 4, 2, 'top2');
}

export function desk(b: Buf, x: number, y: number, n: number): void {
  const w = n * TILE;
  b.ellipseShadow(x + w / 2, y + 14, w / 2 - 1, 2);
  for (const lx of [x + 2, x + w - 4]) b.rect(lx, y + 8, 2, 7, 'woodSh');
  b.box(x + 1, y + 1, w - 2, 9, 'wood');
  b.rect(x + 2, y + 2, w - 4, 2, 'woodHi');
  // Forms and a pen on a string.
  b.box(x + 4, y + 3, 7, 6, 'white');
  b.rect(x + 5, y + 5, 5, 1, 'greySh');
  b.box(x + w - 12, y + 3, 7, 6, 'white');
  b.rect(x + w - 11, y + 5, 5, 1, 'postRed');
  b.rect(x + w / 2, y + 4, 1, 4, 'navy');
}

export function postbox(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 8, y + 15, 5, 1.5);
  b.box(x + 3, y - 6, 10, 21, 'postRed');
  b.rect(x + 4, y - 5, 8, 2, 'roofGHi');
  b.rect(x + 5, y, 6, 1, 'out');
  b.rect(x + 5, y + 4, 6, 4, 'white');
  b.rect(x + 7, y + 5, 2, 2, 'postRed');
  b.rect(x + 4, y + 12, 8, 1, 'postRedSh');
}

export function bed(b: Buf, x: number, y: number): void {
  b.box(x, y - 2, 32, 34, 'woodSh');
  b.box(x + 2, y, 28, 30, 'white');
  b.box(x + 5, y + 2, 22, 7, 'tileA');
  b.rect(x + 6, y + 3, 20, 1, 'white');
  // The quilt, folded back a little.
  b.box(x + 2, y + 11, 28, 19, 'roofB');
  b.rect(x + 3, y + 12, 26, 2, 'roofBHi');
  for (let i = 0; i < 26; i += 6) b.rect(x + 4 + i, y + 18, 3, 3, 'roofBHi');
  for (let i = 1; i < 31; i++) b.shadow(x + i, y + 32);
}

export function rug(b: Buf, room: RoomDef, tx: number, ty: number): void {
  const isRug = (i: number, j: number) => cellAt(room, i, j) === 'r' || cellAt(room, i, j) === 'w';
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const edge = (!isRug(tx - 1, ty) && x < 2) || (!isRug(tx + 1, ty) && x > 13) || (!isRug(tx, ty - 1) && y < 2) || (!isRug(tx, ty + 1) && y > 13);
      b.set(x0 + x, y0 + y, edge ? 'rugSh' : (x + y) % 6 === 0 ? 'flowerB' : 'rug');
    }
}

export function lowTable(b: Buf, x: number, y: number): void {
  b.ellipseShadow(x + 16, y + 13, 14, 2.5);
  b.shape(x + 2, y + 1, 28, 12, (px, py) => (px - 13.5) ** 2 / 196 + (py - 5.5) ** 2 / 36 <= 1, (_px, py) => (py > 8 ? 'woodSh' : 'wood'));
  // A teapot and two cups.
  b.box(x + 13, y + 3, 6, 5, 'top2');
  b.box(x + 8, y + 5, 3, 3, 'white');
  b.box(x + 21, y + 5, 3, 3, 'white');
}

// ------------------------------------------------------------------ the ryokan

/** A hanging scroll: a strip of paper with a few brush strokes, on a wooden rod. */
export function scroll(b: Buf, x: number, y: number): void {
  b.box(x, y, 9, 22, 'white');
  b.rect(x - 1, y, 11, 2, 'woodSh');
  b.rect(x - 1, y + 21, 11, 2, 'woodSh');
  b.rect(x + 4, y + 5, 1, 6, 'ink');
  b.rect(x + 3, y + 13, 3, 1, 'ink');
  b.rect(x + 4, y + 14, 1, 4, 'ink');
}

/** The stairs up, in an opening in the back wall, with a board saying where they go. */
export function stairway(b: Buf, signs: SignSpot[], measure: Measure, x: number, wallY: number, wallH: number): void {
  const bottom = wallY + wallH;
  b.rect(x - 2, wallY + 4, TILE + 4, wallH - 4, 'woodSh');
  b.rect(x, wallY + 6, TILE, wallH - 6, 'darkSh');
  // Steps climbing away into the dark.
  for (let i = 0; i < 4; i++) {
    const sy = bottom - 3 - i * 4;
    b.rect(x + 1, sy, TILE - 2, 3, i % 2 ? 'wood' : 'woodHi');
    b.rect(x + 1, sy + 2, TILE - 2, 1, 'woodSh');
  }
  b.rect(x, bottom, TILE, 4, 'woodHi');
  signBoard(b, signs, measure, x + TILE / 2, wallY + 2, '二階');
}

/** The way to the bath: a doorway with an indigo noren. */
export function bathDoor(b: Buf, signs: SignSpot[], measure: Measure, x: number, wallY: number, wallH: number): void {
  const bottom = wallY + wallH;
  b.rect(x - 2, wallY + 4, TILE + 4, wallH - 4, 'woodSh');
  b.rect(x, wallY + 6, TILE, wallH - 6, 'darkSh');
  for (let i = 0; i < 2; i++) {
    const nx = x + 1 + i * 7;
    b.box(nx, wallY + 17, 7, 11, i ? 'norenSh' : 'noren');
  }
  // ゆ, the sign for hot water, in white on the curtain.
  b.rect(x + 4, wallY + 20, 1, 5, 'white');
  b.rect(x + 4, wallY + 20, 6, 1, 'white');
  b.rect(x + 9, wallY + 20, 1, 5, 'white');
  b.rect(x + 7, wallY + 19, 1, 7, 'white');
  b.rect(x + 5, wallY + 26, 2, 1, 'white');
  signBoard(b, signs, measure, x + TILE / 2, wallY + 2, '温泉');
  void bottom;
}

/** A window with the mountains beyond, in a paper-screen frame. */
export function mountainWindow(b: Buf, x: number, y: number, w: number, h: number): void {
  b.box(x, y, w, h, 'glass');
  b.shape(x + 2, y + 6, w - 4, h - 7, (i, j) => j > Math.abs(i - (w - 4) * 0.6) * 0.5 - 1 || j > h - 12, (i, j) => (j < 4 && Math.abs(i - (w - 4) * 0.6) < 4 ? 'white' : j > h - 12 ? 'leafSh' : 'roofE'));
  for (let i = 1; i < 3; i++) b.rect(x + Math.round((w * i) / 3), y, 1, h, 'wood');
  b.rect(x, y, w, 1, 'wood');
  b.rect(x, y + h - 1, w, 1, 'wood');
}

/** The bathhouse painting of Mount Fuji over a lake, across the whole back wall. */
export function fujiMural(b: Buf, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) b.rect(x, y + j, w, 1, j < h / 3 ? 'glass' : 'glassHi');
  const peak = x + Math.round(w * 0.55);
  const base = y + h - 6;
  b.shape(peak - 48, y + 2, 97, base - y - 1, (i, j) => Math.abs(i - 48) <= 8 + j * 1.6, (i, j) => (j < 7 ? 'white' : j < 9 && (i % 5) < 3 ? 'white' : 'roofB'));
  // Green hills in front, then the lake.
  b.shape(x, base - 8, Math.round(w * 0.35), 9, (i, j) => j >= Math.abs(i - w * 0.17) * 0.18, () => 'leaf');
  b.shape(x + Math.round(w * 0.7), base - 7, Math.round(w * 0.3), 8, (i, j) => j >= Math.abs(i - w * 0.15) * 0.16, () => 'leafSh');
  b.rect(x, base, w, 6, 'water');
  for (let i = 4; i < w; i += 13) b.rect(x + i, base + 2 + (i % 2), 5, 1, 'waterHi');
  b.rect(x, y, w, 1, 'out');
  b.rect(x, y + h - 1, w, 1, 'out');
}

/** Hot water in a bath: a stone rim where it meets the floor, and slow ripples. */
export function hotWater(b: Buf, room: RoomDef, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const wet = (i: number, j: number) => cellAt(room, i, j) === '~' || cellAt(room, i, j) === 'S';
  b.rect(x, y, TILE, TILE, 'water');
  if (hash(tx, ty, 2) < 0.6) b.rect(x + 2 + Math.floor(hash(tx, ty, 3) * 8), y + 4 + Math.floor(hash(tx, ty, 4) * 8), 5, 1, 'waterHi');
  if (!wet(tx, ty + 1)) {
    b.rect(x, y + TILE - 4, TILE, 4, 'stone');
    b.rect(x, y + TILE - 4, TILE, 1, 'out');
    b.rect(x, y + TILE - 1, TILE, 1, 'stoneSh');
  }
  if (!wet(tx - 1, ty)) b.rect(x, y, 3, TILE, 'stone');
  if (!wet(tx + 1, ty)) b.rect(x + TILE - 3, y, 3, TILE, 'stone');
}

/** A wisp of steam rising off the water. */
export function steam(b: Buf, x: number, y: number): void {
  for (let i = 0; i < 6; i++) {
    const sx = x + Math.round(Math.sin(i * 1.3) * 2);
    if ((i + x) % 3 === 0) continue;
    b.set(sx, y - i * 2, 'white');
  }
}

/** A place to wash before getting in: a tap and mirror on the wall side, a stool and a bucket. */
export function washPlace(b: Buf, x: number, y: number): void {
  b.box(x + 3, y - 10, 10, 7, 'glassHi');
  b.rect(x + 7, y - 3, 2, 3, 'stoneSh');
  b.rect(x + 6, y - 1, 4, 1, 'out');
  b.ellipseShadow(x + 8, y + 13, 6, 2);
  b.box(x + 2, y + 6, 8, 6, 'woodHi');
  b.rect(x + 3, y + 11, 1, 3, 'woodSh');
  b.rect(x + 8, y + 11, 1, 3, 'woodSh');
  b.box(x + 10, y + 7, 5, 5, 'wood');
  b.rect(x + 10, y + 9, 5, 1, 'woodSh');
}

/** The ryokan's little shop: a glass case of boxed sweets and wood mosaic boxes. */
export function showcase(b: Buf, x: number, y: number, n: number): void {
  const w = n * TILE;
  b.ellipseShadow(x + w / 2, y + 14, w / 2, 2);
  b.box(x, y + 2, w, 12, 'woodSh');
  b.box(x + 1, y - 6, w - 2, 10, 'glass');
  b.rect(x + 2, y - 5, w - 4, 1, 'glassHi');
  const things: Role[] = ['roofG', 'wood', 'white', 'roofF', 'woodHi', 'roofG'];
  for (let i = 0; i < Math.floor((w - 4) / 6); i++) {
    const c = things[i % things.length]!;
    b.box(x + 3 + i * 6, y - 2, 5, 5, c);
    if (c === 'wood' || c === 'woodHi') b.rect(x + 4 + i * 6, y, 3, 1, 'woodSh');
  }
}

/** A futon laid out on the tatami: a white mattress, a pillow and a patterned quilt. */
export function futon(b: Buf, x: number, y: number): void {
  for (let i = 1; i < 31; i++) b.shadow(x + i, y + 31);
  b.box(x + 1, y, 30, 31, 'white');
  b.box(x + 9, y + 2, 14, 6, 'tatamiSh');
  b.box(x + 2, y + 10, 28, 20, 'roofBHi');
  b.rect(x + 3, y + 11, 26, 2, 'white');
  for (let i = 0; i < 24; i += 6) for (let j = 0; j < 14; j += 6) b.rect(x + 5 + i + (j % 12 ? 3 : 0), y + 15 + j, 2, 2, 'roofB');
}

// ------------------------------------------------------------------ your room

/** Rows of charms on red cloth, at the shrine's counter. */
export function charmRack(b: Buf, x: number, y: number, seed: number): void {
  b.box(x, y - 11, TILE, 26, 'woodSh');
  b.rect(x + 1, y - 10, TILE - 2, 24, 'roofA');
  const colours: Role[] = ['white', 'roofB', 'gold', 'roofC', 'flowerA', 'roofD'];
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 3; i++) {
      const cx = x + 2 + i * 4;
      const cy = y - 8 + r * 8;
      b.box(cx, cy, 3, 5, colours[Math.floor(hash(seed, r * 3 + i, 6) * colours.length)]!);
      b.set(cx + 1, cy + 2, 'gold');
    }
}

/** Your shelf at home, with a little picture of each thing you've put on it. */
export function shelfArt(b: Buf, x: number, y: number, shelf: string[]): void {
  b.box(x - 2, y - 11, TILE + 4, 26, 'woodSh');
  for (let s = 0; s < 3; s++) {
    const sy = y - 9 + s * 8;
    b.rect(x - 1, sy, TILE + 2, 7, 'wood');
    b.rect(x - 1, sy + 6, TILE + 2, 1, 'out');
  }
  // Three to a shelf, top shelf first.
  shelf.slice(0, 9).forEach((id, i) => {
    const sx = x - 1 + (i % 3) * 6;
    const sy = y - 9 + Math.floor(i / 3) * 8;
    (KEEPSAKE_ART[id] ?? genericKeepsake)(b, sx, sy + 6);
  });
  for (let i = -1; i < TILE + 1; i++) b.shadow(x + i, y + 15);
}
