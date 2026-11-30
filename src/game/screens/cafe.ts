// The cafe: its drinks menu on the counter, and ordering a drink from it.

import type { Game } from '../game.ts';
import { parseLine, type Token } from '../../lang/markup.ts';
import { CAFE_CATEGORIES, CAFE_ORDER, DRINKS } from '../cafe.ts';
import { h } from '../../ui/dom.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { scenarioById, vocab } from '../content.ts';
import { yen } from '../format.ts';

/** The menu on the cafe counter: every drink with what it is, its price and how to ask for it. */
export function showCafeMenu(game: Game): void {
  game.phase = 'shop';
  const errand = game.g.errands.find((e) => e.scenario === CAFE_ORDER && !e.done && !e.missed);
  const tap = { furigana: ALWAYS, onTap: (t: Token, el: HTMLElement) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t: Token) => game.learner.isFresh(t.lemma) };
  const sections = CAFE_CATEGORIES.map((c) => {
    const rows = DRINKS.filter((x) => x.cat === c.id).map((drink) => {
      const tokens = parseLine(drink.word, vocab);
      game.seeAll(tokens, 'cafe', 'yuki');
      const wanted = errand?.variant === drink.id;
      const action = drink.price > game.g.money
        ? h('span', { class: 'cat-state' }, 'Not enough ¥')
        : h('button', { class: `${wanted ? 'primary ' : ''}small`, onclick: () => orderDrink(game, drink.id) }, 'Order');
      const asks = [drink.asksSize ? 'size (S, M or L)' : '', drink.asksTemp ? 'hot or iced (ホット / アイス)' : ''].filter(Boolean);
      const how = h('details', { class: 'dish-how' },
        h('summary', {}, 'How to order it'),
        h('p', {}, drink.what),
        h('div', { class: 'dish-say' }, game.tokens(drink.order, false)),
        h('p', { class: 'muted' }, drink.order_en, asks.length ? ` Next you're asked ${asks.join(', then ')}.` : ''),
      );
      return h('li', { class: 'cat-item dish' },
        h('div', { class: 'cat-word' }, renderTokens(tokens, tap),
          h('div', { class: 'muted' }, drink.en, wanted ? ' · on your errand list' : ''), how),
        h('div', { class: 'cat-buy' }, h('div', { class: 'cat-price' }, yen(drink.price)), action),
      );
    });
    return [
      h('h3', { class: 'shelf-head' }, renderTokens(parseLine(c.word, vocab), tap), h('span', { class: 'muted' }, ` ${c.en}`)),
      h('ul', { class: 'catalog dishes' }, rows),
    ];
  }).flat();
  game.showScreen(
    h('h2', {}, renderTokens(parseLine('メニュー', vocab), tap)),
    h('p', { class: 'muted' }, `Pick a drink and order it at the counter in Japanese. Any size is the same price. You have ${yen(game.g.money)}.`),
    ...sections,
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

export function orderDrink(game: Game, id: string): void {
  game.hideScreen();
  game.phase = 'town';
  game.startScenario(scenarioById[CAFE_ORDER]!, id);
}
