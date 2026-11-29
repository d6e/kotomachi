// How the game writes money and names places, shared by the game and its screens.

/** An amount of money, as the game shows it: ¥1,200. */
export const yen = (n: number): string => `¥${n.toLocaleString('en-US')}`;

/** Every place's name in English, wherever the game names a place. */
export const PLACE_NAMES: Record<string, string> = {
  cafe: 'Cafe', konbini: 'Konbini', pharmacy: 'Pharmacy', restaurant: 'Restaurant', station: 'Station', post: 'Post office', street: 'Street',
  shrine: 'Shrine in Kamakura', omiyage: 'Souvenir shop in Kamakura', matsuri: 'Festival in the park',
  hakone: 'Hakone', ryokan: 'Ryokan in Hakone', washitsu: 'Your room at the ryokan', onsen: 'The big bath at the ryokan',
  diner: 'Diner', akihabara: 'Akihabara', denki: 'Electronics shop in Akihabara', maidcafe: 'Maid cafe in Akihabara', arcade: 'Arcade in Akihabara',
};
