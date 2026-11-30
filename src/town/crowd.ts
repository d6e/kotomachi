// Customers in the shops: people with no names who come in through the door, find a seat
// or a shelf to look at for a while, and go out again, so a shop is rarely empty. More of
// them at lunch and in the evening, none once a place is closed. Pure state and logic
// with no DOM, so it can be tested; the town draws them.

import { findPath, TILE, type DoorPlace, type Facing, type TilePos } from './map.ts';
import { cellAt, roomDoor, roomEntrance, roomFor, roomSolid, talkSpot, thingSpot, type RoomDef } from './rooms.ts';

/** Somewhere a customer can be: a seat, or the floor in front of a shelf. */
export interface ShopSpot {
  at: TilePos;
  face: Facing;
  sit: boolean;
}

export interface Shopper {
  id: number;
  /** Which of the PASSERS they look like. */
  look: number;
  tx: number;
  ty: number;
  px: number;
  py: number;
  dir: Facing;
  dest: TilePos | null;
  t: number;
  steps: number;
  spot: ShopSpot;
  path: TilePos[];
  /** Here (sitting or browsing), and for how many more seconds. */
  settled: boolean;
  stay: number;
  sit: boolean;
  leaving: boolean;
  wait: number;
  stuck: number;
}

export interface CrowdWorld {
  minutes: number;
  open: boolean;
  /** Whether a tile in the room is taken by the player or a townsperson. */
  taken: (p: TilePos) => 'player' | 'other' | null;
}

/** Seconds per tile. */
export const SHOPPER_STEP = 0.38;
export const STAY = [15, 40] as const;
export const ARRIVE_EVERY = [6, 14] as const;
const SHELF = 'hHfxkm';
const SEAT = 'cvn';
const ADJ: [number, number, Facing][] = [[0, -1, 'up'], [-1, 0, 'left'], [1, 0, 'right'], [0, 1, 'down']];

const same = (a: TilePos, b: TilePos) => a.tx === b.tx && a.ty === b.ty;
const dist = (a: TilePos, b: TilePos) => Math.abs(a.tx - b.tx) + Math.abs(a.ty - b.ty);

/**
 * The seats and the places in front of shelves where customers go, keeping clear of the
 * counter (where you talk to the staff), the door, anything you can use, and the spots
 * the townsfolk come to.
 */
export function shopSpots(room: RoomDef, reserved: TilePos[] = []): ShopSpot[] {
  const talk = talkSpot(room);
  const door = roomDoor(room);
  const entrance = roomEntrance(room);
  const things = (room.things ?? []).map((t) => thingSpot(room, t.id)).filter((p): p is TilePos => !!p);
  const keepClear = (p: TilePos) =>
    (talk && dist(p, talk) <= 1) || dist(p, door) <= 1 || same(p, entrance) || things.some((t) => same(t, p)) || reserved.some((r) => same(r, p));
  const out: ShopSpot[] = [];
  room.rows.forEach((row, ty) =>
    [...row].forEach((ch, tx) => {
      const at = { tx, ty };
      if (keepClear(at)) return;
      if (SEAT.includes(ch)) {
        // Face the table beside a chair; a stool faces the counter.
        const table = ADJ.find(([dx, dy]) => cellAt(room, tx + dx, ty + dy) === 't');
        out.push({ at, face: ch === 'v' ? 'up' : (table?.[2] ?? 'down'), sit: true });
        return;
      }
      if (roomSolid(room, tx, ty)) return;
      const shelf = ADJ.find(([dx, dy]) => SHELF.includes(cellAt(room, tx + dx, ty + dy)));
      if (shelf) out.push({ at, face: shelf[2], sit: false });
    }),
  );
  return out;
}

/** How many customers a place has at this time of day: busier at meal times and rush hours. */
export function capFor(place: DoorPlace, minutes: number): number {
  const h = minutes / 60;
  const between = (a: number, b: number) => h >= a && h < b;
  switch (place) {
    case 'cafe': return between(8, 10) || between(12, 15) ? 3 : 2;
    case 'restaurant': return between(11.5, 13.5) || between(18, 20.5) ? 4 : 1;
    case 'diner': return between(18, 21.5) ? 4 : 2;
    case 'konbini': return between(7, 9) || between(12, 13) || between(17, 19.5) ? 3 : 2;
    case 'pharmacy': return between(10, 12) || between(16, 18) ? 2 : 1;
    case 'post': return between(9, 11) ? 2 : 1;
    case 'station': return between(7, 9.5) || between(17, 19.5) ? 4 : 2;
    case 'home': return 0;
  }
}

export class Crowd {
  place: DoorPlace | null = null;
  people: Shopper[] = [];
  private room: RoomDef | null = null;
  private spots: ShopSpot[] = [];
  private next = 0;
  private nextId = 1;
  private readonly rnd: () => number;
  private readonly looks: number;

  constructor(looks: number, rnd: () => number = Math.random) {
    this.looks = looks;
    this.rnd = rnd;
  }

  /** You've come in: a customer or two are already here, if it's open. */
  enter(place: DoorPlace, w: CrowdWorld, reserved: TilePos[] = []): void {
    this.place = place;
    this.room = roomFor(place);
    this.spots = place === 'home' ? [] : shopSpots(this.room, reserved);
    this.people = [];
    this.next = this.span(ARRIVE_EVERY);
    if (!w.open) return;
    const seed = Math.min(capFor(place, w.minutes), 1 + Math.floor(this.rnd() * 2));
    for (let i = 0; i < seed; i++) {
      const spot = this.freeSpot(w);
      if (!spot) break;
      const s = this.make(spot.at, spot);
      this.settle(s);
      s.stay = this.span(STAY) * (0.3 + this.rnd() * 0.7);
      this.people.push(s);
    }
  }

  leave(): void {
    this.place = null;
    this.room = null;
    this.people = [];
  }

  /** The customer on (or stepping onto) a tile. */
  at(p: TilePos): Shopper | undefined {
    return this.people.find((s) => same(s, p) || (!!s.dest && same(s.dest, p)));
  }

  update(dt: number, w: CrowdWorld): void {
    if (!this.room) return;
    const cap = w.open ? capFor(this.place!, w.minutes) : 0;
    // Closing time: everyone heads out.
    if (!cap) for (const s of this.people) this.go(s);
    this.next -= dt;
    if (this.next <= 0) {
      this.next = this.span(ARRIVE_EVERY);
      if (this.people.filter((s) => !s.leaving).length < cap) this.arrive(w);
    }
    for (const s of this.people) this.step(s, dt, w);
    this.people = this.people.filter((s) => !(s.leaving && !s.dest && same(s, roomDoor(this.room!))));
  }

  private span([a, b]: readonly [number, number]): number {
    return a + this.rnd() * (b - a);
  }

  private make(at: TilePos, spot: ShopSpot): Shopper {
    return {
      id: this.nextId++, look: Math.floor(this.rnd() * this.looks), tx: at.tx, ty: at.ty, px: at.tx * TILE, py: at.ty * TILE,
      dir: 'up', dest: null, t: 0, steps: 0, spot, path: [], settled: false, stay: this.span(STAY), sit: false, leaving: false, wait: 0, stuck: 0,
    };
  }

  private freeSpot(w: CrowdWorld): ShopSpot | null {
    const free = this.spots.filter((sp) => !w.taken(sp.at) && !this.people.some((s) => same(s.spot.at, sp.at) || same(s, sp.at)));
    return free.length ? free[Math.floor(this.rnd() * free.length)]! : null;
  }

  private arrive(w: CrowdWorld): void {
    const door = roomDoor(this.room!);
    if (w.taken(door) || this.at(door)) return;
    const spot = this.freeSpot(w);
    if (!spot) return;
    this.people.push(this.make(door, spot));
  }

  private settle(s: Shopper): void {
    s.settled = true;
    s.sit = s.spot.sit;
    s.dir = s.spot.face;
    s.path = [];
  }

  private go(s: Shopper): void {
    if (s.leaving) return;
    s.leaving = true;
    s.settled = false;
    s.sit = false;
    s.path = [];
  }

  private step(s: Shopper, dt: number, w: CrowdWorld): void {
    if (s.dest) {
      s.t = Math.min(1, s.t + dt / SHOPPER_STEP);
      s.px = (s.tx + (s.dest.tx - s.tx) * s.t) * TILE;
      s.py = (s.ty + (s.dest.ty - s.ty) * s.t) * TILE;
      if (s.t < 1) return;
      s.tx = s.dest.tx;
      s.ty = s.dest.ty;
      s.dest = null;
    }
    if (s.wait > 0) {
      s.wait -= dt;
      return;
    }
    if (s.settled) {
      s.stay -= dt;
      if (s.stay <= 0) this.go(s);
      return;
    }
    const room = this.room!;
    const target = s.leaving ? roomDoor(room) : s.spot.at;
    if (same(s, target)) {
      if (!s.leaving) this.settle(s);
      return;
    }
    const others = (p: TilePos) => !!w.taken(p) || this.people.some((o) => o !== s && (same(o, p) || (!!o.dest && same(o.dest, p))));
    const blocked = (x: number, y: number) => !(x === target.tx && y === target.ty) && roomSolid(room, x, y);
    if (!s.path.length || !same(s.path[s.path.length - 1]!, target)) s.path = findPath(blocked, s, target) ?? [];
    const next = s.path[0];
    if (!next) {
      // Nowhere to go (someone took the seat): leave.
      if (!s.leaving) this.go(s);
      s.wait = 1;
      return;
    }
    const who = w.taken(next) ?? (others(next) ? 'other' : null);
    if (who) {
      s.stuck += dt;
      s.dir = facing(s, next);
      if (s.stuck > 0.8) {
        const round = findPath((x, y) => blocked(x, y) || (!(x === target.tx && y === target.ty) && others({ tx: x, ty: y })), s, target);
        if (round?.length && !same(round[0]!, next)) s.path = round;
      }
      // Their seat's been taken while they waited: give up on it.
      if (s.stuck > 3 && same(next, target) && !s.leaving) this.go(s);
      if (who === 'player' || s.stuck < 4) return;
    }
    s.stuck = 0;
    s.path.shift();
    s.dir = facing(s, next);
    s.dest = next;
    s.t = 0;
    s.steps++;
  }
}

function facing(from: TilePos, to: TilePos): Facing {
  const dx = to.tx - from.tx;
  const dy = to.ty - from.ty;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}
