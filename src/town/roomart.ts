// Draws the inside of a place: back wall, floor, furniture and the counter, in the
// same style D pixel art as the street. All original art. The counter goes on its own
// layer, drawn over the staff, so they stand behind it.

import { signBoard, windowPane, type Measure, type SignSpot } from './art.ts';
import { TILE } from './map.ts';
import type { Role } from './palette.ts';
import { Buf, hash } from './pixels.ts';
import { cellAt, ROOM_COLS, ROOM_ROWS, type RoomDef } from './rooms.ts';
import { FLOOR_DECOR, RUG_DECOR, WALL_DECOR } from './itemart.ts';
import {
  bathDoor, bed, bench, chair, charmRack, counter, crane, desk, doormat, espresso, fridge, fujiMural, futon, gate, heartMark, hotWater, island,
  lowTable, menuStand, mountainWindow, plant, postbox, register, rug, scroll, shelfArt, showcase, specialsBoard, stairway, steam, stool, table,
  ticketMachine, wallShelf, washPlace, type Theme,
} from './fixtures.ts';

export interface RoomArt {
  base: Buf;
  /** Drawn over the staff (the counter), under the player. */
  front: Buf;
  signs: SignSpot[];
}

const W = ROOM_COLS * TILE;
const H = ROOM_ROWS * TILE;

const THEMES: Record<RoomDef['wall'], Pick<Theme, 'wall' | 'wallSh'>> = {
  wall: { wall: 'wall', wallSh: 'wallSh' },
  wall2: { wall: 'wall2', wallSh: 'wall2Sh' },
  mint: { wall: 'mint', wallSh: 'mintSh' },
  cream: { wall: 'cream', wallSh: 'creamSh' },
  stationWall: { wall: 'stationWall', wallSh: 'stationWallSh' },
};

const COUNTERS: Record<string, Pick<Theme, 'counterTop' | 'counterFront' | 'counterBand'>> = {
  cafe: { counterTop: 'woodHi', counterFront: 'wood', counterBand: 'woodSh' },
  konbini: { counterTop: 'tileA', counterFront: 'roofB', counterBand: 'white' },
  pharmacy: { counterTop: 'tileA', counterFront: 'roofC', counterBand: 'white' },
  restaurant: { counterTop: 'woodHi', counterFront: 'woodSh', counterBand: 'noren' },
  station: { counterTop: 'stone', counterFront: 'stationWallSh', counterBand: 'navy' },
  post: { counterTop: 'tileA', counterFront: 'cream', counterBand: 'postRed' },
  home: { counterTop: 'woodHi', counterFront: 'wood', counterBand: 'woodSh' },
  shrine: { counterTop: 'woodHi', counterFront: 'roofA', counterBand: 'white' },
  omiyage: { counterTop: 'woodHi', counterFront: 'wood', counterBand: 'noren' },
  ryokan: { counterTop: 'woodHi', counterFront: 'woodSh', counterBand: 'noren' },
  washitsu: { counterTop: 'woodHi', counterFront: 'wood', counterBand: 'woodSh' },
  onsen: { counterTop: 'stone', counterFront: 'stoneSh', counterBand: 'stone' },
  denki: { counterTop: 'tileA', counterFront: 'roofB', counterBand: 'gold' },
  maidcafe: { counterTop: 'white', counterFront: 'flowerA', counterBand: 'white' },
  arcade: { counterTop: 'tileA', counterFront: 'roofG', counterBand: 'gold' },
  diner: { counterTop: 'woodHi', counterFront: 'wood', counterBand: 'noren' },
};

const isWall = (c: string) => c === '#';
const isOutside = (c: string) => c === ' ';

export function drawRoom(room: RoomDef, measure: Measure): RoomArt {
  const b = new Buf(W, H);
  const front = new Buf(W, H);
  const signs: SignSpot[] = [];
  const theme: Theme = { ...THEMES[room.wall], ...COUNTERS[room.place]! };
  const cell = (tx: number, ty: number) => cellAt(room, tx, ty);

  // Outside the room: dark.
  b.rect(0, 0, W, H, 'darkSh');

  // Which rows are the back wall (above the first row with any floor in it).
  let firstInside = 0;
  while (firstInside < ROOM_ROWS && ![...room.rows[firstInside]!].some((c) => !isWall(c) && !isOutside(c))) firstInside++;
  const backTop = room.rows.findIndex((r) => r.includes('#'));

  // Floor under everything inside.
  for (let ty = firstInside; ty < ROOM_ROWS; ty++)
    for (let tx = 0; tx < ROOM_COLS; tx++) {
      const c = cell(tx, ty);
      if (isWall(c) || isOutside(c)) continue;
      floorTile(b, room.floor, tx, ty);
    }

  // The back wall, seen face on: two tiles tall, with a trim on top and a skirting board.
  const wallY = backTop * TILE;
  const wallH = (firstInside - backTop) * TILE;
  for (let tx = 0; tx < ROOM_COLS; tx++) {
    if (!isWall(cell(tx, backTop))) continue;
    const x = tx * TILE;
    b.rect(x, wallY, TILE, wallH, theme.wall);
    if (room.place === 'cafe') for (let i = 0; i < TILE; i += 8) b.rect(x + i + 3, wallY + 4, 1, wallH - 8, theme.wallSh);
    if (room.place === 'post') b.rect(x, wallY + wallH - 12, TILE, 3, 'postRed');
    b.rect(x, wallY, TILE, 3, 'dark');
    b.rect(x, wallY + 3, TILE, 1, 'out');
    b.rect(x, wallY + wallH - 4, TILE, 4, theme.wallSh);
    b.rect(x, wallY + wallH - 4, TILE, 1, 'out');
  }
  // Shade on the floor along the wall's foot.
  for (let x = 0; x < W; x++) {
    b.shadow(x, firstInside * TILE);
    b.shadow(x, firstInside * TILE + 1);
  }

  // Side and front walls, seen from above as a band.
  for (let ty = firstInside; ty < ROOM_ROWS; ty++)
    for (let tx = 0; tx < ROOM_COLS; tx++) {
      if (!isWall(cell(tx, ty))) continue;
      const x = tx * TILE;
      const y = ty * TILE;
      b.rect(x, y, TILE, TILE, 'dark');
      const insideLeft = !isWall(cell(tx + 1, ty)) && !isOutside(cell(tx + 1, ty));
      const insideRight = !isWall(cell(tx - 1, ty)) && !isOutside(cell(tx - 1, ty));
      const insideBelow = !isWall(cell(tx, ty - 1)) && !isOutside(cell(tx, ty - 1));
      if (insideLeft) b.rect(x + TILE - 1, y, 1, TILE, 'out');
      if (insideRight) b.rect(x, y, 1, TILE, 'out');
      if (insideBelow) {
        b.rect(x, y, TILE, 1, 'out');
        b.rect(x, y + 1, TILE, 3, theme.wallSh);
      }
      if (insideLeft) for (let i = 0; i < TILE; i++) b.shadow(x + TILE, y + i);
    }

  decorate(b, signs, measure, room, theme, wallY, wallH);

  // Rugs first, so what stands on them is drawn over them.
  for (let ty = 0; ty < ROOM_ROWS; ty++)
    for (let tx = 0; tx < ROOM_COLS; tx++) if ((cell(tx, ty) === 'r' || cell(tx, ty) === 'w') && room.place !== 'washitsu') rug(b, room, tx, ty);

  // Furniture.
  for (let ty = 0; ty < ROOM_ROWS; ty++)
    for (let tx = 0; tx < ROOM_COLS; tx++) {
      const c = cell(tx, ty);
      const x = tx * TILE;
      const y = ty * TILE;
      const left = cell(tx - 1, ty);
      const right = cell(tx + 1, ty);
      switch (c) {
        case 'D':
          doormat(b, x, y);
          break;
        case 'h':
          if (room.shelf) shelfArt(b, x, y, room.shelf);
          else if (room.place === 'shrine') charmRack(b, x, y, tx);
          else wallShelf(b, x, y, tx);
          break;
        case 'H':
          if (left !== 'H') {
            let n = 1;
            while (cell(tx + n, ty) === 'H') n++;
            island(b, x, y, n, tx + ty * 7);
          }
          break;
        case 'f':
          fridge(b, x, y, tx);
          break;
        case 'm':
          if (left === '=' || right === '=') break; // a register, drawn on the counter
          if (room.place === 'station') ticketMachine(b, x, y);
          else espresso(b, x, y, left !== 'm', right !== 'm');
          break;
        case 't':
          table(b, x, y);
          break;
        case 'c':
          chair(b, x, y, right === 't' ? 'right' : 'left');
          break;
        case 'p':
          plant(b, x, y);
          break;
        case 'n':
          if (left !== 'n') {
            let n = 1;
            while (cell(tx + n, ty) === 'n') n++;
            bench(b, x, y, n);
          }
          break;
        case 'g':
          gate(b, x, y);
          break;
        case 'k':
          if (left !== 'k') desk(b, x, y, right === 'k' ? 2 : 1);
          break;
        case 'x':
          postbox(b, x, y);
          break;
        case 'b':
          if (left !== 'b' && cell(tx, ty - 1) !== 'b') (room.place === 'washitsu' ? futon : bed)(b, x, y);
          break;
        case '~':
          hotWater(b, room, tx, ty);
          break;
        case 'S':
          if (room.place === 'onsen') hotWater(b, room, tx, ty);
          break;
        case 'q':
          washPlace(b, x, y);
          break;
        case 'u':
          if (left !== 'u') {
            let n = 1;
            while (cell(tx + n, ty) === 'u') n++;
            showcase(b, x, y, n);
          }
          break;
        case 'w':
          if (left !== 'w') lowTable(b, x, y);
          break;
        case 'C':
          crane(b, x, y, tx + ty);
          break;
        case 'v':
        case 'V':
          stool(b, x, y);
          break;
        case 'K':
          specialsBoard(b, x, y);
          break;
      }
    }

  // What you've bought for your room.
  for (const d of room.decor ?? []) {
    if (d.kind === 'floor' && d.spot) FLOOR_DECOR[d.id]?.(b, d.spot.tx * TILE, d.spot.ty * TILE);
    else if (d.kind === 'rug') RUG_DECOR[d.id]?.(b);
  }

  // Counters, on their own layer over the staff.
  for (let ty = 0; ty < ROOM_ROWS; ty++)
    for (let tx = 0; tx < ROOM_COLS; tx++) {
      const isCounter = (i: number) => cell(i, ty) === '=' || cell(i, ty) === 'y' || (cell(i, ty) === 'm' && (cell(i - 1, ty) === '=' || cell(i + 1, ty) === '='));
      if (!isCounter(tx) || isCounter(tx - 1)) continue;
      let n = 1;
      while (isCounter(tx + n)) n++;
      counter(front, b, tx * TILE, ty * TILE, n, theme);
      for (let i = 0; i < n; i++) if (cell(tx + i, ty) === 'm') register(front, (tx + i) * TILE, ty * TILE);
      for (let i = 0; i < n; i++) if (cell(tx + i, ty) === 'y') menuStand(front, (tx + i) * TILE, ty * TILE);
    }

  // In the bath, whoever is soaking is in the water up to the shoulders, and steam rises.
  if (room.place === 'onsen') {
    for (let ty = 0; ty < ROOM_ROWS; ty++)
      for (let tx = 0; tx < ROOM_COLS; tx++) {
        if (cell(tx, ty) !== 'S') continue;
        const x = tx * TILE;
        const y = ty * TILE;
        front.rect(x, y + 8, TILE, 8, 'water');
        front.rect(x, y + 8, TILE, 1, 'waterHi');
        front.rect(x + 3, y + 11, 4, 1, 'waterHi');
        front.rect(x + 10, y + 13, 3, 1, 'waterHi');
      }
    for (let i = 0; i < 9; i++) steam(front, 2 * TILE + 8 + i * 29 + (i % 2) * 7, 4 * TILE + 2 + (i % 3) * 6);
  }

  return { base: b, front, signs };
}

// ------------------------------------------------------------------ floor and walls

function floorTile(b: Buf, kind: RoomDef['floor'], tx: number, ty: number): void {
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  for (let y = y0; y < y0 + TILE; y++)
    for (let x = x0; x < x0 + TILE; x++) {
      let role: Role;
      if (kind === 'wood') {
        const row = Math.floor(y / 4);
        const seam = (x + (row % 3) * 11) % 24 === 0;
        role = y % 4 === 3 || seam ? 'woodSh' : hash(x >> 2, row, 5) < 0.12 ? 'woodHi' : 'wood';
      } else if (kind === 'tile') {
        const checker = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
        role = x % 8 === 7 || y % 8 === 7 ? 'tileB' : checker ? 'tileA' : 'white';
      } else if (kind === 'stone') {
        role = x % 16 === 15 || y % 16 === 15 ? 'stoneSh' : hash(x >> 3, y >> 3, 8) < 0.2 ? 'tileB' : 'stone';
      } else {
        // Tatami: mats a tile tall and two wide, with a dark cloth edge along the long sides.
        const ly = y % 16;
        role = ly === 0 || ly === 15 ? 'tatamiEdge' : (x + y * 3) % 5 === 0 ? 'tatamiSh' : 'tatami';
        if (x % 32 === 0) role = 'tatamiSh';
      }
      b.set(x, y, role);
    }
}

function decorate(b: Buf, signs: SignSpot[], measure: Measure, room: RoomDef, theme: Theme, wallY: number, wallH: number): void {
  const mid = wallY + 4;
  const signAt = (cx: number) => room.sign && signBoard(b, signs, measure, cx, mid + 1, room.sign);
  switch (room.place) {
    case 'cafe':
      signAt(9 * TILE + 8);
      windowPane(b, 3 * TILE + 2, mid + 2, 28, 20);
      windowPane(b, 13 * TILE + 2, mid + 2, 44, 20);
      break;
    case 'konbini':
      // Bright posters for the day's deals.
      for (const [tx, role] of [[6, 'stripe2'], [12, 'flowerA']] as const) {
        b.box(tx * TILE + 2, mid + 3, 12, 14, role);
        b.rect(tx * TILE + 4, mid + 6, 8, 2, 'white');
        b.rect(tx * TILE + 4, mid + 10, 5, 1, 'white');
      }
      signAt(9 * TILE + 8);
      break;
    case 'pharmacy':
      for (const tx of [3, 15]) {
        const x = tx * TILE + 2;
        b.box(x, mid + 2, 12, 12, 'white');
        b.rect(x + 5, mid + 4, 2, 8, 'cross');
        b.rect(x + 2, mid + 7, 8, 2, 'cross');
      }
      signAt(9 * TILE + 8);
      break;
    case 'restaurant': {
      // A doorway to the kitchen behind the server, with a noren curtain.
      const x = 8 * TILE + 2;
      b.box(x, mid, 3 * TILE - 4, wallH - 8, 'darkSh');
      for (let i = 0; i < 4; i++) {
        const nx = x + 2 + i * 11;
        b.box(nx, mid + 1, 10, 14, i % 2 ? 'norenSh' : 'noren');
        b.rect(nx + 3, mid + 5, 4, 1, 'white');
      }
      for (const tx of [7, 11]) {
        const lx = tx * TILE + 5;
        b.rect(lx + 2, wallY + 4, 1, 3, 'out');
        b.box(lx, mid + 3, 6, 9, 'lantern');
        b.rect(lx + 1, mid + 4, 1, 7, 'lanternSh');
      }
      signAt(15 * TILE + 4);
      windowPane(b, 2 * TILE + 2, mid + 2, 28, 18);
      break;
    }
    case 'diner': {
      // A hatch to the kitchen behind the cook, and paper tags of the dishes along the wall.
      const x = 6 * TILE + 4;
      b.box(x, mid, 3 * TILE - 8, wallH - 10, 'darkSh');
      b.rect(x + 2, mid + 2, 3 * TILE - 12, 2, 'lampLight');
      for (const [cx, word] of [[168, '豚汁'], [206, '卵焼き'], [250, 'おでん']] as const)
        signBoard(b, signs, measure, cx, mid + 1, word);
      signAt(60);
      break;
    }
    case 'station':
      // Departure boards and the ticket window's sign.
      for (const tx of [4, 12]) {
        const x = tx * TILE;
        b.box(x, mid + 1, 3 * TILE - 4, 20, 'darkSh');
        for (let r = 0; r < 3; r++) {
          b.rect(x + 3, mid + 4 + r * 5, 12, 2, 'gold');
          b.rect(x + 18, mid + 4 + r * 5, 8, 2, r === 1 ? 'top' : 'gold');
          b.rect(x + 29, mid + 4 + r * 5, 11, 2, 'glassHi');
        }
      }
      signAt(9 * TILE + 8);
      break;
    case 'post': {
      signAt(9 * TILE + 8);
      for (const tx of [4, 12]) windowPane(b, tx * TILE + 2, mid + 2, 3 * TILE - 4, 18);
      break;
    }
    case 'shrine': {
      // A rope with white paper zigzags along the wall, and wooden prayer plaques.
      b.rect(2 * TILE, mid, 16 * TILE, 3, 'dirt');
      b.rect(2 * TILE, mid, 16 * TILE, 1, 'dirtSh');
      for (let x = 2 * TILE + 6; x < 18 * TILE; x += 22) {
        b.rect(x, mid + 3, 2, 2, 'white');
        b.rect(x + 1, mid + 5, 2, 2, 'white');
        b.rect(x, mid + 7, 2, 2, 'white');
      }
      for (const tx of [3, 14]) for (let i = 0; i < 3; i++) {
        const x = tx * TILE + i * 9 - 4;
        b.box(x, mid + 10, 8, 7, 'woodHi');
        b.rect(x + 2, mid + 12, 4, 1, 'ink');
        b.rect(x + 2, mid + 14, 3, 1, 'ink');
      }
      signAt(9 * TILE + 8);
      break;
    }
    case 'omiyage':
      signAt(9 * TILE + 8);
      windowPane(b, 4 * TILE + 2, mid + 2, 28, 18);
      windowPane(b, 12 * TILE + 2, mid + 2, 28, 18);
      for (const tx of [7, 11]) {
        const lx = tx * TILE + 5;
        b.rect(lx + 2, wallY + 4, 1, 3, 'out');
        b.box(lx, mid + 3, 6, 9, 'lantern');
        b.rect(lx + 1, mid + 4, 1, 7, 'lanternSh');
      }
      break;
    case 'ryokan': {
      signAt(10 * TILE + 8);
      // The stairs up to the rooms, and the way through to the bath behind its noren.
      const stairs = room.rows.findIndex((row) => row.includes('1'));
      const bath = room.rows.findIndex((row) => row.includes('2'));
      if (stairs >= 0) stairway(b, signs, measure, room.rows[stairs]!.indexOf('1') * TILE, wallY, wallH);
      if (bath >= 0) bathDoor(b, signs, measure, room.rows[bath]!.indexOf('2') * TILE, wallY, wallH);
      // Hanging scrolls either side of the desk.
      for (const tx of [7, 13]) scroll(b, tx * TILE + 4, mid + 1);
      // The entrance: a stone floor to leave your shoes on, with slippers set out on the step.
      const d = room.rows.findIndex((row) => row.includes('D'));
      if (d > 0) {
        const dx = room.rows[d]!.indexOf('D');
        const gy = (d - 1) * TILE;
        b.rect((dx - 1) * TILE, gy, 3 * TILE, TILE, 'stone');
        for (let x = (dx - 1) * TILE; x < (dx + 2) * TILE; x += 8) b.rect(x, gy + 7, 1, 9, 'stoneSh');
        b.rect((dx - 1) * TILE, gy, 3 * TILE, 2, 'woodSh');
        b.rect((dx - 1) * TILE, gy, 3 * TILE, 1, 'out');
        for (const sx of [(dx - 1) * TILE + 2, (dx + 1) * TILE + 4]) {
          b.box(sx, gy - 6, 4, 6, 'roofE');
          b.box(sx + 5, gy - 6, 4, 6, 'roofE');
        }
      }
      break;
    }
    case 'washitsu': {
      // An alcove with a hanging scroll and a vase, and a window on the mountains.
      const ax = 5 * TILE;
      b.rect(ax, wallY + 4, 2 * TILE, wallH - 8, 'creamSh');
      b.rect(ax, wallY + wallH - 6, 2 * TILE, 2, 'wood');
      scroll(b, ax + 10, mid + 1);
      b.box(ax + 24, wallY + wallH - 13, 5, 7, 'roofB');
      b.rect(ax + 26, wallY + wallH - 19, 1, 6, 'leafSh');
      b.rect(ax + 24, wallY + wallH - 20, 2, 2, 'flowerA');
      mountainWindow(b, 10 * TILE + 4, mid + 1, 3 * TILE + 8, 22);
      break;
    }
    case 'onsen':
      fujiMural(b, 2 * TILE, wallY + 4, 16 * TILE, wallH - 8);
      break;
    case 'denki':
      // A wall of TVs all showing the same bright picture, and price cards.
      for (const tx of [3, 6, 13, 16]) {
        const x = tx * TILE - 4;
        b.box(x, mid + 2, 22, 14, 'darkSh');
        b.rect(x + 2, mid + 4, 18, 10, 'glass');
        b.rect(x + 2, mid + 10, 18, 4, 'leaf');
        b.rect(x + 13, mid + 5, 4, 4, 'flowerB');
      }
      signAt(10 * TILE + 8);
      break;
    case 'maidcafe':
      // Bunting across the wall, hearts, and a menu board.
      for (let x = 2 * TILE; x < 18 * TILE; x += 8) {
        b.rect(x, mid, 8, 1, 'out');
        b.shape(x + 1, mid + 1, 6, 5, (i, j) => Math.abs(i - 2.5) <= 3 - j * 0.6, () => ((x / 8) % 2 ? 'flowerA' : 'roofDHi'));
      }
      for (const tx of [3, 15]) {
        heartMark(b, tx * TILE + 4, mid + 9);
        heartMark(b, tx * TILE + 12, mid + 12);
      }
      b.box(12 * TILE + 4, mid + 7, 16, 12, 'chalk');
      for (let i = 0; i < 3; i++) b.rect(12 * TILE + 7, mid + 10 + i * 3, 10, 1, 'white');
      signAt(9 * TILE + 8);
      break;
    case 'arcade':
      // Neon strips along the wall, and the prize counter's sign.
      for (let x = 2 * TILE; x < 18 * TILE; x += 2) {
        b.set(x, mid + 1, (x / 2) % 3 === 0 ? 'flowerA' : (x / 2) % 3 === 1 ? 'roofBHi' : 'gold');
        b.set(x + 1, wallY + wallH - 7, (x / 2) % 2 ? 'roofCHi' : 'roofDHi');
      }
      signAt(9 * TILE + 8);
      break;
    case 'home': {
      windowPane(b, 7 * TILE + 6, mid + 3, 30, 18);
      // A wall clock and a calendar.
      const cx = 12 * TILE + 8;
      b.shape(cx - 5, mid + 4, 11, 11, (x, y) => (x - 5) ** 2 + (y - 5) ** 2 <= 25, () => 'white');
      b.rect(cx, mid + 6, 1, 4, 'out');
      b.rect(cx, mid + 9, 3, 1, 'out');
      b.box(6 * TILE + 4, mid + 3, 10, 13, 'white');
      b.rect(6 * TILE + 5, mid + 4, 8, 3, 'roofA');
      for (const d of room.decor ?? []) if (d.kind === 'wall') WALL_DECOR[d.id]?.(b, mid);
      break;
    }
  }
  void theme;
}
