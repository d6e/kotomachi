// Ties everything together: the day loop (morning errands, the day in town, the night
// notebook, sleep and save), scenario runs, lookups and the HUD.

import { Input } from '../engine/input.ts';
import { startLoop } from '../engine/loop.ts';
import { UnavailableJudge, type FreeformJudge } from '../judge/freeform.ts';
import { lemmasOf, parseLine, plainText, type Token } from '../lang/markup.ts';
import { Learner, type WordStatus } from '../learner/model.ts';
import { finishRun, greetSlots, MODE_NAMES, periodOf, ScenarioRun } from '../scenario/engine.ts';
import type { Mode, NpcId, PlaceId, ScenarioDef, VariantDef } from '../scenario/types.ts';
import { Town } from '../town/town.ts';
import type { Interactable, Said } from '../town/types.ts';
import { type Scene } from '../town/rooms.ts';
import type { DoorPlace } from '../town/map.ts';
import { toCanvas } from '../town/pixels.ts';
import { drawScene } from '../town/scenes.ts';
import { itemIcon } from '../town/itemart.ts';
import { catalogById} from './room.ts';
import { GACHA_TOYS, SOUVENIRS} from './trips.ts';
import { keptOut, roomScenario, spendable, stayPhase, STAY_PRICE} from './ryokan.ts';
import { belongings, goodFor, receive} from './inventory.ts';
import { addPoints, canGiveToday, chatPoints, finishInvite, friendAt, friendById, GIFT_POINTS, heartsFor, inviteReady, inviteScenario, isFriend, POINTS, pointsOf, type FriendId, type HeartChange, type InviteDef, type Taste } from './friends.ts';
import { afterChat, afterMeal, beatVariant, DINER_ORDER, DISHES, dishById, regularOn, regularScenario, REGULARS, dinerOf } from './diner.ts';
import { DialogueView } from '../ui/dialogue.ts';
import { faceCanvas } from '../town/faces.ts';
import { clear, h } from '../ui/dom.ts';
import { coins, confetti, floatText, play} from '../ui/fx.ts';
import { Notebook, type NotebookContext } from '../ui/notebook.ts';
import { Popup } from '../ui/popup.ts';
import { ALWAYS, renderTokens, unmarkNew } from '../ui/text.ts';
import { errandPay, levelFor, levelProgress, nextCombo, slips, XP, xpForLevel } from './rewards.ts';
import { consequences, forms, grammar, npcs, requests, scenarioById, scenarios, vocab, type ConsequenceDef, type SceneWho } from './content.ts';
import { pickVariant, SCENARIO_FOR, type Errand } from './errands.ts';
import { DAY_END, isOpen, newGame, progressFor, formatClock, type GameData} from './state.ts';
import { TouchPad } from '../ui/pad.ts';
import { PLACE_NAMES, TASTE_WORDS, yen } from './format.ts';
import * as dayScreen from './screens/day.ts';
import * as dinerScreen from './screens/diner.ts';
import * as friendsScreen from './screens/friends.ts';
import * as homeScreen from './screens/home.ts';
import * as shiftScreen from './screens/shift.ts';
import * as stayScreen from './screens/stay.ts';
import * as titleScreen from './screens/title.ts';
import * as tripsScreen from './screens/trips.ts';
import { COLLEAGUE, CUSTOMERS, hire, INTERVIEW, isHired, JOB_PLACE, shiftBlocked, wageFor, type CustomerKind } from './job.ts';

/** In-game minutes per real second of walking around town. */
const MINUTES_PER_SECOND = 1;
const MINUTES_PER_SCENARIO = 20;
/** An outing with a friend takes an hour. */
const MINUTES_PER_INVITE = 60;

export type Phase = 'title' | 'morning' | 'town' | 'talk' | 'gift' | 'oops' | 'shop' | 'night';

/** A shift at the cafe while you work it. */
export interface Shift {
  plan: { kind: CustomerKind; face: NpcId }[];
  /** Customers served so far. */
  served: number;
  /** The stage serving was at when the shift started: what this shift pays. */
  stage: number;
  grades: { perfect: number; okay: number; miss: number };
  /** New words met today before the shift, to count the shift's own. */
  words: number;
  /** A new hourly wage, if serving moved up a stage during the shift. */
  raise?: number;
}

export class Game {
  readonly input = new Input();
  readonly town: Town;
  readonly popup: Popup;
  readonly dialogue: DialogueView;
  readonly notebook: Notebook;
  readonly hud: HTMLElement;
  readonly screen: HTMLElement;
  readonly toastEl: HTMLElement;
  readonly judge: FreeformJudge = new UnavailableJudge();
  g: GameData = newGame();
  /** Which save slot (1 to 3) this game lives in. */
  slot = 1;
  learner = new Learner(this.g.learner, vocab);
  phase: Phase = 'title';
  pad: TouchPad;
  activeRun: ScenarioRun | null = null;
  hudKey = '';
  /** Right answers in a row today (any wrong answer resets it). */
  combo = 0;
  /** Errands already shown ticked in the HUD, so a new tick can pop. */
  shownDone = new Set<string>();
  readonly levelUps: HTMLElement;
  metBefore = new Set<string>();
  /** Lines passers-by have said today, so they say something else next. */
  said = new Set<string>();
  /** Level-up cards held back while a gift or a scene is on screen. */
  pendingUps: string[] = [];
  /** A shift at the cafe while it's being worked: who comes in, and how it's going. */
  shift: Shift | null = null;

  constructor(root: HTMLElement) {
    const canvas = h('canvas', { id: 'town', 'aria-label': 'The town. Walk with the arrow keys or WASD, or tap where to go.' });
    this.hud = h('div', { class: 'hud' });
    this.screen = h('div', { class: 'screen', hidden: true });
    this.toastEl = h('div', { class: 'toast', hidden: true, role: 'status' });
    this.levelUps = h('div', { class: 'levelups', 'aria-live': 'polite' });
    const stage = h('div', { class: 'stage-wrap' }, canvas, this.hud);
    root.append(stage, this.screen, this.toastEl, this.levelUps);
    this.town = new Town(canvas, {
      isOpen: (place) => place === 'home' || isOpen(place, this.g.minutes),
      sign: (word) => ({ text: word, furigana: /[㐀-鿿]/.test(word) && this.learner.showFurigana(word, 2) ? (vocab.get(word)?.reading ?? null) : null }),
      onInteract: (t) => this.interact(t),
      onSignClick: (word, x, y) => this.lookup({ surface: word, lemma: word, ruby: [] }, { left: x, top: y, bottom: y }, true),
      neighborAvailable: () => (!this.g.today.greeted || !!inviteReady(this.g, 'tanaka')) && this.g.minutes < 21 * 60,
      busy: () => this.phase !== 'town' || this.notebook.open || this.popup.open,
      staffName: (npc) => (npcs[npc as keyof typeof npcs] ? plainText(parseLine(npcs[npc as keyof typeof npcs].name, vocab)) : ''),
      thingName: (id) => id === 'guest'
        ? plainText(parseLine(npcs[regularOn(this.g.day)].name, vocab))
        : ({ catalog: 'カタログ', shelf: '棚', tickets: '切符', baiten: '売店', rest: 'ゆっくり', gacha: 'ガチャガチャ', menu: 'お品書き', specials: 'おすすめ' } as Record<string, string>)[id] ?? '',
      guest: () => regularOn(this.g.day),
      chatter: (who) => this.chatterFor(who),
      mayEnter: (place) => {
        const why = keptOut(this.g, place, this.g.minutes);
        if (why) {
          this.toast(why);
          return false;
        }
        this.refreshStay();
        return true;
      },
    });
    const game = this;
    this.popup = new Popup(root, {
      vocab, forms, npcs,
      get learner() {
        return game.learner;
      },
      placeName: (p) => PLACE_NAMES[p] ?? p,
    });
    this.dialogue = new DialogueView(root);
    this.notebook = new Notebook(root);
    this.notebook.onClose = () => this.renderHud(true);
    this.pad = new TouchPad(root);
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyN' && (this.phase === 'town')) {
        if (this.notebook.open) this.notebook.close();
        else this.openNotebook();
      }
    });
    // A home-screen app on a phone can be closed at any moment and never reach bedtime,
    // so keep the day so far whenever the page goes out of sight.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.autosave();
    });
    window.addEventListener('pagehide', () => this.autosave());
    // Exposed for automated play-testing in a browser.
    (globalThis as Record<string, unknown>)['__kotomachi'] = this;
  }

  start(): void {
    this.showTitle();
    startLoop((dt) => this.frame(dt));
  }

  // ------------------------------------------------------------------ frame

  frame(dt: number): void {
    const busy = this.town.paused;
    const { walked } = this.town.update(dt, this.input);
    if (this.phase === 'town' && !busy && walked > 0) {
      this.g.minutes += dt * MINUTES_PER_SECOND;
      if (this.g.minutes >= DAY_END) {
        this.toast(stayPhase(this.g) === 'tonight' ? "It's late. You turn in for the night at the ryokan." : "It's late. You head home.");
        this.goToNight();
      }
      // Dinner time can come round while you walk about your room.
      if (this.town.scene === 'washitsu') this.refreshStay();
    }
    this.pad.setActive(this.phase === 'town' && !this.notebook.open && !this.popup.open);
    this.town.hintKey = this.pad.shown ? 'A' : 'Space';
    this.town.setMinutes(this.g.minutes);
    this.town.render(dt);
    this.input.endFrame();
    this.renderHud();
  }

  // ------------------------------------------------------------------ helpers

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    clearTimeout((this.toastEl as unknown as { _t?: number })._t);
    (this.toastEl as unknown as { _t?: number })._t = window.setTimeout(() => (this.toastEl.hidden = true), 3200);
  }

  notebookCtx(): NotebookContext {
    return {
      vocab, learner: this.learner, npcs, grammar, scenarios,
      placeName: (p) => PLACE_NAMES[p] ?? p,
      lookup: (t, el) => this.lookup(t, el.getBoundingClientRect(), false),
      things: () => belongings(this.g).map(({ good, count }) => ({
        id: good.id, word: good.word, meaning: this.meaningOf(good.word), count, onShelf: this.g.shelf.includes(good.id), icon: this.icon(good.id, 'keepsake'),
      })),
    };
  }

  openNotebook(): void {
    this.notebook.show(this.notebookCtx(), this.g);
  }

  /** A word lookup. Outside a conversation (`penalize`) it counts as a failed review once a day. */
  lookup(t: Token, anchor: { left: number; top: number; bottom: number }, penalize: boolean): void {
    if (!t.lemma || !vocab.has(t.lemma)) return;
    this.popup.show(t, anchor);
    this.g.today.lookups += 1;
    unmarkNew(t.lemma);
    if (this.activeRun) {
      this.activeRun.noteLookup(t.lemma);
      this.learner.lookup(t.lemma, this.g.day, false);
    } else this.learner.lookup(t.lemma, this.g.day, penalize);
  }

  tokens(markup: string, penalize = true): HTMLElement {
    return renderTokens(parseLine(markup, vocab), {
      furigana: (t) => this.learner.showFurigana(t.lemma, 2),
      onTap: (t, el) => this.lookup(t, el.getBoundingClientRect(), penalize),
      isNew: (t) => this.learner.isFresh(t.lemma),
    });
  }

  // ------------------------------------------------------------------ rewards

  /** Experience, with a little "+N XP" off the level badge, and a fanfare on a new level. */
  addXp(n: number): void {
    if (n <= 0) return;
    const before = levelFor(this.g.xp);
    this.g.xp += n;
    this.g.today.xp = (this.g.today.xp ?? 0) + n;
    const lv = this.hud.querySelector('.lv');
    if (lv) floatText(lv, `+${n} XP`, 'xp');
    const after = levelFor(this.g.xp);
    if (after > before) this.levelUp(after);
    this.renderHud(true);
  }

  levelUp(level: number): void {
    this.g.today.promotions.push(`You reached level ${level}.`);
    this.toast(`Level ${level}! Keep it up.`);
    this.celebrate(2, 40);
  }

  /** Yen in, with coins off the clock. */
  addYen(n: number, label = `+${yen(n)}`): void {
    if (n === 0) return;
    this.g.money += n;
    if (n > 0) this.g.today.yen = (this.g.today.yen ?? 0) + n;
    const clock = this.hud.querySelector('.clock');
    if (clock) {
      const r = clock.getBoundingClientRect();
      if (n > 0) coins(r.left + r.width * 0.7, r.bottom, 8);
      floatText({ x: r.left + r.width * 0.7, y: r.bottom + 14 }, label, n > 0 ? 'money gain' : 'money');
    }
  }

  /** A small name tag for whoever asked: ゆき, 田中さん... */
  asker(e: Errand): HTMLElement | null {
    if (!e.from || !npcs[e.from]) return null;
    return h('span', { class: `asker${e.arc ? ' story' : ''}` }, this.tokens(npcs[e.from].name, false));
  }

  showScreen(...children: (Node | null)[]): void {
    clear(this.screen);
    this.screen.append(h('div', { class: 'card' }, ...children.filter((c): c is Node => c !== null)));
    this.screen.hidden = false;
  }

  hideScreen(): void {
    this.screen.hidden = true;
    clear(this.screen);
  }

  // ------------------------------------------------------------------ HUD

  renderHud(force = false): void {
    const key = `${this.phase}|${Math.floor(this.g.minutes / 10)}|${this.g.money}|${this.g.xp}|${this.g.errands.map((e) => (e.done ? 1 : e.missed ? 2 : 0)).join()}|${this.g.day}|${stayPhase(this.g)}`;
    if (!force && key === this.hudKey) return;
    this.hudKey = key;
    clear(this.hud);
    if (this.phase === 'title') return;
    const errands = h('ul', { class: 'errands' }, this.g.errands.map((e) => {
      const key = `${e.scenario}/${e.variant}`;
      const fresh = e.done && !this.shownDone.has(key);
      if (e.done && this.phase === 'town') this.shownDone.add(key);
      if (e.missed) return h('li', { class: 'missed' }, h('span', { class: 'box' }, '↻'), this.asker(e), this.tokens(e.text), h('span', { class: 'again' }, 'tomorrow'));
      return h('li', { class: (e.done ? 'done' : '') + (fresh && this.phase === 'town' ? ' just-done' : '') }, h('span', { class: 'box' }, e.done ? '✓' : ''), this.asker(e), this.tokens(e.text));
    }));
    this.hud.append(
      h('div', { class: 'hud-top' },
        h('div', { class: 'clock' },
          `Day ${this.g.day} · ${formatClock(this.g.minutes)} · `, h('span', { class: 'yen' }, yen(this.g.money)), ' ',
          h('span', { class: 'lv', title: `${this.g.xp - xpForLevel(levelFor(this.g.xp))} / ${xpForLevel(levelFor(this.g.xp) + 1) - xpForLevel(levelFor(this.g.xp))} XP to the next level` }, `Lv ${levelFor(this.g.xp)}`),
          h('span', { class: 'xpbar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(levelProgress(this.g.xp) * 100)}%` })),
        ),
        h('button', { class: 'hud-btn', onclick: () => this.openNotebook(), title: 'Notebook (N)' }, 'Notebook'),
        stayPhase(this.g) === 'tonight'
          ? h('button', { class: 'hud-btn', onclick: () => this.confirmSleep(), title: 'Go to bed at the ryokan' }, 'Go to bed')
          : h('button', { class: 'hud-btn', onclick: () => this.confirmSleep(), title: 'Go home and sleep' }, 'Go home'),
      ),
    );
    // The errands list is for walking around; during a conversation it would sit under the panel.
    if (this.phase === 'town') this.hud.append(h('div', { class: 'hud-errands' }, h('div', { class: 'label' }, "Today's errands"), errands));
  }

  // ------------------------------------------------------------------ phases

  showTitle(): void {
    return titleScreen.showTitle(this);
  }

  switchPlayer(): void {
    return titleScreen.switchPlayer(this);
  }

  /**
   * Asked on the page itself: the game runs in a sandboxed frame where the browser's
   * confirm() is blocked and returns false at once, so it must never be used.
   */
  ask(question: string, yes: string, no: string, onYes: () => void, onNo: () => void): void {
    this.showScreen(
      h('p', { class: 'ask' }, question),
      h('div', { class: 'row' },
        h('button', { onclick: onNo }, no),
        h('button', { class: 'primary', onclick: onYes }, yes),
      ),
    );
  }

  autosave(): void {
    return titleScreen.autosave(this);
  }

  planDay(): void {
    return dayScreen.planDay(this);
  }

  showMorning(): void {
    return dayScreen.showMorning(this);
  }

  setDay(): void {
    return dayScreen.setDay(this);
  }

  chatterFor(who: string): Said | null {
    return dayScreen.chatterFor(this, who);
  }

  showBoard(): void {
    return dayScreen.showBoard(this);
  }

  goToTown(): void {
    return dayScreen.goToTown(this);
  }

  confirmSleep(): void {
    return dayScreen.confirmSleep(this);
  }

  interact(t: Interactable): void {
    if (this.phase !== 'town') return;
    if (t.kind === 'npc') return inviteReady(this.g, 'tanaka') ? this.startInvite('tanaka') : this.startScenario(scenarioById['neighbor_greet']!);
    if (t.kind === 'bed') return this.confirmSleep();
    if (t.kind === 'train') return this.rideHome();
    if (t.kind === 'board') return this.showBoard();
    if (t.kind === 'stall') {
      if (t.id === 'kingyo') this.startScenario(scenarioById['festival_kingyo']!);
      return;
    }
    if (t.kind === 'cat') return;
    if (t.kind === 'thing') {
      if (t.id === 'catalog') return this.showCatalog();
      if (t.id === 'shelf') return this.showShelf();
      if (t.id === 'tickets') return this.showTrips();
      if (t.id === 'baiten') return this.startScenario(scenarioById['ryokan_baiten']!);
      if (t.id === 'rest') return this.restInRoom();
      if (t.id === 'gacha') return this.showGacha();
      if (t.id === 'menu') return this.showDinerMenu();
      if (t.id === 'specials') return this.showSpecials();
      if (t.id === 'guest') {
        const who = regularOn(this.g.day);
        return this.startScenario(scenarioById[regularScenario(who)]!, beatVariant(this.g, who));
      }
      return;
    }
    if (t.kind === 'staff' && t.place === 'ryokan') return this.atFrontDesk();
    if (t.kind === 'staff' && t.place === 'diner') return this.showDinerMenu();
    if (t.kind === 'staff' && t.place === 'washitsu') {
      const id = roomScenario(this.g, this.g.minutes);
      if (id) this.startScenario(scenarioById[id]!);
      return;
    }
    if (t.place === 'home') return this.town.enter('home');
    if (!isOpen(t.place, this.g.minutes)) {
      this.toast(t.place === 'diner'
        ? '準備中: the diner opens in the evening, from 17:00.'
        : `準備中: the ${PLACE_NAMES[t.place]!.toLowerCase()} is closed right now.`);
      return;
    }
    // Walking into a door goes inside; talking to whoever works there starts the errand.
    if (t.kind === 'door') return this.town.enter(t.place);
    const id = SCENARIO_FOR[t.place];
    // A friend who's ready to invite you asks first, unless you're there on an errand.
    const friend = friendAt(t.place);
    if (friend && inviteReady(this.g, friend) && !this.g.errands.some((e) => e.scenario === id && !e.done && !e.missed)) return this.startInvite(friend);
    // At the cafe there may be a job to ask about, or a shift to work.
    if (t.place === JOB_PLACE && (!isHired(this.g) || !shiftBlocked(this.g, this.g.minutes))) return this.showCounter();
    if (id) this.startScenario(scenarioById[id]!);
  }

  startInvite(friend: FriendId): void {
    return friendsScreen.startInvite(this, friend);
  }

  giftable(): { id: string; word: string; count: number }[] {
    return friendsScreen.giftable(this);
  }

  showGiftPicker(friend: FriendId): void {
    return friendsScreen.showGiftPicker(this, friend);
  }

  startScenario(def: ScenarioDef, variantId?: string, variantOverride?: VariantDef): void {
    // Words already met before this conversation: only these can "level up" at its end.
    this.metBefore = new Set(vocab.all().filter((e) => this.learner.status(e.id) !== 'unseen').map((e) => e.id));
    const errand = this.g.errands.find((e) => e.scenario === def.id && !e.done && !e.missed);
    // On a trip, the shop shows you a souvenir you haven't got yet.
    const unowned = SOUVENIRS.find((s) => s.scenario === def.id && s.variant && !this.g.keepsakes.includes(s.id))?.variant;
    const variant = variantOverride ?? def.variants.find((v) => v.id === (variantId ?? errand?.variant ?? unowned)) ?? pickVariant(def, this.learner, vocab, this.g.day + this.g.minutes);
    if (variant.price && variant.price > this.g.money) {
      this.toast("You don't have enough money for that.");
      return;
    }
    // At the ryokan, keep enough back to pay for the night when you check out.
    if (def.id === 'ryokan_baiten' && variant.price && variant.price > spendable(this.g)) {
      this.toast(`Keep ${yen(STAY_PRICE)} back for your stay: you pay for the night when you check out.`);
      return;
    }
    const progress = progressFor(this.g, def.id);
    const period = periodOf(this.g.minutes);
    const friend = isFriend(def.npc) ? def.npc : undefined;
    const friendship = friend ? pointsOf(this.g, friend) : 0;
    // After an ordinary chat with a friend you can give them something from your things.
    const special = def.id.startsWith('invite_') || def.id === 'gift_give' || def.id === COLLEAGUE;
    const extra = friend && !special && canGiveToday(this.g, friend) && this.giftable().length ? { id: 'give', label: 'Give something' } : undefined;
    // Who you're talking to: a friend by name, anyone else by who they are.
    const listener = friend
      ? { friend: true, name: plainText(parseLine(npcs[def.npc].name, vocab)) }
      : { friend: false, name: npcs[def.npc].listener ?? 'someone you don\'t know well' };
    const run = new ScenarioRun({ def, variant, stage: progress.stage, friendship, period, vocab, judge: this.judge, extraSlots: greetSlots(period), listener });
    this.activeRun = run;
    this.phase = 'talk';
    this.popup.hide();
    const npc = npcs[def.npc];
    this.dialogue.start(run, {
      vocab,
      npcName: npc.name,
      placeName: def.id === INTERVIEW ? 'Cafe · job interview' : this.shift ? 'Cafe · on shift' : PLACE_NAMES[def.place] ?? def.place,
      furigana: (t, mode) => this.learner.showFurigana(t.lemma, mode),
      lookup: (t, el) => this.lookup(t, el.getBoundingClientRect(), false),
      seen: (tokens) => {
        let fresh = 0;
        for (const l of lemmasOf(tokens)) {
          if (this.learner.see(l, { day: this.g.day, place: def.place, npc: def.npc })) {
            this.g.today.newWords.push(l);
            fresh++;
          }
        }
        this.addXp(fresh * XP.newWord);
      },
      isNew: (t) => this.learner.isFresh(t.lemma),
      glossOn: () => this.g.settings.gloss,
      setGloss: (on) => (this.g.settings.gloss = on),
      done: (r, then) => this.finishScenario(r, then),
      hearts: friend ? heartsFor(friendship) : undefined,
      extra,
      answered: (grade, said) => {
        if (grade !== 'miss') for (const l of lemmasOf(said)) {
          this.learner.markKnown(l, this.g.day);
          unmarkNew(l);
        }
        // Perfect adds to the streak, okay keeps it as it is, a miss breaks it.
        this.combo = nextCombo(this.combo, grade);
        this.g.today.bestCombo = Math.max(this.g.today.bestCombo ?? 0, this.combo);
        const grades = (this.g.today.grades ??= { perfect: 0, okay: 0, miss: 0 });
        grades[grade] += 1;
        return this.combo;
      },
      combo: () => this.combo,
      face: (expr) => faceCanvas(def.npc, expr),
    });
  }

  finishScenario(run: ScenarioRun, then?: string): void {
    const def = run.def;
    // On a shift the cafe's own cards say how it went; nothing else needs saying in between.
    const shift = this.shift && (def.id === CUSTOMERS || def.id === COLLEAGUE) ? this.shift : null;
    if (shift && def.id === CUSTOMERS) {
      shift.grades.perfect += run.grades.perfect;
      shift.grades.okay += run.grades.okay;
      shift.grades.miss += run.grades.miss;
    }
    const hiredNow = def.id === INTERVIEW && run.ended && !isHired(this.g);
    if (hiredNow) {
      hire(this.g);
      this.g.today.promotions.push('You got a part-time job at the cafe.');
    }
    const changes: HeartChange[] = [];
    const bump = (npc: FriendId, n: number) => {
      const c = addPoints(this.g, npc, n);
      if (c) changes.push(c);
    };
    this.activeRun = null;
    // Furigana visibility as it was during the conversation.
    const shownBefore = new Map<string, Set<string>>();
    for (const ev of run.evidence) {
      const set = new Set<string>();
      for (const w of [...ev.targets, ...ev.answerWords]) if (this.learner.showFurigana(w, ev.mode)) set.add(w);
      shownBefore.set(ev.nodeId, set);
    }
    // Which words go up a level in this conversation, to show as cards afterwards.
    const words = new Set(run.evidence.flatMap((ev) => [...ev.targets, ...ev.answerWords]));
    const before = new Map([...words].map((w) => [w, this.learner.status(w)]));
    for (const ev of run.evidence) {
      this.learner.applyEvidence(ev, { day: this.g.day + this.g.minutes / 1440, furiganaShown: (id) => shownBefore.get(ev.nodeId)!.has(id) });
    }
    const RANK: Record<WordStatus, number> = { unseen: 0, seen: 1, recognized: 2, produced: 3 };
    // Only words you'd met before count: a brand-new word is counted as new instead.
    const ups = [...words].filter((w) => this.metBefore.has(w) && RANK[this.learner.status(w)] > RANK[before.get(w)!] && RANK[this.learner.status(w)] >= 2);
    this.g.today.levelUps = (this.g.today.levelUps ?? 0) + ups.length;
    if (run.clean) this.g.today.clean = (this.g.today.clean ?? 0) + 1;
    for (const node of Object.values(def.nodes)) {
      for (const gid of node.grammar ?? []) if (!this.g.grammarSeen.includes(gid)) this.g.grammarSeen.push(gid);
    }
    for (const c of run.corrections) {
      this.g.today.corrections.push(c);
      this.g.corrections.push({ ...c, day: this.g.day });
      if (c.grammar && !this.g.grammarSeen.includes(c.grammar)) this.g.grammarSeen.push(c.grammar);
    }
    if (this.g.corrections.length > 300) this.g.corrections.splice(0, this.g.corrections.length - 300);

    // An errand is paid for by whoever asked: what you spent comes back, plus a reward.
    const errand = this.g.errands.find((e) => e.scenario === def.id && e.variant === run.variant.id && !e.done && !e.missed);
    const scene = run.consequence ? consequences[run.consequence] : undefined;
    if (errand && scene) {
      // It went wrong: whoever asked covers what you spent, there's no reward today, and
      // the request comes back tomorrow.
      errand.missed = true;
    } else if (errand) {
      const pay = errandPay(run.stage, slips(run.grades), run.moneySpent, errand.retry);
      this.g.money -= run.moneySpent;
      this.addYen(pay.reward + pay.refund, `+${yen(pay.reward)}`);
      this.g.today.yen = (this.g.today.yen ?? 0) - pay.refund;
    } else if (run.moneySpent > 0) this.addYen(-run.moneySpent, `-${yen(run.moneySpent)}`);
    // Friendship: a present or an outing counts in full; chatting counts a little a day.
    const friend = isFriend(def.npc) ? def.npc : undefined;
    let invite: InviteDef | undefined;
    if (friend && def.id === 'gift_give') bump(friend, GIFT_POINTS[run.variant.id as Taste] + Math.min(0, run.friendshipDelta));
    else if (friend && def.id === inviteScenario(friend) && run.ended) {
      invite = friendById[friend].invites.find((i) => i.variant === run.variant.id);
      finishInvite(this.g, friend);
      bump(friend, POINTS.invite + Math.min(0, run.friendshipDelta));
    } else if (friend) bump(friend, chatPoints(this.g, friend, run.friendshipDelta));
    if (def.id === 'neighbor_greet') this.g.today.greeted = true;
    // A catalog order: it's in your room when you get home.
    const ordered = def.id === 'post_catalog' && run.ended && !run.consequence ? catalogById[run.variant.id] : undefined;
    if (ordered && !this.g.furniture.includes(ordered.id)) {
      this.g.furniture.push(ordered.id);
      this.refreshHome();
    }
    // Whatever you bought, for yourself or for someone, is yours to keep: it goes in your
    // things, and a souvenir goes straight on the shelf.
    const good = run.ended && !run.consequence ? goodFor(def.id, run.variant.id) : undefined;
    const firstKeepsake = good?.keepsake && !this.g.keepsakes.includes(good.id) ? good : undefined;
    const firstGood = good && receive(this.g, good.id) ? good : undefined;
    // At the diner: a meal counts the dish as tried; a regular's story can end in a present.
    const meal = def.id === DINER_ORDER && run.ended && !run.consequence ? run.variant.id : undefined;
    const newDish = meal ? afterMeal(this.g, meal) : false;
    const regular = REGULARS.find((r) => regularScenario(r.id) === def.id);
    const present = regular ? afterChat(this.g, regular.id, run.variant.id, run.ended) : null;
    if (present) {
      receive(this.g, present.id);
      this.g.today.promotions.push(`${plainText(parseLine(npcs[present.from as NpcId].name, vocab))} gave you a keepsake: ${this.meaningOf(present.word)}.`);
      this.refreshHome();
    }
    if (firstKeepsake) {
      this.g.today.promotions.push(`${firstKeepsake.id === 'kingyo' ? 'A keepsake' : 'A souvenir'} for your shelf: ${this.meaningOf(firstKeepsake.word)}.`);
      this.refreshHome();
    }

    const progress = progressFor(this.g, def.id);
    const { progress: next, promoted } = invite ? { progress, promoted: false } : finishRun(progress, run.clean, def.maxStage);
    this.g.progress[def.id] = next;
    if (invite) {
      // The outing says it all.
    } else if (def.id === 'gift_give') {
      this.toast(`${plainText(parseLine(npcs[def.npc].name, vocab))} ${TASTE_WORDS[run.variant.id as Taste]}.`);
    } else if (hiredNow) {
      // The card says it.
    } else if (present) {
      const onShelf = this.g.shelf.includes(present.id) ? "It's on the shelf in your room." : "Your shelf is full, so it's with your things.";
      this.toast(`${plainText(parseLine(npcs[present.from as NpcId].name, vocab))} gave you ${this.wordText(present.word)}. ${onShelf}`);
      this.celebrate(2, 40);
    } else if (shift && (def.id !== CUSTOMERS || !promoted)) {
      // The shift's cards say it.
    } else if (promoted) {
      const wage = def.id === CUSTOMERS ? ` Your pay at the cafe goes up to ${yen(wageFor(next.stage))} an hour.` : '';
      if (shift) shift.raise = wageFor(next.stage);
      const msg = `${def.title}: now stage ${next.stage}, ${MODE_NAMES[next.stage as Mode].toLowerCase()}.${wage}`;
      this.g.today.promotions.push(msg);
      this.toast(msg);
      this.celebrate(2.5, 50);
    } else if (scene) {
      // The scene says it all.
    } else if (newDish && meal) {
      const d = dishById[meal];
      this.toast(`New dish: ${d ? `${this.wordText(d.word)}, ${d.en}` : meal}. ${dinerOf(this.g).tried.length} of ${DISHES.length} tried. It's ticked on the menu.`);
    } else if (ordered) {
      this.toast(`Ordered: ${vocab.get(ordered.word)?.meaning ?? ordered.word}. It'll be in your room when you get home.`);
    } else if (firstKeepsake) {
      const onShelf = this.g.shelf.includes(firstKeepsake.id) ? "It's on the shelf in your room." : 'Your shelf is full, so it\'s with your things.';
      this.toast(firstKeepsake.id === 'kingyo'
        ? `You caught a goldfish: 金魚 (きんぎょ). ${onShelf.replace("It's", "It's in a bowl")}`
        : `A souvenir: ${this.wordText(firstKeepsake.word)}. ${onShelf}`);
    } else if (firstGood) {
      this.toast(`${this.wordText(firstGood.word)} is yours to keep. It's with your things in the notebook, and you can put it on the shelf at home.`);
    } else if (run.clean) {
      this.toast(next.stage >= def.maxStage ? 'Clean visit.' : `Clean visit (${next.cleanRuns}/3 to the next stage).`);
    } else {
      this.toast('Done. Notes for tonight are in your notebook.');
    }

    let gift: (typeof requests.arcs)[number] | null = null;
    if (errand && !scene) {
      errand.done = true;
      const arc = errand.arc ? requests.arcs.find((a) => a.id === errand.arc) : undefined;
      if (isFriend(errand.from)) bump(errand.from, POINTS.request);
      if (arc && errand.step === (this.g.arcs[arc.id] ?? 0)) {
        this.g.arcs[arc.id] = errand.step + 1;
        const step = arc.steps[errand.step]!;
        if (errand.step + 1 >= arc.steps.length) {
          gift = arc;
          if (isFriend(arc.from)) bump(arc.from, POINTS.story);
        }
        else if (step.thanks) this.toast(`${plainText(parseLine(npcs[arc.from].name, vocab))}: ${plainText(parseLine(step.thanks, vocab))}`);
      }
      if (this.g.errands.every((e) => e.done || e.missed)) {
        this.toast("That's every errand for today. Nice work!");
        this.celebrate(3, 90);
      }
    }
    this.announceHearts(changes);
    const picking = then === 'give' && friend && !gift && !scene && !invite;
    // Over a gift, a scene or an outing the cards would cover the words, so they wait until town.
    if (gift || scene || invite || picking || shift || hiredNow) this.pendingUps = [...this.pendingUps, ...ups];
    else this.showLevelUps([...this.pendingUps.splice(0), ...ups]);
    this.addXp(ups.length * XP.levelUp + (errand && !scene ? XP.errand : 0) + (run.clean ? XP.clean : 0) + (shift && def.id === CUSTOMERS ? XP.errand / 2 : 0));
    const stayNote = this.afterStayScenario(run);
    if (stayNote) setTimeout(() => this.toast(stayNote), 1800);
    // A shift's two hours are counted when it ends.
    if (!shift) this.g.minutes = Math.min(DAY_END - 1, this.g.minutes + (invite ? MINUTES_PER_INVITE : MINUTES_PER_SCENARIO));
    this.refreshStay();
    this.town.invalidate();
    this.phase = 'town';
    this.input.clear();
    this.renderHud(true);
    if (gift) this.showGift(gift);
    else if (scene) this.showConsequence(run, scene, errand);
    else if (invite && friend) this.showMemory(friend, invite);
    else if (picking) this.showGiftPicker(friend);
    else if (shift) this.nextInShift(shift, run);
    else if (hiredNow) this.showHired();
  }

  // ------------------------------------------------------------------ the cafe job

  showCounter(): void {
    return shiftScreen.showCounter(this);
  }

  showHired(): void {
    return shiftScreen.showHired(this);
  }

  nextInShift(shift: Shift, run: ScenarioRun): void {
    return shiftScreen.nextInShift(this, shift, run);
  }

  announceHearts(changes: HeartChange[]): void {
    return friendsScreen.announceHearts(this, changes);
  }

  showMemory(friend: FriendId, invite: InviteDef): void {
    return friendsScreen.showMemory(this, friend, invite);
  }

  /** A wrong pick played out: a little scene, the right answer, and when it comes back. */
  showConsequence(run: ScenarioRun, scene: ConsequenceDef, errand: Errand | undefined): void {
    this.phase = 'oops';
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
      this.seeAll(tokens, run.def.place, run.def.npc);
      const who = speaker(l.who);
      return h('div', { class: `oops-line who-${l.who}` },
        who ? h('span', { class: 'oops-who' }, this.tokens(who, false)) : l.who === 'me' || l.who === 'announce' ? h('span', { class: 'oops-who' }, l.who === 'me' ? 'You' : 'Announcement') : null,
        h('div', { class: 'oops-jp' }, renderTokens(tokens, { furigana: ALWAYS, onTap: (t, el) => this.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => this.learner.isFresh(t.lemma) })),
        h('div', { class: 'oops-en' }, en(l.en)),
      );
    });
    const later = errand
      ? `${plainText(parseLine(npcs[asker].name, vocab))} will ask again tomorrow.`
      : 'You can try again any time.';
    this.showScreen(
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
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => this.goToTown() }, 'Back to town ▶')),
    );
    play(art, 'wobble');
  }

  seeAll(tokens: Token[], place: PlaceId, npc: NpcId): void {
    let fresh = 0;
    for (const l of lemmasOf(tokens)) {
      if (this.learner.see(l, { day: this.g.day, place, npc })) {
        this.g.today.newWords.push(l);
        fresh++;
      }
    }
    if (fresh) this.addXp(fresh * XP.newWord);
  }

  refreshHome(): void {
    return homeScreen.refreshHome(this);
  }

  icon(id: string, kind: 'floor' | 'wall' | 'rug' | 'keepsake'): HTMLCanvasElement {
    const c = toCanvas(itemIcon(id, kind));
    c.className = `item-icon ${kind}`;
    return c;
  }

  showDinerMenu(): void {
    return dinerScreen.showDinerMenu(this);
  }

  showSpecials(): void {
    return dinerScreen.showSpecials(this);
  }

  showCatalog(): void {
    return homeScreen.showCatalog(this);
  }

  order(id: string): void {
    return homeScreen.order(this, id);
  }

  /** A thing's word with its reading, for a toast: お茶 (おちゃ). */
  wordText(word: string): string {
    const tokens = parseLine(word, vocab);
    const text = plainText(tokens);
    const reading = tokens.map((t) => t.ruby.map((r) => r.rt ?? r.text).join('')).join('');
    return reading && reading !== text ? `${text} (${reading})` : text;
  }

  meaningOf(word: string): string {
    const lemma = parseLine(word, vocab)[0]?.lemma ?? word;
    return vocab.get(lemma)?.meaning ?? word;
  }

  showShelf(): void {
    return homeScreen.showShelf(this);
  }

  showTrips(): void {
    return tripsScreen.showTrips(this);
  }

  showGacha(won?: (typeof GACHA_TOYS)[number]): void {
    return tripsScreen.showGacha(this, won);
  }

  rideHome(): void {
    return tripsScreen.rideHome(this);
  }

  // ------------------------------------------------------------------ the ryokan

  wake(): void {
    return stayScreen.wake(this);
  }

  refreshStay(): void {
    return stayScreen.refreshStay(this);
  }

  atFrontDesk(): void {
    return stayScreen.atFrontDesk(this);
  }

  restInRoom(): void {
    return stayScreen.restInRoom(this);
  }

  afterStayScenario(run: ScenarioRun): string | null {
    return stayScreen.afterStayScenario(this, run);
  }

  /** The end of a regular's story: their thanks and a keepsake. */
  showGift(arc: (typeof requests.arcs)[number]): void {
    if (!this.g.keepsakes.includes(arc.gift.id)) receive(this.g, arc.gift.id);
    this.refreshHome();
    this.g.today.promotions.push(`A gift from ${plainText(parseLine(npcs[arc.from].name, vocab))}: ${vocab.get(arc.gift.word)?.meaning ?? arc.gift.word}.`);
    this.phase = 'gift';
    const word = renderTokens(parseLine(arc.gift.word, vocab), { furigana: ALWAYS, onTap: (t, el) => this.lookup(t, el.getBoundingClientRect(), false), isNew: (t) => this.learner.isFresh(t.lemma) });
    this.showScreen(
      h('h2', {}, 'A thank-you gift'),
      h('div', { class: 'gift' },
        h('div', { class: 'gift-who' }, this.tokens(npcs[arc.from].name, false)),
        h('div', { class: 'gift-line' }, this.tokens(arc.gift.thanks, false)),
        h('details', { class: 'req-en' }, h('summary', {}, 'English'), arc.gift.thanks_en),
        h('div', { class: 'gift-card' }, h('div', { class: 'gift-word' }, word), h('div', { class: 'muted' }, vocab.get(arc.gift.word)?.meaning ?? '')),
        h('p', { class: 'muted' }, `That's the end of “${arc.title}”. Keepsakes go on the shelf in your room.`),
      ),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => this.goToTown() }, 'Thank you ▶')),
    );
    if (this.learner.see(arc.gift.word, { day: this.g.day, place: 'street', npc: arc.from })) this.g.today.newWords.push(arc.gift.word);
    this.addXp(20);
    const card = this.screen.querySelector('.gift-card');
    if (card) {
      play(card, 'stamp');
      setTimeout(() => card.isConnected && confetti(card.getBoundingClientRect().left + card.getBoundingClientRect().width / 2, card.getBoundingClientRect().top + 20, 60), 120);
    }
  }

  /** Confetti over the town, a flash and a little shake. */
  celebrate(shake: number, n: number): void {
    const r = this.town.canvas.getBoundingClientRect();
    this.town.flash(0.3);
    this.town.shake(shake, 0.4);
    confetti(r.left + r.width * 0.3, r.top + r.height * 0.75, n / 2);
    confetti(r.left + r.width * 0.7, r.top + r.height * 0.75, n / 2);
  }

  /** A card flips in for each word that went up a level (two, then a count). */
  showLevelUps(words: string[]): void {
    const NAMES: Partial<Record<WordStatus, string>> = { recognized: 'Recognized', produced: 'Can use it' };
    words.slice(0, 2).forEach((w, i) => {
      const status = this.learner.status(w);
      const card = h('div', { class: `lvl-card lvl-${status}` },
        h('div', { class: 'lvl-badge' }, status === 'produced' ? '★ Level up' : '▲ Level up'),
        renderTokens(parseLine(w, vocab), { furigana: ALWAYS }),
        h('div', { class: 'lvl-status' }, NAMES[status] ?? status),
      );
      card.style.animationDelay = `${i * 140}ms`;
      this.levelUps.append(card);
      setTimeout(() => card.classList.add('out'), 2600 + i * 140);
      setTimeout(() => card.remove(), 3100 + i * 140);
    });
    if (words.length > 2) {
      const more = h('div', { class: 'lvl-card lvl-more' }, `+${words.length - 2} more`);
      more.style.animationDelay = '420ms';
      this.levelUps.append(more);
      setTimeout(() => more.remove(), 3500);
    }
  }

  goToNight(): void {
    return dayScreen.goToNight(this);
  }

  // ------------------------------------------------------------------ testing hooks

  /** State snapshot for automated play-tests. */
  debugState(): { phase: Phase; scene: Scene | null; day: number; minutes: number; money: number; stage: Record<string, number>; friendship: number; words: number } {
    return {
      phase: this.phase,
      scene: this.town.scene,
      day: this.g.day,
      minutes: this.g.minutes,
      money: this.g.money,
      stage: Object.fromEntries(Object.entries(this.g.progress).map(([k, v]) => [k, v.stage])),
      friendship: this.g.friendship.yuki ?? 0,
      words: Object.keys(this.g.learner.words).length,
    };
  }

  /** Play-test helpers: list variants, force a stage/variant/time, read text plainly. */
  debugVariants(id: string): string[] {
    return scenarioById[id]!.variants.map((v) => v.id);
  }

  debugSetup(id: string, stage: number, variant: string, minutes: number): void {
    this.g.progress[id] = { stage: stage as Mode, cleanRuns: 0, runs: 0 };
    this.g.errands = [{ scenario: id, variant, text: '', done: false }];
    this.g.minutes = minutes;
    this.g.today.greeted = false;
  }

  debugPeriod(): string {
    return periodOf(this.g.minutes);
  }

  debugPlain(markup: string, slots: Record<string, string>): string {
    return plainText(parseLine(markup, vocab, slots));
  }

  debugPlainTokens(tokens: Token[]): string {
    return plainText(tokens);
  }

  /** Teleport to the counter inside a place, or next to the neighbor (play-test helper). */
  debugGoTo(place: Scene | 'tanaka'): void {
    this.town.debugGoTo(place);
  }

  /** Jump to a day, for its weather and festival (play-test helper). */
  debugDay(day: number, minutes = this.g.minutes): void {
    this.g.day = day;
    this.g.minutes = minutes;
    this.setDay();
  }

  /** Stand in front of a place in the street: the board, a stall, the cat (play-test helper). */
  debugStreet(tx: number, ty: number, dir: 'up' | 'down' | 'left' | 'right' = 'up'): void {
    this.town.debugStreet(tx, ty, dir);
  }

  /** Teleport to a door on the street (play-test helper). */
  debugTownDoor(place: DoorPlace): void {
    this.town.debugTownDoor(place);
  }

  get place(): PlaceId | null {
    return this.activeRun?.def.place ?? null;
  }
}
