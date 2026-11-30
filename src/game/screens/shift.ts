// Working at the cafe: the counter, the hired card, starting a shift, serving its
// customers one after another, and the end of the shift.

import type { Game, Shift } from '../game.ts';
import { parseLine, plainText } from '../../lang/markup.ts';
import type { ScenarioRun } from '../../scenario/engine.ts';
import type { ScenarioDef } from '../../scenario/types.ts';
import { h } from '../../ui/dom.ts';
import { confetti } from '../../ui/fx.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { npcs, scenarioById, vocab } from '../content.ts';
import { SCENARIO_FOR } from '../errands.ts';
import { DAY_END, progressFor, formatClock } from '../state.ts';
import { yen } from '../format.ts';
import { COLLEAGUE, CUSTOMERS, CUSTOMERS_PER_SHIFT, customerVariant, finishShift, INTERVIEW, isHired, lastShiftStart, planShift, shiftBlocked, shiftPay, SHIFT_HOURS, SHIFT_MINUTES, wageFor } from '../job.ts';

/** At the cafe counter: order something, or ask about the job, or work a shift. */
export function showCounter(game: Game): void {
  game.phase = 'shop';
  const hired = isHired(game.g);
  const errand = game.g.errands.some((e) => e.scenario === SCENARIO_FOR.cafe && !e.done && !e.missed);
  const wage = wageFor(progressFor(game.g, CUSTOMERS).stage);
  const notice = parseLine('アルバイト 募集 中', vocab);
  game.seeAll(notice, 'cafe', 'yuki');
  game.showScreen(
    h('h2', {}, game.tokens(npcs.yuki.name, false), ' at the counter'),
    hired
      ? h('p', {}, `Work a shift: ${SHIFT_HOURS} hours behind the counter with ${plainText(parseLine(npcs.yuki.name, vocab))}, serving ${CUSTOMERS_PER_SHIFT} customers. It pays ${yen(wage)} an hour, and the manager adds ${yen(shiftPay(1, 0).bonus)} for a shift without a miss.`)
      : h('div', {},
          h('p', { class: 'job-sign' }, renderTokens(notice, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) })),
          h('p', {}, `The cafe is hiring. Ask, and ${plainText(parseLine(npcs.yuki.name, vocab))} will fetch the manager for a short interview in Japanese. Shifts pay ${yen(shiftPay(1, 0).wage)} an hour to start.`)),
    h('div', { class: 'row' },
      h('button', { onclick: () => game.goToTown() }, 'Not now'),
      h('button', { class: errand ? 'primary' : '', onclick: () => { game.hideScreen(); game.phase = 'town'; game.startScenario(scenarioById[SCENARIO_FOR.cafe!]!); } }, 'Order a drink'),
      h('button', { onclick: () => game.showCafeMenu() }, 'Menu'),
      hired
        ? h('button', { class: errand ? '' : 'primary', onclick: () => startShift(game) }, 'Work a shift ▶')
        : h('button', { class: errand ? '' : 'primary', onclick: () => { game.hideScreen(); game.phase = 'town'; game.startScenario(scenarioById[INTERVIEW]!); } }, 'Ask about the job ▶'),
    ),
  );
}

export function showHired(game: Game): void {
  game.phase = 'shop';
  const ok = !shiftBlocked(game.g, game.g.minutes);
  game.showScreen(
    h('h2', {}, "You're hired!"),
    h('p', {}, `You have a part-time job at the cafe. Once a day, talk to ${plainText(parseLine(npcs.yuki.name, vocab))} to work a ${SHIFT_HOURS}-hour shift serving customers, starting any time from 8:00 to ${formatClock(lastShiftStart())}. The better you serve, the more you're paid an hour.`),
    ok ? null : h('p', { class: 'muted' }, shiftBlocked(game.g, game.g.minutes)),
    h('div', { class: 'row' },
      h('button', { onclick: () => game.goToTown() }, ok ? 'Later' : 'Back to town ▶'),
      ok ? h('button', { class: 'primary', onclick: () => startShift(game) }, 'Start my first shift ▶') : null),
  );
}

export function startShift(game: Game): void {
  const why = shiftBlocked(game.g, game.g.minutes);
  if (why) {
    game.goToTown();
    game.toast(why);
    return;
  }
  game.hideScreen();
  game.phase = 'town';
  game.shift = { plan: planShift(), served: 0, stage: progressFor(game.g, CUSTOMERS).stage, grades: { perfect: 0, okay: 0, miss: 0 }, words: game.g.today.newWords.length };
  game.startScenario(scenarioById[COLLEAGUE]!, 'start');
}

export function nextCustomer(game: Game, shift: Shift): void {
  const base = scenarioById[CUSTOMERS]!;
  const c = shift.plan[shift.served]!;
  const def: ScenarioDef = { ...base, npc: c.face };
  const variant = customerVariant(c.kind, base.variants.find((v) => v.id === c.kind)!);
  game.startScenario(def, undefined, variant);
}

/** After each part of a shift: the first customer, the next one, ゆき at the end, then pay. */
export function nextInShift(game: Game, shift: Shift, run: ScenarioRun): void {
  if (run.def.id === COLLEAGUE) {
    if (run.variant.id === 'start') return nextCustomer(game, shift);
    return endShift(game, shift);
  }
  shift.served += 1;
  if (shift.served >= shift.plan.length) {
    game.startScenario(scenarioById[COLLEAGUE]!, 'end');
    return;
  }
  // A breather between customers.
  game.phase = 'shop';
  const clean = run.grades.miss === 0;
  game.showScreen(
    h('h2', {}, `${shift.served} of ${shift.plan.length} served`),
    h('p', { class: 'shift-tally' }, ...shift.plan.map((_, i) => h('span', { class: `shift-dot${i < shift.served ? ' done' : ''}`, 'aria-hidden': 'true' }, i < shift.served ? '●' : '○')),
      ` ${clean ? (run.grades.okay === 0 ? 'Perfect service.' : 'Served, with a line or two to polish.') : 'Served, after a slip.'} Notes are in your notebook tonight.`),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { game.hideScreen(); game.phase = 'town'; nextCustomer(game, shift); } }, 'Next customer ▶')),
  );
}

export function endShift(game: Game, shift: Shift): void {
  game.shift = null;
  const pay = shiftPay(shift.stage, shift.grades.miss);
  finishShift(game.g, shift.served);
  game.g.minutes = Math.min(DAY_END - 1, game.g.minutes + SHIFT_MINUTES);
  game.g.today.promotions.push(`You worked a shift at the cafe and earned ${yen(pay.total)}.`);
  game.phase = 'shop';
  const words = game.g.today.newWords.length - shift.words;
  const thanks = parseLine('お疲れ様でした=お疲れ様', vocab);
  game.showScreen(
    h('h2', {}, renderTokens(thanks, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false) }), ' Shift done'),
    h('ul', { class: 'pay' },
      h('li', {}, h('span', {}, `${pay.hours} hours × ${yen(pay.wage)}`), h('b', {}, yen(pay.base))),
      pay.bonus ? h('li', {}, h('span', {}, 'No misses: a thank-you from the manager'), h('b', {}, `+${yen(pay.bonus)}`)) : null,
      h('li', { class: 'pay-total' }, h('span', {}, 'Paid'), h('b', {}, yen(pay.total))),
    ),
    h('p', { class: 'muted' }, `${shift.served} customers · ${shift.grades.perfect} perfect, ${shift.grades.okay} okay, ${shift.grades.miss} missed${words > 0 ? ` · ${words} new word${words === 1 ? '' : 's'}` : ''}.`
      + (shift.raise ? ` From your next shift you're paid ${yen(shift.raise)} an hour.` : '')
      + (pay.bonus ? '' : ` A shift with no misses earns a ${yen(shiftPay(1, 0).bonus)} bonus.`)),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => game.goToTown() }, 'Back to town ▶')),
  );
  game.addYen(pay.total);
  game.renderHud(true);
  const box = game.screen.querySelector('.pay-total');
  if (box && !shift.grades.miss) setTimeout(() => box.isConnected && confetti(box.getBoundingClientRect().left + 40, box.getBoundingClientRect().top, 40), 200);
}
