// Tunes written as text, turned into notes a little sound chip can play.
//
// A tune is a few bars of chords and a melody. The melody is one token per step (a step is
// an eighth note): a note like `E5` or `F#4`, `.` to hold the note before it, `-` for a rest.
// `|` between bars is only there to read by. The bass and the arpeggio are patterns of chord
// degrees (`1`, `3`, `5`, `7`, `8` for the octave) laid over each bar's chord, and the drums
// are a pattern of `k` (kick), `s` (snare) and `h` (hi-hat), repeated every bar.
//
// Nothing here touches Web Audio, so the tunes can be checked by the tests.

export type Wave = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle';
export type Drum = 'k' | 's' | 'h';

export interface Tune {
  /** Quarter notes a minute. A step is an eighth note. */
  bpm: number;
  /** Steps in a bar: 8 for 4/4, 6 for 3/4. */
  bar: 6 | 8;
  /** One chord per bar, or two split evenly with a comma: `C | Am | Dm,G | C`. */
  chords: string;
  lead: string;
  leadWave: Wave;
  /** Fraction of each note held before it lets go: lower is bouncier. */
  leadGate?: number;
  /** A quiet copy of the lead a moment later, for a little room around it. */
  echo?: boolean;
  bass: string;
  arp?: string;
  arpWave?: Wave;
  drums?: string;
  /** Drums for the last bar instead of the usual pattern. */
  fill?: string;
}

export interface NoteEv {
  step: number;
  len: number;
  midi: number;
}

export interface VoiceScore {
  wave: Wave;
  vol: number;
  gate: number;
  /** Seconds after the beat this voice plays (the echo). */
  delay: number;
  notes: NoteEv[];
}

export interface Score {
  /** Seconds a step lasts. */
  stepDur: number;
  steps: number;
  voices: VoiceScore[];
  drums: { step: number; kind: Drum }[];
}

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `C4` is 60, `A4` is 69. */
export function noteToMidi(note: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Not a note: ${note}`);
  return 12 * (Number(m[3]) + 1) + PITCH[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  dim: [0, 3, 6], sus4: [0, 5, 7], '6': [0, 4, 7, 9],
};

export interface Chord {
  root: number;
  intervals: number[];
}

export function parseChord(name: string): Chord {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  const intervals = m ? QUALITY[m[3]!] : undefined;
  if (!m || !intervals) throw new Error(`Not a chord: ${name}`);
  return { root: (PITCH[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, intervals };
}

/** The semitones above the root a chord degree stands for. */
export function degree(chord: Chord, d: string): number {
  if (d === '1') return chord.intervals[0]!;
  if (d === '3') return chord.intervals[1]!;
  if (d === '5') return chord.intervals[2]!;
  if (d === '7') return chord.intervals[3] ?? 12;
  if (d === '8') return 12;
  throw new Error(`Not a chord degree: ${d}`);
}

export function tokens(s: string): string[] {
  return s.split(/\s+/).filter((t) => t && t !== '|');
}

/** The chord under each step of the tune. */
export function chordSteps(tune: Pick<Tune, 'chords' | 'bar'>): Chord[] {
  const out: Chord[] = [];
  for (const bar of tune.chords.split('|').map((b) => b.trim()).filter(Boolean)) {
    const chords = bar.split(',').map((c) => parseChord(c.trim()));
    for (let i = 0; i < tune.bar; i++) out.push(chords[Math.floor((i * chords.length) / tune.bar)]!);
  }
  return out;
}

/** Notes from a line of tokens: each note lasts until the next note or rest. */
export function melody(line: string): { notes: NoteEv[]; steps: number } {
  const notes: NoteEv[] = [];
  let last: NoteEv | null = null;
  const toks = tokens(line);
  toks.forEach((t, step) => {
    if (t === '.') {
      if (last) last.len += 1;
    } else if (t === '-') last = null;
    else {
      last = { step, len: 1, midi: noteToMidi(t) };
      notes.push(last);
    }
  });
  return { notes, steps: toks.length };
}

/** A degree pattern laid over every bar's chord, from a base note (48 is C3). */
export function overChords(pattern: string, chords: Chord[], bar: number, base: number): NoteEv[] {
  const pat = tokens(pattern);
  if (pat.length !== bar) throw new Error(`A pattern needs ${bar} steps: ${pattern}`);
  const notes: NoteEv[] = [];
  let last: NoteEv | null = null;
  chords.forEach((chord, step) => {
    const t = pat[step % bar]!;
    if (t === '.') {
      if (last) last.len += 1;
    } else if (t === '-') last = null;
    else {
      last = { step, len: 1, midi: base + chord.root + degree(chord, t) };
      notes.push(last);
    }
  });
  return notes;
}

export function drumSteps(tune: Pick<Tune, 'drums' | 'fill' | 'bar'>, steps: number): { step: number; kind: Drum }[] {
  if (!tune.drums) return [];
  const pat = tokens(tune.drums);
  const fill = tune.fill ? tokens(tune.fill) : pat;
  if (pat.length !== tune.bar || fill.length !== tune.bar) throw new Error(`Drums need ${tune.bar} steps a bar`);
  const out: { step: number; kind: Drum }[] = [];
  for (let step = 0; step < steps; step++) {
    const t = (step >= steps - tune.bar ? fill : pat)[step % tune.bar]!;
    if (t === 'k' || t === 's' || t === 'h') out.push({ step, kind: t });
    else if (t !== '-') throw new Error(`Not a drum: ${t}`);
  }
  return out;
}

/** Everything a tune plays, step by step. */
export function expand(tune: Tune): Score {
  const chords = chordSteps(tune);
  const lead = melody(tune.lead);
  if (lead.steps !== chords.length) throw new Error(`The lead has ${lead.steps} steps but the chords have ${chords.length}`);
  const steps = chords.length;
  const voices: VoiceScore[] = [
    { wave: tune.leadWave, vol: 0.5, gate: tune.leadGate ?? 0.88, delay: 0, notes: lead.notes },
    { wave: 'triangle', vol: 0.75, gate: 0.8, delay: 0, notes: overChords(tune.bass, chords, tune.bar, 48) },
  ];
  if (tune.echo) voices.push({ wave: 'pulse12', vol: 0.16, gate: tune.leadGate ?? 0.88, delay: 0.11, notes: lead.notes });
  if (tune.arp) voices.push({ wave: tune.arpWave ?? 'pulse12', vol: 0.2, gate: 0.55, delay: 0, notes: overChords(tune.arp, chords, tune.bar, 60) });
  return { stepDur: 30 / tune.bpm, steps, voices, drums: drumSteps(tune, steps) };
}
