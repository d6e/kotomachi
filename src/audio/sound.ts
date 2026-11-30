// A tiny sound chip in the browser: pulse and triangle waves and noise, through Web Audio,
// playing the area's tune and the sound effects. No audio files, so it works offline.
//
// Browsers (iOS above all) only let a page make sound after a tap or a key, so nothing
// starts until the first one. Music and sound effects each have their own switch, kept in
// localStorage. Without Web Audio (the tests, an old browser) everything here is silent.

import { expand, midiToHz, type Score, type Wave } from './score.ts';
import { SFX, type SfxId, type SfxNote } from './sfx.ts';
import { TUNES, type TuneId } from './tunes.ts';

const MUSIC_KEY = 'kotomachi.music';
const SFX_KEY = 'kotomachi.sfx';

/** Overall loudness. Kept low: this sits under speech, not over it. */
const MASTER = 0.5;
const MUSIC_LEVEL = 0.45;
/** How far the music drops while someone's talking. */
const DUCKED = 0.55;
const SFX_LEVEL = 1.5;
/** Seconds of notes queued ahead, and how often the queue is topped up. */
const AHEAD = 0.2;
const TICK_MS = 40;
const FADE_OUT = 0.6;
const FADE_IN = 0.5;

type Ctx = AudioContext;

function loadFlag(key: string): boolean {
  try {
    return globalThis.localStorage?.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function saveFlag(key: string, on: boolean): void {
  try {
    globalThis.localStorage?.setItem(key, on ? 'on' : 'off');
  } catch {
    // Blocked storage: the choice lasts until the page is closed.
  }
}

/** One tune playing: its notes, its own volume (for fading) and where it's got to. */
interface Track {
  id: TuneId;
  score: Score;
  bus: GainNode;
  step: number;
  time: number;
  /** Each voice's notes by the step they start on. */
  byStep: { notes: Score['voices'][number]['notes'][number][] }[][];
}

export class Sound {
  musicOn = loadFlag(MUSIC_KEY);
  sfxOn = loadFlag(SFX_KEY);
  /** Called when either switch changes, so the menu can redraw. */
  onChange: (() => void) | null = null;

  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private waves = new Map<Wave, PeriodicWave>();
  private noise: AudioBuffer | null = null;
  private track: Track | null = null;
  private wanted: TuneId | null = null;
  private ducked = false;
  private lastSfx = new Map<SfxId, number>();
  private readonly scores = new Map<TuneId, Score>();

  /** Listen for the first tap or key, which is when the browser lets sound start. */
  install(): void {
    if (!audioClass()) return;
    const unlock = (): void => {
      this.unlock();
      if (this.ctx?.state === 'running') {
        for (const ev of EVENTS) window.removeEventListener(ev, unlock, true);
      }
    };
    for (const ev of EVENTS) window.addEventListener(ev, unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  /** Make (or wake) the audio context, inside a tap or key handler. */
  unlock(): void {
    const AC = audioClass();
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = MASTER;
      this.master.connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.ducked ? MUSIC_LEVEL * DUCKED : MUSIC_LEVEL;
      this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = SFX_LEVEL;
      this.sfxBus.connect(this.master);
      // iOS wakes its audio up for a page that plays something, even silence, in a tap.
      const blank = ctx.createBufferSource();
      blank.buffer = ctx.createBuffer(1, 1, 22050);
      blank.connect(ctx.destination);
      blank.start(0);
      setInterval(() => this.pump(), TICK_MS);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    this.sync();
  }

  /** The tune that should be playing now. A different one crossfades in; the same one carries on. */
  setTune(id: TuneId): void {
    if (id === this.wanted) return;
    this.wanted = id;
    this.sync();
  }

  /** Lower the music while a conversation is on, and bring it back after. */
  setDucked(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    if (!this.ctx || !this.musicBus) return;
    const g = this.musicBus.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(on ? MUSIC_LEVEL * DUCKED : MUSIC_LEVEL, now + 0.4);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    saveFlag(MUSIC_KEY, on);
    this.sync();
    this.onChange?.();
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    saveFlag(SFX_KEY, on);
    this.onChange?.();
  }

  get playing(): TuneId | null {
    return this.track?.id ?? null;
  }

  /** Play a sound effect, unless they're switched off or the same one just played. */
  play(id: SfxId): void {
    const ctx = this.ctx;
    if (!this.sfxOn || !ctx || !this.sfxBus || ctx.state !== 'running') return;
    const def = SFX[id];
    const now = ctx.currentTime;
    if (now - (this.lastSfx.get(id) ?? -1) < def.gap) return;
    this.lastSfx.set(id, now);
    for (const n of def.notes) this.sfxNote(n, def.wave, def.vol, now + 0.01);
  }

  // ---------------------------------------------------------------- music

  /** Start, switch or stop the music to match the switch and the wanted tune. */
  private sync(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const want = this.musicOn ? this.wanted : null;
    if (this.track?.id === want) return;
    if (this.track) {
      const old = this.track;
      const g = old.bus.gain;
      const now = ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + FADE_OUT);
      setTimeout(() => old.bus.disconnect(), (FADE_OUT + AHEAD + 0.3) * 1000);
      this.track = null;
    }
    if (!want) return;
    const score = this.scoreOf(want);
    const bus = ctx.createGain();
    bus.connect(this.musicBus);
    // A short gap after the old tune starts to fade, so the two don't clash.
    const start = ctx.currentTime + 0.25;
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.setValueAtTime(0, start);
    bus.gain.linearRampToValueAtTime(1, start + FADE_IN);
    const byStep = score.voices.map(() => [] as Track['byStep'][number]);
    score.voices.forEach((v, vi) => {
      for (let s = 0; s < score.steps; s++) byStep[vi]!.push({ notes: [] });
      for (const n of v.notes) byStep[vi]![n.step]!.notes.push(n);
    });
    this.track = { id: want, score, bus, step: 0, time: start, byStep };
    this.pump();
  }

  private scoreOf(id: TuneId): Score {
    let s = this.scores.get(id);
    if (!s) {
      s = expand(TUNES[id]);
      this.scores.set(id, s);
    }
    return s;
  }

  /** Queue the notes due in the next moment. */
  private pump(): void {
    const ctx = this.ctx;
    const t = this.track;
    if (!ctx || !t || ctx.state !== 'running') return;
    // After a long pause (the page was hidden), pick up from now rather than racing to catch up.
    if (t.time < ctx.currentTime - 0.1) t.time = ctx.currentTime + 0.05;
    const { score } = t;
    while (t.time < ctx.currentTime + AHEAD) {
      score.voices.forEach((v, vi) => {
        for (const n of t.byStep[vi]![t.step]!.notes) {
          const dur = n.len * score.stepDur * v.gate;
          this.tone(t.bus, v.wave, midiToHz(n.midi), t.time + v.delay, dur, v.vol);
        }
      });
      for (const d of score.drums) if (d.step === t.step) this.drum(t.bus, d.kind, t.time);
      t.step = (t.step + 1) % score.steps;
      t.time += score.stepDur;
    }
  }

  // ---------------------------------------------------------------- voices

  private wave(w: Wave): PeriodicWave | null {
    if (w === 'triangle' || !this.ctx) return null;
    let p = this.waves.get(w);
    if (!p) {
      const duty = w === 'pulse12' ? 0.125 : w === 'pulse25' ? 0.25 : 0.5;
      const n = 48;
      const real = new Float32Array(n);
      const imag = new Float32Array(n);
      for (let k = 1; k < n; k++) {
        real[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
        imag[k] = (2 * Math.sin(Math.PI * k * duty) ** 2) / (k * Math.PI);
      }
      p = this.ctx.createPeriodicWave(real, imag);
      this.waves.set(w, p);
    }
    return p;
  }

  /** One note: a quick attack, a little decay, then let go. */
  private tone(dest: AudioNode, w: Wave, hz: number, at: number, dur: number, vol: number, toHz?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const pw = this.wave(w);
    if (pw) osc.setPeriodicWave(pw);
    else osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, at);
    if (toHz) osc.frequency.exponentialRampToValueAtTime(toHz, at + dur);
    const g = ctx.createGain();
    // Square waves sound far louder than triangles at the same level.
    const level = vol * (w === 'triangle' ? 1 : 0.45);
    const hold = Math.max(0.012, dur);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.006);
    g.gain.linearRampToValueAtTime(level * 0.7, at + Math.min(0.08, hold));
    g.gain.setValueAtTime(level * 0.7, at + hold);
    g.gain.linearRampToValueAtTime(0, at + hold + 0.03);
    osc.connect(g).connect(dest);
    osc.start(at);
    osc.stop(at + hold + 0.05);
  }

  private noiseBurst(dest: AudioNode, at: number, dur: number, vol: number, hz: number, type: BiquadFilterType): void {
    const ctx = this.ctx!;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  private drum(dest: AudioNode, kind: 'k' | 's' | 'h', at: number): void {
    if (kind === 'k') this.tone(dest, 'triangle', 140, at, 0.09, 0.55, 45);
    else if (kind === 's') this.noiseBurst(dest, at, 0.1, 0.16, 1800, 'bandpass');
    else this.noiseBurst(dest, at, 0.035, 0.07, 7000, 'highpass');
  }

  private sfxNote(n: SfxNote, wave: Wave, vol: number, start: number): void {
    const dest = this.sfxBus!;
    const v = vol * (n.vol ?? 1);
    if (n.noise) this.noiseBurst(dest, start + n.at, n.dur, v * 2, n.noise.hz, n.noise.type);
    else if (n.midi !== undefined) this.tone(dest, n.wave ?? wave, midiToHz(n.midi), start + n.at, n.dur, v, n.to !== undefined ? midiToHz(n.to) : undefined);
  }
}

const EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;

function audioClass(): (new () => Ctx) | null {
  const g = globalThis as unknown as { AudioContext?: new () => Ctx; webkitAudioContext?: new () => Ctx };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** The one sound chip the whole game shares. */
export const sound = new Sound();

/** Play a sound effect (silent until the first tap, and when sound effects are off). */
export function sfx(id: SfxId): void {
  sound.play(id);
}
