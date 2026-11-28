// The word popup: reading, meaning, part of speech, conjugation breakdown, and
// where you met the word. Tapping the reading shows it in romaji, for anyone still
// learning their kana; it's hidden until then. Tapping a word written in kanji
// opens a breakdown of each kanji: meanings, readings and where the character came
// from (src/lang/kanji.ts). A word in kana only toggles romaji when tapped instead.

import { explainForm } from '../lang/conj.ts';
import { toRomaji } from '../lang/kana.ts';
import { kanjiIn, ORIGIN_LABEL, originText, splitReading, type KanjiInfo } from '../lang/kanji.ts';
import { parseLine, type Token, type Vocab, type VocabEntry } from '../lang/markup.ts';
import type { Learner, WordStatus } from '../learner/model.ts';
import type { NpcDef, NpcId } from '../scenario/types.ts';
import { clear, h } from './dom.ts';
import { ALWAYS, renderTokens } from './text.ts';

export interface PopupContext {
  vocab: Vocab;
  learner: Learner;
  forms: Record<string, string>;
  npcs: Record<NpcId, NpcDef>;
  placeName: (place: string) => string;
}

export const STATUS_LABEL: Record<WordStatus, string> = {
  unseen: 'new',
  seen: 'seen',
  recognized: 'recognized',
  produced: 'produced',
};

export class Popup {
  readonly el: HTMLElement;
  private readonly ctx: PopupContext;
  private anchor: { left: number; top: number; bottom: number } = { left: 0, top: 0, bottom: 0 };

  constructor(root: HTMLElement, ctx: PopupContext) {
    this.ctx = ctx;
    this.el = h('div', { class: 'popup', role: 'dialog', 'aria-label': 'Word lookup', hidden: true });
    root.append(this.el);
    document.addEventListener('pointerdown', (e) => {
      if (!this.el.hidden && !this.el.contains(e.target as Node)) this.hide();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.el.hidden) {
        e.stopPropagation();
        this.hide();
      }
    }, true);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  hide(): void {
    this.el.hidden = true;
  }

  show(token: Token, anchor: { left: number; top: number; bottom: number }): void {
    const { vocab, learner, forms, npcs } = this.ctx;
    const lemma = token.lemma;
    if (!lemma) return;
    const entry = vocab.get(lemma);
    if (!entry) return;
    clear(this.el);
    const head = renderTokens(parseLine(entry.id, vocab), { furigana: ALWAYS, className: 'popup-word' });
    const rec = learner.get(lemma);
    const status = learner.status(lemma);
    const form = explainForm(token.surface, lemma, forms);
    const met = (rec?.met ?? []).map((m) => {
      const who = m.npc ? npcs[m.npc] : undefined;
      const whoEl = who ? renderTokens(parseLine(who.name, vocab), { furigana: ALWAYS }) : null;
      return h('li', {}, whoEl ?? '', whoEl ? ' · ' : '', this.ctx.placeName(m.place), ` · day ${m.day}`);
    });
    const romaji = h('span', { class: 'romaji', lang: 'en' }, readingRomaji(entry));
    const hint = h('span', { class: 'romaji-hint', lang: 'en', 'aria-hidden': 'true' }, 'romaji');
    const reading = h(
      'button',
      { type: 'button', class: 'popup-reading', 'aria-pressed': 'false', 'aria-label': `${entry.reading}: show romaji` },
      h('span', { class: 'kana', lang: 'ja' }, `「${entry.reading}」`),
      hint,
      romaji,
    );
    const toggle = () => {
      const on = reading.getAttribute('aria-pressed') !== 'true';
      reading.setAttribute('aria-pressed', String(on));
      reading.setAttribute('aria-label', on ? `${entry.reading}: ${romaji.textContent}` : `${entry.reading}: show romaji`);
      this.el.classList.toggle('show-romaji', on);
    };
    reading.addEventListener('click', toggle);
    const chars = kanjiIn(entry.id);
    let headEl: HTMLElement = head;
    let breakdown: HTMLElement | null = null;
    if (chars.length) {
      breakdown = kanjiBreakdown(chars);
      const hintK = h('span', { class: 'kanji-hint', lang: 'en', 'aria-hidden': 'true' }, 'kanji ▾');
      const btn = h('button', { type: 'button', class: 'popup-word-btn', 'aria-expanded': 'false', 'aria-label': `${entry.id}: show each kanji` }, head, hintK);
      const panel = breakdown;
      btn.addEventListener('click', () => {
        const on = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(on));
        panel.hidden = !on;
        hintK.textContent = on ? 'kanji ▴' : 'kanji ▾';
        this.fit();
      });
      headEl = btn;
    } else {
      head.classList.add('popup-word-tap');
      head.addEventListener('click', toggle);
    }
    this.el.classList.remove('show-romaji');
    this.el.append(
      h('div', { class: 'popup-head' }, headEl, h('span', { class: `chip st-${status}` }, STATUS_LABEL[status])),
      reading,
      h('div', { class: 'popup-meaning' }, entry.meaning),
      h('div', { class: 'popup-pos' }, entry.pos),
    );
    if (breakdown) this.el.append(breakdown);
    if (form) this.el.append(h('div', { class: 'popup-form' }, h('span', { lang: 'ja' }, form.change), form.label ? h('div', {}, form.label) : null));
    if (met.length) this.el.append(h('div', { class: 'popup-met' }, h('div', { class: 'label' }, 'Where you met it'), h('ul', {}, met)));
    this.el.hidden = false;
    this.el.scrollTop = 0;
    this.anchor = anchor;
    this.place();
  }

  /** Position near the anchor, inside the viewport: below it, or above when there's no room. */
  private place(): void {
    const { anchor } = this;
    const r = this.el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, anchor.left), vw - r.width - 8);
    let top = anchor.bottom + 8;
    if (top + r.height > vh - 8) top = Math.max(8, anchor.top - r.height - 8);
    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
  }

  /** After the card grows or shrinks: keep its top where it is and slide it up only as far as needed. */
  private fit(): void {
    const r = this.el.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom > vh - 8) this.el.style.top = `${Math.max(8, vh - 8 - r.height)}px`;
  }
}

/** Each kanji of the word: the character, its meanings, on and kun readings, and its origin where a source has one. */
export function kanjiBreakdown(chars: { char: string; info: KanjiInfo | undefined }[]): HTMLElement {
  const rows = chars.map(({ char, info }) => {
    if (!info) return h('div', { class: 'kanji-row' }, h('div', { class: 'kanji-big', lang: 'ja' }, char), h('div', { class: 'kanji-body' }, h('div', { class: 'kanji-none' }, 'Not in the kanji list yet.')));
    const readings = (label: string, list: string[], max: number) => {
      if (!list.length) return null;
      const shown = list.slice(0, max).map((r) => {
        const { stem, okurigana } = splitReading(r);
        return h('span', { class: 'kanji-rd' },
          h('span', { lang: 'ja' }, stem, okurigana ? h('span', { class: 'oku' }, okurigana) : null),
          h('span', { class: 'romaji', lang: 'en' }, toRomaji((stem + okurigana).replace(/〜/g, ''))),
        );
      });
      return h('div', { class: 'kanji-readings' }, h('span', { class: 'kanji-rl', lang: 'en' }, label), ...shown, list.length > max ? h('span', { class: 'kanji-more' }, `+${list.length - max}`) : null);
    };
    const origin = info.origin
      ? h('div', { class: 'kanji-origin' },
        info.old ? h('div', { class: 'kanji-old' }, 'Old form ', h('span', { lang: 'ja' }, info.old), ', which the origin describes') : null,
        h('span', { class: 'kanji-otype' }, ORIGIN_LABEL[info.origin.type]), ' ', originText(info.origin))
      : h('div', { class: 'kanji-origin kanji-none' }, info.old ? h('span', {}, 'Old form ', h('span', { lang: 'ja' }, info.old), '. ') : null, 'No sourced origin for this one yet.');
    return h('div', { class: 'kanji-row' },
      h('div', { class: 'kanji-big', lang: 'ja' }, char),
      h('div', { class: 'kanji-body' },
        h('div', { class: 'kanji-meaning' }, info.meanings.slice(0, 3).join(', ')),
        readings('on', info.on, 4),
        readings('kun', info.kun, 4),
        origin,
      ),
    );
  });
  return h('div', { class: 'popup-kanji', hidden: true },
    ...rows,
    h('div', { class: 'kanji-src' }, 'Meanings and readings: KANJIDIC2 (EDRDG, CC BY-SA 4.0). Origins: Make Me a Hanzi (LGPL).'),
  );
}

/** A word's reading in romaji, with は and へ read as particles where the word is one (or ends in one). */
export function readingRomaji(entry: Pick<VocabEntry, 'reading' | 'pos'>): string {
  return toRomaji(entry.reading, { particle: /particle|set phrase|conjunction/.test(entry.pos) });
}
