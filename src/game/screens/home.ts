// Your room at home: keeping it drawn as you furnish it, the catalog on the post office
// desk, ordering from it, and the shelf of keepsakes.

import type { Game } from '../game.ts';
import { parseLine } from '../../lang/markup.ts';
import type { NpcId } from '../../scenario/types.ts';
import { allKeepsakes, canOrder, CATALOG, homeRoom } from '../room.ts';
import { TRIP_KEEPSAKES } from '../trips.ts';
import { DINER_KEEPSAKES } from '../diner.ts';
import { PHOTOS } from '../friends.ts';
import { belongings, goodById, shelve, SHELF_SIZE, unshelve } from '../inventory.ts';
import { h } from '../../ui/dom.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { levelFor } from '../rewards.ts';
import { npcs, requests, scenarioById, vocab } from '../content.ts';
import { yen } from '../format.ts';

/** Every keepsake there is: thank-you gifts, souvenirs and photos with friends. */
const ALL_KEEPSAKES = [...allKeepsakes(requests, TRIP_KEEPSAKES), ...DINER_KEEPSAKES, ...PHOTOS];

/** Your room, redrawn with what you own. */
export function refreshHome(game: Game): void {
  game.town.setHome(homeRoom(game.g.furniture, game.g.shelf));
}

/** The catalog on the post office desk: things for your room, ordered at the counter. */
export function showCatalog(game: Game): void {
  game.phase = 'shop';
  const level = levelFor(game.g.xp);
  const rows = CATALOG.map((it) => {
    const state = canOrder(it, game.g.furniture, level, game.g.money);
    const tokens = parseLine(it.word, vocab);
    game.seeAll(tokens, 'post', 'kobayashi');
    const word = renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) });
    const action = state === 'ok'
      ? h('button', { class: 'primary small', onclick: () => order(game, it.id) }, 'Order')
      : h('span', { class: `cat-state ${state}` }, state === 'owned' ? 'In your room' : state === 'level' ? `Needs Lv ${it.level}` : 'Not enough ¥');
    return h('li', { class: `cat-item ${state}` },
      game.icon(it.id, it.kind),
      h('div', { class: 'cat-word' }, word, h('div', { class: 'muted' }, vocab.get(it.word)?.meaning ?? '')),
      h('div', { class: 'cat-buy' }, h('div', { class: 'cat-price' }, yen(it.price)), action),
    );
  });
  game.showScreen(
    h('h2', {}, 'カタログ'),
    h('p', { class: 'muted' }, `Things for your room. Pick one and order it from 小林さん at the counter, in Japanese. You have ${yen(game.g.money)}.`),
    h('ul', { class: 'catalog' }, rows),
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

export function order(game: Game, id: string): void {
  game.hideScreen();
  game.phase = 'town';
  game.startScenario(scenarioById['post_catalog']!, id);
}

/** Your shelf at home: what's on it, and everything you have to put there. */
export function showShelf(game: Game): void {
  game.phase = 'shop';
  const mine = belongings(game.g);
  const full = game.g.shelf.length >= SHELF_SIZE;
  const row = (id: string, count: number) => {
    const good = goodById[id];
    if (!good) return null;
    const on = game.g.shelf.includes(id);
    const word = renderTokens(parseLine(good.word, vocab), { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) });
    const action = on
      ? h('button', { class: 'small', onclick: () => { unshelve(game.g, id); refreshHome(game); showShelf(game); } }, 'Take down')
      : full
        ? h('span', { class: 'cat-state owned' }, 'Shelf is full')
        : h('button', { class: 'primary small', onclick: () => { shelve(game.g, id); refreshHome(game); showShelf(game); } }, 'Put on shelf');
    return h('li', { class: `shelf-item${on ? ' on' : ''}` },
      game.icon(id, 'keepsake'),
      h('div', { class: 'cat-word' }, word,
        h('div', { class: 'muted' }, game.meaningOf(good.word), count > 1 ? ` · ×${count}` : '', fromLine(game, id))),
      h('div', { class: 'cat-buy' }, action),
    );
  };
  const onShelf = game.g.shelf.map((id) => row(id, game.g.bag[id] ?? 1));
  const rest = mine.filter((m) => !game.g.shelf.includes(m.good.id)).map((m) => row(m.good.id, m.count));
  const allKeeps = ALL_KEEPSAKES;
  game.showScreen(
    h('h2', {}, '棚'),
    h('h3', { class: 'shelf-head' }, `On the shelf (${game.g.shelf.length} of ${SHELF_SIZE})`),
    onShelf.length
      ? h('ul', { class: 'catalog shelf' }, onShelf)
      : h('p', { class: 'muted' }, 'Nothing on it yet. Anything you have can go here.'),
    h('h3', { class: 'shelf-head' }, renderTokens(parseLine('持ち物', vocab), { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) })),
    rest.length
      ? h('ul', { class: 'catalog shelf' }, rest)
      : h('p', { class: 'muted' }, mine.length ? 'Everything you have is on the shelf.' : 'Nothing yet. What you buy in town is yours to keep, errands for neighbours included, and so are gifts and souvenirs.'),
    h('p', { class: 'muted' }, `${game.g.keepsakes.length} of ${allKeeps.length} keepsakes collected. Things for the rest of the room are in the catalog at the post office.`),
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

/** Who gave you a keepsake, as a short line. */
export function fromLine(game: Game, id: string): (string | Node)[] {
  const k = ALL_KEEPSAKES.find((x) => x.id === id);
  return k ? [' · from ', game.tokens(npcs[k.from as NpcId]?.name ?? k.from, false)] : [];
}
