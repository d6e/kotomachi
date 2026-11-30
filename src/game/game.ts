// Ties everything together: the day loop (morning errands, the day in town, the night
// notebook, sleep and save), scenario runs, lookups and the HUD.

import { Input } from '../engine/input.ts';
import { startLoop } from '../engine/loop.ts';
import { UnavailableJudge, type FreeformJudge } from '../judge/freeform.ts';
import { parseLine, plainText, type Token } from '../lang/markup.ts';
import { Learner} from '../learner/model.ts';
import { periodOf, ScenarioRun } from '../scenario/engine.ts';
import type { Mode, NpcId, PlaceId, ScenarioDef, VariantDef } from '../scenario/types.ts';
import { Town } from '../town/town.ts';
import type { Interactable, Said } from '../town/types.ts';
import { type Scene } from '../town/rooms.ts';
import type { DoorPlace } from '../town/map.ts';
import { toCanvas } from '../town/pixels.ts';
import { itemIcon } from '../town/itemart.ts';
import { GACHA_TOYS} from './trips.ts';
import { keptOut, roomScenario, stayPhase} from './ryokan.ts';
import { belongings} from './inventory.ts';
import { friendAt, inviteReady, type FriendId, type HeartChange, type InviteDef} from './friends.ts';
import { beatVariant, regularOn, regularScenario} from './diner.ts';
import { meetScenario, meetVariant } from './townsfolk.ts';
import { DialogueView } from '../ui/dialogue.ts';
import { clear, h } from '../ui/dom.ts';
import { coins, confettiFrom, floatText, reducedMotion } from '../ui/fx.ts';
import { Notebook, type NotebookContext } from '../ui/notebook.ts';
import { Popup } from '../ui/popup.ts';
import { renderTokens, unmarkNew } from '../ui/text.ts';
import { levelFor, levelProgress, xpForLevel } from './rewards.ts';
import { forms, grammar, npcs, scenarioById, scenarios, vocab} from './content.ts';
import { errandsCleared, SCENARIO_FOR, type Errand } from './errands.ts';
import { DAY_END, isOpen, newGame, formatClock, type GameData} from './state.ts';
import { TouchPad } from '../ui/pad.ts';
import { SoundMenu } from '../ui/soundmenu.ts';
import { sfx, sound } from '../audio/sound.ts';
import { tuneFor } from '../audio/areas.ts';
import { PLACE_NAMES, yen } from './format.ts';
import * as dayScreen from './screens/day.ts';
import * as dinerScreen from './screens/diner.ts';
import * as cafeScreen from './screens/cafe.ts';
import * as friendsScreen from './screens/friends.ts';
import * as homeScreen from './screens/home.ts';
import * as shiftScreen from './screens/shift.ts';
import * as stayScreen from './screens/stay.ts';
import * as talkScreen from './screens/talk.ts';
import * as titleScreen from './screens/title.ts';
import * as tripsScreen from './screens/trips.ts';
import { isHired, JOB_PLACE, shiftBlocked, type CustomerKind } from './job.ts';

/** In-game minutes per real second of walking around town. */
const MINUTES_PER_SECOND = 1;

export type Phase = 'title' | 'morning' | 'town' | 'talk' | 'gift' | 'oops' | 'shop' | 'night';

/** A shift at the cafe while you work it. */
export interface Shift {
  plan: { kind: CustomerKind; face: NpcId }[];
  /** Customers served so far. */
  served: number;
  /** The stage serving was at when the shift started: what this shift pays. */
  stage: number;
  grades: { perfect: number; okay: number; miss: number };
  /** New words discovered today before the shift, to count the shift's own. */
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
  readonly soundMenu: SoundMenu;
  activeRun: ScenarioRun | null = null;
  hudKey = '';
  /** Right answers in a row today (any wrong answer resets it). */
  combo = 0;
  /** Errands already shown ticked in the HUD, so a new tick can pop. */
  shownDone = new Set<string>();
  /** The day whose errands are all done and whose list has gone, celebrated. */
  clearedDay = 0;
  /** Today's list while its "all done" stamp plays, kept so a HUD redraw doesn't restart it. */
  clearing: HTMLElement | null = null;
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
      canTalk: (npc) => this.canTalk(npc),
      busy: () => this.phase !== 'town' || this.notebook.open || this.popup.open,
      staffName: (npc) => (npcs[npc as keyof typeof npcs] ? plainText(parseLine(npcs[npc as keyof typeof npcs].name, vocab)) : ''),
      thingName: (id) => id === 'guest'
        ? plainText(parseLine(npcs[regularOn(this.g.day)].name, vocab))
        : ({ catalog: 'カタログ', shelf: '棚', tickets: '切符', baiten: '売店', rest: 'ゆっくり', gacha: 'ガチャガチャ', menu: 'お品書き', specials: 'おすすめ', cafemenu: 'メニュー' } as Record<string, string>)[id] ?? '',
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
    sound.install();
    this.soundMenu = new SoundMenu(root);
    sound.onChange = () => this.renderHud(true);
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyM' && !e.repeat) sound.setMusic(!sound.musicOn);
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
    // The music follows you about: a tune for each place, quieter while anyone's talking.
    sound.setTune(tuneFor(this.town.scene, this.phase, this.town.today.festival));
    sound.setDucked(this.phase === 'talk' || !!globalThis.speechSynthesis?.speaking);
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
    sfx('page');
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

  icon(id: string, kind: 'floor' | 'wall' | 'rug' | 'keepsake'): HTMLCanvasElement {
    const c = toCanvas(itemIcon(id, kind));
    c.className = `item-icon ${kind}`;
    return c;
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
    sfx('levelup');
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
    if (n > 0) sfx('coin');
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
    // Whether anything covers the town, so the "all done" stamp waits until you can see it.
    const covered = !this.screen.hidden || this.notebook.open;
    const key = `${this.phase}|${Math.floor(this.g.minutes / 10)}|${this.g.money}|${this.g.xp}|${this.g.errands.map((e) => (e.done ? 1 : e.missed ? 2 : 0)).join()}|${this.g.day}|${stayPhase(this.g)}|${covered}|${this.clearedDay}|${!!this.clearing}`;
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
        h('button', { class: `hud-btn sound-btn${sound.musicOn || sound.sfxOn ? '' : ' off'}`, onclick: () => this.soundMenu.toggle(), title: 'Sound', 'aria-label': 'Sound settings' }, '♪'),
        stayPhase(this.g) === 'tonight'
          ? h('button', { class: 'hud-btn', onclick: () => this.confirmSleep(), title: 'Go to bed at the ryokan' }, 'Go to bed')
          : h('button', { class: 'hud-btn', onclick: () => this.confirmSleep(), title: 'Go home and sleep' }, 'Go home'),
      ),
    );
    // The errands list is for walking around; during a conversation it would sit under the panel.
    // Once every errand is done the list is stamped 済 (done), confetti flies, and it goes
    // until tomorrow's errands come.
    if (this.phase !== 'town') return;
    const cleared = errandsCleared(this.g.errands);
    if (cleared && this.clearedDay === this.g.day) return;
    if (this.clearing) {
      this.hud.append(this.clearing);
      return;
    }
    const section = h('div', { class: 'hud-errands' }, h('div', { class: 'label' }, "Today's errands"), errands);
    this.hud.append(section);
    if (cleared && !covered) {
      // Every one of them a mix-up: nothing to celebrate, so the list just goes.
      if (this.g.errands.some((e) => e.done)) this.clearErrands(section);
      else this.clearedDay = this.g.day;
    }
  }

  /** The day's last errand is done: stamp the list, celebrate, then fold it away. */
  private clearErrands(section: HTMLElement): void {
    const day = this.g.day;
    const stamp = h('div', { class: 'errands-stamp', 'aria-hidden': 'true' }, '済');
    section.classList.add('clearing');
    section.append(stamp);
    this.clearing = section;
    // The last tick pops first, then the stamp comes down on the list.
    const still = reducedMotion();
    setTimeout(() => {
      sfx('cleared');
      this.toast(this.g.errands.some((e) => e.missed) ? "That's all you can do today. The mix-up comes back tomorrow." : "That's every errand for today. Nice work!");
      if (!still) {
        confettiFrom(stamp, 70);
        this.celebrate(2, 50);
      }
    }, still ? 0 : 700);
    setTimeout(() => section.classList.add('gone'), 2500);
    setTimeout(() => {
      this.clearing = null;
      if (this.g.day === day) this.clearedDay = day;
      this.renderHud(true);
    }, 3000);
  }

  // ------------------------------------------------------------------ phases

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

  /** Whether a townsperson stops to talk, or only thinks out loud as you pass. */
  canTalk(npc: string): boolean {
    if (npc === 'tanaka') return (!this.g.today.greeted || !!inviteReady(this.g, 'tanaka')) && this.g.minutes < 21 * 60;
    return !!scenarioById[meetScenario(npc)] && !(this.g.today.met ?? []).includes(npc);
  }

  interact(t: Interactable): void {
    if (this.phase !== 'town') return;
    if (t.kind === 'npc') {
      if (t.id === 'tanaka') return inviteReady(this.g, 'tanaka') ? this.startInvite('tanaka') : this.startScenario(scenarioById['neighbor_greet']!);
      const meet = scenarioById[meetScenario(t.id)];
      if (meet) this.startScenario(meet, meetVariant(this.g, t.id));
      return;
    }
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
      if (t.id === 'cafemenu') return this.showCafeMenu();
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

  // ------------------------------------------------------------------ screens
  // Each screen lives in screens/; these are the ones the rest of the game calls.

  // the title screen and save slots (screens/title.ts)
  showTitle(): void {
    return titleScreen.showTitle(this);
  }

  switchPlayer(): void {
    return titleScreen.switchPlayer(this);
  }

  autosave(): void {
    return titleScreen.autosave(this);
  }

  // the day (screens/day.ts)
  planDay(): void {
    // A new day's list replaces one that was still being stamped.
    this.clearing = null;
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

  goToNight(): void {
    return dayScreen.goToNight(this);
  }

  // conversations (screens/talk.ts)
  startScenario(def: ScenarioDef, variantId?: string, variantOverride?: VariantDef): void {
    return talkScreen.startScenario(this, def, variantId, variantOverride);
  }

  seeAll(tokens: Token[], place: PlaceId, npc: NpcId): void {
    return talkScreen.seeAll(this, tokens, place, npc);
  }

  meaningOf(word: string): string {
    return talkScreen.meaningOf(this, word);
  }

  celebrate(shake: number, n: number): void {
    return talkScreen.celebrate(this, shake, n);
  }

  showLevelUps(words: string[]): void {
    return talkScreen.showLevelUps(this, words);
  }

  // the cafe job (screens/shift.ts)
  showCounter(): void {
    return shiftScreen.showCounter(this);
  }

  showHired(): void {
    return shiftScreen.showHired(this);
  }

  nextInShift(shift: Shift, run: ScenarioRun): void {
    return shiftScreen.nextInShift(this, shift, run);
  }

  // friends (screens/friends.ts)
  startInvite(friend: FriendId): void {
    return friendsScreen.startInvite(this, friend);
  }

  giftable(): { id: string; word: string; count: number }[] {
    return friendsScreen.giftable(this);
  }

  showGiftPicker(friend: FriendId): void {
    return friendsScreen.showGiftPicker(this, friend);
  }

  announceHearts(changes: HeartChange[]): void {
    return friendsScreen.announceHearts(this, changes);
  }

  showMemory(friend: FriendId, invite: InviteDef): void {
    return friendsScreen.showMemory(this, friend, invite);
  }

  // your room (screens/home.ts)
  refreshHome(): void {
    return homeScreen.refreshHome(this);
  }

  showCatalog(): void {
    return homeScreen.showCatalog(this);
  }

  order(id: string): void {
    return homeScreen.order(this, id);
  }

  showShelf(): void {
    return homeScreen.showShelf(this);
  }

  // the diner (screens/diner.ts)
  showCafeMenu(): void {
    return cafeScreen.showCafeMenu(this);
  }

  showDinerMenu(): void {
    return dinerScreen.showDinerMenu(this);
  }

  showSpecials(): void {
    return dinerScreen.showSpecials(this);
  }

  // trips (screens/trips.ts)
  showTrips(): void {
    return tripsScreen.showTrips(this);
  }

  showGacha(won?: (typeof GACHA_TOYS)[number]): void {
    return tripsScreen.showGacha(this, won);
  }

  rideHome(): void {
    return tripsScreen.rideHome(this);
  }

  // the ryokan (screens/stay.ts)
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
