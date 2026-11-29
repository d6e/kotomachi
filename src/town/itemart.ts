// Pictures of the things you can own: keepsakes on the shelf, furniture and rugs for your
// room, and the small icons the catalog and shelf screens show. All original art.
import { TILE } from './map.ts';
import type { Role } from './palette.ts';
import { Buf, hash } from './pixels.ts';
import { ROOM_COLS, ROOM_ROWS } from './rooms.ts';
import { photoMini } from './memoryart.ts';

const W = ROOM_COLS * TILE;
const H = ROOM_ROWS * TILE;

export type Mini = (b: Buf, x: number, base: number) => void;
export const genericKeepsake: Mini = (b, x, base) => b.box(x + 1, base - 5, 5, 5, 'gold');
/** Things for the shelf are 6px wide (7 at most) and stand on a shelf line at y = base. Keepsakes first, then everyday things. */
export const KEEPSAKE_ART: Record<string, Mini> = {
  // Photos from the first outing with each friend.
  ...Object.fromEntries((['yuki', 'tanaka', 'mori', 'server', 'kobayashi'] as const).map((f) => [`photo_${f}`, photoMini(f)])),
  // The diner regulars' thank-yous.
  minicar: (b, x, base) => {
    b.box(x, base - 4, 7, 3, 'stripe2');
    b.rect(x + 2, base - 6, 3, 2, 'stripe2');
    b.set(x + 3, base - 5, 'glass');
    b.set(x + 1, base - 1, 'out');
    b.set(x + 5, base - 1, 'out');
  },
  hashioki: (b, x, base) => {
    b.box(x, base - 3, 6, 3, 'white');
    b.set(x + 1, base - 4, 'white');
    b.set(x + 4, base - 4, 'white');
    b.set(x + 2, base - 2, 'eye');
    b.set(x + 4, base - 2, 'eye');
  },
  yunomi: (b, x, base) => {
    b.box(x + 1, base - 6, 5, 6, 'trunk');
    b.rect(x + 2, base - 5, 3, 1, 'woodHi');
    b.rect(x + 2, base - 3, 3, 1, 'trunkSh');
  },
  nigaoe: (b, x, base) => {
    b.box(x, base - 7, 6, 7, 'white');
    b.rect(x + 2, base - 6, 2, 1, 'hair');
    b.rect(x + 2, base - 5, 2, 2, 'skin');
    b.rect(x + 1, base - 3, 4, 2, 'top');
  },
  mug: (b, x, base) => {
    b.box(x + 1, base - 5, 4, 5, 'white');
    b.rect(x + 5, base - 4, 1, 2, 'out');
    b.rect(x + 2, base - 4, 2, 1, 'top');
  },
  plant: (b, x, base) => {
    b.box(x + 1, base - 3, 5, 3, 'planter');
    b.rect(x + 1, base - 6, 5, 3, 'leaf');
    b.set(x + 2, base - 6, 'leafHi');
  },
  recipe: (b, x, base) => {
    b.box(x, base - 6, 6, 6, 'sign');
    b.rect(x + 1, base - 4, 4, 1, 'ink');
    b.rect(x + 1, base - 2, 3, 1, 'ink');
  },
  stamp: (b, x, base) => {
    b.box(x, base - 6, 6, 6, 'white');
    b.rect(x + 1, base - 5, 4, 4, 'postRed');
    b.set(x + 2, base - 4, 'gold');
  },
  daibutsu: (b, x, base) => {
    b.box(x + 1, base - 3, 5, 3, 'roofC');
    b.box(x + 2, base - 6, 3, 3, 'roofC');
    b.set(x + 3, base - 5, 'roofCHi');
  },
  omamori: (b, x, base) => {
    b.box(x + 1, base - 6, 4, 6, 'roofG');
    b.rect(x + 2, base - 4, 2, 1, 'gold');
  },
  // A picture postcard of the sea, leaning against the back.
  ehagaki: (b, x, base) => {
    b.box(x, base - 5, 7, 5, 'white');
    b.rect(x + 1, base - 4, 5, 1, 'glass');
    b.rect(x + 1, base - 3, 5, 1, 'water');
    b.set(x + 4, base - 4, 'flowerB');
  },
  // A round glass bowl with the goldfish from the festival in it.
  kingyo: (b, x, base) => {
    b.shape(x, base - 6, 7, 6, (i, j) => (i - 3) ** 2 + (j - 3.2) ** 2 <= 10.5, (_i, j) => (j < 2 ? 'glassHi' : 'water'));
    b.rect(x + 2, base - 3, 2, 1, 'top');
    b.set(x + 4, base - 3, 'topSh');
  },
  // From the cafe: cups to go, each with its own sleeve.
  coffee: cup('trunk'),
  latte: cup('cream'),
  koucha: cup('roofA'),
  cocoa: cup('hairSh'),
  // From the konbini.
  onigiri: (b, x, base) => {
    const half = [1, 2, 2, 3, 3, 3];
    b.shape(x, base - 6, 7, 6, (i, j) => j >= 0 && j < 6 && Math.abs(i - 3) <= half[j]!, (i, j) => (j === 1 && i === 2 ? 'grey' : 'white'));
    b.rect(x + 2, base - 2, 3, 1, 'dark');
  },
  ocha: bottle('top2', 'top2Sh'),
  mizu: bottle('roofB', 'glassHi'),
  gyunyu: (b, x, base) => {
    b.box(x + 1, base - 5, 5, 5, 'white');
    b.rect(x + 2, base - 3, 3, 1, 'roofB');
    b.rect(x + 2, base - 6, 3, 1, 'out');
  },
  bento: (b, x, base) => {
    b.box(x, base - 4, 7, 4, 'white');
    b.rect(x + 1, base - 3, 2, 2, 'roofA');
    b.rect(x + 4, base - 3, 2, 2, 'leaf');
    b.rect(x, base - 5, 7, 1, 'out');
  },
  aisu: (b, x, base) => {
    b.rect(x + 2, base - 3, 3, 1, 'roofF');
    b.rect(x + 2, base - 2, 3, 1, 'roofFSh');
    b.set(x + 3, base - 2, 'roofF');
    b.set(x + 3, base - 1, 'roofFSh');
    b.shape(x + 1, base - 7, 5, 4, (i, j) => (i - 2) ** 2 + (j - 2.5) ** 2 <= 5.5, (i, j) => (j < 1 || (j === 1 && i < 2) ? 'white' : 'flowerA'));
  },
  // An open umbrella, propped up.
  kasa: (b, x, base) => {
    b.rect(x + 2, base - 7, 3, 1, 'out');
    b.set(x + 1, base - 6, 'out');
    b.rect(x + 2, base - 6, 3, 1, 'roofB');
    b.set(x + 2, base - 6, 'roofBHi');
    b.set(x + 5, base - 6, 'out');
    b.set(x, base - 5, 'out');
    b.rect(x + 1, base - 5, 5, 1, 'roofB');
    b.set(x + 1, base - 5, 'roofBHi');
    b.set(x + 6, base - 5, 'out');
    b.rect(x, base - 4, 7, 1, 'out');
    b.rect(x + 3, base - 3, 1, 3, 'out');
    b.set(x + 2, base - 1, 'out');
  },
  denchi: (b, x, base) => {
    for (const dx of [1, 4]) {
      b.box(x + dx, base - 5, 2, 5, 'dark');
      b.set(x + dx, base - 6, 'gold');
      b.rect(x + dx, base - 3, 2, 1, 'gold');
    }
  },
  nikuman: (b, x, base) => {
    b.shape(x, base - 5, 7, 5, (i, j) => (i - 3) ** 2 / 12 + (j - 5) ** 2 / 25 <= 1, (_i, j) => (j < 1 ? 'grey' : 'white'));
    b.set(x + 3, base - 5, 'greySh');
    b.rect(x + 1, base - 1, 5, 1, 'greySh');
  },
  // From the pharmacy: boxes in their own colours, and a little bottle of eye drops.
  kazegusuri: medBox('roofB'),
  zutsuyaku: medBox('roofD'),
  ichoyaku: medBox('top2'),
  sekidome: medBox('roofC'),
  genetsuzai: medBox('roofA'),
  megusuri: (b, x, base) => {
    b.box(x + 2, base - 5, 3, 5, 'glass');
    b.rect(x + 2, base - 6, 3, 1, 'roofB');
    b.set(x + 3, base - 7, 'roofB');
  },
  // From the post office and the station.
  kitte: (b, x, base) => {
    b.box(x, base - 6, 7, 6, 'white');
    const c: Role[] = ['postRed', 'roofB', 'top2', 'gold'];
    c.forEach((r, i) => b.rect(x + 1 + (i % 2) * 3, base - 5 + Math.floor(i / 2) * 2, 2, 1, r));
  },
  nimotsu: (b, x, base) => {
    b.box(x, base - 5, 7, 5, 'dirt');
    b.rect(x + 3, base - 4, 1, 3, 'pathHi');
    b.rect(x + 1, base - 2, 5, 1, 'dirtSh');
  },
  kippu: (b, x, base) => {
    b.box(x, base - 4, 7, 4, 'stationWall');
    b.rect(x + 1, base - 3, 5, 1, 'roofB');
    b.set(x + 5, base - 2, 'ink');
  },
  // From the ryokan in 箱根: the tenugui from your room, folded; a wood mosaic box; a box of hot-spring buns.
  tenugui: (b, x, base) => {
    b.box(x, base - 4, 7, 4, 'noren');
    b.rect(x + 1, base - 3, 1, 1, 'white');
    b.rect(x + 3, base - 2, 1, 1, 'white');
    b.rect(x + 5, base - 3, 1, 1, 'white');
  },
  // From the crane game in 秋葉原: a cat plushie and a dog plushie.
  nuigurumi_neko: (b, x, base) => {
    b.box(x, base - 6, 7, 6, 'grey');
    b.set(x, base - 7, 'out');
    b.set(x + 6, base - 7, 'out');
    b.set(x + 2, base - 4, 'eye');
    b.set(x + 4, base - 4, 'eye');
    b.set(x + 3, base - 3, 'blush');
  },
  nuigurumi_inu: (b, x, base) => {
    b.box(x, base - 6, 7, 6, 'dirt');
    b.rect(x - 1, base - 6, 2, 3, 'dirtSh');
    b.rect(x + 6, base - 6, 2, 3, 'dirtSh');
    b.set(x + 2, base - 4, 'eye');
    b.set(x + 4, base - 4, 'eye');
    b.set(x + 3, base - 3, 'out');
  },
  // Out of the capsule machines in 秋葉原: a beckoning cat, a tiny sushi, a little train.
  gacha_maneki: (b, x, base) => {
    b.box(x + 1, base - 6, 5, 6, 'white');
    b.rect(x + 5, base - 8, 2, 3, 'white');
    b.set(x + 6, base - 8, 'out');
    b.rect(x + 2, base - 3, 3, 1, 'roofA');
    b.set(x + 3, base - 2, 'gold');
  },
  gacha_sushi: (b, x, base) => {
    b.box(x, base - 3, 7, 3, 'white');
    b.box(x, base - 5, 7, 3, 'roofF');
    b.rect(x + 1, base - 4, 5, 1, 'roofFHi');
  },
  gacha_densha: (b, x, base) => {
    b.box(x, base - 5, 7, 4, 'white');
    b.rect(x + 1, base - 4, 5, 1, 'glass');
    b.rect(x + 1, base - 2, 5, 1, 'top2');
    b.set(x + 1, base - 1, 'out');
    b.set(x + 5, base - 1, 'out');
  },
  yosegi: (b, x, base) => {
    b.box(x, base - 5, 7, 5, 'woodHi');
    b.rect(x + 1, base - 4, 1, 1, 'trunkSh');
    b.rect(x + 3, base - 4, 1, 1, 'trunkSh');
    b.rect(x + 5, base - 4, 1, 1, 'trunkSh');
    b.rect(x + 2, base - 3, 1, 1, 'wood');
    b.rect(x + 4, base - 3, 1, 1, 'wood');
    b.rect(x + 1, base - 2, 5, 1, 'woodSh');
  },
  manju: (b, x, base) => {
    b.box(x, base - 3, 7, 3, 'white');
    b.shape(x + 1, base - 5, 2, 2, () => true, () => 'dirt');
    b.shape(x + 4, base - 5, 2, 2, () => true, () => 'dirt');
  },
  // From the souvenir shop in 鎌倉: a box of sweets tied with a ribbon.
  okashi: (b, x, base) => {
    b.box(x, base - 4, 7, 4, 'roofG');
    b.rect(x + 3, base - 4, 1, 4, 'gold');
    b.rect(x + 2, base - 5, 3, 1, 'gold');
  },
};

function cup(sleeve: Role): Mini {
  return (b, x, base) => {
    b.box(x + 1, base - 5, 5, 5, 'white');
    b.rect(x + 2, base - 3, 3, 2, sleeve);
    b.rect(x + 1, base - 6, 5, 1, 'out');
    b.set(x + 3, base - 7, 'out');
  };
}

function bottle(cap: Role, label: Role): Mini {
  return (b, x, base) => {
    b.box(x + 1, base - 5, 5, 5, 'glass');
    b.set(x + 2, base - 4, 'glassHi');
    b.rect(x + 2, base - 3, 3, 1, label);
    b.rect(x + 2, base - 6, 3, 1, 'out');
    b.rect(x + 2, base - 7, 3, 1, cap);
  };
}

function medBox(colour: Role): Mini {
  return (b, x, base) => {
    b.box(x, base - 6, 7, 6, 'white');
    b.rect(x + 1, base - 5, 5, 3, colour);
    b.set(x + 3, base - 5, 'white');
    b.rect(x + 2, base - 4, 3, 1, 'white');
    b.set(x + 3, base - 3, 'white');
  };
}

type Piece = (b: Buf, x: number, y: number) => void;
/** Furniture that stands on the floor, on its own tile at (x, y). */
export const FLOOR_DECOR: Record<string, Piece> = {
  hondana: (b, x, y) => {
    b.ellipseShadow(x + 8, y + 15, 7, 1.5);
    b.box(x, y - 8, TILE, 23, 'woodSh');
    const spines: Role[] = ['roofB', 'roofA', 'top2', 'stripe2', 'roofD', 'white', 'navy'];
    for (let s = 0; s < 3; s++) {
      const sy = y - 6 + s * 7;
      b.rect(x + 1, sy, TILE - 2, 6, 'wood');
      for (let i = 0; i < 6; i++) {
        const h = 3 + Math.floor(hash(x + i, s, 9) * 3);
        b.rect(x + 2 + i * 2, sy + 6 - h, 2, h, spines[(i + s * 3) % spines.length]!);
      }
      b.rect(x + 1, sy + 6, TILE - 2, 1, 'out');
    }
  },
  kingyo: (b, x, y) => {
    b.ellipseShadow(x + 8, y + 15, 6, 1.5);
    b.box(x + 3, y + 7, 10, 8, 'wood');
    b.rect(x + 4, y + 8, 8, 1, 'woodHi');
    b.shape(x + 2, y - 5, 12, 12, (px, py) => (px - 5.5) ** 2 + (py - 6) ** 2 <= 30 && py > 1, (px, py) => (py < 4 ? 'glassHi' : px + py < 9 ? 'waterHi' : 'water'));
    b.rect(x + 5, y + 1, 3, 2, 'lantern');
    b.set(x + 8, y + 2, 'lantern');
    b.set(x + 9, y - 1, 'waterHi');
  },
  lamp: (b, x, y) => {
    b.ellipseShadow(x + 8, y + 15, 5, 1.5);
    b.box(x + 4, y + 11, 8, 4, 'woodSh');
    b.rect(x + 7, y - 2, 2, 13, 'lamp');
    b.shape(x + 2, y - 10, 12, 9, (px, py) => px >= Math.max(0, 3 - py / 2) && px <= Math.min(11, 8 + py / 2) && py >= 0 && py < 9, (_px, py) => (py < 3 ? 'lampLight' : 'cream'));
  },
  guitar: (b, x, y) => {
    b.ellipseShadow(x + 8, y + 15, 5, 1.5);
    b.rect(x + 9, y - 10, 2, 14, 'trunkSh');
    b.rect(x + 8, y - 12, 4, 3, 'out');
    b.shape(x + 3, y + 1, 12, 14, (px, py) => ((px - 5.5) / 5.5) ** 2 + ((py - (py < 6 ? 4 : 8.5)) / (py < 6 ? 4 : 5)) ** 2 <= 1, (px) => (px < 4 ? 'roofFHi' : 'roofF'));
    b.rect(x + 7, y + 7, 3, 3, 'out');
    b.rect(x + 7, y + 12, 3, 1, 'trunkSh');
  },
  tv: (b, x, y) => {
    b.ellipseShadow(x + 8, y + 15, 7, 1.5);
    b.box(x + 1, y + 6, 14, 9, 'wood');
    b.rect(x + 2, y + 7, 12, 1, 'woodHi');
    b.box(x, y - 7, TILE, 13, 'dark');
    b.rect(x + 2, y - 5, 12, 9, 'glassSh');
    b.rect(x + 3, y - 4, 4, 2, 'glassHi');
    b.rect(x + 7, y + 6, 2, 1, 'out');
  },
};

/** Hung on the back wall; mid is the wall's upper band. */
export const WALL_DECOR: Record<string, (b: Buf, mid: number) => void> = {
  furin: (b, mid) => {
    const x = 9 * TILE;
    b.rect(x + 1, mid + 1, 1, 4, 'out');
    b.shape(x - 2, mid + 4, 7, 5, (px, py) => py < 5 && Math.abs(px - 3) <= 1 + py, (px) => (px < 3 ? 'glassHi' : 'glass'));
    b.rect(x + 1, mid + 9, 1, 2, 'out');
    b.box(x, mid + 11, 3, 6, 'flowerA');
  },
  kakejiku: (b, mid) => {
    const x = 11 * TILE + 3;
    b.rect(x - 1, mid - 1, 12, 2, 'trunkSh');
    b.box(x, mid + 1, 10, 22, 'sign');
    b.rect(x + 4, mid + 4, 2, 9, 'ink');
    b.rect(x + 3, mid + 7, 4, 1, 'ink');
    b.rect(x + 3, mid + 15, 2, 2, 'postRed');
    b.rect(x - 1, mid + 22, 12, 2, 'trunkSh');
  },
};

/** Laid on the rug around the low table. */
export const RUG_DECOR: Record<string, (b: Buf) => void> = {
  zabuton: (b) => {
    for (const [x, y] of [[9 * TILE + 3, 6 * TILE + 5], [10 * TILE + 3, 8 * TILE + 1]] as const) {
      b.box(x, y, 11, 9, 'roofD');
      b.rect(x + 1, y + 1, 9, 2, 'roofDHi');
      b.set(x + 5, y + 4, 'gold');
    }
  },
};

function crop(src: Buf, x0: number, y0: number, w: number, h: number): Buf {
  const out = new Buf(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      const sy = y0 + y;
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      out.px[y * w + x] = src.px[sy * src.w + sx]!;
      out.sh[y * w + x] = src.sh[sy * src.w + sx]!;
    }
  return out;
}

/** A small picture of a catalog item, or of something you have, for the catalog, the shelf and your things. */
export function itemIcon(id: string, kind: 'floor' | 'wall' | 'rug' | 'keepsake'): Buf {
  const big = new Buf(W, H);
  if (kind === 'floor') {
    FLOOR_DECOR[id]?.(big, 4, 14);
    return crop(big, 0, 0, 24, 32);
  }
  if (kind === 'wall') {
    WALL_DECOR[id]?.(big, 6);
    return id === 'furin' ? crop(big, 9 * TILE - 10, 0, 24, 32) : crop(big, 11 * TILE - 4, 0, 24, 32);
  }
  if (kind === 'rug') {
    RUG_DECOR[id]?.(big);
    return crop(big, 9 * TILE - 3, 6 * TILE - 6, 24, 32);
  }
  (KEEPSAKE_ART[id] ?? genericKeepsake)(big, 3, 10);
  return crop(big, 0, 0, 12, 12);
}
