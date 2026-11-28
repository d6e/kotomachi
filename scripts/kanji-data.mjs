// Builds data/kanji.json: meanings, readings and origin for every kanji in data/vocab.json.
// Nothing here is written by hand. Each field comes from a published dataset (see
// data/kanji-sources.md for the licences):
//   - meanings, on and kun readings: KANJIDIC2 (EDRDG), via the KANJIS.json file of kanjidic2-json
//   - old forms (旧字体): the kyuji table of kyujitai.js
//   - origin: the etymology field of Make Me a Hanzi's dictionary.txt, taken for the old form
//     where the kanji has one, since the explanation describes the old character
//
// Usage: node scripts/kanji-data.mjs <KANJIS.json> <dictionary.txt> <kyujitai.json>
import fs from 'node:fs';

const [kanjidicPath, hanziPath, kyujitaiPath] = process.argv.slice(2);
if (!kyujitaiPath) {
  console.error('usage: node scripts/kanji-data.mjs <KANJIS.json> <dictionary.txt> <kyujitai.json>');
  process.exit(1);
}

const isKanji = (c) => /\p{Script=Han}/u.test(c) && c !== '々' && c !== '〆';
const vocab = JSON.parse(fs.readFileSync('data/vocab.json', 'utf8'));
const wanted = [...new Set(vocab.flatMap((e) => [...e.id].filter(isKanji)))].sort();

const kanjidic = new Map(JSON.parse(fs.readFileSync(kanjidicPath, 'utf8')).map((k) => [k.literal, k]));
const hanzi = new Map(
  fs.readFileSync(hanziPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((o) => [o.character, o]),
);
const oldForm = new Map();
for (const [shin, kyu] of JSON.parse(fs.readFileSync(kyujitaiPath, 'utf8')).kyuji) if (!oldForm.has(shin)) oldForm.set(shin, kyu);

const tidy = (s) => (s == null ? undefined : String(s).replace(/\s+/g, ' ').trim() || undefined);

/** KANJIDIC lists affix forms (なま-, -くだ.す) beside the plain ones; drop an affix form when its plain form is listed too. */
function kunReadings(list) {
  const plain = new Set(list.filter((r) => !r.includes('-')));
  return list.filter((r) => !r.includes('-') || !plain.has(r.replace(/-/g, '')));
}

const out = {};
const missing = [];
for (const c of wanted) {
  const k = kanjidic.get(c);
  if (!k) { missing.push(c); continue; }
  const entry = {
    meanings: k.meanings?.en ?? [],
    on: k.readings?.ja_on ?? [],
    kun: kunReadings(k.readings?.ja_kun ?? []),
  };
  const old = oldForm.get(c);
  if (old && old !== c) entry.old = old;
  const ety = hanzi.get(entry.old ?? c)?.etymology;
  if (ety) {
    entry.origin = Object.fromEntries(
      Object.entries({ type: ety.type, hint: tidy(ety.hint), semantic: tidy(ety.semantic), phonetic: tidy(ety.phonetic) })
        .filter(([, v]) => v !== undefined),
    );
  }
  out[c] = entry;
}
if (missing.length) throw new Error(`not in KANJIDIC2: ${missing.join(' ')}`);
// One kanji per line, so a diff shows which kanji changed.
const lines = Object.entries(out).map(([c, e]) => `  ${JSON.stringify(c)}: ${JSON.stringify(e)}`);
fs.writeFileSync('data/kanji.json', `{\n${lines.join(',\n')}\n}\n`);
const withOrigin = Object.values(out).filter((e) => e.origin).length;
console.log(`wrote data/kanji.json: ${wanted.length} kanji, ${withOrigin} with an origin`);
