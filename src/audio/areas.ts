// Which tune plays where.

import type { Scene } from '../town/rooms.ts';
import type { TuneId } from './tunes.ts';

/** Each room and trip place, and the tune it plays. Places that belong together share one. */
export const SCENE_TUNES: Record<Scene, TuneId> = {
  home: 'home',
  cafe: 'cafe', maidcafe: 'cafe',
  diner: 'diner', restaurant: 'diner',
  konbini: 'konbini',
  pharmacy: 'counter', post: 'counter',
  station: 'station',
  kamakura: 'kamakura', shrine: 'kamakura', omiyage: 'kamakura',
  hakone: 'hakone', ryokan: 'hakone', washitsu: 'hakone', onsen: 'hakone',
  akihabara: 'akihabara', denki: 'akihabara', arcade: 'akihabara',
};

/** The tune for where you are: the room you're in, the street (or its festival), or the night. */
export function tuneFor(scene: Scene | null, phase: string, festival: boolean): TuneId {
  if (phase === 'night') return 'night';
  if (phase === 'title') return 'town';
  if (scene) return SCENE_TUNES[scene];
  return festival ? 'festival' : 'town';
}
