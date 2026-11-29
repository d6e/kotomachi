import { test } from 'node:test';
import assert from 'node:assert/strict';
import { npcs, scenarioById, vocab } from '../src/game/content.ts';
import {
  afterChat, afterMeal, BEATS, beatVariant, CATEGORIES, DINER_KEEPSAKES, DINER_ORDER, DISHES, dinerOf, HELLOS, helloFor, orderVariant,
  regularOn, REGULARS, regularScenario, soldOutOn, specialOn, storyMovesToday,
} from '../src/game/diner.ts';
import { goodById, receive } from '../src/game/inventory.ts';
import { parseLine, type ParseIssue } from '../src/lang/markup.ts';
import { HOURS, isOpen, migrate, newGame } from '../src/game/state.ts';
import { BUILDINGS } from '../src/town/map.ts';
import { drawRoom } from '../src/town/roomart.ts';
import { KEEPSAKE_ART } from '../src/town/itemart.ts';
import { roomEntrance, roomSolid, ROOMS, talkSpot, thingSpot, type RoomDef } from '../src/town/rooms.ts';
import { STAFF } from '../src/town/sprites.ts';

const clean = (markup: string, slots: Record<string, string> = {}) => {
  const issues: ParseIssue[] = [];
  parseLine(markup, vocab, slots, issues);
  return issues.map((i) => `${i.token}: ${i.problem}`);
};

test('every dish on the menu has an order conversation, a price and a way to ask for it', () => {
  const def = scenarioById[DINER_ORDER]!;
  assert.ok(def, 'diner_order exists');
  assert.equal(def.errand, undefined, 'you pay for your own dinner');
  assert.equal(DISHES.length, def.variants.length);
  assert.ok(DISHES.length >= 20, `${DISHES.length} dishes`);
  for (const d of DISHES) {
    assert.ok(d.price > 0, `${d.id} has a price`);
    assert.ok(CATEGORIES.some((c) => c.id === d.cat), `${d.id} is in a section`);
    assert.ok(d.what.length > 10 && d.order_en.length > 3, `${d.id} says what it is`);
    assert.deepEqual(clean(d.order), [], `${d.id} order line`);
    assert.deepEqual(clean(d.word), [], `${d.id} name`);
  }
  for (const c of CATEGORIES) {
    assert.deepEqual(clean(c.word), [], c.id);
    assert.ok(DISHES.some((d) => d.cat === c.id), `${c.id} has dishes`);
  }
  assert.ok(DISHES.filter((d) => d.cat === 'off').length >= 2, 'some dishes you have to ask for');
});

test("the cook's hello gets warmer the more you come, and goes into the order", () => {
  for (const h of HELLOS) assert.deepEqual(clean(h.line), [], h.line);
  assert.notEqual(helloFor(0).line, helloFor(1).line);
  assert.notEqual(helloFor(1).line, helloFor(9).line);
  const g = newGame();
  const first = orderVariant(g, 'tonjiru')!;
  assert.equal(first.slots.hello, helloFor(0).line);
  afterMeal(g, 'tonjiru');
  assert.equal(orderVariant(g, 'tonjiru')!.slots.hello, helloFor(1).line);
  assert.equal(orderVariant(g, 'nope'), undefined);
});

test('a meal counts the visit, and a dish is new only the first time', () => {
  const g = newGame();
  assert.equal(afterMeal(g, 'oden'), true);
  assert.equal(afterMeal(g, 'oden'), false);
  assert.equal(afterMeal(g, 'curry'), true);
  assert.equal(dinerOf(g).visits, 3);
  assert.deepEqual(dinerOf(g).tried, ['oden', 'curry']);
});

test('the regulars take turns, and each story moves on once a day and ends with a keepsake', () => {
  assert.deepEqual([1, 2, 3, 4].map(regularOn).sort(), REGULARS.map((r) => r.id).sort());
  assert.equal(regularOn(5), regularOn(1));
  for (const r of REGULARS) {
    const def = scenarioById[regularScenario(r.id)]!;
    assert.ok(def, r.id);
    assert.equal(def.place, 'diner');
    assert.equal(def.npc, r.id);
    for (const v of ['b1', 'b2', 'b3', 'again']) assert.ok(def.variants.some((x) => x.id === v), `${r.id} ${v}`);
    assert.ok(npcs[r.id], `${r.id} is a person`);
    assert.ok(goodById[r.keepsake.id]?.keepsake, `${r.keepsake.id} is a keepsake`);
    assert.ok(KEEPSAKE_ART[r.keepsake.id], `${r.keepsake.id} has art`);
    assert.ok(vocab.has(r.keepsake.word), r.keepsake.word);
  }
  const g = newGame();
  const id = REGULARS[0]!.id;
  assert.equal(beatVariant(g, id), 'b1');
  assert.equal(afterChat(g, id, 'b1', false), null, 'a chat that went wrong does not count');
  assert.equal(beatVariant(g, id), 'b1');
  assert.equal(afterChat(g, id, 'b1', true), null);
  assert.equal(beatVariant(g, id), 'b2');
  assert.equal(storyMovesToday(g, id), false);
  assert.equal(afterChat(g, id, 'b2', true), null, 'only once a day');
  assert.equal(beatVariant(g, id), 'b2');
  for (let b = 2; b <= BEATS; b++) {
    g.day += 1;
    const k = afterChat(g, id, `b${b}`, true);
    assert.equal(k?.id ?? null, b === BEATS ? REGULARS[0]!.keepsake.id : null);
  }
  assert.equal(beatVariant(g, id), 'again');
  g.day += 1;
  assert.equal(afterChat(g, id, 'again', true), null);
  assert.ok(receive(g, REGULARS[0]!.keepsake.id));
  assert.ok(g.keepsakes.includes(REGULARS[0]!.keepsake.id));
  assert.equal(DINER_KEEPSAKES.length, REGULARS.length);
});

test("tonight's pick and the dish that's run out change by the day, and are never the same", () => {
  const picks = new Set<string>();
  const outs = new Set<string>();
  for (let day = 1; day <= 30; day++) {
    picks.add(specialOn(day));
    outs.add(soldOutOn(day));
    assert.ok(DISHES.some((d) => d.id === specialOn(day)), `day ${day} pick`);
    assert.ok(DISHES.some((d) => d.id === soldOutOn(day)), `day ${day} sold out`);
    assert.notEqual(specialOn(day), soldOutOn(day), `day ${day}`);
  }
  assert.ok(picks.size > 3 && outs.size > 3);
});

test('the diner opens in the evening', () => {
  assert.deepEqual(HOURS.diner, [17 * 60, 23 * 60]);
  assert.equal(isOpen('diner', 12 * 60), false);
  assert.equal(isOpen('diner', 19 * 60), true);
  assert.ok(BUILDINGS.some((b) => b.door?.place === 'diner'), 'it has a door on the street');
});

test('inside, you can reach the cook, the menu, the board and the regular on the end stool', () => {
  const room: RoomDef = ROOMS.diner;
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
  assert.ok(at(talkSpot(room)), 'the cook');
  for (const t of ['menu', 'specials', 'guest'] as const) assert.ok(at(thingSpot(room, t)), t);
  const art = drawRoom(room, (t) => t.length * 10);
  assert.ok(art.signs.length >= 1);
  for (const s of art.signs) assert.ok(vocab.has(s.word), s.word);
  for (const id of ['taisho', ...REGULARS.map((r) => r.id)]) assert.ok(STAFF[id], `${id} has a sprite`);
});

test('what the diner remembers survives a save, and junk in it is cleaned up', () => {
  const g = newGame();
  afterMeal(g, 'karaage');
  const back = migrate(JSON.parse(JSON.stringify(g)))!;
  assert.deepEqual(back.diner, g.diner);
  const junk = migrate({ ...JSON.parse(JSON.stringify(newGame())), diner: { visits: -3, tried: ['a', 'a', 4], beats: { ogawa: 'x', misaki: 2 } } })!;
  assert.deepEqual(junk.diner, { visits: 0, tried: ['a'], beats: { misaki: 2 }, met: {} });
  const none = migrate(JSON.parse(JSON.stringify(newGame())))!;
  assert.equal(none.diner, undefined);
});
