// Who lives in Kotomachi and where they are through the day. Every day is the same, so
// you can learn when to find someone: 大野さん reads the paper on the east bench after the
// konbini, はるか jogs round the plaza before work, しょうた hunts the pond after school.
// Times are minutes since midnight; each stop lasts until the next one starts.

import { away, bench, hm, inside, loop, seat, street, type Resident } from './folk.ts';
import type { DoorPlace, TilePos } from './map.ts';

export const RESIDENTS: Resident[] = [
  {
    // The neighbour from upstairs: early riser, knows everyone.
    id: 'tanaka',
    step: 0.34,
    home: 'home',
    stops: [
      { at: hm('7:00'), where: street(13, 17, 'down'), doing: 'sweep' },
      { at: hm('9:10'), where: inside('pharmacy', 13, 8), doing: 'medicine' },
      { at: hm('10:00'), where: street(20, 19, 'up'), doing: 'pond' },
      { at: hm('11:30'), where: inside('konbini', 13, 8), doing: 'onigiri' },
      { at: hm('12:00'), where: away('home'), doing: 'home' },
      { at: hm('13:30'), where: seat('post', 14, 8), doing: 'letter' },
      { at: hm('14:30'), where: seat('cafe', 4, 7, 'right'), doing: 'coffee' },
      { at: hm('15:45'), where: street(12, 10, 'left'), doing: 'board' },
      { at: hm('16:30'), where: loop([2, 17], [12, 17]), doing: 'stroll' },
      { at: hm('18:30'), where: away('home'), doing: 'home' },
    ],
  },
  {
    // A retired man from the east side and his dog コロ.
    id: 'oono',
    step: 0.4,
    home: 'east',
    pet: 'dog',
    stops: [
      { at: hm('7:30'), where: loop([20, 19], [20, 22], [9, 22], [9, 19]), doing: 'walk_dog' },
      { at: hm('9:00'), where: inside('konbini', 5, 8), doing: 'newspaper' },
      { at: hm('9:30'), where: bench(25, 19), doing: 'read_paper' },
      { at: hm('11:00'), where: seat('restaurant', 3, 7, 'right'), doing: 'lunch_udon' },
      { at: hm('12:30'), where: street(11, 20, 'right'), doing: 'carp' },
      { at: hm('13:30'), where: seat('post', 12, 8), doing: 'grandkid' },
      { at: hm('14:15'), where: bench(25, 19), doing: 'nap' },
      { at: hm('15:30'), where: away('east'), doing: 'home' },
    ],
  },
  {
    // An office worker who runs before and after the train.
    id: 'haruka',
    step: 0.2,
    home: 'west',
    stops: [
      { at: hm('7:00'), where: loop([1, 8], [30, 8], [30, 10], [1, 10]), doing: 'jog' },
      { at: hm('8:30'), where: seat('cafe', 13, 7, 'left'), doing: 'coffee' },
      { at: hm('9:15'), where: away('station'), doing: 'work' },
      { at: hm('17:30'), where: inside('konbini', 3, 5), doing: 'water' },
      { at: hm('18:00'), where: loop([2, 16], [29, 16], [29, 17], [2, 17]), doing: 'jog' },
      { at: hm('19:30'), where: seat('diner', 4, 6, 'up'), doing: 'dinner' },
      { at: hm('21:00'), where: away('west'), doing: 'home' },
    ],
  },
  {
    // A first-year at the primary school, who lives in your building.
    id: 'shota',
    step: 0.28,
    home: 'home',
    stops: [
      { at: hm('8:02'), where: away('west'), doing: 'school' },
      { at: hm('15:00'), where: street(19, 20, 'left'), doing: 'nushi' },
      { at: hm('16:00'), where: inside('konbini', 15, 5), doing: 'ice' },
      { at: hm('16:30'), where: loop([11, 21], [20, 21]), doing: 'bugs' },
      { at: hm('17:45'), where: away('home'), doing: 'home' },
    ],
  },
  {
    // A photographer from the city who comes out on the train most days. Sunglasses, always.
    id: 'kuroda',
    step: 0.34,
    home: 'station',
    stops: [
      { at: hm('10:00'), where: street(16, 7, 'up'), doing: 'photo' },
      { at: hm('11:00'), where: seat('cafe', 6, 9, 'left'), doing: 'look_photos' },
      { at: hm('12:30'), where: street(8, 19, 'left'), doing: 'cat_photo' },
      { at: hm('14:00'), where: street(27, 10, 'up'), doing: 'sky' },
      { at: hm('15:00'), where: inside('pharmacy', 5, 8), doing: 'eyedrops' },
      { at: hm('15:30'), where: seat('restaurant', 13, 9, 'right'), doing: 'lunch_late' },
      { at: hm('17:00'), where: street(26, 17, 'left'), doing: 'sunset' },
      { at: hm('18:30'), where: away('station'), doing: 'train' },
    ],
  },
];

export const RESIDENT_IDS = RESIDENTS.map((r) => r.id);

/** The tiles inside a place that the townsfolk come to, kept clear of customers. */
export function reservedIn(place: DoorPlace): TilePos[] {
  return RESIDENTS.flatMap((r) => r.stops.map((s) => s.where)).flatMap((w) => (w.kind === 'room' && w.place === place ? [w.at] : []));
}
