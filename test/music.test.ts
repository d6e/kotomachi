import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chordSteps, expand, melody, noteToMidi, parseChord } from '../src/audio/score.ts';
import { TUNES, type TuneId } from '../src/audio/tunes.ts';
import { SCENE_TUNES, tuneFor } from '../src/audio/areas.ts';
import { SFX } from '../src/audio/sfx.ts';
import { ROOM_PLACES, TRIP_ROOMS } from '../src/town/rooms.ts';
import { sound, sfx } from '../src/audio/sound.ts';

test('notes and chords read as written', () => {
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('F#5'), 78);
  assert.equal(noteToMidi('Bb3'), 58);
  assert.deepEqual(parseChord('Am7'), { root: 9, intervals: [0, 3, 7, 10] });
  assert.deepEqual(parseChord('F#m'), { root: 6, intervals: [0, 3, 7] });
  assert.throws(() => parseChord('H'));
});

test('a held note lasts until the next note or rest', () => {
  const m = melody('C5 . . E5 | - G5 . -');
  assert.equal(m.steps, 8);
  assert.deepEqual(m.notes, [{ step: 0, len: 3, midi: 72 }, { step: 3, len: 1, midi: 76 }, { step: 5, len: 2, midi: 79 }]);
});

test('two chords in a bar split it evenly', () => {
  const steps = chordSteps({ chords: 'C | Dm,G', bar: 8 });
  assert.equal(steps.length, 16);
  assert.equal(steps[8]!.root, 2);
  assert.equal(steps[12]!.root, 7);
});

for (const [id, tune] of Object.entries(TUNES)) {
  test(`the ${id} tune fits its bars and its chords`, () => {
    const score = expand(tune);
    assert.ok([8, 16].includes(score.steps / tune.bar), `${id} is ${score.steps / tune.bar} bars`);
    const chords = chordSteps(tune);
    for (const n of score.voices[0]!.notes) {
      assert.ok(n.midi >= 55 && n.midi <= 90, `${id}: lead note ${n.midi} out of range`);
      // Every note that starts on a beat belongs to the chord under it, so the melody
      // and the accompaniment never clash where it shows.
      if (n.step % 2 === 0) {
        const c = chords[n.step]!;
        const pcs = c.intervals.map((i) => (c.root + i) % 12);
        const onBeat = n.step % tune.bar === 0;
        if (onBeat) assert.ok(pcs.includes(n.midi % 12), `${id}: bar ${n.step / tune.bar + 1} opens on a note outside its chord`);
      }
    }
    for (const v of score.voices) for (const n of v.notes) assert.ok(n.step + n.len <= score.steps);
  });
}

test('every room and trip place has a tune', () => {
  const scenes = [...ROOM_PLACES, ...Object.keys(TRIP_ROOMS)] as (keyof typeof SCENE_TUNES)[];
  for (const s of scenes) assert.ok(TUNES[SCENE_TUNES[s] as TuneId], `${s} has no tune`);
});

test('the street, the festival and the night get their own tunes', () => {
  assert.equal(tuneFor(null, 'town', false), 'town');
  assert.equal(tuneFor(null, 'town', true), 'festival');
  assert.equal(tuneFor('home', 'night', false), 'night');
  assert.equal(tuneFor('cafe', 'talk', false), 'cafe');
  assert.equal(tuneFor('shrine', 'town', false), 'kamakura');
  assert.equal(tuneFor('onsen', 'town', false), 'hakone');
});

test('sound effects are short and quiet', () => {
  for (const [id, def] of Object.entries(SFX)) {
    const end = Math.max(...def.notes.map((n) => n.at + n.dur));
    assert.ok(end <= 0.7, `${id} lasts ${end}s`);
    assert.ok(def.vol <= 0.3, `${id} is loud`);
  }
});

test('without Web Audio everything stays silent and nothing throws', () => {
  sound.setTune('town');
  sfx('coin');
  assert.equal(sound.playing, null);
});
