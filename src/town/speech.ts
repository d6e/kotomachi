// What people say and what the signs say, lettered crisply over the pixel art: speech
// bubbles with furigana, the closed plates on shop doors, sign lettering, and the small
// bubble that names what Space would do. It keeps the bubbles on screen and where each
// tappable word is, so a tap on one can look it up.

import { plate, SIGN_TEXT, type SignSpot } from './art.ts';
import { BUILDINGS, TILE, VIEW_W } from './map.ts';
import { UI } from './palette.ts';
import { toCanvas } from './pixels.ts';
import type { Said, TownHooks } from './types.ts';

export const FONT = '"Hiragino Maru Gothic ProN", "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", "IPAPGothic", "Meiryo", sans-serif';

/** How long a speech bubble stays up, in seconds. */
const SAY_FOR = 3.6;

interface Bubble {
  said: Said;
  /** Seconds left on screen. */
  t: number;
  life: number;
  /** World pixels just above the speaker's head. */
  at: () => { x: number; y: number };
  /** Who's talking, so they don't talk over themselves. */
  who: string;
  /** Thinking to themselves rather than saying it: a trail of dots instead of a tail. */
  thought: boolean;
}

/** A tappable word on screen, in world pixels. */
export interface WordRect {
  word: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Speech {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly hooks: TownHooks;
  private readonly scale: () => number;
  private bubbles: Bubble[] = [];
  /** Words in the speech bubbles on screen, by lemma, for looking them up on a tap. */
  bubbleRects: { lemma: string; x: number; y: number; w: number; h: number }[] = [];
  private plates = new Map<string, { img: HTMLCanvasElement; w: number; h: number }>();
  /** The closed plates on screen, for looking up their word on a tap. */
  plateRects: WordRect[] = [];

  /** Draws on the full-size canvas, at the zoom `scale` gives. */
  constructor(ctx: CanvasRenderingContext2D, hooks: TownHooks, scale: () => number) {
    this.ctx = ctx;
    this.hooks = hooks;
    this.scale = scale;
  }

  private get k(): number {
    return this.scale();
  }

  private font(px: number): string {
    return `bold ${Math.round(px * this.k)}px ${FONT}`;
  }

  /** Take every bubble down. */
  clear(): void {
    this.bubbles = [];
  }

  /**
   * Put up a line over someone, replacing what they (or any passer-by) were saying. Two at
   * most. A thought only goes up when there's room, so it never pushes out someone talking.
   */
  add(who: string, at: () => { x: number; y: number }, said: Said, opts: { thought?: boolean } = {}): boolean {
    const others = this.bubbles.filter((b) => b.who !== who && !(who.startsWith('passer:') && b.who.startsWith('passer:')));
    if (opts.thought && others.length >= 2) return false;
    this.bubbles = others;
    this.bubbles.push({ said, t: SAY_FOR, life: SAY_FOR, at, who, thought: !!opts.thought });
    if (this.bubbles.length > 2) this.bubbles.shift();
    return true;
  }

  /** Whether someone has a bubble up right now. */
  saying(who: string): boolean {
    return this.bubbles.some((b) => b.who === who);
  }

  tick(dt: number): void {
    for (const b of this.bubbles) b.t -= dt;
    this.bubbles = this.bubbles.filter((b) => b.t > 0);
  }

  /** Whether a passer-by is talking right now. */
  get passerTalking(): boolean {
    return this.bubbles.some((b) => b.who.startsWith('passer:'));
  }

  private plateFor(word: string, measure: (text: string, px?: number) => number): { img: HTMLCanvasElement; w: number; h: number } {
    let p = this.plates.get(word);
    if (!p) {
      const made = plate(measure(word, 7));
      p = { img: toCanvas(made.buf), w: made.w, h: made.h };
      this.plates.set(word, p);
    }
    return p;
  }

  /** Hang a closed plate on each shut shop door, into the low-res canvas. Returns them for lettering. */
  doorPlates(g: CanvasRenderingContext2D, cam: number, measure: (text: string, px?: number) => number): { text: string; x: number; y: number; w: number; h: number }[] {
    const plates: { text: string; x: number; y: number; w: number; h: number }[] = [];
    this.plateRects = [];
    for (const b of BUILDINGS) {
      if (!b.door || b.door.place === 'home' || this.hooks.isOpen(b.door.place)) continue;
      const word = '準備中';
      const pl = this.plateFor(word, measure);
      const x = b.door.tx * TILE + TILE / 2 - Math.floor(pl.w / 2);
      const y = b.y + 54;
      g.drawImage(pl.img, x - cam, y);
      plates.push({ text: this.hooks.sign(word).text, x, y: y + 2, w: pl.w, h: pl.h });
      this.plateRects.push({ word, x, y: y + 2, w: pl.w, h: pl.h });
    }
    return plates;
  }

  /** Letter the closed plates' word on the full-size canvas. */
  letterPlates(plates: { text: string; x: number; y: number; w: number; h: number }[], cam: number): void {
    const c = this.ctx;
    const k = this.k;
    for (const pl of plates) {
      c.font = this.font(7);
      c.fillStyle = UI.closed;
      c.fillText(pl.text, (pl.x + pl.w / 2 - cam) * k, (pl.y + pl.h / 2 + 0.5) * k);
    }
  }

  /** Speech bubbles: the line in crisp text with furigana where it's still shown, due words in orange. */
  drawBubbles(cam: number): void {
    this.bubbleRects = [];
    const c = this.ctx;
    const k = this.k;
    for (const b of this.bubbles) {
      const at = b.at();
      const ax = at.x - cam;
      if (ax < -40 || ax > VIEW_W + 40) continue;
      const ruby = b.said.words.some((w) => w.parts.some((p) => p.rt));
      const main = 7;
      c.font = this.font(main);
      const widths = b.said.words.map((w) => w.parts.reduce((n, p) => n + c.measureText(p.text).width, 0));
      const textW = widths.reduce((a, n) => a + n, 0);
      const pad = 5 * k;
      const w = textW + pad * 2;
      const h = (ruby ? 18 : 12) * k;
      const bx = Math.max(2 * k, Math.min(VIEW_W * k - w - 2 * k, ax * k - w / 2));
      const by = at.y * k - h - 4 * k;
      const fadeIn = Math.min(1, (b.life - b.t) / 0.15);
      const fadeOut = Math.min(1, b.t / 0.3);
      c.globalAlpha = Math.min(fadeIn, fadeOut);
      c.beginPath();
      c.roundRect(bx, by, w, h, 4 * k);
      c.fillStyle = UI.box;
      c.fill();
      c.lineWidth = 1.5 * k;
      c.strokeStyle = UI.border;
      c.stroke();
      const tip = Math.max(bx + 5 * k, Math.min(bx + w - 5 * k, ax * k));
      if (b.thought) {
        // A thought trails off in two little bubbles instead of pointing.
        for (const [dy, r] of [[2.2, 1.6], [5, 1]] as const) {
          c.beginPath();
          c.arc(tip + (dy > 3 ? 1 : 0) * k, by + h + dy * k, r * k, 0, Math.PI * 2);
          c.fillStyle = UI.box;
          c.fill();
          c.lineWidth = 1 * k;
          c.strokeStyle = UI.border;
          c.stroke();
        }
      } else {
        c.beginPath();
        c.moveTo(tip - 3 * k, by + h);
        c.lineTo(tip + 3 * k, by + h);
        c.lineTo(tip, by + h + 3.5 * k);
        c.closePath();
        c.fillStyle = UI.border;
        c.fill();
      }
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      const baseY = by + h - 6 * k;
      let x = bx + pad;
      b.said.words.forEach((word, i) => {
        const colour = word.due ? UI.accent : UI.ink;
        const x0 = x;
        for (const part of word.parts) {
          c.font = this.font(main);
          const pw = c.measureText(part.text).width;
          c.fillStyle = colour;
          c.fillText(part.text, x, baseY + 0.5 * k);
          if (part.rt) {
            c.font = this.font(4.2);
            c.textAlign = 'center';
            c.fillText(part.rt, x + pw / 2, baseY - 6.6 * k);
            c.textAlign = 'left';
          }
          x += pw;
        }
        if (word.due) {
          // A dotted underline marks a word that's due for review.
          c.fillStyle = UI.accent;
          for (let ux = x0; ux < x - k; ux += 2 * k) c.fillRect(ux, baseY + 4.6 * k, k, 0.8 * k);
        }
        if (word.lemma) this.bubbleRects.push({ lemma: word.lemma, x: x0 / k + cam, y: by / k, w: widths[i]! / k, h: h / k });
      });
      c.globalAlpha = 1;
    }
  }

  letterSigns(signs: SignSpot[], cam: number): void {
    const c = this.ctx;
    const k = this.k;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const s of signs) {
      if (s.x + s.w < cam || s.x > cam + VIEW_W) continue;
      const info = this.hooks.sign(s.word);
      const cx = (s.x + s.w / 2 - cam) * k;
      const small = (s.size ?? SIGN_TEXT) < SIGN_TEXT;
      c.font = this.font(s.size ?? SIGN_TEXT);
      c.fillStyle = UI.ink;
      c.fillText(info.text, cx, (s.y + s.h / 2) * k);
      if (info.furigana) {
        c.font = this.font(small ? 4.5 : 5.5);
        const fw = c.measureText(info.furigana).width + 4 * k;
        const ph = small ? 6.5 : 8;
        this.pill(cx - fw / 2, (s.y - ph - 1) * k, fw, ph * k, UI.box, UI.ink);
        c.fillStyle = UI.ink;
        c.fillText(info.furigana, cx, (s.y - 1 - ph / 2) * k);
      }
    }
  }

  private pill(x: number, y: number, w: number, h: number, fill: string, stroke: string): void {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, h, h / 2);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = Math.max(1, this.k / 2);
    c.strokeStyle = stroke;
    c.stroke();
  }

  /** A small rounded box in the dialogue frame's colours, pointing down at (x, y). */
  bubble(text: string, x: number, y: number): void {
    const c = this.ctx;
    const k = this.k;
    c.font = this.font(7);
    const w = c.measureText(text).width + 10 * k;
    const h = 12 * k;
    const bx = Math.max(2 * k, Math.min(VIEW_W * k - w - 2 * k, x * k - w / 2));
    const by = y * k - h - 3 * k;
    c.beginPath();
    c.roundRect(bx, by, w, h, 3 * k);
    c.fillStyle = UI.box;
    c.fill();
    c.lineWidth = 1.5 * k;
    c.strokeStyle = UI.border;
    c.stroke();
    c.beginPath();
    c.moveTo(x * k - 3 * k, by + h);
    c.lineTo(x * k + 3 * k, by + h);
    c.lineTo(x * k, by + h + 3 * k);
    c.closePath();
    c.fillStyle = UI.border;
    c.fill();
    c.fillStyle = UI.ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, bx + w / 2, by + h / 2 + 0.5 * k);
  }
}
