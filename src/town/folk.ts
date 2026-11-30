// The townsfolk: people with names who live their day on the game clock. Each has a
// list of stops (the konbini at 9, a seat at the cafe after lunch, home at dusk) and
// walks from one to the next with the same path finding the player uses, out through a
// shop's door, along the street and in at the next one. A dog can come along and wait
// outside while its owner shops. Pure state and logic with no DOM, so it can be tested;
// the town draws them and decides when their thoughts show.

import { buildingFor, COLS, doorSpot, findPath, isSolid, LANE_ROW, TILE, type DoorPlace, type Facing, type Grid, type TilePos } from './map.ts';
import { roomDoor, roomFor, roomSolid } from './rooms.ts';

/** The places on the street that townsfolk go into (not your apartment: that's your room). */
export type ShopPlace = Exclude<DoorPlace, 'home'>;
/** Out of sight: off either end of the lane, in at the apartment block's door, or off on a train. */
export type Away = 'west' | 'east' | 'home' | 'station';
/** Where someone is: on the street, inside a place, or out of sight. */
export type Scene = DoorPlace | null | 'away';

export type Spot =
  /** A tile on the street. With `loop` they keep walking round those tiles instead (a jog, a stroll). */
  | { kind: 'street'; at: TilePos; face?: Facing; sit?: boolean; loop?: TilePos[] }
  /** A tile inside a place; `sit` for a chair, a stool or a bench, which nobody walks on otherwise. */
  | { kind: 'room'; place: ShopPlace; at: TilePos; face?: Facing; sit?: boolean }
  | { kind: 'away'; via: Away };

export interface Stop {
  /** From this time, in minutes since midnight, until the next stop's. */
  at: number;
  where: Spot;
  /** What they're doing there: a thought (data/chatter.json's "thoughts") shown now and then while they're there. */
  doing: string;
  /** What they think as they set off for it, if not the same. */
  go?: string;
}

export interface Resident {
  /** Their NPC id. */
  id: string;
  /** Seconds per tile. */
  step: number;
  /** Where they are before their first stop. */
  home: Away;
  stops: Stop[];
  /** A dog that walks with them and waits outside while they're indoors. */
  pet?: 'dog';
}

// Shorthands for writing schedules.
export const street = (tx: number, ty: number, face?: Facing): Spot => ({ kind: 'street', at: { tx, ty }, face });
export const bench = (tx: number, ty: number, face: Facing = 'down'): Spot => ({ kind: 'street', at: { tx, ty }, face, sit: true });
export const loop = (...at: [number, number][]): Spot => ({ kind: 'street', at: { tx: at[0]![0], ty: at[0]![1] }, loop: at.map(([tx, ty]) => ({ tx, ty })) });
export const inside = (place: ShopPlace, tx: number, ty: number, face: Facing = 'up'): Spot => ({ kind: 'room', place, at: { tx, ty }, face });
export const seat = (place: ShopPlace, tx: number, ty: number, face: Facing = 'down'): Spot => ({ kind: 'room', place, at: { tx, ty }, face, sit: true });
export const away = (via: Away): Spot => ({ kind: 'away', via });
export const hm = (s: string): number => {
  const [h, m] = s.split(':').map(Number);
  return h! * 60 + m!;
};

/** Which stop someone is on at this time: the last that has started, or -1 before the first. */
export function stopAt(r: Resident, minutes: number): number {
  let i = -1;
  r.stops.forEach((s, k) => {
    if (s.at <= minutes) i = k;
  });
  return i;
}

export function spotOf(r: Resident, i: number): Spot {
  return i < 0 ? away(r.home) : r.stops[i]!.where;
}

/** A thought for what they're doing: on the way (`go`) or once there. */
export function thoughtOf(r: Resident, i: number, setting: boolean): string | null {
  const s = r.stops[i];
  if (!s) return null;
  return setting ? (s.go ?? s.doing) : s.doing;
}

/** Someone with a name, as they stand right now. */
export interface Townie {
  def: Resident;
  id: string;
  scene: Scene;
  /** Which way they went out of sight, while away. */
  via: Away;
  tx: number;
  ty: number;
  px: number;
  py: number;
  dir: Facing;
  dest: TilePos | null;
  t: number;
  steps: number;
  /** The stop they're making for (or at). */
  goal: number;
  path: TilePos[];
  arrived: boolean;
  /** Sitting down (on a chair, a stool or a bench). */
  sit: boolean;
  /** Seconds to stand still before moving on. */
  wait: number;
  /** Seconds the next tile has been taken. */
  stuck: number;
  /** The next tile of a loop they're walking round. */
  loopAt: number;
  /** Seconds until they think about what they're doing again. */
  muse: number;
  /** The last street tile they stood on, for the dog to find them. */
  lastStreet: TilePos | null;
}

/** A dog out with its owner. */
export interface Pet {
  owner: string;
  scene: DoorPlace | null | 'away';
  tx: number;
  ty: number;
  px: number;
  py: number;
  dir: Facing;
  dest: TilePos | null;
  t: number;
  steps: number;
  sit: boolean;
  wait: number;
}

/** Who's in the way of a step: the player (never walked through), someone else, or nobody. */
export type Taken = 'player' | 'other' | null;

export interface FolkWorld {
  grid: Grid;
  minutes: number;
  /** Whether a tile in a scene is taken by anyone but this one (the player, passers-by, shoppers). */
  taken: (scene: DoorPlace | null, p: TilePos, me: Townie | null) => Taken;
}

export type FolkEvent = { id: string; kind: 'set-off' | 'muse'; thought: string };

/** How long ago a stop must have started for someone to be put straight there; a stop that's only just started, they set off for. */
export const SETTLE_GRACE = 10;
/** A jump in the clock bigger than this (an outing, a shift, a train) puts everyone where they'd be by now. */
export const JUMP = 25;
/** How long someone waits on a taken tile before going round, and before squeezing past someone who isn't you. */
const REPATH_AFTER = 0.8;
const SQUEEZE_AFTER = 4;
/** Give up on the tile they wanted and stop here instead, after waiting this long beside it. */
const SETTLE_AFTER = 6;

const same = (a: TilePos, b: TilePos) => a.tx === b.tx && a.ty === b.ty;
const near = (a: TilePos, b: TilePos) => Math.abs(a.tx - b.tx) + Math.abs(a.ty - b.ty);
const facing = (from: TilePos, to: TilePos): Facing => {
  const dx = to.tx - from.tx;
  const dy = to.ty - from.ty;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
};
const ADJ: TilePos[] = [{ tx: 1, ty: 0 }, { tx: -1, ty: 0 }, { tx: 0, ty: 1 }, { tx: 0, ty: -1 }];

/** Where a dog waits while its owner is inside: just beside the shop's door on the street. */
export function waitSpot(grid: Grid, place: DoorPlace): TilePos {
  const d = doorSpot(buildingFor(place))!;
  for (const o of [{ tx: 1, ty: 0 }, { tx: -1, ty: 0 }, { tx: 1, ty: 1 }, { tx: -1, ty: 1 }, { tx: 0, ty: 1 }]) {
    const p = { tx: d.tx + o.tx, ty: d.ty + o.ty };
    if (!isSolid(grid, p.tx, p.ty)) return p;
  }
  return d;
}

/** Whether a scene's tile can be walked on by townsfolk, letting them onto the one seat they're making for. */
function blockedIn(grid: Grid, scene: DoorPlace | null, target: TilePos | null) {
  const room = scene ? roomFor(scene) : null;
  return (tx: number, ty: number): boolean => {
    if (target && tx === target.tx && ty === target.ty) return room ? tx < 0 || ty < 0 || !room.rows[ty]?.[tx] || room.rows[ty]![tx] === '#' || room.rows[ty]![tx] === ' ' : tx < 0 || ty < 0 || tx >= COLS || ty >= grid.length;
    return room ? roomSolid(room, tx, ty) : isSolid(grid, tx, ty);
  };
}

export class Folk {
  people: Townie[];
  pets: Pet[] = [];
  private last = NaN;
  private readonly rnd: () => number;

  constructor(defs: Resident[], rnd: () => number = Math.random) {
    this.rnd = rnd;
    this.people = defs.map((def) => ({
      def, id: def.id, scene: 'away', via: def.home, tx: 0, ty: 0, px: 0, py: 0, dir: 'down', dest: null, t: 0, steps: 0,
      goal: -1, path: [], arrived: true, sit: false, wait: 0, stuck: 0, loopAt: 0, muse: 10, lastStreet: null,
    }));
    for (const d of defs) if (d.pet) this.pets.push({ owner: d.id, scene: 'away', tx: 0, ty: 0, px: 0, py: 0, dir: 'down', dest: null, t: 0, steps: 0, sit: false, wait: 0 });
  }

  byId(id: string): Townie | undefined {
    return this.people.find((p) => p.id === id);
  }

  /** Forget the clock, so the next update puts everyone where they'd be (a new day, a loaded game). */
  reset(): void {
    this.last = NaN;
  }

  /** Put everyone straight where they'd be at this time. */
  settle(minutes: number, grid: Grid): void {
    this.last = minutes;
    for (const a of this.people) {
      let goal = stopAt(a.def, minutes);
      // A stop that's only just started: be at the one before, about to set off.
      if (goal >= 0 && minutes - a.def.stops[goal]!.at < SETTLE_GRACE) goal--;
      const spot = spotOf(a.def, goal);
      a.goal = goal;
      a.path = [];
      a.dest = null;
      a.t = 0;
      a.wait = 0;
      a.stuck = 0;
      a.loopAt = 0;
      a.arrived = true;
      a.sit = false;
      a.muse = 4 + this.rnd() * 10;
      if (spot.kind === 'away') {
        a.scene = 'away';
        a.via = spot.via;
        continue;
      }
      a.scene = spot.kind === 'room' ? spot.place : null;
      this.put(a, spot.at, spot.face ?? 'down');
      a.sit = !!spot.sit;
      if (spot.kind === 'street') {
        a.lastStreet = { ...spot.at };
        if (spot.loop) {
          a.arrived = false;
          a.loopAt = 1 % spot.loop.length;
        }
      }
    }
    for (const pet of this.pets) this.settlePet(pet, grid);
  }

  private put(a: { tx: number; ty: number; px: number; py: number; dir: Facing; dest: TilePos | null; t: number }, at: TilePos, dir: Facing): void {
    a.tx = at.tx;
    a.ty = at.ty;
    a.px = at.tx * TILE;
    a.py = at.ty * TILE;
    a.dir = dir;
    a.dest = null;
    a.t = 0;
  }

  private settlePet(pet: Pet, grid: Grid): void {
    const o = this.byId(pet.owner)!;
    pet.dest = null;
    pet.wait = 0;
    if (o.scene === 'away') {
      pet.scene = 'away';
      return;
    }
    pet.scene = null;
    if (o.scene) {
      this.put(pet, waitSpot(grid, o.scene), 'up');
      pet.sit = true;
      return;
    }
    const spot = ADJ.map((d) => ({ tx: o.tx + d.tx, ty: o.ty + d.ty })).find((p) => !isSolid(grid, p.tx, p.ty)) ?? { tx: o.tx, ty: o.ty };
    this.put(pet, spot, facing(spot, o));
    pet.sit = true;
  }

  /** Keep someone where they are for a moment (you've called them over, or you're talking). */
  hold(id: string, secs = 0.5): void {
    const a = this.byId(id);
    if (a) a.wait = Math.max(a.wait, secs);
  }

  update(dt: number, w: FolkWorld): FolkEvent[] {
    if (Number.isNaN(this.last) || w.minutes < this.last - 1 || w.minutes - this.last > JUMP) this.settle(w.minutes, w.grid);
    this.last = w.minutes;
    const events: FolkEvent[] = [];
    for (const a of this.people) this.updateOne(a, dt, w, events);
    for (const pet of this.pets) this.updatePet(pet, dt, w);
    return events;
  }

  // ---------------------------------------------------------------- people

  private updateOne(a: Townie, dt: number, w: FolkWorld, events: FolkEvent[]): void {
    if (a.dest) {
      this.advance(a, dt, a.def.step);
      if (a.dest) return;
      if (a.scene === null && (a.tx < 0 || a.tx >= COLS)) {
        // Off the end of the lane: gone.
        a.scene = 'away';
        a.via = a.tx < 0 ? 'west' : 'east';
        return;
      }
      if (a.scene === null) a.lastStreet = { tx: a.tx, ty: a.ty };
    }
    const goal = stopAt(a.def, w.minutes);
    if (goal !== a.goal) {
      a.goal = goal;
      a.path = [];
      a.arrived = false;
      a.loopAt = 0;
      a.stuck = 0;
      a.sit = false;
      a.muse = 12 + this.rnd() * 12;
      const thought = thoughtOf(a.def, goal, true);
      if (thought) events.push({ id: a.id, kind: 'set-off', thought });
    }
    if (a.wait > 0) {
      a.wait -= dt;
      return;
    }
    if (a.arrived) {
      a.muse -= dt;
      if (a.muse <= 0) {
        a.muse = 22 + this.rnd() * 22;
        const thought = thoughtOf(a.def, a.goal, false);
        if (thought && a.scene !== 'away') events.push({ id: a.id, kind: 'muse', thought });
      }
      return;
    }
    this.move(a, spotOf(a.def, a.goal), dt, w);
  }

  /** Take the next step toward a spot, going in and out of doors on the way. */
  private move(a: Townie, spot: Spot, dt: number, w: FolkWorld): void {
    const here = { tx: a.tx, ty: a.ty };
    if (a.scene === 'away') {
      if (spot.kind === 'away' && spot.via === a.via) {
        a.arrived = true;
        return;
      }
      // Out of one way and off by another (home, then off to school): walk it.
      this.emerge(a, w);
      return;
    }
    if (a.scene !== null) {
      const room = roomFor(a.scene);
      if (spot.kind === 'room' && spot.place === a.scene) {
        this.walk(a, spot.at, dt, w, spot);
        return;
      }
      const door = roomDoor(room);
      if (same(here, door)) {
        // Out onto the street, in front of the door.
        const out = doorSpot(buildingFor(a.scene))!;
        if (w.taken(null, out, a) === 'player') {
          a.wait = 0.5;
          return;
        }
        a.scene = null;
        this.put(a, out, 'down');
        a.lastStreet = { ...out };
        a.path = [];
        return;
      }
      this.walk(a, door, dt, w, null);
      return;
    }
    // On the street.
    if (spot.kind === 'street') {
      const target = spot.loop ? spot.loop[a.loopAt % spot.loop.length]! : spot.at;
      if (spot.loop && same(here, target)) {
        a.loopAt = (a.loopAt + 1) % spot.loop.length;
        a.path = [];
        return;
      }
      this.walk(a, target, dt, w, spot.loop ? null : spot);
      return;
    }
    if (spot.kind === 'room' || spot.via === 'home' || spot.via === 'station') {
      const place: DoorPlace = spot.kind === 'room' ? spot.place : (spot.via as 'home' | 'station');
      const ds = doorSpot(buildingFor(place))!;
      if (same(here, ds)) {
        a.path = [];
        a.dir = 'up';
        if (spot.kind === 'away') {
          a.scene = 'away';
          a.via = spot.via;
          a.arrived = true;
          return;
        }
        a.scene = place as ShopPlace;
        this.put(a, roomDoor(roomFor(place)), 'up');
        return;
      }
      this.walk(a, ds, dt, w, null);
      return;
    }
    // Off either end of the lane.
    const west = spot.via === 'west';
    const edge = { tx: west ? 0 : COLS - 1, ty: a.ty === LANE_ROW + 1 ? LANE_ROW + 1 : LANE_ROW };
    if (same(here, edge)) {
      this.startStep(a, { tx: west ? -1 : COLS, ty: edge.ty });
      return;
    }
    this.walk(a, edge, dt, w, null);
  }

  /** Come back into sight: along the lane from off either end, or out of a door. */
  private emerge(a: Townie, w: FolkWorld): void {
    a.path = [];
    a.sit = false;
    if (a.via === 'west' || a.via === 'east') {
      const tx = a.via === 'west' ? -1 : COLS;
      const into = a.via === 'west' ? 0 : COLS - 1;
      const ty = [LANE_ROW, LANE_ROW + 1].find((y) => !w.taken(null, { tx: into, ty: y }, a)) ?? null;
      if (ty === null) {
        a.wait = 0.6;
        return;
      }
      a.scene = null;
      this.put(a, { tx, ty }, a.via === 'west' ? 'right' : 'left');
      this.startStep(a, { tx: into, ty });
      return;
    }
    const out = doorSpot(buildingFor(a.via))!;
    if (w.taken(null, out, a)) {
      a.wait = 0.6;
      return;
    }
    a.scene = null;
    this.put(a, out, 'down');
    a.lastStreet = { ...out };
  }

  /** One step along a path to a tile, waiting for (or going round) whoever's in the way. Arriving settles them there. */
  private walk(a: Townie, target: TilePos, dt: number, w: FolkWorld, settle: Spot | null): void {
    const scene = a.scene as DoorPlace | null;
    const here = { tx: a.tx, ty: a.ty };
    if (same(here, target)) {
      a.path = [];
      if (settle) this.arrive(a, settle);
      return;
    }
    const seatTarget = settle && 'sit' in settle && settle.sit ? target : null;
    const blocked = blockedIn(w.grid, scene, seatTarget);
    const end = a.path[a.path.length - 1];
    if (!end || !same(end, target)) {
      a.path = findPath(blocked, here, target) ?? [];
      if (!a.path.length) {
        a.wait = 1;
        return;
      }
    }
    const next = a.path[0]!;
    const who = w.taken(scene, next, a);
    if (who) {
      a.stuck += dt;
      if (a.stuck > SETTLE_AFTER && settle && same(next, target) && !seatTarget) {
        // Someone's standing where they meant to: this will do.
        this.arrive(a, settle);
        return;
      }
      if (a.stuck > REPATH_AFTER) {
        const round = findPath((x, y) => blocked(x, y) || (!(x === target.tx && y === target.ty) && !!w.taken(scene, { tx: x, ty: y }, a)), here, target);
        if (round?.length && !same(round[0]!, next)) {
          a.path = round;
          return;
        }
      }
      if (!(who === 'other' && a.stuck > SQUEEZE_AFTER)) {
        a.dir = facing(here, next);
        return;
      }
    }
    a.stuck = 0;
    a.path.shift();
    this.startStep(a, next);
  }

  private arrive(a: Townie, spot: Spot): void {
    a.arrived = true;
    a.path = [];
    a.stuck = 0;
    if (spot.kind !== 'away') {
      if (spot.face) a.dir = spot.face;
      a.sit = !!spot.sit;
    }
  }

  private startStep(a: { tx: number; ty: number; dir: Facing; dest: TilePos | null; t: number; steps: number }, to: TilePos): void {
    a.dir = facing({ tx: a.tx, ty: a.ty }, to);
    a.dest = to;
    a.t = 0;
    a.steps++;
  }

  private advance(a: { tx: number; ty: number; px: number; py: number; dest: TilePos | null; t: number }, dt: number, step: number): void {
    if (!a.dest) return;
    a.t = Math.min(1, a.t + dt / step);
    a.px = (a.tx + (a.dest.tx - a.tx) * a.t) * TILE;
    a.py = (a.ty + (a.dest.ty - a.ty) * a.t) * TILE;
    if (a.t >= 1) {
      a.tx = a.dest.tx;
      a.ty = a.dest.ty;
      a.dest = null;
    }
  }

  // ---------------------------------------------------------------- the dog

  private updatePet(pet: Pet, dt: number, w: FolkWorld): void {
    const o = this.byId(pet.owner)!;
    const step = Math.max(0.2, o.def.step * 0.8);
    if (pet.dest) {
      this.advance(pet, dt, step);
      if (pet.dest) return;
    }
    if (pet.wait > 0) {
      pet.wait -= dt;
      return;
    }
    const here = { tx: pet.tx, ty: pet.ty };
    if (pet.scene === 'away') {
      // Back with its owner as soon as they're out on the street.
      if (o.scene === null) {
        pet.scene = null;
        this.put(pet, o.lastStreet ?? { tx: o.tx, ty: o.ty }, o.dir);
        pet.sit = false;
      }
      return;
    }
    let target: TilePos;
    if (o.scene === 'away') {
      // Off after them: gone once it gets where they were last seen.
      target = o.lastStreet ?? here;
      if (same(here, target) || near(here, target) > 40) {
        pet.scene = 'away';
        return;
      }
    } else if (o.scene !== null) {
      target = waitSpot(w.grid, o.scene);
      if (same(here, target)) {
        pet.sit = true;
        pet.dir = 'up';
        return;
      }
    } else {
      const ownerAt = { tx: o.tx, ty: o.ty };
      if (near(here, ownerAt) <= 1 && !o.dest) {
        pet.sit = o.arrived;
        if (!same(here, ownerAt)) pet.dir = facing(here, ownerAt);
        return;
      }
      target = ownerAt;
    }
    pet.sit = false;
    const path = findPath((x, y) => isSolid(w.grid, x, y), here, target);
    const next = path?.[0];
    if (!next) {
      pet.wait = 0.5;
      return;
    }
    // Trot along behind, never onto its owner (or you).
    if (o.scene === null && same(next, { tx: o.tx, ty: o.ty })) return;
    if (w.taken(null, next, null) === 'player') {
      pet.wait = 0.4;
      return;
    }
    this.startStep(pet, next);
  }
}
