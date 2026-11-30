// The game's sound effects, as a few short notes each, for the same little sound chip as
// the music. Nothing here touches Web Audio, so they can be checked by the tests.

import type { Wave } from './score.ts';

export type SfxId = 'blip' | 'cursor' | 'select' | 'perfect' | 'okay' | 'miss' | 'coin' | 'levelup'
  | 'heart' | 'cleared' | 'doorIn' | 'doorOut' | 'step' | 'bump' | 'page';

export interface SfxNote {
  /** Seconds after the sound starts. */
  at: number;
  dur: number;
  /** A note, or noise through a filter at `hz`. */
  midi?: number;
  /** Slide to this note by the end. */
  to?: number;
  noise?: { hz: number; type: 'lowpass' | 'highpass' | 'bandpass' };
  wave?: Wave;
  vol?: number;
}

export interface SfxDef {
  wave: Wave;
  vol: number;
  /** The least time between two of these, so a held key doesn't make a buzz. */
  gap: number;
  notes: SfxNote[];
}

/** A quick run of notes one after another, each `dur` long. */
function run(midis: number[], dur: number, last = dur): SfxNote[] {
  return midis.map((midi, i) => ({ at: i * dur, dur: i === midis.length - 1 ? last : dur * 0.9, midi }));
}

export const SFX: Record<SfxId, SfxDef> = {
  // A letter typing out in a text box.
  blip: { wave: 'pulse25', vol: 0.1, gap: 0.05, notes: [{ at: 0, dur: 0.022, midi: 81 }] },
  // The ▶ moving to another answer.
  cursor: { wave: 'pulse12', vol: 0.16, gap: 0.03, notes: [{ at: 0, dur: 0.03, midi: 88 }] },
  // A tile picked, a button pressed.
  select: { wave: 'pulse25', vol: 0.16, gap: 0.04, notes: run([84, 91], 0.04) },
  perfect: { wave: 'pulse25', vol: 0.2, gap: 0.2, notes: [...run([72, 76, 79], 0.055), { at: 0.165, dur: 0.22, midi: 84 }, { at: 0.165, dur: 0.22, midi: 76, wave: 'pulse12', vol: 0.5 }] },
  okay: { wave: 'pulse50', vol: 0.16, gap: 0.2, notes: run([74, 79], 0.07, 0.14) },
  miss: { wave: 'triangle', vol: 0.3, gap: 0.2, notes: [{ at: 0, dur: 0.1, midi: 64 }, { at: 0.11, dur: 0.22, midi: 62, to: 59 }] },
  coin: { wave: 'pulse25', vol: 0.15, gap: 0.08, notes: run([84, 88, 91], 0.035, 0.14) },
  levelup: {
    wave: 'pulse25', vol: 0.2, gap: 0.5,
    notes: [...run([67, 72, 76, 79], 0.07), { at: 0.28, dur: 0.32, midi: 84 }, { at: 0.28, dur: 0.32, midi: 79, wave: 'pulse12', vol: 0.5 }, { at: 0.28, dur: 0.36, midi: 48, wave: 'triangle', vol: 1.2 }],
  },
  heart: { wave: 'pulse12', vol: 0.2, gap: 0.3, notes: [...run([79, 83, 88], 0.06), { at: 0.18, dur: 0.24, midi: 91 }] },
  // The day's last errand done: a little ta-da as the 済 stamp lands.
  cleared: {
    wave: 'pulse25', vol: 0.2, gap: 1,
    notes: [...run([67, 72, 76], 0.08), { at: 0.24, dur: 0.1, midi: 79 }, { at: 0.36, dur: 0.3, midi: 84 }, { at: 0.36, dur: 0.3, midi: 76, wave: 'pulse12', vol: 0.5 }, { at: 0.36, dur: 0.32, midi: 48, wave: 'triangle', vol: 1.2 }],
  },
  // Going in and out of a door: a soft two-note chime, up going in, down coming out.
  doorIn: { wave: 'pulse12', vol: 0.18, gap: 0.2, notes: run([72, 79], 0.07, 0.16) },
  doorOut: { wave: 'pulse12', vol: 0.18, gap: 0.2, notes: run([79, 72], 0.07, 0.16) },
  // Footsteps: the softest tap.
  step: { wave: 'pulse12', vol: 0.05, gap: 0.12, notes: [{ at: 0, dur: 0.025, noise: { hz: 2400, type: 'bandpass' } }] },
  // Walking into a wall.
  bump: { wave: 'triangle', vol: 0.3, gap: 0.3, notes: [{ at: 0, dur: 0.07, midi: 45, to: 40 }] },
  // The notebook opening.
  page: { wave: 'pulse12', vol: 0.12, gap: 0.2, notes: [{ at: 0, dur: 0.09, noise: { hz: 3000, type: 'bandpass' } }] },
};
