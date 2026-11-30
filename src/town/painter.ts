// Draws the town: the street at 1x into a small canvas, scaled up by a whole number onto
// the visible canvas, with the festival, the place you're inside, and everyone in it. It
// keeps the canvases, the zoom and the camera, and every picture it has drawn once
// (the street, rooms, sprites). The Town hands it a view of how things stand each frame.

import { Ambient } from './ambient.ts';
import { drawWorld, SIGN_TEXT, type Lit, type SignSpot } from './art.ts';
import { drawFestival, keeperAt } from './festart.ts';
import type { StreetLife } from './life.ts';
import { STALLS, TILE, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './map.ts';
import type { Role } from './palette.ts';
import { Buf, toCanvas } from './pixels.ts';
import { drawRoom } from './roomart.ts';
import { staffSpot, type RoomDef, type Scene } from './rooms.ts';
import { FONT, Speech } from './speech.ts';
import { KEY, PASSERS, PLAYER, PLAYER_YUKATA, STAFF, walkFrames, type CharacterArt } from './sprites.ts';
import { dogFrame, DOG_KEY } from './walkers.ts';
import { drawArea } from './tripart.ts';
import type { Actor, TownHooks, Weather } from './types.ts';

/** Sprites stand a little up into the tile above, so they look like they're on the ground. */
export const SPRITE_LIFT = 4;

/** Someone to draw besides you: one of the townsfolk, a customer, or the dog. */
export interface Figure {
  /** For caching their frames: the same name always has the same art and colours. */
  name: string;
  art: CharacterArt | 'dog';
  key: Record<string, Role>;
  a: Actor;
  /** The umbrella's colour when it rains. */
  brolly: Role;
  /** Sitting down: on a chair, a stool or a bench, so their feet don't show. */
  sit?: boolean;
}

/** How the town stands this frame, as the Town sees it. */
export interface TownView {
  /** The place you're inside (or on a trip), or null on the street. */
  room: RoomDef | null;
  player: Actor;
  /** Everyone else in this scene: the townsfolk, customers, the dog. */
  people: Figure[];
  life: StreetLife;
  weather: Weather;
  festival: boolean;
  outfit: 'clothes' | 'yukata';
  minutes: number;
  /** Seconds since the town started, for bobbing and flapping. */
  time: number;
  /** Reduced motion is on. */
  still: boolean;
  /** How dark the fade through a door still is, from 1 down to 0. */
  fade: number;
  /** What Space would do, for the bubble over your head, or null. */
  hint: string | null;
}

export class Painter {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly low: HTMLCanvasElement;
  private readonly lctx: CanvasRenderingContext2D;
  private readonly hooks: TownHooks;
  private readonly roomDef: (place: Scene) => RoomDef;
  readonly ambient = new Ambient();
  readonly speech: Speech;
  /** Whole-number zoom from world pixels to canvas pixels. */
  private k = 3;
  /** The world x at the left edge of the screen, and the world y at its top. */
  camX = 0;
  camY = 0;
  private world: HTMLCanvasElement | null = null;
  /** The street's signs, for tapping. */
  signs: SignSpot[] = [];
  private windows: Lit[] = [];
  private fest: { base: HTMLCanvasElement; front: HTMLCanvasElement; signs: SignSpot[]; lanterns: { x: number; y: number }[] } | null = null;
  private rooms = new Map<Scene, { base: HTMLCanvasElement; front: HTMLCanvasElement; signs: SignSpot[] }>();
  private sprites = new Map<string, HTMLCanvasElement>();
  private shadowImg: HTMLCanvasElement | null = null;

  constructor(canvas: HTMLCanvasElement, hooks: TownHooks, roomDef: (place: Scene) => RoomDef) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.low = document.createElement('canvas');
    this.low.width = VIEW_W;
    this.low.height = VIEW_H;
    this.lctx = this.low.getContext('2d')!;
    this.hooks = hooks;
    this.roomDef = roomDef;
    this.speech = new Speech(ctx, hooks, () => this.k);
    this.resize();
  }

  /** The festival's signs, once its art is drawn, for tapping. */
  get festSigns(): SignSpot[] {
    return this.fest?.signs ?? [];
  }

  /** Forget a place's drawn art, so it's drawn again next time (its furniture changed). */
  forgetRoom(place: Scene): void {
    this.rooms.delete(place);
  }

  /** Pick a whole-number zoom that fills the canvas's on-screen size. */
  resize(): void {
    const css = this.canvas.clientWidth || VIEW_W * 3;
    const dpr = globalThis.devicePixelRatio || 1;
    const k = Math.max(1, Math.round((css * dpr) / VIEW_W));
    if (k !== this.k || this.canvas.width !== VIEW_W * k) {
      this.k = k;
      this.canvas.width = VIEW_W * k;
      this.canvas.height = VIEW_H * k;
    }
  }

  readonly measure = (text: string, px = SIGN_TEXT): number => {
    const g = this.lctx;
    g.font = `bold ${px * 8}px ${FONT}`;
    return g.measureText(text).width / 8;
  };

  private buildWorld(): void {
    const w = drawWorld((t) => this.measure(t));
    this.world = toCanvas(w.buf);
    this.signs = w.signs;
    this.windows = w.windows;
  }

  private festArt(): NonNullable<Painter['fest']> {
    if (!this.fest) {
      const f = drawFestival((t) => this.measure(t));
      this.fest = { base: toCanvas(f.base), front: toCanvas(f.front), signs: f.signs, lanterns: f.lanterns };
    }
    return this.fest;
  }

  private sprite(name: string, art: CharacterArt | 'dog', a: Actor, skin: Record<string, Role> = KEY): { img: HTMLCanvasElement; lift: number } {
    // Show a stepping frame through the first half of each step, alternating feet.
    const frame = a.dest && a.t < 0.55 ? (a.steps % 2 ? 1 : 3) : 0;
    if (art === 'dog') {
      const d = dogFrame(a.dir, frame !== 0);
      const key = `dog:${a.dir}:${frame !== 0}`;
      let img = this.sprites.get(key);
      if (!img) {
        const b = new Buf(16, 16);
        b.sprite(d.rows, 0, 0, DOG_KEY, d.flip);
        img = toCanvas(b);
        this.sprites.set(key, img);
      }
      return { img, lift: frame ? 1 : 0 };
    }
    const key = `${name}:${a.dir}:${frame}`;
    const f = walkFrames(art, a.dir)[frame]!;
    let img = this.sprites.get(key);
    if (!img) {
      const b = new Buf(16, 16);
      b.sprite(f.rows, 0, 0, skin, f.flip);
      img = toCanvas(b);
      this.sprites.set(key, img);
    }
    return { img, lift: f.lift };
  }

  private shadow(): HTMLCanvasElement {
    if (!this.shadowImg) {
      const b = new Buf(14, 5);
      b.ellipseShadow(7, 2.5, 6, 1.9);
      this.shadowImg = toCanvas(b);
    }
    return this.shadowImg;
  }

  roomArt(place: Scene): { base: HTMLCanvasElement; front: HTMLCanvasElement; signs: SignSpot[] } {
    let r = this.rooms.get(place);
    if (!r) {
      const def = this.roomDef(place);
      const art = (def.outdoor ? drawArea : drawRoom)(def, (t) => this.measure(t));
      r = { base: toCanvas(art.base), front: toCanvas(art.front), signs: art.signs };
      this.rooms.set(place, r);
    }
    return r;
  }

  private staffSprite(npc: string): HTMLCanvasElement | null {
    const art = STAFF[npc];
    if (!art) return null;
    const key = `staff:${npc}`;
    let img = this.sprites.get(key);
    if (!img) {
      const b = new Buf(16, 16);
      b.sprite(art.rows, 0, 0, art.key);
      img = toCanvas(b);
      this.sprites.set(key, img);
    }
    return img;
  }

  /** Draw a frame of the town, or of the place you're in, as the view says it stands. */
  render(v: TownView, dt = 0): void {
    this.resize();
    this.ambient.tick(dt);
    // The shake moves the whole canvas a few screen pixels, signs and all.
    const [sx, sy] = this.ambient.shakeOffset();
    const shook = sx || sy ? `translate(${sx * 2}px, ${sy * 2}px)` : '';
    if (this.canvas.style.transform !== shook) this.canvas.style.transform = shook;
    if (v.room) {
      this.renderRoom(v, v.room);
      return;
    }
    if (!this.world) this.buildWorld();
    const g = this.lctx;
    const k = this.k;
    const p = v.player;
    this.camX = Math.round(Math.max(0, Math.min(WORLD_W - VIEW_W, p.px + TILE / 2 - VIEW_W / 2)));
    this.camY = Math.round(Math.max(0, Math.min(WORLD_H - VIEW_H, p.py + TILE / 2 - VIEW_H / 2)));
    const cam = this.camX;
    const camY = this.camY;
    g.imageSmoothingEnabled = false;
    // Everything in the world is drawn shifted up by camY; the weather and the screen's tints aren't.
    g.save();
    g.translate(0, -camY);
    g.drawImage(this.world!, -cam, 0);

    // Closed plates on shop doors.
    const plates = this.speech.doorPlates(g, cam, this.measure);

    // The festival's stalls, with their keepers behind the counters.
    const fest = v.festival ? this.festArt() : null;
    if (fest) {
      g.drawImage(fest.base, -cam, 0);
      for (const st of STALLS) {
        const img = this.staffSprite(st.id === 'kingyo' ? 'yamamoto' : st.id);
        const at = keeperAt(st);
        const bob = Math.sin(v.time * 2.1 + st.tx) > 0.9 && !v.still ? 1 : 0;
        if (img) g.drawImage(img, at.x - cam, at.y - SPRITE_LIFT - bob);
      }
      g.drawImage(fest.front, -cam, 0);
    }
    this.ambient.drawTrain(g, v.life, cam);
    this.ambient.drawBirds(g, v.life, v.time, cam);
    this.ambient.drawCatZ(g, v.time, v.still, cam);

    // Everyone, back to front.
    const rain = v.weather === 'ame';
    const all: Figure[] = [this.you(v), ...v.people];
    for (const w of v.life.passers) {
      const look = PASSERS[w.look]!;
      all.push({ name: `passer${w.look}`, art: look.art, a: w, key: look.key, brolly: look.brolly });
    }
    this.drawFigures(g, all, cam, camY, rain);
    g.restore();
    if (rain) this.ambient.drawRain(g, v.time, v.still);

    // Scale up, then letter the signs crisply on top.
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.low, 0, 0, VIEW_W * k, VIEW_H * k);
    c.save();
    c.translate(0, -camY * k);
    this.speech.letterSigns(this.signs, cam);
    if (fest) this.speech.letterSigns(fest.signs, cam);
    this.speech.letterPlates(plates, cam);
    c.restore();

    this.ambient.tint(c, k, v.minutes, v.weather);
    c.save();
    c.translate(0, -camY * k);
    this.ambient.lights(c, k, cam, {
      minutes: v.minutes,
      windows: this.windows,
      isOpen: (place) => this.hooks.isOpen(place),
      lanterns: v.festival && this.fest ? this.fest.lanterns : null,
    });
    this.speech.drawBubbles(cam);
    this.drawHint(v, cam);
    c.restore();
    this.ambient.drawFade(this.ctx, this.canvas.width, this.canvas.height, v.fade);
  }

  private renderRoom(v: TownView, room: RoomDef): void {
    const g = this.lctx;
    const k = this.k;
    const art = this.roomArt(room.place);
    this.camX = 0;
    this.camY = 0;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    g.drawImage(art.base, 0, 0);
    const staff = staffSpot(room);
    const img = staff && room.staff ? this.staffSprite(room.staff) : null;
    if (staff && img) {
      // A small breath every couple of seconds, so they look alive.
      const bob = Math.sin(v.time * 2.4) > 0.92 ? 1 : 0;
      g.drawImage(img, staff.tx * TILE, staff.ty * TILE - SPRITE_LIFT - bob);
    }
    // At the diner, tonight's regular sits on the end stool.
    const guest = room.things?.some((t) => t.id === 'guest') ? this.hooks.guest?.() : null;
    const seat = guest ? room.rows.findIndex((r) => r.includes('V')) : -1;
    const guestImg = guest ? this.staffSprite(guest) : null;
    if (guestImg && seat >= 0) g.drawImage(guestImg, room.rows[seat]!.indexOf('V') * TILE, seat * TILE - SPRITE_LIFT + 1);
    g.drawImage(art.front, 0, 0);
    const rain = !!room.outdoor && v.weather === 'ame';
    this.drawFigures(g, [this.you(v), ...v.people], 0, 0, rain);
    if (rain) this.ambient.drawRain(g, v.time, v.still);

    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.low, 0, 0, VIEW_W * k, VIEW_H * k);
    this.speech.letterSigns(art.signs, 0);
    if (room.outdoor) this.ambient.tint(c, k, v.minutes, v.weather);
    this.speech.drawBubbles(0);
    this.drawHint(v, 0);
    this.ambient.drawFade(this.ctx, this.canvas.width, this.canvas.height, v.fade);
  }

  private you(v: TownView): Figure {
    return v.outfit === 'yukata'
      ? { name: 'player-yukata', art: PLAYER_YUKATA, a: v.player, key: KEY, brolly: 'top' }
      : { name: 'player', art: PLAYER, a: v.player, key: KEY, brolly: 'top' };
  }

  /** Draw people back to front, with their shadows (and umbrellas in the rain). Someone sitting sinks into the seat. */
  private drawFigures(g: CanvasRenderingContext2D, all: Figure[], cam: number, camY: number, rain: boolean): void {
    all.sort((a, b) => a.a.py - b.a.py);
    for (const f of all) {
      const a = f.a;
      const x = Math.round(a.px) - cam;
      const y = Math.round(a.py);
      if (x < -TILE || x > VIEW_W || y < camY - TILE || y > camY + VIEW_H + TILE) continue;
      const s = this.sprite(f.name, f.art, a, f.key);
      if (f.sit) {
        // Feet and the bottom of the legs hidden by the seat.
        g.drawImage(s.img, 0, 0, TILE, 13, x, y - SPRITE_LIFT + 2, TILE, 13);
      } else {
        g.drawImage(this.shadow(), x + 1, y + 10);
        g.drawImage(s.img, x, y - SPRITE_LIFT - s.lift);
      }
      if (rain && f.art !== 'dog') g.drawImage(this.ambient.umbrella(f.brolly), x - 2, y - SPRITE_LIFT - s.lift - 7 + (f.sit ? 2 : 0));
    }
  }

  private drawHint(v: TownView, cam: number): void {
    if (!v.hint) return;
    const p = v.player;
    this.speech.bubble(v.hint, Math.round(p.px) - cam + TILE / 2, Math.round(p.py) - SPRITE_LIFT - 3);
  }
}
