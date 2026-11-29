// The diner: its menu by section, tonight's specials board, and ordering a dish.

import type { Game } from '../game.ts';
import { parseLine, type Token } from '../../lang/markup.ts';
import { CATEGORIES, DINER_ORDER, DISHES, dishById, orderVariant, soldOutOn, specialOn, dinerOf } from '../diner.ts';
import { h } from '../../ui/dom.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { scenarioById, vocab } from '../content.ts';
import { yen } from '../format.ts';

/** The diner's menu: every dish with what it is and how to ask for it, by section. */
export function showDinerMenu(game: Game): void {
  game.phase = 'shop';
  const d = dinerOf(game.g);
  const out = soldOutOn(game.g.day);
  const special = specialOn(game.g.day);
  const tap = { furigana: ALWAYS, onTap: (t: Token, el: HTMLElement) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t: Token) => game.learner.isFresh(t.lemma) };
  const sections = CATEGORIES.map((c) => {
    const rows = DISHES.filter((x) => x.cat === c.id).map((dish) => {
      const tokens = parseLine(dish.word, vocab);
      game.seeAll(tokens, 'diner', 'taisho');
      const soldOut = dish.id === out;
      const tried = d.tried.includes(dish.id);
      const action = soldOut
        ? h('span', { class: 'cat-state' }, '売り切れ')
        : dish.price > game.g.money
          ? h('span', { class: 'cat-state' }, 'Not enough ¥')
          : h('button', { class: 'primary small', onclick: () => orderDish(game, dish.id) }, c.id === 'off' ? 'Ask' : 'Order');
      const how = h('details', { class: 'dish-how' },
        h('summary', {}, 'How to order it'),
        h('p', {}, dish.what),
        h('div', { class: 'dish-say' }, game.tokens(dish.order, false)),
        h('p', { class: 'muted' }, dish.order_en),
      );
      return h('li', { class: `cat-item dish${soldOut ? ' level' : ''}${tried ? ' tried' : ''}` },
        h('div', { class: 'cat-word' }, renderTokens(tokens, tap),
          h('div', { class: 'muted' }, dish.en, tried ? ' · ✓ tried' : '', dish.id === special ? ' · tonight’s pick' : ''), how),
        h('div', { class: 'cat-buy' }, h('div', { class: 'cat-price' }, c.id === 'off' ? '?' : yen(dish.price)), action),
      );
    });
    return [
      h('h3', { class: 'shelf-head' }, renderTokens(parseLine(c.word, vocab), tap), h('span', { class: 'muted' }, ` ${c.en}`)),
      h('ul', { class: 'catalog dishes' }, rows),
    ];
  }).flat();
  game.showScreen(
    h('h2', {}, renderTokens(parseLine('お品書き', vocab), tap)),
    h('p', { class: 'muted' }, `Pick something and order it from the cook in Japanese. The last section isn't on the menu: you have to ask. You've tried ${d.tried.length} of ${DISHES.length}. You have ${yen(game.g.money)}.`),
    ...sections,
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

/** The board by the door: tonight's pick, what's in season, and what's run out. */
export function showSpecials(game: Game): void {
  game.phase = 'shop';
  const special = dishById[specialOn(game.g.day)];
  const out = dishById[soldOutOn(game.g.day)];
  const line = (markup: string, en: string) => {
    const tokens = parseLine(markup, vocab);
    game.seeAll(tokens, 'diner', 'taisho');
    return h('div', { class: 'board-line' }, h('div', { class: 'cat-word' }, game.tokens(markup, false)), h('div', { class: 'muted' }, en));
  };
  game.showScreen(
    h('h2', {}, game.tokens('本日 の おすすめ', false)),
    special ? line(special.word, `Tonight's pick: ${special.en}, ${yen(special.price)}.`) : null,
    line('おでん 始めました=始める', 'Oden has started (a sign that goes up when the weather turns cold).'),
    out ? line(`${out.word} 売り切れ`, `Sold out tonight: ${out.en}.`) : null,
    h('p', { class: 'muted' }, 'A sign like this changes every night. ～始めました means "now serving", and 売り切れ means "sold out".'),
    h('div', { class: 'row' },
      special && special.id !== out?.id ? h('button', { class: 'primary', onclick: () => orderDish(game, special.id) }, 'Order it') : null,
      h('button', { onclick: () => showDinerMenu(game) }, 'Menu'),
      h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

export function orderDish(game: Game, id: string): void {
  game.hideScreen();
  game.phase = 'town';
  game.startScenario(scenarioById[DINER_ORDER]!, undefined, orderVariant(game.g, id));
}
