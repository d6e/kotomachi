// The notebook: words grouped by place and by person, corrections, grammar you've discovered,
// and progress (ladder stage per scenario, friendship).

import { parseLine, type Token, type Vocab } from '../lang/markup.ts';
import type { Learner } from '../learner/model.ts';
import { MODE_NAMES, PROMOTE_AFTER_CLEAN_RUNS } from '../scenario/engine.ts';
import { faceCanvas } from '../town/faces.ts';
import { goodById } from '../game/inventory.ts';
import { FRIENDS, HEARTS, heartsFor, MAX_HEARTS, pointsOf, speechLevel, tasteOf, toNextHeart } from '../game/friends.ts';
import type { GrammarNote, Mode, NpcDef, NpcId, ScenarioDef } from '../scenario/types.ts';
import type { GameData } from '../game/state.ts';
import { clear, h } from './dom.ts';
import { STATUS_LABEL } from './popup.ts';
import { ALWAYS, renderTokens } from './text.ts';

export interface NotebookContext {
  vocab: Vocab;
  learner: Learner;
  npcs: Record<NpcId, NpcDef>;
  grammar: Record<string, GrammarNote>;
  scenarios: ScenarioDef[];
  placeName: (place: string) => string;
  lookup: (t: Token, el: HTMLElement) => void;
  /** What you have (持ち物), for the Things tab. */
  things?: () => Thing[];
}

export interface Thing {
  id: string;
  word: string;
  meaning: string;
  count: number;
  onShelf: boolean;
  icon: HTMLElement;
}

type Tab = 'places' | 'people' | 'things' | 'corrections' | 'grammar' | 'progress';
const TABS: [Tab, string][] = [
  ['places', 'Words by place'],
  ['people', 'Words by person'],
  ['things', 'Things'],
  ['corrections', 'Corrections'],
  ['grammar', 'Grammar'],
  ['progress', 'Progress'],
];

export class Notebook {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private readonly tabs: HTMLElement;
  private tab: Tab = 'places';
  private ctx: NotebookContext | null = null;
  private game: GameData | null = null;
  onClose: () => void = () => {};

  constructor(root: HTMLElement) {
    this.tabs = h('div', { class: 'nb-tabs', role: 'tablist' });
    this.body = h('div', { class: 'nb-body' });
    this.el = h('div', { class: 'notebook panel', hidden: true, role: 'dialog', 'aria-label': 'Notebook' },
      h('div', { class: 'panel-head' }, h('h2', {}, 'Notebook'), h('button', { class: 'close', 'aria-label': 'Close notebook', onclick: () => this.close() }, '×')),
      this.tabs,
      this.body,
    );
    root.append(this.el);
    window.addEventListener('keydown', (e) => {
      if (!this.el.hidden && e.key === 'Escape' && !document.querySelector('.popup:not([hidden])')) this.close();
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(ctx: NotebookContext, game: GameData, tab?: Tab): void {
    this.ctx = ctx;
    this.game = game;
    if (tab) this.tab = tab;
    this.el.hidden = false;
    this.draw();
  }

  close(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.onClose();
  }

  private draw(): void {
    clear(this.tabs);
    for (const [id, label] of TABS) {
      this.tabs.append(h('button', { role: 'tab', class: id === this.tab ? 'active' : '', 'aria-selected': String(id === this.tab), onclick: () => { this.tab = id; this.draw(); } }, label));
    }
    clear(this.body);
    const fn = { places: this.places, people: this.people, things: this.thingsTab, corrections: this.corrections, grammar: this.grammarTab, progress: this.progress }[this.tab];
    fn.call(this);
  }

  private wordRow(id: string): HTMLElement {
    const { vocab, learner } = this.ctx!;
    const e = vocab.get(id)!;
    const st = learner.status(id);
    const rec = learner.get(id);
    return h('li', { class: 'nb-word' },
      renderTokens(parseLine(id, vocab), { furigana: ALWAYS, onTap: this.ctx!.lookup, className: 'nb-jp' }),
      h('span', { class: 'nb-meaning' }, e.meaning),
      h('span', { class: `chip st-${st}` }, STATUS_LABEL[st]),
      rec && rec.lookups > 0 ? h('span', { class: 'nb-lookups', title: 'Times looked up' }, `looked up ×${rec.lookups}`) : null,
    );
  }

  private group(title: HTMLElement | string, ids: string[]): HTMLElement {
    return h('section', { class: 'nb-group' }, h('h3', {}, title), ids.length ? h('ul', {}, ids.map((id) => this.wordRow(id))) : h('p', { class: 'empty' }, 'Nothing yet.'));
  }

  private places(): void {
    const { learner } = this.ctx!;
    const by = new Map<string, string[]>();
    for (const [id, r] of Object.entries(learner.data.words)) {
      for (const m of r.met) {
        const list = by.get(m.place) ?? [];
        if (!list.includes(id)) list.push(id);
        by.set(m.place, list);
      }
    }
    if (by.size === 0) this.body.append(h('p', { class: 'empty' }, 'Words you hear or read around town collect here.'));
    for (const place of ['cafe', 'konbini', 'pharmacy', 'restaurant', 'diner', 'station', 'post', 'street', 'shrine', 'omiyage', 'matsuri', 'ryokan', 'washitsu', 'onsen', 'denki', 'maidcafe', 'arcade']) {
      const ids = by.get(place);
      if (ids) this.body.append(this.group(this.ctx!.placeName(place), ids));
    }
  }

  private people(): void {
    const { learner, npcs, vocab } = this.ctx!;
    const by = new Map<string, string[]>();
    for (const [id, r] of Object.entries(learner.data.words)) {
      for (const m of r.met) {
        if (!m.npc) continue;
        const list = by.get(m.npc) ?? [];
        if (!list.includes(id)) list.push(id);
        by.set(m.npc, list);
      }
    }
    if (by.size === 0) this.body.append(h('p', { class: 'empty' }, 'Words collect here under the person who said them.'));
    for (const [npc, ids] of by) {
      const n = npcs[npc as NpcId];
      const title = h('span', {}, renderTokens(parseLine(n.name, vocab), { furigana: ALWAYS }), h('span', { class: 'role' }, ` ${n.role}`));
      this.body.append(this.group(title, ids));
    }
  }

  /** Everything you have, and what's on your shelf at home. */
  private thingsTab(): void {
    const { vocab } = this.ctx!;
    const list = this.ctx!.things?.() ?? [];
    const head = h('h3', {}, renderTokens(parseLine('持ち物', vocab), { furigana: ALWAYS, onTap: this.ctx!.lookup }));
    if (!list.length) {
      this.body.append(h('section', { class: 'nb-group' }, head, h('p', { class: 'empty' }, 'What you buy in town is yours to keep, errands for neighbours included, and so are gifts and souvenirs. It all collects here.')));
      return;
    }
    const shelved = list.filter((t) => t.onShelf).length;
    this.body.append(h('section', { class: 'nb-group' }, head,
      h('ul', {}, list.map((t) => h('li', { class: 'nb-word nb-thing' },
        t.icon,
        renderTokens(parseLine(t.word, vocab), { furigana: ALWAYS, onTap: this.ctx!.lookup, className: 'nb-jp' }),
        h('span', { class: 'nb-meaning' }, t.count > 1 ? `${t.meaning} ×${t.count}` : t.meaning),
        t.onShelf ? h('span', { class: 'chip st-recognized' }, 'On the shelf') : null,
      ))),
      h('p', { class: 'muted' }, `${shelved} on the shelf in your room. Go home and tap the shelf to choose what goes on it.`),
    ));
  }

  private corrections(): void {
    const g = this.game!;
    const list = [...g.corrections].reverse();
    if (list.length === 0) {
      this.body.append(h('p', { class: 'empty' }, 'Mistakes and notes from conversations land here. Nobody stops a conversation to correct you.'));
      return;
    }
    this.body.append(h('ul', { class: 'nb-corrections' }, list.slice(0, 80).map((c) => correctionItem(c, this.ctx!))));
  }

  private grammarTab(): void {
    const g = this.game!;
    const { grammar, vocab } = this.ctx!;
    if (g.grammarSeen.length === 0) {
      this.body.append(h('p', { class: 'empty' }, 'Grammar you run into is unlocked here.'));
      return;
    }
    for (const id of g.grammarSeen) {
      const note = grammar[id];
      if (!note) continue;
      this.body.append(h('section', { class: 'nb-grammar' },
        h('h3', { lang: 'ja' }, note.title),
        h('p', {}, note.note),
        h('div', { class: 'example' }, renderTokens(parseLine(note.example, vocab), { furigana: ALWAYS, onTap: this.ctx!.lookup })),
      ));
    }
  }

  private progress(): void {
    const g = this.game!;
    const { learner, scenarios, npcs, vocab } = this.ctx!;

    // Words: four counters and one bar of the whole vocabulary, coloured by how well you know it.
    const counts = learner.counts();
    const due = learner.dueWords(g.day).length;
    const total = Math.max(1, counts.unseen + counts.seen + counts.recognized + counts.produced);
    const LEVELS = [['produced', 'Can use'], ['recognized', 'Recognize'], ['seen', 'Seen']] as const;
    const bar = h('div', { class: 'pg-bar', role: 'img', 'aria-label': `${counts.produced} you can use, ${counts.recognized} you recognize, ${counts.seen} seen, ${counts.unseen} still to discover` },
      ...LEVELS.map(([k]) => h('i', { class: `pg-${k}`, style: `width:${(counts[k] / total) * 100}%` })));
    this.body.append(h('section', { class: 'pg-section' },
      h('h3', { class: 'pg-title' }, 'Words'),
      h('div', { class: 'pg-tiles' },
        ...LEVELS.map(([k, label]) => h('div', { class: `pg-tile pg-${k}` }, h('b', {}, String(counts[k])), h('span', {}, label))),
        h('div', { class: `pg-tile pg-due${due ? ' hot' : ''}` }, h('b', {}, String(due)), h('span', {}, 'Due today')),
      ),
      bar,
      h('div', { class: 'pg-caption' }, `${counts.unseen} of ${total} words still to discover`),
    ));

    // Conversations: a card each, with who you talk to, the stage you're on and the clean
    // visits toward the next one.
    const cards = scenarios.filter((s) => !s.id.startsWith('invite_') && s.id !== 'gift_give').map((s) => {
      const p = g.progress[s.id];
      const stage = Math.min(p?.stage ?? 1, s.maxStage);
      const maxed = stage >= s.maxStage;
      const clean = Math.min(p?.cleanRuns ?? 0, PROMOTE_AFTER_CLEAN_RUNS);
      const face = faceCanvas(s.npc, maxed ? 'happy' : 'neutral');
      const stages = Array.from({ length: s.maxStage }, (_, i) => h('i', { class: i + 1 <= stage ? 'on' : '' }));
      return h('li', { class: `pg-card${maxed ? ' maxed' : ''}`, title: `Stage ${stage}: ${MODE_NAMES[stage as Mode]}` },
        h('div', { class: 'pg-face' }, face ? copyCanvas(face) : null),
        h('div', { class: 'pg-card-body' },
          h('div', { class: 'pg-card-name' }, s.title),
          h('div', { class: 'pg-stages', 'aria-label': `Stage ${stage} of ${s.maxStage}` }, h('span', { class: 'pg-lv' }, `Lv ${stage}`), ...stages),
          maxed
            ? h('div', { class: 'pg-clean max' }, h('span', { class: 'pg-max' }, 'MAX'), ` ${p?.runs ?? 0} visits`)
            : h('div', { class: 'pg-clean', 'aria-label': `${clean} of ${PROMOTE_AFTER_CLEAN_RUNS} clean visits to the next stage` },
              ...Array.from({ length: PROMOTE_AFTER_CLEAN_RUNS }, (_, i) => h('i', { class: i < clean ? 'on' : '' })),
              h('span', {}, 'clean visits')),
        ),
      );
    });
    this.body.append(h('section', { class: 'pg-section' }, h('h3', { class: 'pg-title' }, 'Conversations'), h('ul', { class: 'pg-cards' }, cards)));

    // Friends: their face, their hearts, how close the next heart is, and what's next with them.
    this.body.append(h('section', { class: 'pg-section' }, h('h3', { class: 'pg-title' }, 'Friends'),
      h('ul', { class: 'pg-cards pg-friends' }, FRIENDS.map((f) => {
        const pts = pointsOf(g, f.id);
        const hearts = heartsFor(pts);
        const next = toNextHeart(pts);
        const speech = speechLevel(pts);
        const done = g.invites?.[f.id] ?? 0;
        const invite = f.invites[done];
        const loved = (g.giftsGiven?.[f.id] ?? []).filter((id) => tasteOf(f.id, id) === 'love');
        const thing = (id: string) => vocab.get(goodById[id]?.word.split('=').pop() ?? '')?.meaning ?? id;
        // How far from the last heart to the next one.
        const from = hearts === 0 ? 0 : HEARTS[hearts - 1]!;
        const fill = next === null ? 1 : (pts - from) / (pts - from + next);
        const face = faceCanvas(f.id, hearts >= 2 ? 'happy' : 'neutral');
        const notes = [
          speech === 0 ? 'Polite (です/ます)' : speech === 1 ? 'Friendly' : 'Casual',
          invite ? (hearts >= invite.hearts ? 'Wants to invite you out' : `Invite at ${invite.hearts}♥`) : '',
          done ? `${done} outing${done === 1 ? '' : 's'}` : '',
        ].filter(Boolean);
        return h('li', { class: 'pg-card' },
          h('div', { class: 'pg-face' }, face ? copyCanvas(face) : null),
          h('div', { class: 'pg-card-body' },
            h('div', { class: 'pg-card-name' }, renderTokens(parseLine(npcs[f.id].name, vocab), { furigana: ALWAYS }), h('span', { class: 'pg-where' }, this.ctx!.placeName(f.place))),
            h('div', { class: 'pg-hearts', 'aria-label': `${hearts} of ${MAX_HEARTS} hearts` },
              ...Array.from({ length: MAX_HEARTS }, (_, i) => h('i', { class: i < hearts ? 'on' : '' }, '♥'))),
            h('div', { class: 'pg-heartbar', title: next === null ? 'Best friends' : `${next} point${next === 1 ? '' : 's'} to the next heart` }, h('i', { style: `width:${Math.round(fill * 100)}%` })),
            h('div', { class: 'pg-notes' }, notes.join(' · ')),
            loved.length ? h('div', { class: 'pg-notes' }, `Loves: ${loved.map(thing).join(', ')}`) : null,
          ),
        );
      })),
    ));
  }
}

/** A copy of a cached pixel canvas (a canvas can only be on the page once, and cloning drops its pixels). */
function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = h('canvas', { width: String(src.width), height: String(src.height), 'aria-hidden': 'true' }) as HTMLCanvasElement;
  c.getContext('2d')?.drawImage(src, 0, 0);
  return c;
}

export function correctionItem(
  c: GameData['corrections'][number],
  ctx: { grammar: Record<string, GrammarNote>; lookup?: (t: Token, el: HTMLElement) => void },
): HTMLElement {
  const note = c.grammar ? ctx.grammar[c.grammar] : undefined;
  const text = (plain: string, tokens?: Token[]) =>
    tokens ? renderTokens(tokens, { furigana: ALWAYS, onTap: ctx.lookup }) : h('span', { lang: 'ja' }, plain);
  return h('li', { class: 'correction' },
    h('div', { class: 'said' }, h('span', { class: 'mark bad' }, c.said === c.better ? '△' : '✗'), ' 「', text(c.said, c.saidTokens), '」'),
    c.said !== c.better ? h('div', { class: 'better' }, h('span', { class: 'mark good' }, '✓'), ' 「', text(c.better, c.betterTokens), '」') : null,
    h('div', { class: 'note' }, c.note),
    note ? h('div', { class: 'gnote' }, h('b', { lang: 'ja' }, note.title), ` ${note.note}`) : null,
    h('div', { class: 'meta' }, `day ${c.day}`),
  );
}
