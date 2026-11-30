import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatter, npcs, scenarioById } from '../src/game/content.ts';
import { newGame } from '../src/game/state.ts';
import { afterMeet, meetScenario, meetVariant } from '../src/game/townsfolk.ts';
import { RESIDENTS } from '../src/town/schedules.ts';
import { WALKERS } from '../src/town/walkers.ts';
import type { NpcId } from '../src/scenario/types.ts';

test('every townsperson has a name, a sprite, and a thought for everything they do', () => {
  for (const r of RESIDENTS) {
    assert.ok(npcs[r.id as NpcId], `${r.id} is in npcs.json`);
    assert.ok(WALKERS[r.id], `${r.id} has a sprite`);
    for (const s of r.stops) {
      assert.ok(chatter.thoughts[s.doing], `${r.id}: a thought for ${s.doing}`);
      if (s.go) assert.ok(chatter.thoughts[s.go], `${r.id}: a thought for ${s.go}`);
    }
  }
});

test('the new townsfolk each have a first meeting and a quick hello after', () => {
  for (const r of RESIDENTS) {
    if (r.id === 'tanaka') continue; // Tanaka-san keeps the neighbour's chat and invitations.
    const def = scenarioById[meetScenario(r.id)];
    assert.ok(def, `${r.id} has a chat`);
    assert.equal(def.npc, r.id);
    assert.deepEqual(def.variants.map((v) => v.id).sort(), ['again', 'first']);
  }
});

test('you are introduced once, and each person stops for a chat once a day', () => {
  const g = newGame();
  assert.equal(meetVariant(g, 'oono'), 'first');
  afterMeet(g, 'oono', 'first', false);
  assert.equal(meetVariant(g, 'oono'), 'first', 'walking off mid-chat is no introduction');
  assert.deepEqual(g.today.met, []);
  afterMeet(g, 'oono', 'first', true);
  assert.equal(meetVariant(g, 'oono'), 'again');
  assert.deepEqual(g.today.met, ['oono']);
  afterMeet(g, 'oono', 'again', true);
  assert.deepEqual(g.today.met, ['oono']);
});
