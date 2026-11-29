import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, buildGrid, COLS, doorSpot, findPath, GROUND, isSolid, NEIGHBOUR_ROUTE, POND, ROWS, START, TILE, TOWN } from '../src/town/map.ts';
import { NEIGHBOUR, PLAYER, walkFrames, type Dir } from '../src/town/sprites.ts';

test('every door can be reached from the start, and the start is walkable', () => {
  const g = buildGrid();
  assert.equal(g.length, ROWS);
  assert.ok(g.every((r) => r.length === COLS));
  const blocked = (x: number, y: number) => isSolid(g, x, y);
  assert.ok(!blocked(START.tx, START.ty));
  for (const b of BUILDINGS) {
    const spot = doorSpot(b);
    if (!spot) continue;
    assert.ok(!blocked(spot.tx, spot.ty), `${b.id} door spot is blocked`);
    assert.ok(isSolid(g, spot.tx, spot.ty - 1), `${b.id} door is in the wall`);
    assert.ok(findPath(blocked, START, spot), `no way to the ${b.id}`);
  }
});

test('the neighbour route is clear and paths step one tile at a time', () => {
  const g = buildGrid();
  for (let x = NEIGHBOUR_ROUTE.from; x <= NEIGHBOUR_ROUTE.to; x++) assert.ok(!isSolid(g, x, NEIGHBOUR_ROUTE.ty), `route blocked at ${x}`);
  const path = findPath((x, y) => isSolid(g, x, y), START, { tx: 27, ty: 22 })!;
  assert.ok(path.length > 0);
  let at = START;
  for (const p of path) {
    assert.equal(Math.abs(p.tx - at.tx) + Math.abs(p.ty - at.ty), 1);
    assert.ok(!isSolid(g, p.tx, p.ty));
    at = p;
  }
  assert.equal(findPath((x, y) => isSolid(g, x, y), START, { tx: POND.tx + 1, ty: POND.ty + 1 }), null, 'the pond is not walkable');
});

test('each building stands exactly where its letter is on the map', () => {
  for (const b of BUILDINGS) {
    const at: string[] = [];
    TOWN.forEach((row, ty) => [...row].forEach((c, tx) => c === b.letter && at.push(`${tx},${ty}`)));
    const want: string[] = [];
    for (let ty = b.y / TILE; ty < (b.y + GROUND) / TILE; ty++) for (let tx = b.x / TILE; tx < (b.x + b.w) / TILE; tx++) want.push(`${tx},${ty}`);
    assert.deepEqual(at.sort(), want.sort(), b.id);
  }
});

test('your door is near the middle of town', () => {
  const home = doorSpot(BUILDINGS.find((b) => b.id === 'home')!)!;
  assert.ok(Math.abs(home.tx - COLS / 2) <= 2 && Math.abs(home.ty - ROWS / 2) <= 4);
});

test('sprite frames are all 16x16', () => {
  for (const art of [PLAYER, NEIGHBOUR]) {
    for (const dir of ['down', 'up', 'left', 'right'] as Dir[]) {
      for (const f of walkFrames(art, dir)) {
        assert.equal(f.rows.length, 16);
        for (const r of f.rows) assert.equal(r.length, 16, `${dir}: ${r}`);
      }
    }
  }
});
