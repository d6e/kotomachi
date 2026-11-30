// The shapes the town shares with the game and with its own drawing code: what you can
// interact with, what people say, the hooks the game gives the town, and a walking actor.

import type { DoorPlace, Facing, StallId, TilePos } from './map.ts';
import type { Scene, ThingId } from './rooms.ts';

export type Interactable =
  | { kind: 'door'; place: DoorPlace }
  /** Someone in town with a name (田中さん, 大野さん, ...), by NPC id. */
  | { kind: 'npc'; id: string }
  | { kind: 'staff'; place: Scene }
  | { kind: 'bed' }
  | { kind: 'thing'; id: ThingId }
  /** Walking back onto the platform on a trip: the train home. */
  | { kind: 'train' }
  /** The notice board on the street. */
  | { kind: 'board' }
  /** A stall at the festival. */
  | { kind: 'stall'; id: StallId }
  /** The cat asleep on the bench. */
  | { kind: 'cat' };

/** A word in a speech bubble: its pieces with any furigana, and whether it's due for review. */
export interface SaidWord {
  parts: { text: string; rt?: string }[];
  lemma: string | null;
  due: boolean;
}

/** Something said in a speech bubble over someone's head. */
export interface Said {
  words: SaidWord[];
  en: string;
}

export type Weather = 'hare' | 'kumori' | 'ame';

export interface SignInfo {
  text: string;
  /** Furigana to draw above the sign, or null when the word's written form is known. */
  furigana: string | null;
}

export interface TownHooks {
  isOpen(place: DoorPlace): boolean;
  sign(word: string): SignInfo;
  onInteract(target: Interactable): void;
  onSignClick(word: string, clientX: number, clientY: number): void;
  /** Whether talking to someone in town starts a conversation now; if not, they just say what they're thinking. */
  canTalk(npc: string): boolean;
  /** Something else has the player's attention (a conversation, the notebook, a popup). */
  busy(): boolean;
  /** The name of whoever works at a place (an NPC id), for the hint over your head. */
  staffName(npc: string): string;
  /** What to call a usable thing in the hint over your head. */
  thingName(id: ThingId): string;
  /**
   * A line for someone in town to say: a passer-by ('street'), the cat, the dog, a stall's keeper
   * ('stall:<id>'), or what one of the townsfolk is thinking ('thought:<what they're doing>').
   */
  chatter(who: string): Said | null;
  /** Whether you may go through a door to another place (the ryokan's rooms and bath). Saying why is up to the game. */
  mayEnter?(place: Scene): boolean;
  /** Who sits on the end stool at the diner tonight (an NPC id), if anyone. */
  guest?(): string | null;
}

export interface Actor {
  /** The tile the actor stands on (or is leaving). */
  tx: number;
  ty: number;
  /** Top-left of the actor's tile in world pixels, moving smoothly between tiles. */
  px: number;
  py: number;
  dir: Facing;
  /** Where a step is heading, while moving. */
  dest: TilePos | null;
  /** 0 to 1 through the current step. */
  t: number;
  /** Counts steps, to alternate feet. */
  steps: number;
}
