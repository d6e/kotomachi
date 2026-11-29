import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// The game's screens live in src/game/screens/, one file per family of screens. The game
// imports each of them; for the imports to stay a star with no loops, a screen takes the
// game only as a type (which the build erases) and never imports another screen. A
// screen that needs another calls a one-line method left on Game instead.

const DIR = 'src/game/screens';
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.ts')) : [];

/** Every import statement in a file: its full text and where it imports from. */
function importsOf(src: string): { text: string; from: string }[] {
  return [...src.matchAll(/^import\s[^;]*?from\s+'([^']+)';/gms)].map((m) => ({ text: m[0], from: m[1]! }));
}

test('screens import the game only as a type', () => {
  for (const f of files) {
    for (const imp of importsOf(readFileSync(`${DIR}/${f}`, 'utf8'))) {
      if (imp.from !== '../game.ts') continue;
      assert.match(imp.text, /^import type\s/, `${f} imports the game as a value: ${imp.text}`);
    }
  }
});

test('screens never import each other', () => {
  for (const f of files) {
    for (const imp of importsOf(readFileSync(`${DIR}/${f}`, 'utf8'))) {
      assert.ok(!imp.from.startsWith('./'), `${f} imports another screen: ${imp.from}`);
    }
  }
});

test('the import check sees real imports', () => {
  const found = importsOf("import { a } from './x.ts';\nimport type {\n  B,\n} from '../game.ts';\n");
  assert.deepEqual(found.map((i) => i.from), ['./x.ts', '../game.ts']);
  assert.match(found[1]!.text, /^import type\s/);
});
