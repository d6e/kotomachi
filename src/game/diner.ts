// The diner (食堂) past the station: a small counter place that opens in the evening. You
// read the menu (お品書き), order any dish on it, or ask for one that isn't, and get to
// know the regulars, one a night, a little more each time you talk. Pure data and logic,
// no DOM, so it can be tested.

import dinerJson from '../../data/diner.json' with { type: 'json' };
import { scenarioById } from './content.ts';
import type { Keepsake } from './room.ts';
import type { DinerState, GameData } from './state.ts';
import type { NpcId, VariantDef } from '../scenario/types.ts';

export const DINER_ORDER = 'diner_order';

export type DishCategory = 'teishoku' | 'ippin' | 'rice' | 'drink' | 'off';

/** A dish on the menu (or one you can ask for), with what it is and one way to order it. */
export interface Dish {
  id: string;
  cat: DishCategory;
  /** Its name as markup, its price, and what it is in a few words. */
  word: string;
  price: number;
  en: string;
  /** A longer note on what it is. */
  what: string;
  /** One way to order it (markup) and its English. */
  order: string;
  order_en: string;
}

interface DinerData {
  categories: { id: DishCategory; word: string; en: string }[];
  dishes: { id: string; cat: DishCategory; what: string; order: string; order_en: string }[];
  specials: string[];
  soldOut: string[];
}
const data = dinerJson as unknown as DinerData;

export const CATEGORIES = data.categories;

function variants(): VariantDef[] {
  return scenarioById[DINER_ORDER]?.variants ?? [];
}

export const DISHES: Dish[] = data.dishes.map((d) => {
  const v = variants().find((x) => x.id === d.id);
  if (!v) throw new Error(`diner: no diner_order variant for ${d.id}`);
  return { ...d, word: v.slots.dish!, price: v.price ?? 0, en: v.slots.dish_en! };
});
export const dishById: Record<string, Dish> = Object.fromEntries(DISHES.map((d) => [d.id, d]));

/** The regulars, the stool they sit on in turn, and what each gives you when their story ends. */
export const REGULARS: { id: NpcId; keepsake: Keepsake }[] = [
  { id: 'ogawa', keepsake: { id: 'minicar', word: 'ミニカー', from: 'ogawa' } },
  { id: 'chinatsu', keepsake: { id: 'hashioki', word: '箸置き', from: 'chinatsu' } },
  { id: 'kimura', keepsake: { id: 'yunomi', word: '湯呑み', from: 'kimura' } },
  { id: 'misaki', keepsake: { id: 'nigaoe', word: '似顔絵', from: 'misaki' } },
];
export const DINER_KEEPSAKES: Keepsake[] = REGULARS.map((r) => r.keepsake);
/** Beats in each regular's story; after the last, they just say hello. */
export const BEATS = 3;

export function regularScenario(id: string): string {
  return `regular_${id}`;
}

/** What the diner remembers, made if it isn't there yet. */
export function dinerOf(g: GameData): DinerState {
  return (g.diner ??= { visits: 0, tried: [], beats: {}, met: {} });
}

/** Who's on the end stool tonight: the regulars take turns, one a night. */
export function regularOn(day: number): NpcId {
  return REGULARS[((day - 1) % REGULARS.length + REGULARS.length) % REGULARS.length]!.id;
}

/** Tonight's recommendation and the dish that's run out, each changing by the day. */
export function specialOn(day: number): string {
  return data.specials[(day - 1 + data.specials.length * 100) % data.specials.length]!;
}
export function soldOutOn(day: number): string {
  return data.soldOut[(day - 1 + data.soldOut.length * 100) % data.soldOut.length]!;
}

/** Which part of a regular's story is next: b1, b2, b3, then just a hello. */
export function beatVariant(g: GameData, id: string): string {
  const n = dinerOf(g).beats[id] ?? 0;
  return n >= BEATS ? 'again' : `b${n + 1}`;
}

/** Whether a regular's story can move on today (once a day each). */
export function storyMovesToday(g: GameData, id: string): boolean {
  return dinerOf(g).met[id] !== g.day && (dinerOf(g).beats[id] ?? 0) < BEATS;
}

/** After a chat with a regular. Returns the keepsake when their story has just ended. */
export function afterChat(g: GameData, id: string, variant: string, ended: boolean): Keepsake | null {
  const d = dinerOf(g);
  if (!ended || variant === 'again') return null;
  if (d.met[id] === g.day) return null;
  d.met[id] = g.day;
  const n = (d.beats[id] ?? 0) + 1;
  d.beats[id] = Math.min(BEATS, n);
  return n === BEATS ? REGULARS.find((r) => r.id === id)?.keepsake ?? null : null;
}

/** After a meal: one more visit, and the dish counts as tried. Returns whether it's new to you. */
export function afterMeal(g: GameData, dish: string): boolean {
  const d = dinerOf(g);
  d.visits += 1;
  if (d.tried.includes(dish)) return false;
  d.tried.push(dish);
  return true;
}

/** What the cook says as you come in: more familiar the more often you've eaten here. */
export const HELLOS: { from: number; line: string; en: string }[] = [
  { from: 0, line: 'いらっしゃい 。 どうぞ 、 空いて=空く いる 席 に 。', en: 'Welcome. Sit anywhere that’s free.' },
  { from: 1, line: 'あ 、 いらっしゃい 。 また 来て=来る くれた=くれる ね 。', en: 'Oh, welcome. You came back.' },
  { from: 5, line: 'いらっしゃい 。 いつも の 席 、 空いて=空く いる よ 。', en: 'Welcome. Your usual seat’s free.' },
];
export function helloFor(visits: number): { line: string; en: string } {
  return [...HELLOS].reverse().find((x) => visits >= x.from)!;
}

/** The order conversation for a dish, with the cook's hello for how well he knows you. */
export function orderVariant(g: GameData, dish: string): VariantDef | undefined {
  const v = variants().find((x) => x.id === dish);
  if (!v) return undefined;
  const hello = helloFor(dinerOf(g).visits);
  return { ...v, slots: { ...v.slots, hello: hello.line, hello_en: hello.en } };
}
