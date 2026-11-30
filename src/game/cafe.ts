// The cafe's menu on the counter: every drink with what it is, its price and how to order
// it. Names and prices come from the cafe_order conversation's variants, so ordering from
// the menu plays that conversation for the drink you picked. Pure data and logic, no DOM.

import cafeJson from '../../data/cafe.json' with { type: 'json' };
import { scenarioById } from './content.ts';
import { SCENARIO_FOR } from './errands.ts';

export const CAFE_ORDER = SCENARIO_FOR.cafe!;

export type DrinkCategory = 'coffee' | 'other';

/** A drink on the cafe's menu. */
export interface Drink {
  id: string;
  cat: DrinkCategory;
  /** Its name as markup, its price, and what it is in a word or two. */
  word: string;
  price: number;
  en: string;
  /** A longer note on what it is. */
  what: string;
  /** One way to order it (markup) and its English. */
  order: string;
  order_en: string;
  /** Whether the cafe asks hot or iced, and what size. */
  asksTemp: boolean;
  asksSize: boolean;
}

interface CafeData {
  categories: { id: DrinkCategory; word: string; en: string }[];
  drinks: { id: string; cat: DrinkCategory; what: string }[];
}
const data = cafeJson as unknown as CafeData;

export const CAFE_CATEGORIES = data.categories;

export const DRINKS: Drink[] = data.drinks.map((d) => {
  const def = scenarioById[CAFE_ORDER]!;
  const v = def.variants.find((x) => x.id === d.id);
  if (!v) throw new Error(`cafe: no ${CAFE_ORDER} variant for ${d.id}`);
  const asks = (node: string) => { const n = def.nodes[node]; return !!n && (!n.onlyFor || n.onlyFor.includes(d.id)); };
  const en = v.slots.item_en!;
  return {
    ...d,
    word: v.slots.item!,
    price: v.price ?? 0,
    en,
    order: `${v.slots.item!} を お願いします=お願いする 。`,
    order_en: `${en[0]!.toUpperCase()}${en.slice(1)}, please.`,
    asksTemp: asks('temp'),
    asksSize: asks('size'),
  };
});
