// Trips out of town: the ticket machines at the station, riding out, the capsule-toy
// machines in Akihabara, and the train home.

import type { Game } from '../game.ts';
import { parseLine } from '../../lang/markup.ts';
import { ARRIVAL, canTravel, GACHA_PRICE, GACHA_TOYS, gachaPull, LAST_TRAIN_OUT, ON_SALE, rideMinutes, type Trip } from '../trips.ts';
import { CHECK_IN_FROM, CHECK_IN_UNTIL, trainHomeBlocked } from '../ryokan.ts';
import { receive } from '../inventory.ts';
import { h } from '../../ui/dom.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { levelFor } from '../rewards.ts';
import { vocab } from '../content.ts';
import { DAY_END, formatClock } from '../state.ts';
import { yen } from '../format.ts';

/** The ticket machines at the station: where the trains go, and what you need to go. */
export function showTrips(game: Game): void {
  game.phase = 'shop';
  const level = levelFor(game.g.xp);
  const rows = ON_SALE.map((trip) => {
    const state = canTravel(trip, level, game.g.money, game.g.minutes);
    const tokens = parseLine(trip.name, vocab);
    game.seeAll(tokens, 'station', 'ekiin');
    const name = renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) });
    const action = state === 'ok'
      ? h('button', { class: 'primary small', onclick: () => travel(game, trip) }, 'Buy and go')
      : h('span', { class: `cat-state ${state}` }, state === 'level' ? `Needs Lv ${trip.level}` : state === 'late' ? 'No more trains today' : 'Not enough ¥');
    return h('li', { class: `cat-item trip ${state}` },
      h('div', { class: 'trip-name' }, name),
      h('div', { class: 'cat-word' }, h('div', { class: 'muted' }, `${trip.blurb} ${trip.minutes} minutes each way.`)),
      h('div', { class: 'cat-buy' }, h('div', { class: 'cat-price' }, yen(trip.fare)), action),
    );
  });
  const label = parseLine('往復 切符', vocab);
  game.seeAll(label, 'station', 'ekiin');
  game.showScreen(
    h('h2', {}, renderTokens(parseLine('切符', vocab), { furigana: ALWAYS })),
    h('p', { class: 'muted' }, 'A return ticket (', renderTokens(label, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) }),
      `). The last train out leaves at ${formatClock(LAST_TRAIN_OUT)}. You have ${yen(game.g.money)}.`),
    h('ul', { class: 'catalog trips' }, rows),
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

/** Buy the ticket and ride out. */
export function travel(game: Game, trip: Trip): void {
  const to = ARRIVAL[trip.id];
  if (!to || canTravel(trip, levelFor(game.g.xp), game.g.money, game.g.minutes) !== 'ok') return;
  game.hideScreen();
  game.addYen(-trip.fare, `-${yen(trip.fare)}`);
  game.g.minutes += trip.minutes;
  game.g.today.promotions.push(`You took the train to ${trip.name}.`);
  game.town.enter(to);
  game.phase = 'town';
  game.input.clear();
  game.renderHud(true);
  const exit = trip.id === 'akihabara' ? ', out of the 電気街口 (Electric Town exit)' : '';
  game.toast(`${trip.name} に 着きました: you're in ${trip.id[0]!.toUpperCase()}${trip.id.slice(1)}${exit}. Walk back onto the platform for the train home.`
    + (trip.id === 'hakone' ? ` Check-in at the ryokan is ${formatClock(CHECK_IN_FROM)}–${formatClock(CHECK_IN_UNTIL)}.` : ''));
}

/** The capsule-toy machines on the street in 秋葉原: three 100-yen coins a turn, a little toy in each capsule. */
export function showGacha(game: Game, won?: (typeof GACHA_TOYS)[number]): void {
  game.phase = 'shop';
  const line = (jp: string) => {
    const tokens = parseLine(jp, vocab);
    game.seeAll(tokens, 'arcade', 'kato');
    return renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) });
  };
  const owned = GACHA_TOYS.filter((t) => game.g.keepsakes.includes(t.id)).length;
  game.showScreen(
    h('h2', {}, line('ガチャガチャ')),
    h('p', {}, line('百円玉 を 三枚 入れて=入れる 、 回して=回す ください 。')),
    h('p', { class: 'muted' }, `Put in three 100-yen coins (${yen(GACHA_PRICE)}) and turn the handle. ${owned} of ${GACHA_TOYS.length} toys collected. You have ${yen(game.g.money)}.`),
    won
      ? h('div', { class: 'gacha-won' },
        game.icon(won.id, 'keepsake'),
        h('p', {}, line(`カプセル から ${won.word} が 出ました=出る ！`)),
        h('p', { class: 'muted' }, `Out of the capsule: ${won.en}.`))
      : null,
    h('div', { class: 'row' },
      game.g.money >= GACHA_PRICE
        ? h('button', { class: 'primary', onclick: () => turnGacha(game) }, `${won ? 'Again' : 'Turn it'} (${yen(GACHA_PRICE)})`)
        : h('span', { class: 'cat-state money' }, 'Not enough ¥'),
      h('button', { onclick: () => game.goToTown() }, 'Close')),
  );
}

export function turnGacha(game: Game): void {
  if (game.g.money < GACHA_PRICE) return;
  game.addYen(-GACHA_PRICE, `-${yen(GACHA_PRICE)}`);
  const toy = gachaPull(game.g.keepsakes);
  const first = !game.g.keepsakes.includes(toy.id);
  receive(game.g, toy.id);
  if (first) {
    game.g.today.promotions.push(`A souvenir for your shelf: ${toy.en}.`);
    game.refreshHome();
  }
  showGacha(game, toy);
}

/** The train back from a trip, into the station. */
export function rideHome(game: Game): void {
  const blocked = trainHomeBlocked(game.g);
  if (blocked) {
    game.toast(blocked);
    return;
  }
  game.g.minutes += rideMinutes(game.town.scene);
  if (game.g.minutes >= DAY_END) {
    game.goToNight();
    return;
  }
  game.town.enter('station');
  game.toast('Back at the station in ことまち.');
  game.renderHud(true);
}
