// The title screen and the three save slots: naming a new player, deleting a game,
// switching player, and starting or picking up a game. Saving lives here too.

import type { Game } from '../game.ts';
import { Learner } from '../../learner/model.ts';
import { stayPhase } from '../ryokan.ts';
import { h } from '../../ui/dom.ts';
import { errandsCleared } from '../errands.ts';
import { levelFor } from '../rewards.ts';
import { vocab } from '../content.ts';
import { DAY_START, NAME_MAX, cleanName, defaultName, lastPlayed, listSlots, newGame, save, clearSave, formatClock, type GameData, type SlotSummary } from '../state.ts';

export function showTitle(game: Game): void {
  game.phase = 'title';
  game.renderHud(true);
  const slots = listSlots();
  const card = [
    h('h1', { lang: 'ja' }, 'ことまち'),
    h('p', { class: 'lede' }, 'A small shopping street where every errand is a Japanese lesson.'),
    h('ol', { class: 'slots' }, slots.map((s) => slotRow(game, s))),
    h('ul', { class: 'howto' },
      h('li', {}, 'Walk with the arrow keys or WASD, or tap where you want to go. Walk into a door (or tap a shop) to go inside, then talk to whoever works there.'),
      h('li', {}, 'Tap any Japanese word for its reading, meaning and where you learned it. Looking a word up counts as not knowing it yet.'),
      h('li', {}, 'Conversations start as multiple choice. Three clean visits move a place up a stage: Japanese only, then word tiles, then typing.'),
      h('li', {}, 'Your notebook (N) keeps words by place and person, plus the corrections from each day. The game saves as you go, and each slot is a game of its own.'),
    ),
  ];
  game.showScreen(...card);
}

/** One save slot on the title screen: who it is, how far they've got, and what you can do with it. */
export function slotRow(game: Game, s: SlotSummary): HTMLElement {
  const g = s.game;
  if (!g) {
    return h('li', { class: 'slot empty', 'data-slot': String(s.slot) },
      h('div', { class: 'slot-info' }, h('span', { class: 'slot-name' }, `Slot ${s.slot}`), h('span', { class: 'slot-meta' }, 'Empty')),
      h('div', { class: 'slot-actions' }, h('button', { class: 'primary', onclick: () => askName(game, s.slot) }, 'New game')),
    );
  }
  const when = lastPlayed(g.savedAt);
  return h('li', { class: 'slot', 'data-slot': String(s.slot) },
    h('div', { class: 'slot-info' },
      h('span', { class: 'slot-name' }, s.name),
      h('span', { class: 'slot-meta' }, `Day ${g.day} · Lv ${levelFor(g.xp)}${when ? ` · played ${when}` : ''}`),
    ),
    h('div', { class: 'slot-actions' },
      h('button', { class: 'primary', onclick: () => begin(game, g, s.slot) }, 'Continue'),
      h('button', { class: 'small', onclick: () => askName(game, s.slot, g) }, 'Rename'),
      h('button', { class: 'small', onclick: () => confirmDelete(game, s) }, 'Delete'),
    ),
  );
}

/** Name a new player, or rename one. The name only labels the slot. */
export function askName(game: Game, slot: number, existing?: GameData): void {
  const input = h('input', { type: 'text', class: 'name-input', maxlength: String(NAME_MAX), autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', placeholder: defaultName(slot), 'aria-label': 'Name', value: existing?.name ?? '' });
  const done = () => {
    const name = cleanName(input.value);
    if (existing) {
      if (name) existing.name = name;
      else delete existing.name;
      save(existing, slot);
      showTitle(game);
    } else startNewGame(game, slot, name);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); done(); }
  });
  game.showScreen(
    h('h2', {}, existing ? 'Rename' : `New game in slot ${slot}`),
    h('p', { class: 'ask' }, existing ? 'What should this slot be called?' : "Who's playing? The name goes on the slot, so each of you can find your own game."),
    input,
    h('div', { class: 'row' },
      h('button', { onclick: () => showTitle(game) }, 'Back'),
      h('button', { class: 'primary', onclick: done }, existing ? 'Save name' : 'Start ▶'),
    ),
  );
  input.focus();
}

export function confirmDelete(game: Game, s: SlotSummary): void {
  game.ask(`Delete ${s.name}'s game (day ${s.game?.day ?? 1})? This can't be undone.`, 'Delete', 'Keep it', () => {
    clearSave(s.slot);
    showTitle(game);
  }, () => showTitle(game));
}

/** Save the day so far and go back to the save slots, so someone else can play. */
export function switchPlayer(game: Game): void {
  autosave(game);
  showTitle(game);
}

export function startNewGame(game: Game, slot: number, name: string): void {
  clearSave(slot);
  begin(game, newGame(name || undefined), slot);
  // Claim the slot straight away, so it shows on the title screen even if the app is closed now.
  save(game.g, game.slot);
}

export function begin(game: Game, g: GameData, slot: number): void {
  game.g = g;
  game.slot = slot;
  // Someone else may have been playing a moment ago: nothing of theirs carries over.
  game.combo = 0;
  game.activeRun = null;
  game.pendingUps = [];
  game.shift = null;
  game.metBefore.clear();
  game.shownDone = new Set(g.errands.filter((e) => e.done).map((e) => `${e.scenario}/${e.variant}`));
  // A day you'd already finished picks up with its list cleared, without celebrating again.
  game.clearing = null;
  game.clearedDay = errandsCleared(g.errands) ? g.day : 0;
  game.learner = new Learner(game.g.learner, vocab);
  game.refreshHome();
  game.town.invalidate();
  // A night at the ryokan that's long over (from a save that skipped a day) is dropped.
  if (game.g.stay && stayPhase(game.g) === 'none') delete game.g.stay;
  game.wake();
  game.setDay();
  if (game.g.errands.length === 0) game.planDay();
  // A day you left partway through picks up in town, at home, at the time you left.
  if (game.g.minutes > DAY_START) {
    game.goToTown();
    game.toast(`Welcome back. It's ${formatClock(game.g.minutes)} on day ${game.g.day}.`);
  } else game.showMorning();
}

/**
 * Save the day so far. Only between conversations: mid-conversation the day is
 * half-updated, and the last save from walking about is the one to keep.
 */
export function autosave(game: Game): void {
  if (game.phase === 'town' || game.phase === 'morning') save(game.g, game.slot);
}
