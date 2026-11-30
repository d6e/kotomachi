// Friends: asking one out, the gift picker and giving a gift, the hearts you earn with
// them, and the memories you make together.

import { sfx } from '../../audio/sound.ts';
import type { Game } from '../game.ts';
import { TASTE_WORDS } from '../format.ts';
import { parseLine, plainText } from '../../lang/markup.ts';
import type { PlaceId, ScenarioDef, VariantDef } from '../../scenario/types.ts';
import { toCanvas } from '../../town/pixels.ts';
import { drawMemory, isMemoryArt } from '../../town/memoryart.ts';
import { belongings, goodById, receive } from '../inventory.ts';
import { friendById, give, heartsFor, inviteReady, inviteScenario, MAX_HEARTS, photoId, pointsOf, tasteOf, toNextHeart, type FriendId, type HeartChange, type InviteDef } from '../friends.ts';
import { h } from '../../ui/dom.ts';
import { confetti, floatText, play } from '../../ui/fx.ts';
import { ALWAYS, renderTokens } from '../../ui/text.ts';
import { npcs, scenarioById, vocab } from '../content.ts';

export function startInvite(game: Game, friend: FriendId): void {
  const invite = inviteReady(game.g, friend);
  const def = scenarioById[inviteScenario(friend)];
  if (invite && def) game.startScenario(def, invite.variant);
}

/** Things you could give a friend: anything you have that isn't a keepsake. */
export function giftable(game: Game): { id: string; word: string; count: number }[] {
  return belongings(game.g).filter((b) => !b.good.keepsake).map((b) => ({ id: b.good.id, word: b.good.word, count: b.count }));
}

/** Pick something from your things to give. */
export function showGiftPicker(game: Game, friend: FriendId): void {
  game.phase = 'shop';
  const name = plainText(parseLine(npcs[friend].name, vocab));
  const given = game.g.giftsGiven?.[friend] ?? [];
  const rows = giftable(game).map((item) => h('li', { class: 'shelf-item' },
    game.icon(item.id, 'keepsake'),
    h('div', { class: 'cat-word' },
      renderTokens(parseLine(item.word, vocab), { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) }),
      h('div', { class: 'muted' }, game.meaningOf(item.word), item.count > 1 ? ` · ×${item.count}` : '',
        given.includes(item.id) ? ` · ${name} ${TASTE_WORDS[tasteOf(friend, item.id)]} last time` : '')),
    h('div', { class: 'cat-buy' }, h('button', { class: 'primary small', onclick: () => giveGift(game, friend, item.id) }, 'Give')),
  ));
  game.showScreen(
    h('h2', {}, 'A present for ', game.tokens(npcs[friend].name, false)),
    h('p', { class: 'muted' }, `One present a day. Everyone has favourites: what ${name} loves counts for more.`),
    h('ul', { class: 'catalog shelf' }, rows),
    h('div', { class: 'row' }, h('button', { onclick: () => game.goToTown() }, 'Not now')),
  );
}

export function giveGift(game: Game, friend: FriendId, id: string): void {
  const good = goodById[id];
  const base = scenarioById['gift_give'];
  if (!good || !base) return;
  const taste = give(game.g, friend, id);
  if (!taste) return;
  game.refreshHome();
  game.hideScreen();
  game.phase = 'town';
  const place = friendById[friend].place as PlaceId;
  const def: ScenarioDef = { ...base, npc: friend, place };
  const v = base.variants.find((x) => x.id === taste)!;
  const variant: VariantDef = { ...v, slots: { ...v.slots, item: good.word, item_en: game.meaningOf(good.word) } };
  game.startScenario(def, undefined, variant);
}

/** Say so when someone's hearts go up, when they start talking casually, and when they'd like to invite you. */
export function announceHearts(game: Game, changes: HeartChange[]): void {
  const said: string[] = [];
  for (const c of changes) {
    const name = plainText(parseLine(npcs[c.npc].name, vocab));
    if (c.after > c.before) {
      let msg = `${name} ${'♥'.repeat(c.after)}${c.after >= MAX_HEARTS ? ': best friends.' : '.'}`;
      if (c.speech[1] === 2 && c.speech[0] < 2) msg += ` ${name} talks to you casually now, without です and ます.`;
      else if (c.speech[1] === 1 && c.speech[0] < 1) msg += ` ${name} is friendlier with you now.`;
      if (inviteReady(game.g, c.npc)) msg += ` ${name} would like to invite you somewhere.`;
      said.push(msg);
      game.g.today.promotions.push(msg);
    } else if (c.after < c.before) said.push(`${name} seems a little hurt.`);
  }
  if (changes.some((c) => c.after > c.before)) sfx('heart');
  if (!said.length) return;
  // After whatever the conversation itself said.
  setTimeout(() => game.toast(said.join(' ')), 1800);
  const up = changes.some((c) => c.after > c.before);
  const r = game.town.canvas.getBoundingClientRect();
  floatText({ x: r.left + r.width / 2, y: r.top + r.height / 3 }, up ? '♥' : '…', up ? 'heart' : 'sad');
}

/** The outing with a friend: a picture, what happened, and a photo after the first one. */
export function showMemory(game: Game, friend: FriendId, invite: InviteDef): void {
  game.phase = 'gift';
  const name = npcs[friend].name;
  const art = isMemoryArt(invite.art) ? toCanvas(drawMemory(invite.art, friend)) : null;
  if (art) art.className = 'oops-art memory-art';
  const place = friendById[friend].place as PlaceId;
  const lines = invite.lines.map((l) => {
    const tokens = parseLine(l.text, vocab);
    game.seeAll(tokens, place, friend);
    return h('div', { class: `oops-line who-${l.who}` },
      l.who === 'narration' ? null : h('span', { class: 'oops-who' }, l.who === 'me' ? 'You' : game.tokens(name, false)),
      h('div', { class: 'oops-jp' }, renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => game.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => game.learner.isFresh(t.lemma) })),
      h('div', { class: 'oops-en' }, l.en),
    );
  });
  const photo = invite.variant === 'first' && !game.g.keepsakes.includes(photoId(friend)) ? photoId(friend) : undefined;
  if (photo) {
    receive(game.g, photo);
    game.refreshHome();
    game.g.today.promotions.push(`A photo with ${plainText(parseLine(name, vocab))} for your shelf.`);
  }
  const points = pointsOf(game.g, friend);
  const hearts = heartsFor(points);
  const next = toNextHeart(points);
  const more = friendById[friend].invites[game.g.invites?.[friend] ?? 0];
  game.showScreen(
    h('h2', {}, invite.title),
    h('div', { class: 'oops memory' },
      art,
      h('div', { class: 'oops-lines' }, lines),
      h('p', { class: 'memory-hearts' }, h('span', { class: 'hearts' }, '♥'.repeat(hearts), h('span', { class: 'hearts-empty' }, '♥'.repeat(MAX_HEARTS - hearts))),
        next === null ? ' Best friends.' : more ? ` ${hearts < more.hearts ? 'Another invitation at ' + '♥'.repeat(more.hearts) + '.' : ''}` : ''),
      photo ? h('p', { class: 'muted' }, 'You took a photo together: ', game.tokens('写真', false), ". It's on the shelf in your room.") : null,
    ),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => game.goToTown() }, 'Back to town ▶')),
  );
  if (art) play(art, 'stamp');
  const box = game.screen.querySelector('.memory-hearts');
  if (box) setTimeout(() => box.isConnected && confetti(box.getBoundingClientRect().left + 40, box.getBoundingClientRect().top, 40), 200);
}
