// The street's weather and moods, drawn over the town: the train and the birds, the cat
// asleep on its bench, rain and umbrellas, lamps and lit windows after dark, the tint of
// the hour, and the fade, flash and shake. It keeps its own image caches and timers; the
// Town passes in whatever it needs to know each time it draws.

import type { Lit } from './art.ts';
import { CAR_W, TRAIN_CARS, TRAIN_LEN, type StreetLife } from './life.ts';
import { CAT_BENCH, GROUND, LAMPS, RAIL_ROW, TILE, VIEW_H, VIEW_W, type DoorPlace } from './map.ts';
import { PALETTE, UI, type Role } from './palette.ts';
import { Buf, roundRect, toCanvas } from './pixels.ts';
import { BIRD, BIRD_FLY, BIRD_KEY } from './sprites.ts';
import type { Weather } from './types.ts';

export class Ambient {
  private trainImg: HTMLCanvasElement | null = null;
  private birdImgs: HTMLCanvasElement[] = [];
  private glowImg: { k: number; img: HTMLCanvasElement } | null = null;
  private umbrellas = new Map<string, HTMLCanvasElement>();
  private shakeT = 0;
  private shakeLen = 1;
  private shakePower = 0;
  private flashT = 0;
  private flashLen = 1;

  /** Run the shake and flash down by a frame's worth of seconds. */
  tick(dt: number): void {
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.flashT = Math.max(0, this.flashT - dt);
  }

  /** Shake the camera for a moment (a promotion, a finished day). Skipped with reduced motion. */
  shake(power = 2, secs = 0.35): void {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.shakePower = power;
    this.shakeT = this.shakeLen = secs;
  }

  /** A soft flash of light over the scene that fades out. */
  flash(secs = 0.35): void {
    this.flashT = this.flashLen = secs;
  }

  shakeOffset(): [number, number] {
    if (this.shakeT <= 0) return [0, 0];
    const p = this.shakePower * (this.shakeT / this.shakeLen);
    return [Math.round((Math.random() * 2 - 1) * p), Math.round((Math.random() * 2 - 1) * p)];
  }

  drawTrain(g: CanvasRenderingContext2D, life: StreetLife, cam: number): void {
    const t = life.train;
    if (!t) return;
    if (!this.trainImg) {
      const b = new Buf(TRAIN_LEN, 18);
      for (let i = 0; i < TRAIN_CARS; i++) {
        const x0 = i * (CAR_W + 2);
        const front = i === 0 || i === TRAIN_CARS - 1;
        b.shape(x0, 0, CAR_W, 15, roundRect(CAR_W, 15, front ? 4 : 2), (_x, y) => (y >= 9 && y <= 10 ? 'white' : y > 10 ? 'roofBSh' : y < 2 ? 'roofBHi' : 'roofB'));
        for (let wx = x0 + 5; wx + 6 < x0 + CAR_W - 3; wx += 9) {
          b.box(wx, 3, 6, 5, 'glass');
          b.set(wx + 1, 4, 'glassHi');
        }
        b.rect(x0 + 4, 15, 4, 2, 'out');
        b.rect(x0 + CAR_W - 8, 15, 4, 2, 'out');
        if (i < TRAIN_CARS - 1) b.rect(x0 + CAR_W, 6, 2, 5, 'dark');
      }
      this.trainImg = toCanvas(b);
    }
    const x = Math.round(t.x) - cam;
    if (x > VIEW_W || x + TRAIN_LEN < 0) return;
    g.drawImage(this.trainImg, x, RAIL_ROW * TILE - 3);
  }

  drawBirds(g: CanvasRenderingContext2D, life: StreetLife, time: number, cam: number): void {
    if (!this.birdImgs.length) {
      for (const rows of [BIRD, BIRD_FLY]) for (const flip of [false, true]) {
        const b = new Buf(8, 6);
        b.sprite(rows, 0, 0, BIRD_KEY, flip);
        this.birdImgs.push(toCanvas(b));
      }
    }
    for (const b of life.birds) {
      if (b.state === 'gone') continue;
      const fly = b.state === 'fly' ? 2 : 0;
      const flap = b.state === 'fly' && Math.floor(time * 10) % 2 ? 0 : fly;
      const img = this.birdImgs[flap + (b.flip ? 1 : 0)]!;
      const x = Math.round(b.x) - cam - 4;
      if (x < -8 || x > VIEW_W) continue;
      const y = Math.round(b.y - b.hop) - 6;
      if (b.state === 'sit') g.fillStyle = 'rgba(30,20,40,0.18)', g.fillRect(x + 2, Math.round(b.y), 4, 1);
      g.drawImage(img, x, y);
    }
  }

  /** Little z's rising off the cat asleep on the bench. */
  drawCatZ(g: CanvasRenderingContext2D, time: number, still: boolean, cam: number): void {
    const x0 = CAT_BENCH.tx * TILE + 11 - cam;
    const y0 = CAT_BENCH.ty * TILE - 9;
    if (x0 < -10 || x0 > VIEW_W) return;
    g.fillStyle = UI.ink;
    const z = (x: number, y: number, a: number) => {
      g.globalAlpha = a;
      g.fillRect(x, y, 4, 1);
      g.fillRect(x + 2, y + 1, 1, 1);
      g.fillRect(x + 1, y + 2, 1, 1);
      g.fillRect(x, y + 3, 4, 1);
    };
    if (still) z(x0, y0 - 4, 0.8);
    else
      for (const off of [0, 1.2]) {
        const t = ((time + off) % 2.4) / 2.4;
        z(Math.round(x0 + t * 5), Math.round(y0 - t * 10), t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8);
      }
    g.globalAlpha = 1;
  }

  drawRain(g: CanvasRenderingContext2D, time: number, still: boolean): void {
    const t = still ? 0 : time;
    g.fillStyle = 'rgba(214,230,255,0.7)';
    for (let i = 0; i < 70; i++) {
      const sx = (i * 97) % (VIEW_W + 40);
      const sy = (i * 53) % VIEW_H;
      const y = ((sy + t * 210) % (VIEW_H + 12)) - 6;
      const x = ((sx - t * 35 - (y * 0.15)) % (VIEW_W + 40) + VIEW_W + 40) % (VIEW_W + 40) - 20;
      g.fillRect(Math.round(x), Math.round(y), 1, 4);
    }
    // Splashes on the ground.
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 12; i++) {
      const phase = still ? 0.5 : (t * 1.7 + i * 0.37) % 1;
      if (phase > 0.4) continue;
      const x = (i * 131 + Math.floor(t * 1.7 + i * 0.37) * 57) % VIEW_W;
      const y = GROUND + 4 + ((i * 71) % (VIEW_H - GROUND - 8));
      g.fillRect(x, y, 3, 1);
    }
  }

  umbrella(role: Role): HTMLCanvasElement {
    let img = this.umbrellas.get(role);
    if (!img) {
      const b = new Buf(20, 9);
      b.shape(0, 0, 20, 7, (x, y) => (x - 9.5) ** 2 / 100 + (y - 7) ** 2 / 49 <= 1 && y < 7, (x, y) => (y < 2 ? (`${role}Hi` in PALETTE ? (`${role}Hi` as Role) : 'white') : x % 6 < 3 ? role : (`${role}Sh` in PALETTE ? (`${role}Sh` as Role) : role)));
      b.rect(9, 6, 1, 3, 'out');
      img = toCanvas(b);
      this.umbrellas.set(role, img);
    }
    return img;
  }

  /** A soft round glow, drawn once and reused for lamps, windows and lanterns. */
  private glow(k: number): HTMLCanvasElement {
    if (!this.glowImg || this.glowImg.k !== k) {
      const r = 16 * k;
      const c = document.createElement('canvas');
      c.width = c.height = r * 2;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, 'rgba(255,214,130,0.55)');
      grad.addColorStop(0.45, 'rgba(255,196,110,0.22)');
      grad.addColorStop(1, 'rgba(255,190,100,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, r * 2, r * 2);
      this.glowImg = { k, img: c };
    }
    return this.glowImg.img;
  }

  /**
   * After dark: windows lit where someone's in, the street lamps on, and the festival
   * lanterns glowing. Drawn on the full-size canvas at zoom k.
   */
  lights(c: CanvasRenderingContext2D, k: number, cam: number, at: {
    minutes: number;
    windows: Lit[];
    isOpen: (place: DoorPlace) => boolean;
    lanterns: { x: number; y: number }[] | null;
  }): void {
    const hour = at.minutes / 60;
    if (hour < 17.5) return;
    const night = hour >= 19;
    c.fillStyle = night ? 'rgba(255,214,120,0.62)' : 'rgba(255,214,120,0.32)';
    for (const w of at.windows) {
      if (w.x + w.w < cam || w.x > cam + VIEW_W) continue;
      if (w.building !== 'home' && !at.isOpen(w.building)) continue;
      c.fillRect((w.x - cam) * k, w.y * k, w.w * k, w.h * k);
    }
    if (hour < 18) return;
    const glow = this.glow(k);
    const spot = (x: number, y: number, size: number) => {
      if (x < cam - 20 || x > cam + VIEW_W + 20) return;
      const s = size * k;
      c.drawImage(glow, (x - cam) * k - s / 2, y * k - s / 2, s, s);
    };
    for (const t of LAMPS) spot(t * TILE + 7.5, GROUND - 12, 40);
    if (at.lanterns) for (const l of at.lanterns) spot(l.x, l.y, 16);
  }

  /** Grey for clouds and rain, then evening and night outdoors. */
  tint(c: CanvasRenderingContext2D, k: number, minutes: number, weather: Weather): void {
    const hour = minutes / 60;
    const sky = weather === 'ame' ? 'rgba(58,74,118,0.22)' : weather === 'kumori' ? 'rgba(96,100,128,0.13)' : null;
    if (sky) {
      c.fillStyle = sky;
      c.fillRect(0, 0, VIEW_W * k, VIEW_H * k);
    }
    let tint: string | null = null;
    if (hour >= 20) tint = 'rgba(28,32,92,0.36)';
    else if (hour >= 18) tint = 'rgba(56,48,128,0.22)';
    else if (hour >= 16.5) tint = 'rgba(240,128,48,0.14)';
    if (!tint) return;
    c.fillStyle = tint;
    c.fillRect(0, 0, VIEW_W * k, VIEW_H * k);
  }

  /** The flash, then the fade through a door, where `fade` runs from 1 (dark) to 0. */
  drawFade(c: CanvasRenderingContext2D, width: number, height: number, fade: number): void {
    if (this.flashT > 0) {
      c.fillStyle = `rgba(255,248,226,${(0.55 * this.flashT / this.flashLen).toFixed(3)})`;
      c.fillRect(0, 0, width, height);
    }
    if (fade <= 0) return;
    c.fillStyle = `rgba(36,28,48,${fade.toFixed(3)})`;
    c.fillRect(0, 0, width, height);
  }
}
