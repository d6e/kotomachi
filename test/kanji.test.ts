import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isKanji, KANJI, kanjiIn, originText, splitReading } from '../src/lang/kanji.ts';
import { vocab } from '../src/game/content.ts';

test('every kanji in the vocabulary has meanings and readings (rerun scripts/kanji-data.mjs if not)', () => {
  const missing: string[] = [];
  for (const e of vocab.all()) {
    for (const ch of e.id) {
      if (!isKanji(ch)) continue;
      const k = KANJI[ch];
      if (!k || !k.meanings.length || !(k.on.length + k.kun.length)) missing.push(`${ch} (${e.id})`);
    }
  }
  assert.deepEqual(missing, []);
});

test('a compound splits into its kanji, in order, skipping kana and 々', () => {
  assert.deepEqual(kanjiIn('電車').map((k) => k.char), ['電', '車']);
  assert.deepEqual(kanjiIn('お茶').map((k) => k.char), ['茶']);
  assert.deepEqual(kanjiIn('人々').map((k) => k.char), ['人']);
  assert.deepEqual(kanjiIn('コーヒー'), []);
});

test('the data is KANJIDIC2 as generated', () => {
  assert.deepEqual(KANJI['電']!.on, ['デン']);
  assert.deepEqual(KANJI['駅']!.meanings, ['station']);
  assert.equal(KANJI['駅']!.old, '驛');
  assert.equal(KANJI['電']!.old, undefined);
  assert.ok(KANJI['食']!.kun.includes('た.べる'));
});

test('origins read as one sentence', () => {
  assert.equal(originText({ type: 'pictophonetic', semantic: '馬', hint: 'horse', phonetic: '睪' }), 'Meaning from 馬 (horse), sound from 睪.');
  assert.equal(originText({ type: 'pictophonetic', semantic: '貝', hint: 'money' }), 'Meaning from 貝 (money).');
  assert.equal(originText({ type: 'pictophonetic', phonetic: '彡' }), 'Sound from 彡.');
  assert.equal(originText({ type: 'pictographic', hint: 'Three mountain peaks' }), 'Three mountain peaks');
});

test('KANJIDIC readings split at the okurigana dot', () => {
  assert.deepEqual(splitReading('た.べる'), { stem: 'た', okurigana: 'べる' });
  assert.deepEqual(splitReading('くるま'), { stem: 'くるま', okurigana: '' });
  assert.deepEqual(splitReading('まい-'), { stem: 'まい〜', okurigana: '' });
});
