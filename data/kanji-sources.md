# Where data/kanji.json comes from

`data/kanji.json` is generated, not written by hand. It holds the meanings, readings and origin of every kanji in `data/vocab.json`, for the kanji breakdown in the word card (tap a word written in kanji). Rebuild it after adding vocabulary:

```
node scripts/kanji-data.mjs <KANJIS.json> <dictionary.txt> <kyujitai.json>
```

`npm test` fails if a kanji in the vocabulary is missing from it.

| Field | Source | Licence |
| --- | --- | --- |
| `meanings`, `on`, `kun` | [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project), the Electronic Dictionary Research and Development Group, through the `KANJIS.json` file of the npm package [kanjidic2-json](https://www.npmjs.com/package/kanjidic2-json) 0.1.0 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), under the [EDRDG licence](https://www.edrdg.org/edrdg/licence.html) |
| `old` (旧字体) | the `kyuji` table in `data/kyujitai.json` of [kyujitai.js](https://github.com/hakatashi/kyujitai.js) 1.3.0 by hakatashi | MIT (declared in its `package.json`) |
| `origin` | the `etymology` field of `dictionary.txt` in [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) by Shaunak Kishore, looked up for the old form where there is one | [GNU LGPL 3.0 or later](https://www.gnu.org/licenses/lgpl-3.0.html); the full text, with the Unihan notice it carries, is in `data/LICENSE-makemeahanzi.txt` |

Because those sources are under share-alike licences, `data/kanji.json` is under them too: CC BY-SA 4.0 for the KANJIDIC2 fields and LGPL 3.0 or later for the `origin` field. The rest of the game is not affected.

KANJIDIC2 gives the meanings and readings of the Japanese character. Make Me a Hanzi was made for Chinese: its origins describe how the character was formed, which Japanese shares, and its "sound" part refers to the Chinese sound, which the on reading usually comes from. Its explanations range from classical accounts to simple notes for learners, and some are disputed by scholars, so read them as one account of the character, not the last word.

kyujitai.js declares the MIT licence in its `package.json`; the package ships no separate licence text. Only the old form of each kanji is taken from it.
