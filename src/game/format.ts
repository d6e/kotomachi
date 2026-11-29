// How the game writes money, names places and says how a gift went, shared by the game
// and its screens.

import type { Taste } from './friends.ts';

/** An amount of money, as the game shows it: ¥1,200. */
export const yen = (n: number): string => `¥${n.toLocaleString('en-US')}`;

/** Every place's name in English, wherever the game names a place. */
export const PLACE_NAMES: Record<string, string> = {
  cafe: 'Cafe', konbini: 'Konbini', pharmacy: 'Pharmacy', restaurant: 'Restaurant', station: 'Station', post: 'Post office', street: 'Street',
  shrine: 'Shrine in Kamakura', omiyage: 'Souvenir shop in Kamakura', matsuri: 'Festival in the park',
  hakone: 'Hakone', ryokan: 'Ryokan in Hakone', washitsu: 'Your room at the ryokan', onsen: 'The big bath at the ryokan',
  diner: 'Diner', akihabara: 'Akihabara', denki: 'Electronics shop in Akihabara', maidcafe: 'Maid cafe in Akihabara', arcade: 'Arcade in Akihabara',
};

/** How a friend took a gift, after their name: "Yuki loved it". */
export const TASTE_WORDS: Record<Taste, string> = { love: 'loved it', like: 'liked it', ok: 'said thanks', odd: 'was puzzled' };
