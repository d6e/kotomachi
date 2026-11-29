import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, homeRoom } from '../src/game/room.ts';
import { TILE } from '../src/town/map.ts';
import { drawRoom } from '../src/town/roomart.ts';
import { ROOM_COLS, ROOM_ROWS, ROOMS, TRIP_ROOMS, washitsuFor, type RoomDef } from '../src/town/rooms.ts';

const measure = (t: string) => t.length * 10;
const painted = (px: Int16Array) => px.reduce((n, v) => n + (v >= 0 ? 1 : 0), 0);

test('every room draws, wall to wall, with every piece of furniture in it', () => {
  const rooms: [string, RoomDef][] = [
    ...Object.entries(ROOMS),
    ...Object.entries(TRIP_ROOMS),
    ['washitsu with futon', washitsuFor({ attendant: true, futon: true })],
    ['washitsu empty', washitsuFor({ attendant: false, futon: false })],
    ['home fully furnished', homeRoom(CATALOG.map((c) => c.id), [])],
  ];
  for (const [name, room] of rooms) {
    const art = drawRoom(room, measure);
    assert.equal(art.base.w, ROOM_COLS * TILE, name);
    assert.equal(art.base.h, ROOM_ROWS * TILE, name);
    assert.ok(painted(art.base.px) > art.base.px.length / 2, `${name} is mostly painted`);
    for (const s of art.signs) assert.ok(s.word.length > 0, `${name} has no empty signs`);
  }
});
