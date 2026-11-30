// The game's music: one short looping tune for each part of the world, all written for
// this game. Every tune is eight or sixteen bars, so it loops without a seam.
// The notation is explained in score.ts.

import type { Tune } from './score.ts';

export type TuneId = 'town' | 'festival' | 'home' | 'cafe' | 'diner' | 'konbini' | 'counter' | 'station'
  | 'kamakura' | 'hakone' | 'akihabara' | 'night';

// Bass and arpeggio patterns shared between tunes.
const BOUNCE = '1 - 8 - 5 - 8 -';
const WALK = '1 . 5 . 8 . 5 .';
const CALM = '1 . . . 5 . . .';
const CALM3 = '1 . . 5 . .';
const OFFBEAT = '- 3 - 5 - 3 - 5';
const MUSIC_BOX = '1 3 5 3 8 5 3 5';
const PICKING = '1 5 8 5 1 5 8 5';
const RUN = '1 3 5 8 5 3 1 3';
const MUSIC_BOX3 = '1 5 8 5 3 5';

export const TUNES: Record<TuneId, Tune> = {
  // The street: a sunny walk round the plaza.
  town: {
    bpm: 128, bar: 8, leadWave: 'pulse25', echo: true,
    chords: 'C | Am | F | G | C | Am | Dm,G | C | F | G | Em | Am | F | G | Dm | G',
    lead: `G4 C5 E5 .  D5 C5 D5 E5 | C5 .  A4 .  -  A4 C5 E5 | F5 .  E5 D5 C5 .  A4 .  | B4 .  G4 .  D5 .  .  -
           G4 C5 E5 .  G5 .  E5 C5 | A5 .  G5 E5 C5 .  E5 .  | F5 .  E5 D5 B4 .  D5 .  | C5 .  .  .  -  -  G4 .
           A5 .  .  G5 F5 .  C5 .  | G5 .  .  F5 D5 .  B4 .  | E5 .  G5 .  B5 .  G5 .  | A5 .  .  .  E5 .  C5 .
           F5 .  A5 .  C6 .  A5 F5 | G5 .  F5 .  E5 .  D5 .  | F5 E5 D5 .  A4 .  D5 .  | G5 .  .  .  F5 .  D5 B4`,
    bass: BOUNCE, arp: OFFBEAT, drums: 'k - h - h - h -',
  },
  // The street on festival day: drums in the park.
  festival: {
    bpm: 138, bar: 8, leadWave: 'pulse25', leadGate: 0.7, echo: true,
    chords: 'F | Dm | Bb | C | F | Dm | Bb,C | F',
    lead: `C5 .  D5 .  F5 .  .  G5 | A5 .  G5 .  F5 .  D5 .  | F5 .  G5 .  D5 .  C5 .  | C5 .  .  .  G4 .  C5 .
           F5 .  G5 .  A5 .  C6 .  | D6 .  C6 .  A5 .  F5 .  | D5 .  F5 .  G5 .  C6 .  | A5 .  .  .  F5 .  -  -`,
    bass: BOUNCE, arp: OFFBEAT, drums: 'k - k s - k s -', fill: 'k k s k s s k s',
  },
  // Your room: slow and cosy, with a music box under it.
  home: {
    bpm: 88, bar: 8, leadWave: 'pulse50',
    chords: 'F | Dm | Bb | C | F | Am | Bb,C | F',
    lead: `C5 .  F5 .  A5 .  G5 F5 | F5 .  .  .  D5 .  .  -  | D5 .  F5 .  Bb5 . A5 G5 | G5 .  .  .  E5 .  C5 .
           A4 .  C5 .  F5 .  E5 F5 | E5 .  C5 .  A4 .  C5 .  | D5 .  Bb4 . C5 .  E5 .  | F5 .  .  .  .  .  -  -`,
    bass: CALM, arp: MUSIC_BOX,
  },
  // The cafe (and the maid cafe): a little lounge tune with brushes.
  cafe: {
    bpm: 104, bar: 8, leadWave: 'pulse50', echo: true,
    chords: 'Gmaj7 | Em7 | Am7 | D7 | Gmaj7 | Em7 | Am7,D7 | G',
    lead: `B4 .  D5 .  F#5 . E5 D5 | E5 .  .  G5 .  .  D5 .  | C5 .  E5 .  G5 .  E5 C5 | D5 .  .  .  A4 .  F#4 .
           G4 .  B4 .  D5 .  F#5 G5 | B5 . A5 G5 E5 .  D5 .  | C5 .  E5 .  F#5 . A5 .  | G5 .  .  .  -  -  D5 .`,
    bass: WALK, arp: '- 3 5 - - 7 5 -', drums: 'k - h h - h h -',
  },
  // The diner and the restaurant: late, warm and a little wistful.
  diner: {
    bpm: 84, bar: 8, leadWave: 'pulse50', echo: true,
    chords: 'Am | F | G | Em | Am | F | E7 | Am',
    lead: `E5 .  .  .  A5 .  G5 E5 | F5 .  .  .  C5 .  .  .  | D5 .  E5 .  G5 .  .  D5 | E5 .  .  .  .  .  B4 .
           C5 .  E5 .  A5 .  .  G5 | A5 .  G5 .  F5 .  C5 .  | B4 .  D5 .  G#4 . .  B4 | A4 .  .  .  .  .  -  -`,
    bass: CALM, arp: PICKING,
  },
  // The konbini: quick and bright, in and out.
  konbini: {
    bpm: 150, bar: 8, leadWave: 'pulse25', leadGate: 0.6,
    chords: 'D | G | A | D | Bm | G | A | D',
    lead: `F#5 A5 - F#5 D5 -  A4 -  | B4 D5 -  G5 B5 .  G5 -  | A5 .  E5 .  C#5 . E5 .  | D5 .  F#5 . A5 .  -  -
           B5 .  A5 F#5 D5 . F#5 . | G5 .  F#5 . E5 .  D5 B4 | C#5 . E5 .  A5 .  G5 E5 | D5 .  .  .  A4 -  D5 -`,
    bass: BOUNCE, drums: 'k h s h k h s h',
  },
  // The pharmacy and the post office: calm and tidy, for a counter and a queue.
  counter: {
    bpm: 100, bar: 8, leadWave: 'pulse50',
    chords: 'G | C | D | G | Em | C | Am,D | G',
    lead: `D5 .  B4 .  G4 .  B4 .  | C5 .  E5 .  G5 .  .  .  | F#5 . E5 .  D5 .  A4 .  | B4 .  .  .  G4 .  .  .
           E5 .  G5 .  B5 .  A5 G5 | E5 .  .  .  C5 .  E5 .  | A4 .  C5 .  D5 .  F#5 . | G5 .  .  .  .  .  -  -`,
    bass: CALM, arp: OFFBEAT,
  },
  // The station: a steady chug and somewhere to go.
  station: {
    bpm: 124, bar: 8, leadWave: 'pulse25', echo: true,
    chords: 'Bb | F | Gm | Eb | Bb | F | Eb,F | Bb',
    lead: `F5 .  D5 .  F5 .  Bb5 . | A5 .  .  .  F5 .  C5 .  | D5 .  G5 .  Bb5 . A5 G5 | G5 .  .  .  Eb5 . .  .
           D5 .  F5 .  Bb5 . D6 .  | C6 .  A5 .  F5 .  A5 .  | G5 .  Bb5 . A5 .  C6 .  | Bb5 . .  .  F5 .  D5 .`,
    bass: WALK, arp: OFFBEAT, drums: 'k h s h k h s h',
  },
  // Kamakura, its shrine and the souvenir shop: by the sea, on five notes.
  kamakura: {
    bpm: 92, bar: 8, leadWave: 'pulse12', echo: true,
    chords: 'D | Bm7 | G | A | D | Em | G,A | D',
    lead: `D5 .  E5 .  A5 .  .  B5 | A5 .  .  .  E5 .  D5 .  | G5 .  A5 .  B5 .  A5 G5 | E5 .  .  .  .  .  -  -
           A5 .  B5 .  D6 .  B5 A5 | G5 .  E5 .  B4 .  E5 .  | D5 .  G5 .  E5 .  A5 .  | D5 .  .  .  .  .  -  -`,
    bass: CALM, arp: PICKING, arpWave: 'triangle',
  },
  // Hakone, the ryokan and the bath: a slow waltz in the steam.
  hakone: {
    bpm: 84, bar: 6, leadWave: 'pulse50', echo: true,
    chords: 'A | F#m | D | E | A | C#m | D,E | A',
    lead: `C#5 . E5 .  A5 .  | A5 .  .  .  F#5 . | F#5 . E5 .  D5 .  | E5 .  .  .  B4 .
           A4 .  C#5 . E5 .  | G#5 . .  .  E5 .  | F#5 . D5 B4 .  E5 | A5 .  .  .  .  -`,
    bass: CALM3, arp: MUSIC_BOX3,
  },
  // Akihabara, the electronics shop and the arcade: fast, buzzing, all lights.
  akihabara: {
    bpm: 160, bar: 8, leadWave: 'pulse25', leadGate: 0.75,
    chords: 'Em | C | D | Bm | Em | Cmaj7 | D | B7',
    lead: `E5 G5 B5 G5 E5 G5 B5 E6 | E6 .  D6 .  C6 .  G5 .  | F#5 A5 D6 A5 F#5 A5 D6 F#6 | F#6 . E6 .  D6 .  B5 .
           B5 .  G5 .  E5 .  G5 B5 | C6 .  .  B5 .  .  G5 .  | A5 .  F#5 . D5 .  F#5 A5 | B5 .  A5 .  F#5 . D#5 .`,
    bass: BOUNCE, arp: RUN, drums: 'k h s h k k s h', fill: 'k h s h s s s s',
  },
  // The night: the notebook and bed, on a music box.
  night: {
    bpm: 72, bar: 6, leadWave: 'triangle', leadGate: 0.95,
    chords: 'G | Em | C | D | G | Em | Am,D | G',
    lead: `B5 .  .  .  D5 .  | G5 .  .  .  E5 .  | E5 .  D5 .  C5 .  | D5 .  .  .  A4 .
           B4 .  D5 .  G5 .  | B5 .  .  .  G5 .  | A5 .  E5 F#5 . D5 | G5 .  .  .  .  -`,
    bass: CALM3, arp: MUSIC_BOX3,
  },
};
