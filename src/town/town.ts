// The walkable town, and the insides of its places. You walk tile to tile with the arrow
// keys or WASD, or click or tap to walk somewhere. Walking into a door takes you inside;
// inside, you talk to the staff across the counter and walk back out through the door.
// The Town keeps where everyone is and what they're doing; a Painter draws it.

import type { Input } from '../engine/input.ts';
import { sfx } from '../audio/sound.ts';
import { keeperAt } from './festart.ts';
import { StreetLife, type Walker } from './life.ts';
import {
  BOARD, BOARD_SPOT, BUILDINGS, buildGrid, buildingFor, CAT_BENCH, DIRS, doorSpot, facingTo, festivalGrid, findPath, GROUND, isSolid,
  NEIGHBOUR_ROUTE, stallAt, STALLS, stallSpot, START, TILE, VIEW_H, VIEW_W, COLS,
  type DoorPlace, type Facing, type Grid, type TilePos,
} from './map.ts';
import { bedSpot, bedTiles, cellAt, doorCell, doorTo, roomDoor, roomEntrance, roomFor, ROOMS, roomSolid, staffSpot, talkSpot, thingAt, thingNear, thingSpot, type RoomDef, type Scene } from './rooms.ts';
import { Painter, SPRITE_LIFT } from './painter.ts';
import type { Actor, Interactable, Said, TownHooks, Weather } from './types.ts';

const STILL = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;

/** Seconds per tile. */
const PLAYER_STEP = 0.19;
const NEIGHBOUR_STEP = 0.34;
/** A tap of a new direction only turns you; holding it this long walks. */
const TURN_HOLD = 0.08;
/** Seconds the screen takes to fade in after going through a door. */
const FADE = 0.28;

const KEYS: [Facing, string[]][] = [
  ['up', ['ArrowUp', 'KeyW']],
  ['down', ['ArrowDown', 'KeyS']],
  ['left', ['ArrowLeft', 'KeyA']],
  ['right', ['ArrowRight', 'KeyD']],
];

function actorAt(p: TilePos, dir: Facing): Actor {
  return { tx: p.tx, ty: p.ty, px: p.tx * TILE, py: p.ty * TILE, dir, dest: null, t: 0, steps: 0 };
}

const same = (a: TilePos, b: TilePos) => a.tx === b.tx && a.ty === b.ty;

export class Town {
  readonly canvas: HTMLCanvasElement;
  private readonly hooks: TownHooks;
  private readonly painter: Painter;
  private readonly baseGrid = buildGrid();
  private grid: Grid = this.baseGrid;
  private readonly life = new StreetLife(this.baseGrid);
  private weather: Weather = 'hare';
  private festival = false;
  /** The place you're inside (or on a trip), or null on the street. */
  scene: Scene | null = null;
  private fade = 0;

  readonly player: Actor = actorAt(START, 'down');
  readonly neighbor: Actor & { goal: number; wait: number } = {
    ...actorAt({ tx: NEIGHBOUR_ROUTE.start, ty: NEIGHBOUR_ROUTE.ty }, 'right'),
    goal: NEIGHBOUR_ROUTE.to,
    wait: 1,
  };
  private path: TilePos[] = [];
  private then: Interactable | null = null;
  private retries = 0;
  private waitPath = 0;
  private turnHold = 0;
  /** The key named in the hint bubble: 'A' while the on-screen controls are up. */
  hintKey = 'Space';
  private justStepped = false;
  private minutes = 8 * 60;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, hooks: TownHooks) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.painter = new Painter(canvas, hooks, (place) => this.def(place));
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
  }

  /** Whether the town ignores input right now. Asked live, so a click right after a popup closes still counts. */
  get paused(): boolean {
    return this.hooks.busy();
  }

  setMinutes(m: number): void {
    this.minutes = m;
  }

  /** Today's weather, and whether the festival is on (its stalls stand in the park). */
  setDay(d: { weather: Weather; festival: boolean }): void {
    this.weather = d.weather;
    if (d.festival !== this.festival) {
      this.festival = d.festival;
      this.grid = d.festival ? festivalGrid(this.baseGrid) : this.baseGrid;
      this.life.setGrid(this.grid);
    }
    this.life.reset();
    this.painter.speech.clear();
  }

  get today(): { weather: Weather; festival: boolean } {
    return { weather: this.weather, festival: this.festival };
  }

  private get still(): boolean {
    return !!STILL?.matches;
  }

  /** Signs change as furigana fade; they're redrawn every frame, so nothing to rebuild. */
  invalidate(): void {}

  /** A new day starts at home, by the bed. */
  resetPlayer(): void {
    this.scene = 'home';
    Object.assign(this.player, actorAt(ROOMS.home.start ?? roomEntrance(ROOMS.home), 'down'));
    this.path = [];
    this.then = null;
    this.fade = FADE;
  }

  /** Rooms that change: yours at home with what you've bought, and the ryokan room as tonight's stay has it. */
  private overrides = new Map<Scene, RoomDef>();

  setHome(room: RoomDef): void {
    this.setRoom('home', room);
  }

  /** Use this map for a place from now on (and redraw it). */
  setRoom(place: Scene, room: RoomDef): void {
    const was = this.overrides.get(place);
    this.overrides.set(place, room);
    if (!was || JSON.stringify(was) !== JSON.stringify(room)) this.painter.forgetRoom(place);
  }

  /** What the player is wearing: everyday clothes, or the ryokan's yukata. */
  private outfit: 'clothes' | 'yukata' = 'clothes';

  setOutfit(o: 'clothes' | 'yukata'): void {
    this.outfit = o;
  }

  private def(place: Scene): RoomDef {
    return this.overrides.get(place) ?? roomFor(place);
  }

  private get room(): RoomDef | null {
    return this.scene ? this.def(this.scene) : null;
  }

  /** Go inside a place, just inside its door (or somewhere else in it). */
  enter(place: Scene, at?: TilePos, dir: Facing = 'up'): void {
    sfx('doorIn');
    this.scene = place;
    Object.assign(this.player, actorAt(at ?? roomEntrance(this.def(place)), dir));
    this.path = [];
    this.then = null;
    this.fade = FADE;
  }

  /** Wake up by the bed in a place (the futon at the ryokan). */
  wakeAt(place: Scene): void {
    this.enter(place, bedSpot(this.def(place)) ?? undefined, 'down');
  }

  /** Walk out onto the street, in front of the door. */
  leave(): void {
    const place = this.scene;
    if (!place) return;
    sfx('doorOut');
    const exit = this.def(place).exit;
    if (exit === 'train') {
      // Back to the platform: the game takes you home by train.
      this.path = [];
      this.then = null;
      this.hooks.onInteract({ kind: 'train' });
      return;
    }
    if (exit) {
      // Out of a trip place, onto the path in front of its door.
      const d = doorCell(this.def(exit), place as Exclude<Scene, DoorPlace>);
      this.enter(exit, d ? { tx: d.tx, ty: d.ty + 1 } : undefined, 'down');
      return;
    }
    this.scene = null;
    Object.assign(this.player, actorAt(doorSpot(buildingFor(place as DoorPlace))!, 'down'));
    this.path = [];
    this.then = null;
    this.fade = FADE;
  }

  /** Stand at the counter inside a place (by the bed at home), or next to the neighbour (play-test helper). */
  debugGoTo(place: Scene | 'tanaka'): void {
    this.path = [];
    this.then = null;
    if (place !== 'tanaka') {
      this.enter(place);
      const room = this.def(place);
      Object.assign(this.player, actorAt(talkSpot(room) ?? bedSpot(room) ?? roomEntrance(room), 'up'));
      this.fade = 0;
      return;
    }
    this.scene = null;
    const n = this.neighbourTile();
    for (const d of Object.values(DIRS)) {
      const p = { tx: n.tx + d.dx, ty: n.ty + d.dy };
      if (!isSolid(this.grid, p.tx, p.ty)) {
        Object.assign(this.player, actorAt(p, facingTo(p, n)));
        return;
      }
    }
  }

  // ---------------------------------------------------------------- helpers

  private tileOf(a: Actor): TilePos {
    return { tx: a.tx, ty: a.ty };
  }

  /** The neighbour's tile, or where they're stepping to. */
  private neighbourTile(): TilePos {
    return this.neighbor.dest ?? this.tileOf(this.neighbor);
  }

  private neighbourOn(p: TilePos): boolean {
    if (!this.hooks.neighborAvailable()) return false;
    return same(this.tileOf(this.neighbor), p) || (this.neighbor.dest !== null && same(this.neighbor.dest, p));
  }

  private playerOn(p: TilePos): boolean {
    return same(this.tileOf(this.player), p) || (this.player.dest !== null && same(this.player.dest, p));
  }

  private blockedForPlayer = (tx: number, ty: number): boolean => {
    const room = this.room;
    if (room) return roomSolid(room, tx, ty);
    return isSolid(this.grid, tx, ty) || this.neighbourOn({ tx, ty });
  };

  /** Stand anywhere on the street, facing some way (play-test helper). */
  debugStreet(tx: number, ty: number, dir: Facing): void {
    this.scene = null;
    this.path = [];
    this.then = null;
    this.fade = 0;
    Object.assign(this.player, actorAt({ tx, ty }, dir));
  }

  /** Stand in front of a door on the street (play-test helper). */
  debugTownDoor(place: DoorPlace): void {
    this.scene = null;
    this.path = [];
    this.then = null;
    this.fade = 0;
    Object.assign(this.player, actorAt(doorSpot(buildingFor(place))!, 'up'));
  }

  private doorAt(p: TilePos): DoorPlace | null {
    if (this.scene) return null;
    for (const b of BUILDINGS) {
      const s = doorSpot(b);
      if (s && same(s, p)) return b.door!.place;
    }
    return null;
  }

  private ahead(a: Actor): TilePos {
    const d = DIRS[a.dir];
    return { tx: a.tx + d.dx, ty: a.ty + d.dy };
  }

  /** What the player could interact with from where they stand. */
  nearby(): Interactable | null {
    if (this.player.dest) return null;
    const me = this.tileOf(this.player);
    const room = this.room;
    if (room) {
      const talk = talkSpot(room);
      if (talk && same(talk, me)) return { kind: 'staff', place: room.place };
      if (bedTiles(room).some((b) => Math.abs(b.tx - me.tx) + Math.abs(b.ty - me.ty) === 1)) return { kind: 'bed' };
      const thing = thingNear(room, me);
      if (thing && (thing !== 'guest' || this.hooks.guest?.())) return { kind: 'thing', id: thing };
      return null;
    }
    const ahead = this.ahead(this.player);
    if (this.neighbourOn(ahead)) return { kind: 'npc', id: 'tanaka' };
    const door = this.doorAt(me);
    if (door) return { kind: 'door', place: door };
    if (same(me, BOARD_SPOT)) return { kind: 'board' };
    const stall = this.festival ? stallAt(ahead.tx, ahead.ty) : null;
    if (stall) return { kind: 'stall', id: stall.id };
    if (same(ahead, CAT_BENCH)) return { kind: 'cat' };
    if (this.hooks.neighborAvailable() && !this.neighbor.dest) {
      const n = this.tileOf(this.neighbor);
      if (Math.abs(n.tx - me.tx) + Math.abs(n.ty - me.ty) === 1) return { kind: 'npc', id: 'tanaka' };
    }
    return null;
  }

  private interact(target: Interactable): void {
    this.path = [];
    this.then = null;
    if (target.kind === 'npc') {
      const n = this.tileOf(this.neighbor);
      this.player.dir = facingTo(this.tileOf(this.player), n);
      this.neighbor.dir = facingTo(n, this.tileOf(this.player));
    } else if (target.kind === 'bed') {
      const me = this.tileOf(this.player);
      const b = bedTiles(this.room!).find((t) => Math.abs(t.tx - me.tx) + Math.abs(t.ty - me.ty) === 1);
      if (b) this.player.dir = facingTo(me, b);
    } else if (target.kind === 'thing') {
      const me = this.tileOf(this.player);
      const room = this.room!;
      for (const d of Object.values(DIRS)) {
        if (thingAt(room, me.tx + d.dx, me.ty + d.dy) === target.id) this.player.dir = facingTo(me, { tx: me.tx + d.dx, ty: me.ty + d.dy });
      }
    } else if (target.kind === 'cat') {
      this.player.dir = facingTo(this.tileOf(this.player), CAT_BENCH);
      this.say('cat', () => ({ x: CAT_BENCH.tx * TILE + 8, y: CAT_BENCH.ty * TILE - 8 }));
      return;
    } else this.player.dir = 'up';
    if (target.kind === 'stall' && target.id !== 'kingyo') {
      // The other stalls just call out to you.
      const s = STALLS.find((x) => x.id === target.id)!;
      const k = keeperAt(s);
      this.say(`stall:${s.id}`, () => ({ x: k.x + 8, y: k.y - 6 }));
      return;
    }
    this.hooks.onInteract(target);
  }

  /** Put up a speech bubble over someone, if they have something to say. */
  private say(who: string, at: () => { x: number; y: number }, line?: Said | null): boolean {
    const said = line ?? this.hooks.chatter(who.startsWith('passer:') ? 'street' : who);
    if (!said) return false;
    this.painter.speech.add(who, at, said);
    return true;
  }

  private passerSays(a: Walker): void {
    if (this.say(`passer:${a.id}`, () => ({ x: a.px + 8, y: a.py - SPRITE_LIFT - 2 }))) this.life.stopFor(a, this.tileOf(this.player), 2.2);
    else a.talked = true;
  }

  // ---------------------------------------------------------------- input

  private toWorld(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * VIEW_W + this.painter.camX, y: ((e.clientY - r.top) / r.height) * VIEW_H + this.painter.camY };
  }

  private onPointer(e: PointerEvent): void {
    if (this.paused) return;
    const p = this.toWorld(e);
    const hit = (s: { x: number; y: number; w: number; h: number }, above = 0) =>
      p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y - above && p.y <= s.y + s.h;
    if (this.room) {
      this.onRoomPointer(p, e, hit);
      return;
    }
    // A word in someone's speech bubble looks it up.
    for (const r of this.painter.speech.bubbleRects) {
      if (hit(r, 2)) {
        this.hooks.onSignClick(r.lemma, e.clientX, e.clientY);
        return;
      }
    }
    for (const s of [...this.painter.signs, ...(this.festival ? this.painter.festSigns : [])]) {
      if (hit(s, 10)) {
        this.hooks.onSignClick(s.word, e.clientX, e.clientY);
        return;
      }
    }
    for (const s of this.painter.speech.plateRects) {
      if (hit(s)) {
        this.hooks.onSignClick(s.word, e.clientX, e.clientY);
        return;
      }
    }
    // Clicking the neighbour walks up to them and says hello.
    const n = this.neighbor;
    if (this.hooks.neighborAvailable() && p.x >= n.px - 2 && p.x <= n.px + TILE + 2 && p.y >= n.py - SPRITE_LIFT - 2 && p.y <= n.py + TILE) {
      this.retries = 0;
      this.goTalk();
      return;
    }
    // Tapping a passer-by: they say something.
    for (const a of this.life.passers) {
      if (p.x >= a.px - 1 && p.x <= a.px + TILE + 1 && p.y >= a.py - SPRITE_LIFT - 2 && p.y <= a.py + TILE) {
        this.life.stopFor(a, this.tileOf(this.player), 2.2);
        this.say(`passer:${a.id}`, () => ({ x: a.px + 8, y: a.py - SPRITE_LIFT - 2 }));
        return;
      }
    }
    // The cat on the bench: walk over and look.
    const cat = { x: CAT_BENCH.tx * TILE, y: CAT_BENCH.ty * TILE - 8, w: TILE, h: TILE + 4 };
    if (hit(cat)) {
      this.walkBeside(CAT_BENCH, { kind: 'cat' });
      return;
    }
    // A festival stall: walk up to its counter.
    if (this.festival) {
      const st = stallAt(Math.floor(p.x / TILE), Math.floor((p.y + SPRITE_LIFT) / TILE)) ?? stallAt(Math.floor(p.x / TILE), Math.floor((p.y + 20) / TILE));
      if (st) {
        this.walkTo(stallSpot(st), { kind: 'stall', id: st.id });
        return;
      }
    }
    // The notice board, in the plaza by the apartment.
    const foot = (BOARD.ty + 1) * TILE;
    if (p.y < foot && p.y > foot - 28 && Math.floor(p.x / TILE) === BOARD.tx) {
      this.walkTo(BOARD_SPOT, { kind: 'board' });
      return;
    }
    // Clicking a building walks to its door and goes in.
    const b = BUILDINGS.find((bd) => p.x >= bd.x && p.x < bd.x + bd.w && p.y >= bd.y && p.y < bd.y + GROUND);
    if (b?.door) {
      this.walkTo(doorSpot(b)!, { kind: 'door', place: b.door.place });
      return;
    }
    this.walkTo({ tx: Math.floor(p.x / TILE), ty: Math.floor(p.y / TILE) });
  }

  private onRoomPointer(p: { x: number; y: number }, e: PointerEvent, hit: (s: { x: number; y: number; w: number; h: number }, above?: number) => boolean): void {
    const room = this.room!;
    for (const s of this.painter.roomArt(room.place).signs) {
      if (hit(s, 10)) {
        this.hooks.onSignClick(s.word, e.clientX, e.clientY);
        return;
      }
    }
    // Staff sprites stand up into the tile above theirs, so count a tap a little higher.
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor((p.y + SPRITE_LIFT) / TILE);
    const at = cellAt(room, tx, Math.floor(p.y / TILE));
    const staff = staffSpot(room);
    const onStaff = staff && Math.abs(tx - staff.tx) <= 1 && (ty === staff.ty || ty === staff.ty + 1) && (at === 'S' || at === '=' || at === 'm' || at === 'h' || at === '~' || at === 'w');
    if (staff && onStaff) {
      this.walkTo(talkSpot(room)!, { kind: 'staff', place: room.place });
      return;
    }
    if (at === 'b') {
      const spot = bedSpot(room);
      if (spot) this.walkTo(spot, { kind: 'bed' });
      return;
    }
    const thing = thingAt(room, tx, Math.floor(p.y / TILE)) ?? thingAt(room, tx, ty);
    if (thing && (thing !== 'guest' || this.hooks.guest?.())) {
      const spot = thingSpot(room, thing);
      if (spot) this.walkTo(spot, { kind: 'thing', id: thing });
      return;
    }
    // On a trip, tapping a building walks to its door, which goes in.
    if (room.doors && at === '#') {
      const ty0 = Math.floor(p.y / TILE);
      let best: TilePos | null = null;
      for (const d of room.doors) {
        const c = doorCell(room, d.to);
        if (c && c.ty >= ty0 && (!best || Math.abs(c.tx - tx) < Math.abs(best.tx - tx))) best = c;
      }
      if (best) {
        this.walkTo(best);
        return;
      }
    }
    // The door, or the wall either side of it, walks out.
    const door = roomDoor(room);
    if (Math.floor(p.y / TILE) >= door.ty && Math.abs(tx - door.tx) <= 1) {
      this.walkTo(door);
      return;
    }
    this.walkTo({ tx, ty: Math.floor(p.y / TILE) });
  }

  private walkTo(target: TilePos, then: Interactable | null = null): boolean {
    const path = findPath(this.blockedForPlayer, this.player.dest ?? this.tileOf(this.player), target);
    if (!path) return false;
    this.path = path;
    this.then = then;
    this.waitPath = 0;
    return true;
  }

  private goTalk(): void {
    const n = this.neighbourTile();
    const me = this.player.dest ?? this.tileOf(this.player);
    let best: TilePos[] | null = null;
    for (const d of Object.values(DIRS)) {
      const spot = { tx: n.tx + d.dx, ty: n.ty + d.dy };
      const path = same(spot, me) ? [] : findPath(this.blockedForPlayer, me, spot);
      if (path && (!best || path.length < best.length)) best = path;
    }
    if (!best) return;
    this.path = best;
    this.then = { kind: 'npc', id: 'tanaka' };
  }

  /** Walk to the nearest free tile next to something, then use it. */
  private walkBeside(t: TilePos, then: Interactable): void {
    const me = this.player.dest ?? this.tileOf(this.player);
    let best: TilePos[] | null = null;
    for (const d of Object.values(DIRS)) {
      const spot = { tx: t.tx + d.dx, ty: t.ty + d.dy };
      const path = same(spot, me) ? [] : findPath(this.blockedForPlayer, me, spot);
      if (path && (!best || path.length < best.length)) best = path;
    }
    if (!best) return;
    this.path = best;
    this.then = then;
    if (!best.length) this.arrive();
  }

  // ---------------------------------------------------------------- movement

  private startStep(a: Actor, to: TilePos): void {
    a.dir = facingTo(this.tileOf(a), to);
    a.dest = to;
    a.t = 0;
    a.steps++;
  }

  /** Advance a step; returns world pixels moved. */
  private advance(a: Actor, dt: number, stepTime: number): number {
    if (!a.dest) return 0;
    a.t = Math.min(1, a.t + dt / stepTime);
    const ox = a.px;
    const oy = a.py;
    a.px = (a.tx + (a.dest.tx - a.tx) * a.t) * TILE;
    a.py = (a.ty + (a.dest.ty - a.ty) * a.t) * TILE;
    if (a.t >= 1) {
      a.tx = a.dest.tx;
      a.ty = a.dest.ty;
      a.dest = null;
    }
    return Math.abs(a.px - ox) + Math.abs(a.py - oy);
  }

  /** Try to walk one tile; bumping into a door goes in. */
  private tryStep(dir: Facing): void {
    const p = this.player;
    p.dir = dir;
    const to = this.ahead(p);
    if (dir === 'up') {
      const door = this.doorAt(this.tileOf(p));
      if (door) {
        this.interact({ kind: 'door', place: door });
        return;
      }
      if (!this.scene && same(this.tileOf(p), BOARD_SPOT)) {
        this.interact({ kind: 'board' });
        return;
      }
    }
    if (this.blockedForPlayer(to.tx, to.ty)) {
      sfx('bump');
      return;
    }
    this.startStep(p, to);
  }

  update(dt: number, input: Input): { walked: number } {
    this.time += dt;
    if (this.paused) return { walked: 0 };
    this.updateLife(dt);
    const p = this.player;
    let walked = 0;

    // A key pressed and let go between two frames still counts as a tap.
    const keyDir = KEYS.find(([, codes]) => codes.some((c) => input.down(c) || input.pressed(c)))?.[0] ?? null;
    if (keyDir) {
      this.path = [];
      this.then = null;
    }

    if (!p.dest && (input.pressed('Space') || input.pressed('Enter') || input.pressed('KeyE'))) {
      const near = this.nearby();
      if (near) {
        this.interact(near);
        return { walked: 0 };
      }
    }

    // Finish the current step, then maybe start the next in the same frame, so walking
    // a long way doesn't stutter at each tile.
    let left = dt;
    for (let guard = 0; guard < 3 && left > 0; guard++) {
      if (p.dest) {
        const before = p.t;
        walked += this.advance(p, left, PLAYER_STEP);
        left -= (p.t - before) * PLAYER_STEP;
        if (p.dest) break;
        this.justStepped = true;
        sfx('step');
        if (this.room && same(this.tileOf(p), roomDoor(this.room))) {
          this.leave();
          return { walked };
        }
        const into = this.room ? doorTo(this.room, p.tx, p.ty) : null;
        if (into && this.hooks.mayEnter && !this.hooks.mayEnter(into)) {
          // Not allowed through: stay put on the doorway, and stop walking that way.
          this.path = [];
          this.then = null;
          return { walked };
        }
        if (into) {
          this.enter(into);
          return { walked };
        }
        continue;
      }
      if (keyDir) {
        if (keyDir !== p.dir && !this.justStepped) {
          p.dir = keyDir;
          this.turnHold = TURN_HOLD;
          break;
        }
        if (this.turnHold > 0) {
          this.turnHold -= left;
          break;
        }
        this.tryStep(keyDir);
        if (!p.dest) break;
      } else if (this.path.length) {
        // The neighbour keeps walking: aim for where they are now.
        const end = this.path[this.path.length - 1]!;
        const n = this.neighbourTile();
        if (this.then?.kind === 'npc' && Math.abs(end.tx - n.tx) + Math.abs(end.ty - n.ty) !== 1) this.goTalk();
        const next = this.path[0];
        if (!next) continue;
        if (this.blockedForPlayer(next.tx, next.ty)) {
          // The neighbour wandered into the way: find another way round, or wait a moment.
          this.waitPath += left;
          if (!this.walkTo(this.path[this.path.length - 1]!, this.then) && this.waitPath > 1.5) this.path = [];
          break;
        }
        this.path.shift();
        this.startStep(p, next);
      } else {
        this.arrive();
        break;
      }
    }
    if (!keyDir) this.turnHold = 0;
    if (!p.dest && !keyDir) this.justStepped = false;
    if (keyDir && !p.dest) this.justStepped = false;

    if (!this.scene) this.updateNeighbour(dt);
    return { walked };
  }

  /** The street goes on around you: passers-by, birds, trains, and whoever's talking. */
  private updateLife(dt: number): void {
    this.painter.speech.tick(dt);
    if (this.scene) return;
    const me = this.player.dest ?? this.tileOf(this.player);
    this.life.update(dt, {
      player: me,
      neighbour: this.hooks.neighborAvailable() ? this.neighbourTile() : null,
      minutes: this.minutes,
      rain: this.weather === 'ame',
      festival: this.festival,
      still: this.still,
    });
    // Someone passing close by says something (one at a time).
    if (!this.painter.speech.passerTalking) {
      const a = this.life.passers.find((w) => !w.talked && !w.dest && Math.abs(w.tx - me.tx) <= 2 && Math.abs(w.ty - me.ty) <= 1 && w.tx >= 0 && w.tx < COLS);
      if (a) this.passerSays(a);
    }
  }

  private arrive(): void {
    const then = this.then;
    if (!then) return;
    this.then = null;
    if (then.kind === 'cat') {
      this.player.dir = facingTo(this.tileOf(this.player), CAT_BENCH);
      this.interact(then);
      return;
    }
    if (then.kind === 'stall' || then.kind === 'board') {
      this.player.dir = 'up';
      const near = this.nearby();
      if (near?.kind === then.kind) this.interact(near);
      return;
    }
    if (then.kind === 'staff' || then.kind === 'bed' || then.kind === 'thing') {
      const near = this.nearby();
      if (near?.kind === then.kind) this.interact(near);
      return;
    }
    if (then.kind === 'door') {
      if (this.doorAt(this.tileOf(this.player)) === then.place) this.interact(then);
      return;
    }
    const near = this.nearby();
    if (near?.kind === 'npc') {
      this.retries = 0;
      this.interact(near);
    } else if (this.retries++ < 4) this.goTalk();
  }

  private updateNeighbour(dt: number): void {
    const n = this.neighbor;
    if (!this.hooks.neighborAvailable()) return;
    this.advance(n, dt, NEIGHBOUR_STEP);
    if (n.dest) return;
    const me = this.tileOf(this.player);
    const here = this.tileOf(n);
    // Stop and face the player when they come close.
    if (Math.abs(me.tx - here.tx) + Math.abs(me.ty - here.ty) <= 2) {
      n.dir = facingTo(here, me);
      return;
    }
    if (n.wait > 0) {
      n.wait -= dt;
      return;
    }
    if (here.tx === n.goal) {
      n.goal = n.goal === NEIGHBOUR_ROUTE.to ? NEIGHBOUR_ROUTE.from : NEIGHBOUR_ROUTE.to;
      n.wait = 2 + Math.random() * 3;
      n.dir = 'down';
      return;
    }
    const to = { tx: here.tx + Math.sign(n.goal - here.tx), ty: here.ty };
    if (isSolid(this.grid, to.tx, to.ty) || this.playerOn(to)) {
      n.wait = 0.5;
      return;
    }
    this.startStep(n, to);
  }

  render(dt = 0): void {
    this.fade = Math.max(0, this.fade - dt);
    this.painter.render({
      room: this.room,
      player: this.player,
      neighbor: this.neighbor,
      life: this.life,
      weather: this.weather,
      festival: this.festival,
      outfit: this.outfit,
      minutes: this.minutes,
      time: this.time,
      still: this.still,
      fade: this.fade / FADE,
      hint: this.hint(),
    }, dt);
  }

  /** What Space would do here, for the bubble over your head. */
  private hint(): string | null {
    if (this.paused) return null;
    const near = this.nearby();
    if (!near) return null;
    let label: string;
    if (near.kind === 'npc') label = '田中さん';
    else if (near.kind === 'bed') label = 'Sleep';
    else if (near.kind === 'staff') label = this.hooks.staffName(this.def(near.place).staff ?? '');
    else if (near.kind === 'thing') label = this.hooks.thingName(near.id);
    else if (near.kind === 'door') label = this.hooks.sign(buildingFor(near.place).sign).text;
    else if (near.kind === 'board') label = this.hooks.sign('掲示板').text;
    else if (near.kind === 'stall') label = this.hooks.sign(STALLS.find((x) => x.id === near.id)!.sign).text;
    else if (near.kind === 'cat') label = this.hooks.sign('猫').text;
    else return null;
    return `${this.hintKey} ▶ ${label}`;
  }

  /** Shake the camera for a moment (a promotion, a finished day). Skipped with reduced motion. */
  shake(power = 2, secs = 0.35): void {
    this.painter.ambient.shake(power, secs);
  }

  /** A soft flash of light over the scene that fades out. */
  flash(secs = 0.35): void {
    this.painter.ambient.flash(secs);
  }

}

