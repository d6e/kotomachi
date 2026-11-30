import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenarioById, vocab } from '../src/game/content.ts';
import { CAFE_CATEGORIES, CAFE_ORDER, DRINKS } from '../src/game/cafe.ts';
import { goodFor } from '../src/game/inventory.ts';
import { parseLine, type ParseIssue } from '../src/lang/markup.ts';
import { roomEntrance, roomSolid, ROOMS, talkSpot, thingSpot } from '../src/town/rooms.ts';

const clean = (markup: string) => {
  const issues: ParseIssue[] = [];
  parseLine(markup, vocab, {}, issues);
  return issues.map((i) => `${i.token}: ${i.problem}`);
};

test('every drink on the cafe menu is one you can order, with a price, a note and words you can look up', () => {
  const def = scenarioById[CAFE_ORDER]!;
  assert.equal(DRINKS.length, def.variants.length, 'everything the cafe sells is on the menu');
  assert.ok(DRINKS.filter((d) => d.cat === 'coffee').length >= 8, 'a range of coffees');
  for (const d of DRINKS) {
    assert.ok(d.price > 0, `${d.id} has a price`);
    assert.ok(d.what.length > 10, `${d.id} says what it is`);
    assert.ok(CAFE_CATEGORIES.some((c) => c.id === d.cat), `${d.id} is in a section`);
    assert.deepEqual(clean(d.word), [], d.id);
    assert.deepEqual(clean(d.order), [], `${d.id} order`);
    assert.ok(goodFor(CAFE_ORDER, d.id), `${d.id} leaves you holding something`);
  }
  for (const c of CAFE_CATEGORIES) assert.deepEqual(clean(c.word), [], c.id);
});

test('an espresso skips the size and hot-or-iced questions, and iced coffee skips hot-or-iced', () => {
  const by = Object.fromEntries(DRINKS.map((d) => [d.id, d]));
  assert.equal(by['espresso']!.asksSize, false);
  assert.equal(by['espresso']!.asksTemp, false);
  assert.equal(by['iced_coffee']!.asksSize, true);
  assert.equal(by['iced_coffee']!.asksTemp, false);
  assert.equal(by['latte']!.asksTemp, true);
});

test('inside the cafe, you can reach both the barista and the menu on the counter', () => {
  const room = ROOMS.cafe;
  const seen = new Set<string>();
  const start = roomEntrance(room);
  const q = [start];
  seen.add(`${start.tx},${start.ty}`);
  while (q.length) {
    const p = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { tx: p.tx + dx!, ty: p.ty + dy! };
      const k = `${n.tx},${n.ty}`;
      if (seen.has(k) || roomSolid(room, n.tx, n.ty)) continue;
      seen.add(k);
      q.push(n);
    }
  }
  const at = (p: { tx: number; ty: number } | null) => !!p && seen.has(`${p.tx},${p.ty}`);
  assert.ok(at(talkSpot(room)), 'the barista');
  assert.ok(at(thingSpot(room, 'cafemenu')), 'the menu');
  assert.notDeepEqual(talkSpot(room), thingSpot(room, 'cafemenu'), 'they are different spots');
});
