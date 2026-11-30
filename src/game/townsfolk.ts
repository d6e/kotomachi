// The people who live in town and go about their day: who you can stop for a chat, and
// whether you've been introduced yet. Their schedules live in src/town/schedules.ts.

import type { GameData } from './state.ts';

/** The chat you have with a townsperson when you stop them in the street or a shop. */
export function meetScenario(id: string): string {
  return `meet_${id}`;
}

/** The first chat introduces you; after that it's a quick hello. */
export function meetVariant(g: GameData, id: string): 'first' | 'again' {
  return (g.introduced ?? []).includes(id) ? 'again' : 'first';
}

/** After a chat with a townsperson that ran to its end: once a day each, and the first introduces you. */
export function afterMeet(g: GameData, id: string, variant: string, ended: boolean): void {
  if (!ended) return;
  const met = (g.today.met ??= []);
  if (!met.includes(id)) met.push(id);
  if (variant === 'first') {
    const known = (g.introduced ??= []);
    if (!known.includes(id)) known.push(id);
  }
}
