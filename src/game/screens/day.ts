// A day in town: planning it, the morning card and its notes, what people chat about, the
// notice board, heading out, bedtime, the night's results and sleep.

import type { Game } from '../game.ts';
import { lemmasOf, parseLine, plainText } from '../../lang/markup.ts';
import type { Said } from '../../town/types.ts';
import { LAST_TRAIN_OUT, ON_SALE } from '../trips.ts';
import { checkOut, stayPhase, STAY_PRICE } from '../ryokan.ts';
import { FRIENDS, heartsFor, inviteReady, MAX_HEARTS, pointsOf } from '../friends.ts';
import { h } from '../../ui/dom.ts';
import { confetti, countUp, play, wait } from '../../ui/fx.ts';
import { correctionItem } from '../../ui/notebook.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { comboMultiplier, levelFor, levelProgress, XP, xpForLevel } from '../rewards.ts';
import { chatter, grammar, npcs, requests, scenarios, vocab, type ChatterLine } from '../content.ts';
import { boardNotes, isFestival, morningNote, pickChatter, weatherFor } from '../weather.ts';
import { planRequests, type Errand } from '../errands.ts';
import { DAY_START, defaultName, newDayLog, progressFor, save, formatClock } from '../state.ts';
import { PLACE_NAMES, yen } from '../format.ts';
import { CUSTOMERS, isHired, lastShiftStart, SHIFT_HOURS, wageFor } from '../job.ts';

export function planDay(game: Game): void {
  const recent = (game.g.recentErrands ??= {});
  // A request that went wrong yesterday comes back first, for another go.
  const carried = game.g.errands.filter((e) => e.missed && !e.done).map((e) => ({ ...e, missed: false, retry: true }));
  game.g.errands = planRequests({ defs: scenarios, requests, arcs: game.g.arcs, learner: game.learner, vocab, day: game.g.day, recent, carried, level: levelFor(game.g.xp) });
  for (const e of game.g.errands) recent[`${e.scenario}/${e.variant}`] = game.g.day;
}

export function showMorning(game: Game): void {
  game.phase = 'morning';
  const due = game.learner.dueWords(game.g.day).length;
  game.showScreen(
    h('h2', {}, `Day ${game.g.day} · Morning`),
    h('p', {}, stayPhase(game.g) === 'morning'
      ? 'You wake up on the futon at the ryokan in 箱根, and breakfast (朝ご飯) is brought to your room. Check out at the front desk before you take the train home.'
      : game.g.day === 1
      ? 'You just moved into an apartment on this shopping street, and your new neighbours already have a few favours to ask.'
      : due > 0
        ? `${due} word${due === 1 ? ' is' : 's are'} due for review. Today's errands were picked to bring them up.`
        : "Here's who could use a hand today."),
    dayNote(game),
    inviteNote(game),
    h('ul', { class: 'requests' }, game.g.errands.map((e) => h('li', { class: e.arc ? 'story' : '' },
      h('div', { class: 'req-who' }, game.asker(e), e.arc ? h('span', { class: 'req-tag' }, storyLabel(game, e)) : null, e.retry ? h('span', { class: 'req-tag again' }, 'Another go') : null),
      e.reason ? h('div', { class: 'req-reason' }, game.tokens(e.reason)) : null,
      e.reasonEn ? h('details', { class: 'req-en' }, h('summary', {}, 'English'), e.reasonEn) : null,
      h('div', { class: 'req-task' }, h('span', { class: 'box' }), game.tokens(e.text)),
    ))),
    h('p', { class: 'muted' }, 'Tap a word you don\'t know. Each errand pays back what you spend, plus a reward. Opening hours: cafe 8:00–18:00, pharmacy 9:00–19:00, post office 9:00–17:00, restaurant 11:00–22:00. The konbini and the station are always open.'
      + trainNote(game)),
    jobNote(game),
    h('div', { class: 'row' },
      h('span', { class: 'playing muted' }, `Playing as ${game.g.name || defaultName(game.slot)}`),
      h('button', { onclick: () => game.switchPlayer() }, 'Switch player'),
      h('button', { class: 'primary', onclick: () => goToTown(game) }, 'Head out ▶'),
    ),
  );
}

/** Your shift at the cafe, once you have the job. */
export function jobNote(game: Game): HTMLElement | null {
  if (!isHired(game.g) || stayPhase(game.g) === 'morning') return null;
  const wage = wageFor(progressFor(game.g, CUSTOMERS).stage);
  return h('p', { class: 'muted job-note' }, `Your job at the cafe: talk to ${plainText(parseLine(npcs.yuki.name, vocab))} to work a ${SHIFT_HOURS}-hour shift, starting any time from 8:00 to ${formatClock(lastShiftStart())}. It pays ${yen(wage)} an hour.`);
}

/** Where the trains go, once you can buy a ticket. */
export function trainNote(game: Game): string {
  const towns = ON_SALE.filter((t) => levelFor(game.g.xp) >= t.level).map((t) => t.name);
  if (!towns.length) return '';
  return ` Trains to ${towns.join(' and ')} leave the station until ${formatClock(LAST_TRAIN_OUT)}.`;
}

/** Friends who'd like to take you somewhere, and where to find them. */
export function inviteNote(game: Game): HTMLElement | null {
  const ready = FRIENDS.filter((f) => inviteReady(game.g, f.id));
  if (!ready.length) return null;
  return h('ul', { class: 'invites' }, ready.map((f) => h('li', { class: 'invite-note' },
    h('span', { class: 'invite-heart', 'aria-hidden': 'true' }, '♥'),
    game.tokens(npcs[f.id].name, false),
    ` would like to invite you somewhere. ${f.place === 'street' ? 'Say hello on the street.' : `Talk to ${plainText(parseLine(npcs[f.id].name, vocab))} at the ${PLACE_NAMES[f.place]!.toLowerCase()}.`}`)));
}

/** Today's weather, the festival, or that it's tomorrow, in Japanese with the English under it. */
export function dayNote(game: Game): HTMLElement {
  const n = morningNote(game.g.day);
  return h('div', { class: `day-note${isFestival(game.g.day) ? ' festival' : ''}` }, game.tokens(n.jp), h('div', { class: 'muted' }, n.en));
}

/** The weather and the festival for the town, from the day. */
export function setDay(game: Game): void {
  game.said.clear();
  game.town.setDay({ weather: weatherFor(game.g.day), festival: isFestival(game.g.day) });
}

/** What someone in town says, with furigana where you still need it and due words marked. */
export function chatterFor(game: Game, who: string): Said | null {
  let line: ChatterLine | null;
  if (who === 'cat') line = chatter.cat;
  else if (who === 'dog') line = chatter.dog;
  else if (who.startsWith('thought:')) line = chatter.thoughts[who.slice(8)] ?? null;
  else if (who.startsWith('stall:')) line = chatter.stalls[who.slice(6)] ?? null;
  else
    line = pickChatter(chatter.street, {
      day: game.g.day,
      minutes: game.g.minutes,
      isDue: (w) => game.learner.isDue(w, game.g.day),
      said: game.said,
      lemmas: (l) => lemmasOf(parseLine(l.text, vocab)),
      random: Math.random,
    });
  if (!line) return null;
  game.said.add(line.text);
  return {
    en: line.en,
    words: parseLine(line.text, vocab).map((t) => {
      const known = !!t.lemma && vocab.has(t.lemma);
      const ruby = known && game.learner.showFurigana(t.lemma, 2);
      return { parts: t.ruby.map((p) => (ruby && p.rt ? { text: p.text, rt: p.rt } : { text: p.text })), lemma: known ? t.lemma : null, due: known && game.learner.isDue(t.lemma!, game.g.day) };
    }),
  };
}

/** The notice board on the street: today's weather, and when the festival is. */
export function showBoard(game: Game): void {
  game.phase = 'shop';
  const title = parseLine('掲示板', vocab);
  game.seeAll(title, 'street', 'tanaka');
  game.showScreen(
    h('h2', {}, renderTokens(title, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false) })),
    h('ul', { class: 'notices' }, boardNotes(game.g.day, !isHired(game.g)).map((n) => {
      game.seeAll(parseLine(n.jp, vocab), 'street', 'tanaka');
      return h('li', { class: 'notice' }, game.tokens(n.jp, false), h('div', { class: 'muted' }, n.en));
    })),
    h('div', { class: 'row' }, h('button', { onclick: () => goToTown(game) }, 'Close')),
  );
}

export function storyLabel(game: Game, e: Errand): string {
  const arc = requests.arcs.find((a) => a.id === e.arc);
  return arc ? `Story ${(e.step ?? 0) + 1}/${arc.steps.length}` : '';
}

export function goToTown(game: Game): void {
  game.hideScreen();
  game.phase = 'town';
  game.autosave();
  game.input.clear();
  game.renderHud(true);
  if (game.pendingUps.length) {
    game.showLevelUps(game.pendingUps);
    game.pendingUps = [];
  }
}

export function confirmSleep(game: Game): void {
  if (game.phase !== 'town') return;
  const left = game.g.errands.filter((e) => !e.done && !e.missed).length;
  const where = stayPhase(game.g) === 'tonight' ? 'Go to bed at the ryokan' : 'Go home';
  if (left === 0) return goToNight(game);
  game.phase = 'shop';
  game.ask(`${left} errand${left === 1 ? '' : 's'} left. ${where} and end the day?`, where, 'Not yet', () => goToNight(game), () => goToTown(game));
}

/**
 * The night's results: the day's experience counted up line by line, multiplied by
 * the best combo, and the bonus added to your level bar. The bonus is given as soon
 * as the screen opens, so skipping the animation loses nothing.
 */
export function results(game: Game): HTMLElement {
  const t = game.g.today;
  const done = game.g.errands.filter((e) => e.done).length;
  const lines: [string, number, number][] = [
    [`Errands done (of ${game.g.errands.length})`, done, XP.errand],
    ['Clean visits', t.clean ?? 0, XP.clean],
    ['New words', new Set(t.newWords).size, XP.newWord],
    ['Words levelled up', t.levelUps ?? 0, XP.levelUp],
  ];
  const points = lines.reduce((sum, [, n, each]) => sum + n * each, 0);
  const best = t.bestCombo ?? 0;
  const mult = comboMultiplier(best);
  const total = Math.round(points * mult);
  const xpBefore = game.g.xp;
  if (t.bonus === undefined) {
    t.bonus = total - points;
    game.g.xp += t.bonus;
    if (levelFor(game.g.xp) > levelFor(xpBefore)) t.promotions.push(`You reached level ${levelFor(game.g.xp)}.`);
  }
  const xpAfter = game.g.xp;
  const rows = lines.map(([label, n, each]) => {
    const count = h('b', { class: 'res-n' }, '0');
    const pts = h('span', { class: 'res-pts' }, '+0');
    return { el: h('div', { class: 'res-row' }, h('span', { class: 'res-label' }, label), count, pts), count, pts, n, each };
  });
  const pointsEl = h('b', { class: 'chips' }, '0');
  const multEl = h('b', { class: 'mult' }, `×${mult.toFixed(1)}`);
  const totalEl = h('div', { class: 'res-total' }, '0 XP');
  const sum = h('div', { class: 'res-sum' },
    h('div', { class: 'res-mults' }, pointsEl, h('span', { class: 'times' }, '×'), multEl),
    h('div', { class: 'res-caption' }, `XP × best combo (${best} in a row)`),
  );
  const levelNow = levelFor(xpBefore);
  const lvLabel = h('span', { class: 'res-lv' }, `Lv ${levelNow}`);
  const fill = h('i', { style: `width:${Math.round(levelProgress(xpBefore) * 100)}%` });
  const bar = h('div', { class: 'res-level' }, lvLabel, h('span', { class: 'res-bar' }, fill),
    h('span', { class: 'res-next' }, `${xpForLevel(levelNow + 1) - xpBefore} XP to Lv ${levelNow + 1}`));
  const yenLine = h('div', { class: 'res-yen' }, h('span', { class: 'res-label' }, 'Yen earned from errands'), h('b', {}, yen(t.yen ?? 0)));
  const gr = t.grades ?? { perfect: 0, okay: 0, miss: 0 };
  const judged = gr.perfect + gr.okay + gr.miss
    ? h('div', { class: 'res-grades', 'aria-label': `${gr.perfect} perfect, ${gr.okay} okay, ${gr.miss} missed` },
        h('span', { class: 'g-perfect' }, 'Perfect ', h('b', {}, String(gr.perfect))),
        h('span', { class: 'g-okay' }, 'Okay ', h('b', {}, String(gr.okay))),
        h('span', { class: 'g-miss' }, 'Miss ', h('b', {}, String(gr.miss))))
    : null;
  const box = h('div', { class: 'results' }, ...rows.map((r) => r.el), judged, sum, totalEl, bar, yenLine);
  void (async () => {
    await wait(250);
    for (const r of rows) {
      r.el.classList.add('in');
      await countUp(r.count, r.n, 380);
      r.pts.textContent = `+${r.n * r.each}`;
      play(r.pts, 'pop');
      await wait(120);
    }
    sum.classList.add('in');
    await countUp(pointsEl, points, 450);
    play(multEl, 'pop');
    await wait(200);
    totalEl.classList.add('in');
    await countUp(totalEl, total, 700, (n) => `${n.toLocaleString('en-US')} XP`);
    play(totalEl, 'stamp');
    if (!box.isConnected) return;
    const r = totalEl.getBoundingClientRect();
    if (total > 0) confetti(r.left + r.width / 2, r.top + r.height / 2, Math.min(70, 20 + total / 10));
    // The combo bonus fills the level bar.
    bar.classList.add('in');
    await wait(300);
    const lvAfter = levelFor(xpAfter);
    if (lvAfter > levelNow) {
      fill.style.width = '100%';
      await wait(500);
      lvLabel.textContent = `Lv ${lvAfter}`;
      play(lvLabel, 'stamp');
      bar.classList.add('up');
    }
    fill.style.width = `${Math.round(levelProgress(xpAfter) * 100)}%`;
    bar.querySelector('.res-next')!.textContent = `${xpForLevel(lvAfter + 1) - xpAfter} XP to Lv ${lvAfter + 1}`;
    yenLine.classList.add('in');
  })();
  return box;
}

export function goToNight(game: Game): void {
  game.phase = 'night';
  game.popup.hide();
  game.notebook.close();
  const t = game.g.today;
  const newWords = [...new Set(t.newWords)];
  const closer = FRIENDS.filter((f) => pointsOf(game.g, f.id) > (t.friendshipStart[f.id] ?? 0));
  const cooler = FRIENDS.filter((f) => pointsOf(game.g, f.id) < (t.friendshipStart[f.id] ?? 0));
  const done = game.g.errands.filter((e) => e.done).length;
  game.showScreen(
    h('h2', {}, `Day ${game.g.day} · Night`),
    h('p', {}, `You finished ${done} of ${game.g.errands.length} errands and looked up ${t.lookups} word${t.lookups === 1 ? '' : 's'}. ¥${game.g.money.toLocaleString('en-US')} left.`),
    results(game),
    t.promotions.length ? h('ul', { class: 'promos' }, t.promotions.map((p) => h('li', {}, p))) : null,
    closer.length || cooler.length
      ? h('ul', { class: 'night-friends' }, [...closer, ...cooler].map((f) => {
          const n = heartsFor(pointsOf(game.g, f.id));
          return h('li', {}, game.tokens(npcs[f.id].name, false), ' ',
            h('span', { class: 'hearts' }, '♥'.repeat(n), h('span', { class: 'hearts-empty' }, '♥'.repeat(MAX_HEARTS - n))),
            closer.includes(f) ? ' You got closer today.' : ' A little cooler today.');
        }))
      : null,
    h('h3', {}, `New words today (${newWords.length})`),
    newWords.length
      ? h('ul', { class: 'night-words' }, newWords.map((w) => h('li', {},
          renderTokens(parseLine(w, vocab), { furigana: ALWAYS, onTap: (tok, el) => game.lookup(tok, el.getBoundingClientRect(), false) }),
          h('span', { class: 'nb-meaning' }, vocab.get(w)?.meaning ?? ''))))
      : h('p', { class: 'muted' }, 'No new words today.'),
    h('h3', {}, `Corrections and notes (${t.corrections.length})`),
    t.corrections.length
      ? h('ul', { class: 'nb-corrections' }, t.corrections.map((c) => correctionItem({ ...c, day: game.g.day }, { grammar, lookup: (tok, el) => game.lookup(tok, el.getBoundingClientRect(), false) })))
      : h('p', { class: 'muted' }, 'A clean day: nothing to correct.'),
    h('div', { class: 'row' },
      h('button', { onclick: () => game.notebook.show(game.notebookCtx(), game.g) }, 'Open notebook'),
      h('button', { class: 'primary', onclick: () => sleep(game) }, 'Sleep (saves) ▶'),
    ),
  );
}

export function sleep(game: Game): void {
  game.combo = 0;
  game.shownDone.clear();
  // A whole day went by after a night at the ryokan without checking out: the bill is settled for you.
  let settled = false;
  if (stayPhase(game.g) === 'morning') {
    game.g.money = Math.max(0, game.g.money - STAY_PRICE);
    checkOut(game.g);
    settled = true;
  }
  game.g.day += 1;
  game.g.minutes = DAY_START;
  game.g.today = newDayLog(game.g.friendship);
  if (settled) game.g.today.promotions.push(`The ryokan put your night's stay (${yen(STAY_PRICE)}) on your card.`);
  planDay(game);
  const ok = save(game.g, game.slot);
  game.town.invalidate();
  game.wake();
  setDay(game);
  showMorning(game);
  if (!ok) game.toast("Couldn't save in this browser (storage is blocked). You can keep playing.");
}
