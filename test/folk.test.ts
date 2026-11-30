import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOURS } from '../src/game/state.ts';
import { Folk, spotOf, stopAt, type FolkWorld, type Townie } from '../src/town/folk.ts';
import { buildGrid, buildingFor, COLS, doorSpot, festivalGrid, findPath, isSolid, type DoorPlace, type Grid, type TilePos } from '../src/town/map.ts';
import { cellAt, roomDoor, roomFor, roomSolid, talkSpot, thingSpot } from '../src/town/rooms.ts';
import { RESIDENTS, reservedIn } from '../src/town/schedules.ts';
import { capFor, Crowd, shopSpots, type CrowdWorld } from '../src/town/crowd.ts';

const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const DAY_START = 8 * 60;
const DAY_END = 23 * 60;

test('every stop is somewhere a person can stand or sit, and can be reached from the street', () => {
  for (const grid of [buildGrid(), festivalGrid(buildGrid())]) {
    for (const r of RESIDENTS) {
      for (const s of r.stops) {
        const w = s.where;
        const label = `${r.id} at ${Math.floor(s.at / 60)}:${String(s.at % 60).padStart(2, '0')}`;
        if (w.kind === 'away') continue;
        if (w.kind === 'street') {
          for (const p of w.loop ?? [w.at]) {
            if (w.sit) assert.equal(grid[p.ty]![p.tx], 'bench', `${label}: sits on a bench`);
            else assert.ok(!isSolid(grid, p.tx, p.ty), `${label}: ${p.tx},${p.ty} is walkable`);
            const goal = { tx: p.tx, ty: p.ty };
            const path = findPath((x, y) => !(x === goal.tx && y === goal.ty) && isSolid(grid, x, y), { tx: 15, ty: 16 }, goal);
            assert.ok(path, `${label}: ${p.tx},${p.ty} can be reached`);
          }
          continue;
        }
        const room = roomFor(w.place);
        const cell = cellAt(room, w.at.tx, w.at.ty);
        if (w.sit) assert.ok('cvn'.includes(cell), `${label}: sits on a seat (${cell})`);
        else assert.ok(!roomSolid(room, w.at.tx, w.at.ty), `${label}: stands on the floor (${cell})`);
        const talk = talkSpot(room)!;
        assert.ok(Math.abs(talk.tx - w.at.tx) + Math.abs(talk.ty - w.at.ty) > 1, `${label}: keeps clear of the counter`);
        for (const t of room.things ?? []) {
          const at = thingSpot(room, t.id);
          if (at) assert.ok(at.tx !== w.at.tx || at.ty !== w.at.ty, `${label}: not on the ${t.id}`);
        }
        const path = findPath((x, y) => !(x === w.at.tx && y === w.at.ty) && roomSolid(room, x, y), roomDoor(room), w.at);
        assert.ok(path, `${label}: can be reached from the door`);
        assert.ok(doorSpot(buildingFor(w.place)));
      }
    }
  }
});

test('stops are in order, and a shop stop is only while the shop is open', () => {
  for (const r of RESIDENTS) {
    r.stops.forEach((s, i) => {
      const next = r.stops[i + 1]?.at ?? 24 * 60;
      assert.ok(next > s.at, `${r.id}: stops in order`);
      if (s.where.kind !== 'room') return;
      const [open, close] = HOURS[s.where.place] ?? [0, 24 * 60];
      assert.ok(s.at >= open && next <= close, `${r.id}: at the ${s.where.place} only while it's open`);
    });
    // Nobody is in a shop at the end of the day.
    const last = r.stops[r.stops.length - 1]!;
    assert.ok(last.at < DAY_END && last.where.kind !== 'room', `${r.id} ends the day out of the shops`);
  }
});

test('two people never mean to be on the same tile at the same time', () => {
  for (let m = DAY_START; m < DAY_END; m++) {
    const seen = new Map<string, string>();
    for (const r of RESIDENTS) {
      const w = spotOf(r, stopAt(r, m));
      if (w.kind === 'away' || (w.kind === 'street' && w.loop)) continue;
      const key = `${w.kind === 'room' ? w.place : 'street'}:${w.at.tx},${w.at.ty}`;
      assert.ok(!seen.has(key), `${r.id} and ${seen.get(key)} both at ${key} at ${m}`);
      seen.set(key, r.id);
    }
  }
});

/** Run a whole day, a tenth of a second at a time, with everyone in each other's way. */
function simulate(grid: Grid, from: number, to: number, player: { scene: DoorPlace | null; at: TilePos } | null, check: (folk: Folk, minutes: number) => void) {
  const folk = new Folk(RESIDENTS, seeded(3));
  let minutes = from;
  const occupied = (a: Townie | { tx: number; ty: number; dest: TilePos | null }, p: TilePos) =>
    (a.tx === p.tx && a.ty === p.ty) || (!!a.dest && a.dest.tx === p.tx && a.dest.ty === p.ty);
  const world = (): FolkWorld => ({
    grid,
    minutes,
    taken: (scene, p, me) => {
      if (player && player.scene === scene && player.at.tx === p.tx && player.at.ty === p.ty) return 'player';
      return folk.people.some((o) => o !== me && o.scene === scene && occupied(o, p)) ? 'other' : null;
    },
  });
  const dt = 0.1;
  while (minutes < to) {
    folk.update(dt, world());
    minutes += dt; // a game minute a second, as when you walk
    check(folk, minutes);
  }
  return folk;
}

test('over a whole day everyone gets to every stop, with nobody stuck and nobody on the same tile', () => {
  const grid = buildGrid();
  const reached = new Set<string>();
  simulate(grid, DAY_START, DAY_END, null, (folk, minutes) => {
    const tiles = new Map<string, string>();
    for (const a of folk.people) {
      if (a.scene === 'away') continue;
      if (a.arrived) reached.add(`${a.id}:${a.goal}`);
      if (!a.dest && a.scene === null) assert.ok(a.tx >= 0 && a.tx < COLS && !isSolid(grid, a.tx, a.ty) || grid[a.ty]?.[a.tx] === 'bench', `${a.id} on solid ground at ${minutes}`);
      if (!a.dest && a.scene) {
        const room = roomFor(a.scene);
        assert.ok(!roomSolid(room, a.tx, a.ty) || 'cvn'.includes(cellAt(room, a.tx, a.ty)), `${a.id} on the floor of the ${a.scene}`);
      }
      if (a.dest) continue;
      const key = `${a.scene}:${a.tx},${a.ty}`;
      assert.ok(!tiles.has(key), `${a.id} and ${tiles.get(key)} on ${key} at ${minutes.toFixed(1)}`);
      tiles.set(key, a.id);
    }
  });
  for (const r of RESIDENTS)
    r.stops.forEach((s, i) => {
      if (s.at < DAY_START || s.at >= DAY_END) return;
      if (s.where.kind === 'street' && s.where.loop) return;
      assert.ok(reached.has(`${r.id}:${i}`) || s.where.kind === 'away', `${r.id} reached stop ${i} (${s.doing})`);
    });
});

test('people go round you, and never step onto your tile', () => {
  // Stand in the doorway of the konbini, where 大野さん and たなかさん both go in the morning.
  const at = doorSpot(buildingFor('konbini'))!;
  const grid = buildGrid();
  let reachedKonbini = false;
  simulate(grid, 8 * 60 + 50, 9 * 60 + 20, { scene: null, at }, (folk) => {
    for (const a of folk.people) {
      if (a.scene === null) assert.ok(!(a.tx === at.tx && a.ty === at.ty), `${a.id} walked onto you`);
      if (a.id === 'oono' && a.scene === 'konbini' && a.arrived) reachedKonbini = true;
    }
  });
  // The doorway is blocked, so he waits outside rather than walk through you.
  assert.equal(reachedKonbini, false);
});

test('a jump in the clock puts people where they should be, and a stop just begun has them set off', () => {
  const grid = buildGrid();
  const folk = new Folk(RESIDENTS, seeded(1));
  const w = (minutes: number): FolkWorld => ({ grid, minutes, taken: () => null });
  folk.update(0.1, w(12 * 60 + 40));
  const oono = folk.byId('oono')!;
  assert.deepEqual([oono.scene, oono.tx, oono.ty, oono.arrived], [null, 11, 20, true]);
  const tanaka = folk.byId('tanaka')!;
  assert.equal(tanaka.scene, 'away');
  // Just after two, 黒田さん is still at the cat and about to set off for the plaza.
  folk.update(0.1, w(14 * 60 + 3));
  const kuroda = folk.byId('kuroda')!;
  assert.deepEqual([kuroda.tx, kuroda.ty], [8, 19]);
  folk.update(0.1, w(14 * 60 + 3.1));
  assert.equal(kuroda.goal, 3);
  assert.equal(kuroda.arrived, false);
  // At eight in the morning しょうた is still at home, and leaves for school two minutes later.
  folk.update(0.1, w(8 * 60 - 60));
  folk.update(0.1, w(8 * 60));
  const shota = folk.byId('shota')!;
  assert.equal(shota.scene, 'away');
  let minutes = 8 * 60;
  let seen = false;
  while (minutes < 8 * 60 + 20) {
    folk.update(0.1, w((minutes += 0.1)));
    if (shota.scene === null) seen = true;
  }
  assert.ok(seen, 'しょうた comes out of the apartment on the way to school');
  assert.equal(shota.scene, 'away');
  assert.equal(shota.via, 'west');
});

test('the dog stays with its owner and waits outside while he is in a shop', () => {
  const grid = buildGrid();
  let waited = false;
  let walked = 0;
  simulate(grid, 8 * 60 + 40, 9 * 60 + 40, null, (folk) => {
    const dog = folk.pets[0]!;
    const oono = folk.byId('oono')!;
    if (oono.scene === null && dog.scene === null && !dog.dest && !oono.dest) {
      walked++;
      assert.ok(Math.abs(dog.tx - oono.tx) + Math.abs(dog.ty - oono.ty) <= 6, 'the dog keeps up');
    }
    if (oono.scene === 'konbini' && oono.arrived && !dog.dest) {
      const door = doorSpot(buildingFor('konbini'))!;
      assert.equal(dog.scene, null);
      if (Math.abs(dog.tx - door.tx) + Math.abs(dog.ty - door.ty) <= 2) waited = true;
    }
  });
  assert.ok(walked > 0);
  assert.ok(waited, 'コロ waits by the konbini door');
});

test('shops have customers: seats and shelves to go to, away from the counter and the door', () => {
  for (const place of ['cafe', 'konbini', 'pharmacy', 'restaurant', 'diner', 'post', 'station'] as const) {
    const room = roomFor(place);
    const spots = shopSpots(room, reservedIn(place));
    assert.ok(spots.length >= 4, `${place} has ${spots.length} spots`);
    const talk = talkSpot(room)!;
    for (const s of spots) {
      assert.ok(Math.abs(s.at.tx - talk.tx) + Math.abs(s.at.ty - talk.ty) > 1, `${place}: ${s.at.tx},${s.at.ty} clear of the counter`);
      assert.notEqual(cellAt(room, s.at.tx, s.at.ty), 'V', 'not on the regular’s stool');
      for (const r of reservedIn(place)) assert.ok(r.tx !== s.at.tx || r.ty !== s.at.ty, `${place}: not where a townsperson sits`);
    }
  }
  assert.equal(capFor('home', 12 * 60), 0);
  assert.ok(capFor('restaurant', 12 * 60) > capFor('restaurant', 16 * 60), 'busier at lunch');
});

test('customers come in, settle, leave again, never stand on you, and all go at closing time', () => {
  const room = roomFor('restaurant');
  const you = talkSpot(room)!;
  const crowd = new Crowd(5, seeded(7));
  let minutes = 12 * 60;
  const w = (open: boolean): CrowdWorld => ({ minutes, open, taken: (p) => (p.tx === you.tx && p.ty === you.ty ? 'player' : null) });
  crowd.enter('restaurant', w(true));
  assert.ok(crowd.people.length >= 1, 'someone is already eating');
  const seen = new Set<number>();
  let most = 0;
  let settled = 0;
  for (let t = 0; t < 240; t += 0.1) {
    minutes += 0.1;
    crowd.update(0.1, w(true));
    most = Math.max(most, crowd.people.length);
    const tiles = new Set<string>();
    for (const s of crowd.people) {
      seen.add(s.id);
      if (s.settled) settled++;
      assert.ok(!(s.tx === you.tx && s.ty === you.ty), 'never on your tile');
      if (!s.dest && !s.settled) continue;
      if (s.settled) {
        const key = `${s.tx},${s.ty}`;
        assert.ok(!tiles.has(key), `two customers on ${key}`);
        tiles.add(key);
      }
    }
  }
  assert.ok(seen.size >= 5, `${seen.size} customers came and went`);
  assert.ok(most <= capFor('restaurant', 12 * 60) + 1 && most >= 2, `${most} at once`);
  assert.ok(settled > 0);
  // Closed: everyone heads out, and nobody new comes in.
  for (let t = 0; t < 60; t += 0.1) crowd.update(0.1, w(false));
  assert.equal(crowd.people.length, 0, 'empty after closing');
});
