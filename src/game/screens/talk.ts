// Conversations: starting one, settling what it changed when it ends, the scene when an
// errand goes wrong, thank-you gifts, level-up cards, and the words you discover along the
// way.

import type { Game } from '../game.ts';
import { lemmasOf, parseLine, plainText, type Token } from '../../lang/markup.ts';
import type { WordStatus } from '../../learner/model.ts';
import { finishRun, greetSlots, MODE_NAMES, periodOf, ScenarioRun } from '../../scenario/engine.ts';
import type { Mode, NpcId, PlaceId, ScenarioDef, VariantDef } from '../../scenario/types.ts';
import { toCanvas } from '../../town/pixels.ts';
import { drawScene } from '../../town/scenes.ts';
import { catalogById } from '../room.ts';
import { SOUVENIRS } from '../trips.ts';
import { spendable, STAY_PRICE } from '../ryokan.ts';
import { goodFor, receive } from '../inventory.ts';
import { addPoints, canGiveToday, chatPoints, finishInvite, friendById, GIFT_POINTS, heartsFor, inviteScenario, isFriend, POINTS, pointsOf, type FriendId, type HeartChange, type InviteDef, type Taste } from '../friends.ts';
import { afterChat, afterMeal, DINER_ORDER, DISHES, dishById, regularScenario, REGULARS, dinerOf } from '../diner.ts';
import { afterMeet, meetScenario } from '../townsfolk.ts';
import { faceCanvas } from '../../town/faces.ts';
import { h } from '../../ui/dom.ts';
import { confetti, play } from '../../ui/fx.ts';
import { ALWAYS, renderTokens, unmarkNew } from '../../ui/text.ts';
import { errandPay, nextCombo, slips, XP } from '../rewards.ts';
import { consequences, npcs, requests, vocab, type ConsequenceDef, type SceneWho } from '../content.ts';
import { pickVariant, type Errand } from '../errands.ts';
import { DAY_END, progressFor } from '../state.ts';
import { PLACE_NAMES, TASTE_WORDS, yen } from '../format.ts';
import { COLLEAGUE, CUSTOMERS, hire, INTERVIEW, isHired, wageFor } from '../job.ts';

/** In-game minutes a conversation takes. */
const MINUTES_PER_SCENARIO = 20;
/** An outing with a friend takes an hour. */
const MINUTES_PER_INVITE = 60;

export function startScenario(game: Game, def: ScenarioDef, variantId?: string, variantOverride?: VariantDef): void {
  // Words already discovered before this conversation: only these can "level up" at its end.
  game.metBefore = new Set(vocab.all().filter((e) => game.learner.status(e.id) !== 'unseen').map((e) => e.id));
  const errand = game.g.errands.find((e) => e.scenario === def.id && !e.done && !e.missed);
  // On a trip, the shop shows you a souvenir you haven't got yet.
  const unowned = SOUVENIRS.find((s) => s.scenario === def.id && s.variant && !game.g.keepsakes.includes(s.id))?.variant;
  const variant = variantOverride ?? def.variants.find((v) => v.id === (variantId ?? errand?.variant ?? unowned)) ?? pickVariant(def, game.learner, vocab, game.g.day + game.g.minutes);
  if (variant.price && variant.price > game.g.money) {
    game.toast("You don't have enough money for that.");
    return;
  }
  // At the ryokan, keep enough back to pay for the night when you check out.
  if (def.id === 'ryokan_baiten' && variant.price && variant.price > spendable(game.g)) {
    game.toast(`Keep ${yen(STAY_PRICE)} back for your stay: you pay for the night when you check out.`);
    return;
  }
  const progress = progressFor(game.g, def.id);
  const period = periodOf(game.g.minutes);
  const friend = isFriend(def.npc) ? def.npc : undefined;
  const friendship = friend ? pointsOf(game.g, friend) : 0;
  // After an ordinary chat with a friend you can give them something from your things.
  const special = def.id.startsWith('invite_') || def.id === 'gift_give' || def.id === COLLEAGUE;
  const extra = friend && !special && canGiveToday(game.g, friend) && game.giftable().length ? { id: 'give', label: 'Give something' } : undefined;
  // Who you're talking to: a friend by name, anyone else by who they are.
  const listener = friend
    ? { friend: true, name: plainText(parseLine(npcs[def.npc].name, vocab)) }
    : { friend: false, name: npcs[def.npc].listener ?? 'someone you don\'t know well' };
  const run = new ScenarioRun({ def, variant, stage: progress.stage, friendship, period, vocab, judge: game.judge, extraSlots: greetSlots(period), listener });
  game.activeRun = run;
  game.phase = 'talk';
  game.popup.hide();
  const npc = npcs[def.npc];
  game.dialogue.start(run, {
    vocab,
    npcName: npc.name,
    placeName: def.id === INTERVIEW ? 'Cafe · job interview' : game.shift ? 'Cafe · on shift' : PLACE_NAMES[def.place] ?? def.place,
    furigana: (t, mode) => game.learner.showFurigana(t.lemma, mode),
    lookup: (t, el) => game.lookup(t, el.getBoundingClientRect(), false),
    seen: (tokens) => {
      let fresh = 0;
      for (const l of lemmasOf(tokens)) {
        if (game.learner.see(l, { day: game.g.day, place: def.place, npc: def.npc })) {
          game.g.today.newWords.push(l);
          fresh++;
        }
      }
      game.addXp(fresh * XP.newWord);
    },
    isNew: (t) => game.learner.isFresh(t.lemma),
    glossOn: () => game.g.settings.gloss,
    setGloss: (on) => (game.g.settings.gloss = on),
    done: (r, then) => finishScenario(game, r, then),
    hearts: friend ? heartsFor(friendship) : undefined,
    extra,
    answered: (grade, said) => {
      if (grade !== 'miss') for (const l of lemmasOf(said)) {
        game.learner.markKnown(l, game.g.day);
        unmarkNew(l);
      }
      // Perfect adds to the streak, okay keeps it as it is, a miss breaks it.
      game.combo = nextCombo(game.combo, grade);
      game.g.today.bestCombo = Math.max(game.g.today.bestCombo ?? 0, game.combo);
      const grades = (game.g.today.grades ??= { perfect: 0, okay: 0, miss: 0 });
      grades[grade] += 1;
      return game.combo;
    },
    combo: () => game.combo,
    face: (expr) => faceCanvas(def.npc, expr),
  });
}

export function finishScenario(game: Game, run: ScenarioRun, then?: string): void {
  const def = run.def;
  // On a shift the cafe's own cards say how it went; nothing else needs saying in between.
  const shift = game.shift && (def.id === CUSTOMERS || def.id === COLLEAGUE) ? game.shift : null;
  if (shift && def.id === CUSTOMERS) {
    shift.grades.perfect += run.grades.perfect;
    shift.grades.okay += run.grades.okay;
    shift.grades.miss += run.grades.miss;
  }
  const hiredNow = def.id === INTERVIEW && run.ended && !isHired(game.g);
  if (hiredNow) {
    hire(game.g);
    game.g.today.promotions.push('You got a part-time job at the cafe.');
  }
  const changes: HeartChange[] = [];
  const bump = (npc: FriendId, n: number) => {
    const c = addPoints(game.g, npc, n);
    if (c) changes.push(c);
  };
  game.activeRun = null;
  // Furigana visibility as it was during the conversation.
  const shownBefore = new Map<string, Set<string>>();
  for (const ev of run.evidence) {
    const set = new Set<string>();
    for (const w of [...ev.targets, ...ev.answerWords]) if (game.learner.showFurigana(w, ev.mode)) set.add(w);
    shownBefore.set(ev.nodeId, set);
  }
  // Which words go up a level in this conversation, to show as cards afterwards.
  const words = new Set(run.evidence.flatMap((ev) => [...ev.targets, ...ev.answerWords]));
  const before = new Map([...words].map((w) => [w, game.learner.status(w)]));
  for (const ev of run.evidence) {
    game.learner.applyEvidence(ev, { day: game.g.day + game.g.minutes / 1440, furiganaShown: (id) => shownBefore.get(ev.nodeId)!.has(id) });
  }
  const RANK: Record<WordStatus, number> = { unseen: 0, seen: 1, recognized: 2, produced: 3 };
  // Only words you'd discovered before count: a brand-new word is counted as new instead.
  const ups = [...words].filter((w) => game.metBefore.has(w) && RANK[game.learner.status(w)] > RANK[before.get(w)!] && RANK[game.learner.status(w)] >= 2);
  game.g.today.levelUps = (game.g.today.levelUps ?? 0) + ups.length;
  if (run.clean) game.g.today.clean = (game.g.today.clean ?? 0) + 1;
  for (const node of Object.values(def.nodes)) {
    for (const gid of node.grammar ?? []) if (!game.g.grammarSeen.includes(gid)) game.g.grammarSeen.push(gid);
  }
  for (const c of run.corrections) {
    game.g.today.corrections.push(c);
    game.g.corrections.push({ ...c, day: game.g.day });
    if (c.grammar && !game.g.grammarSeen.includes(c.grammar)) game.g.grammarSeen.push(c.grammar);
  }
  if (game.g.corrections.length > 300) game.g.corrections.splice(0, game.g.corrections.length - 300);

  // An errand is paid for by whoever asked: what you spent comes back, plus a reward.
  const errand = game.g.errands.find((e) => e.scenario === def.id && e.variant === run.variant.id && !e.done && !e.missed);
  const scene = run.consequence ? consequences[run.consequence] : undefined;
  if (errand && scene) {
    // It went wrong: whoever asked covers what you spent, there's no reward today, and
    // the request comes back tomorrow.
    errand.missed = true;
  } else if (errand) {
    const pay = errandPay(run.stage, slips(run.grades), run.moneySpent, errand.retry);
    game.g.money -= run.moneySpent;
    game.addYen(pay.reward + pay.refund, `+${yen(pay.reward)}`);
    game.g.today.yen = (game.g.today.yen ?? 0) - pay.refund;
  } else if (run.moneySpent > 0) game.addYen(-run.moneySpent, `-${yen(run.moneySpent)}`);
  // Friendship: a present or an outing counts in full; chatting counts a little a day.
  const friend = isFriend(def.npc) ? def.npc : undefined;
  let invite: InviteDef | undefined;
  if (friend && def.id === 'gift_give') bump(friend, GIFT_POINTS[run.variant.id as Taste] + Math.min(0, run.friendshipDelta));
  else if (friend && def.id === inviteScenario(friend) && run.ended) {
    invite = friendById[friend].invites.find((i) => i.variant === run.variant.id);
    finishInvite(game.g, friend);
    bump(friend, POINTS.invite + Math.min(0, run.friendshipDelta));
  } else if (friend) bump(friend, chatPoints(game.g, friend, run.friendshipDelta));
  if (def.id === 'neighbor_greet') game.g.today.greeted = true;
  if (def.id === meetScenario(def.npc)) afterMeet(game.g, def.npc, run.variant.id, run.ended);
  // A catalog order: it's in your room when you get home.
  const ordered = def.id === 'post_catalog' && run.ended && !run.consequence ? catalogById[run.variant.id] : undefined;
  if (ordered && !game.g.furniture.includes(ordered.id)) {
    game.g.furniture.push(ordered.id);
    game.refreshHome();
  }
  // Whatever you bought, for yourself or for someone, is yours to keep: it goes in your
  // things, and a souvenir goes straight on the shelf.
  const good = run.ended && !run.consequence ? goodFor(def.id, run.variant.id) : undefined;
  const firstKeepsake = good?.keepsake && !game.g.keepsakes.includes(good.id) ? good : undefined;
  const firstGood = good && receive(game.g, good.id) ? good : undefined;
  // At the diner: a meal counts the dish as tried; a regular's story can end in a present.
  const meal = def.id === DINER_ORDER && run.ended && !run.consequence ? run.variant.id : undefined;
  const newDish = meal ? afterMeal(game.g, meal) : false;
  const regular = REGULARS.find((r) => regularScenario(r.id) === def.id);
  const present = regular ? afterChat(game.g, regular.id, run.variant.id, run.ended) : null;
  if (present) {
    receive(game.g, present.id);
    game.g.today.promotions.push(`${plainText(parseLine(npcs[present.from as NpcId].name, vocab))} gave you a keepsake: ${meaningOf(game, present.word)}.`);
    game.refreshHome();
  }
  if (firstKeepsake) {
    game.g.today.promotions.push(`${firstKeepsake.id === 'kingyo' ? 'A keepsake' : 'A souvenir'} for your shelf: ${meaningOf(game, firstKeepsake.word)}.`);
    game.refreshHome();
  }

  const progress = progressFor(game.g, def.id);
  const { progress: next, promoted } = invite ? { progress, promoted: false } : finishRun(progress, run.clean, def.maxStage);
  game.g.progress[def.id] = next;
  if (invite) {
    // The outing says it all.
  } else if (def.id === 'gift_give') {
    game.toast(`${plainText(parseLine(npcs[def.npc].name, vocab))} ${TASTE_WORDS[run.variant.id as Taste]}.`);
  } else if (hiredNow) {
    // The card says it.
  } else if (present) {
    const onShelf = game.g.shelf.includes(present.id) ? "It's on the shelf in your room." : "Your shelf is full, so it's with your things.";
    game.toast(`${plainText(parseLine(npcs[present.from as NpcId].name, vocab))} gave you ${wordText(game, present.word)}. ${onShelf}`);
    celebrate(game, 2, 40);
  } else if (shift && (def.id !== CUSTOMERS || !promoted)) {
    // The shift's cards say it.
  } else if (promoted) {
    const wage = def.id === CUSTOMERS ? ` Your pay at the cafe goes up to ${yen(wageFor(next.stage))} an hour.` : '';
    if (shift) shift.raise = wageFor(next.stage);
    const msg = `${def.title}: now stage ${next.stage}, ${MODE_NAMES[next.stage as Mode].toLowerCase()}.${wage}`;
    game.g.today.promotions.push(msg);
    game.toast(msg);
    celebrate(game, 2.5, 50);
  } else if (scene) {
    // The scene says it all.
  } else if (newDish && meal) {
    const d = dishById[meal];
    game.toast(`New dish: ${d ? `${wordText(game, d.word)}, ${d.en}` : meal}. ${dinerOf(game.g).tried.length} of ${DISHES.length} tried. It's ticked on the menu.`);
  } else if (ordered) {
    game.toast(`Ordered: ${vocab.get(ordered.word)?.meaning ?? ordered.word}. It'll be in your room when you get home.`);
  } else if (firstKeepsake) {
    const onShelf = game.g.shelf.includes(firstKeepsake.id) ? "It's on the shelf in your room." : 'Your shelf is full, so it\'s with your things.';
    game.toast(firstKeepsake.id === 'kingyo'
      ? `You caught a goldfish: 金魚 (きんぎょ). ${onShelf.replace("It's", "It's in a bowl")}`
      : `A souvenir: ${wordText(game, firstKeepsake.word)}. ${onShelf}`);
  } else if (firstGood) {
    game.toast(`${wordText(game, firstGood.word)} is yours to keep. It's with your things in the notebook, and you can put it on the shelf at home.`);
  } else if (run.clean) {
    game.toast(next.stage >= def.maxStage ? 'Clean visit.' : `Clean visit (${next.cleanRuns}/3 to the next stage).`);
  } else {
    game.toast('Done. Notes for tonight are in your notebook.');
  }

  let gift: (typeof requests.arcs)[number] | null = null;
  if (errand && !scene) {
    errand.done = true;
    const arc = errand.arc ? requests.arcs.find((a) => a.id === errand.arc) : undefined;
    if (isFriend(errand.from)) bump(errand.from, POINTS.request);
    if (arc && errand.step === (game.g.arcs[arc.id] ?? 0)) {
      game.g.arcs[arc.id] = errand.step + 1;
      const step = arc.steps[errand.step]!;
      if (errand.step + 1 >= arc.steps.length) {
        gift = arc;
        if (isFriend(arc.from)) bump(arc.from, POINTS.story);
      }
      else if (step.thanks) game.toast(`${plainText(parseLine(npcs[arc.from].name, vocab))}: ${plainText(parseLine(step.thanks, vocab))}`);
    }
    // The celebration for the day's last errand plays on the list itself, back in town (see the HUD).
  }
  game.announceHearts(changes);
  const picking = then === 'give' && friend && !gift && !scene && !invite;
  // Over a gift, a scene or an outing the cards would cover the words, so they wait until town.
  if (gift || scene || invite || picking || shift || hiredNow) game.pendingUps = [...game.pendingUps, ...ups];
  else showLevelUps(game, [...game.pendingUps.splice(0), ...ups]);
  game.addXp(ups.length * XP.levelUp + (errand && !scene ? XP.errand : 0) + (run.clean ? XP.clean : 0) + (shift && def.id === CUSTOMERS ? XP.errand / 2 : 0));
  const stayNote = game.afterStayScenario(run);
  if (stayNote) setTimeout(() => game.toast(stayNote), 1800);
  // A shift's two hours are counted when it ends.
  if (!shift) game.g.minutes = Math.min(DAY_END - 1, game.g.minutes + (invite ? MINUTES_PER_INVITE : MINUTES_PER_SCENARIO));
  game.refreshStay();
  game.town.invalidate();
  game.phase = 'town';
  game.input.clear();
  game.renderHud(true);
  if (gift) showGift(game, gift);
  else if (scene) showConsequence(game, run, scene, errand);
  else if (invite && friend) game.showMemory(friend, invite);
  else if (picking) game.showGiftPicker(friend);
  else if (shift) game.nextInShift(shift, run);
  else if (hiredNow) game.showHired();
}

/** A wrong pick played out: a little scene, the right answer, and when it comes back. */
export function showConsequence(game: Game, run: ScenarioRun, scene: ConsequenceDef, errand: Errand | undefined): void {
  game.phase = 'oops';
  const slots = run.slots;
  // English slots ($bad_en) go in as they are; Japanese ones ($num) as plain text.
  const en = (s: string) => s.replace(/\$([a-z_]+)/g, (m, k: string) => (slots[k] === undefined ? m : k.endsWith('_en') ? slots[k] : plainText(parseLine(slots[k], vocab))));
  const asker = errand?.from ?? run.def.npc;
  const speaker = (who: SceneWho) => who === 'asker' ? npcs[asker].name : who === 'staff' ? npcs[run.def.npc].name : null;
  const art = toCanvas(drawScene(scene.art));
  art.className = 'oops-art';
  const fix = run.corrections[run.corrections.length - 1];
  const lines = scene.lines.map((l) => {
    const tokens = parseLine(l.text, vocab, slots);
    seeAll(game, tokens, run.def.place, run.def.npc);
    const who = speaker(l.who);
    return h('div', { class: `oops-line who-${l.who}` },
      who ? h('span', { class: 'oops-who' }, game.tokens(who, false)) : l.who === 'me' || l.who === 'announce' ? h('span', { class: 'oops-who' }, l.who === 'me' ? 'You' : 'Announcement') : null,
      h('div', { class: 'oops-jp' }, renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) })),
      h('div', { class: 'oops-en' }, en(l.en)),
    );
  });
  const later = errand
    ? `${plainText(parseLine(npcs[asker].name, vocab))} will ask again tomorrow.`
    : 'You can try again any time.';
  game.showScreen(
    h('h2', {}, `Oops: ${scene.title.toLowerCase()}`),
    h('div', { class: 'oops' },
      art,
      h('div', { class: 'oops-lines' }, lines),
      h('p', { class: 'oops-outcome' }, en(scene.outcome_en)),
      fix?.betterTokens?.length
        ? h('div', { class: 'oops-fix' },
            h('div', { class: 'oops-fix-label' }, 'What would have worked'),
            h('div', { class: 'right-answer' }, h('span', { class: 'tick', 'aria-hidden': 'true' }, '✓'), renderTokens(fix.betterTokens, { furigana: ALWAYS })),
            h('p', { class: 'muted' }, fix.note))
        : null,
      h('p', { class: 'oops-later' }, later),
    ),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => game.goToTown() }, 'Back to town ▶')),
  );
  play(art, 'wobble');
}

export function seeAll(game: Game, tokens: Token[], place: PlaceId, npc: NpcId): void {
  let fresh = 0;
  for (const l of lemmasOf(tokens)) {
    if (game.learner.see(l, { day: game.g.day, place, npc })) {
      game.g.today.newWords.push(l);
      fresh++;
    }
  }
  if (fresh) game.addXp(fresh * XP.newWord);
}

/** A thing's word with its reading, for a toast: お茶 (おちゃ). */
export function wordText(game: Game, word: string): string {
  const tokens = parseLine(word, vocab);
  const text = plainText(tokens);
  const reading = tokens.map((t) => t.ruby.map((r) => r.rt ?? r.text).join('')).join('');
  return reading && reading !== text ? `${text} (${reading})` : text;
}

export function meaningOf(game: Game, word: string): string {
  const lemma = parseLine(word, vocab)[0]?.lemma ?? word;
  return vocab.get(lemma)?.meaning ?? word;
}

/** The end of a regular's story: their thanks and a keepsake. */
export function showGift(game: Game, arc: (typeof requests.arcs)[number]): void {
  if (!game.g.keepsakes.includes(arc.gift.id)) receive(game.g, arc.gift.id);
  game.refreshHome();
  game.g.today.promotions.push(`A gift from ${plainText(parseLine(npcs[arc.from].name, vocab))}: ${vocab.get(arc.gift.word)?.meaning ?? arc.gift.word}.`);
  game.phase = 'gift';
  const word = renderTokens(parseLine(arc.gift.word, vocab), { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) });
  game.showScreen(
    h('h2', {}, 'A thank-you gift'),
    h('div', { class: 'gift' },
      h('div', { class: 'gift-who' }, game.tokens(npcs[arc.from].name, false)),
      h('div', { class: 'gift-line' }, game.tokens(arc.gift.thanks, false)),
      h('details', { class: 'req-en' }, h('summary', {}, 'English'), arc.gift.thanks_en),
      h('div', { class: 'gift-card' }, h('div', { class: 'gift-word' }, word), h('div', { class: 'muted' }, vocab.get(arc.gift.word)?.meaning ?? '')),
      h('p', { class: 'muted' }, `That's the end of “${arc.title}”. Keepsakes go on the shelf in your room.`),
    ),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => game.goToTown() }, 'Thank you ▶')),
  );
  if (game.learner.see(arc.gift.word, { day: game.g.day, place: 'street', npc: arc.from })) game.g.today.newWords.push(arc.gift.word);
  game.addXp(20);
  const card = game.screen.querySelector('.gift-card');
  if (card) {
    play(card, 'stamp');
    setTimeout(() => card.isConnected && confetti(card.getBoundingClientRect().left + card.getBoundingClientRect().width / 2, card.getBoundingClientRect().top + 20, 60), 120);
  }
}

/** Confetti over the town, a flash and a little shake. */
export function celebrate(game: Game, shake: number, n: number): void {
  const r = game.town.canvas.getBoundingClientRect();
  game.town.flash(0.3);
  game.town.shake(shake, 0.4);
  confetti(r.left + r.width * 0.3, r.top + r.height * 0.75, n / 2);
  confetti(r.left + r.width * 0.7, r.top + r.height * 0.75, n / 2);
}

/** A card flips in for each word that went up a level (two, then a count). */
export function showLevelUps(game: Game, words: string[]): void {
  const NAMES: Partial<Record<WordStatus, string>> = { recognized: 'Recognized', produced: 'Can use it' };
  words.slice(0, 2).forEach((w, i) => {
    const status = game.learner.status(w);
    const card = h('div', { class: `lvl-card lvl-${status}` },
      h('div', { class: 'lvl-badge' }, status === 'produced' ? '★ Level up' : '▲ Level up'),
      renderTokens(parseLine(w, vocab), { furigana: ALWAYS }),
      h('div', { class: 'lvl-status' }, NAMES[status] ?? status),
    );
    card.style.animationDelay = `${i * 140}ms`;
    game.levelUps.append(card);
    setTimeout(() => card.classList.add('out'), 2600 + i * 140);
    setTimeout(() => card.remove(), 3100 + i * 140);
  });
  if (words.length > 2) {
    const more = h('div', { class: 'lvl-card lvl-more' }, `+${words.length - 2} more`);
    more.style.animationDelay = '420ms';
    game.levelUps.append(more);
    setTimeout(() => more.remove(), 3500);
  }
}
