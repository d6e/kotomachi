// Saying Japanese aloud with the browser's own speech (the Web Speech API), so a
// tapped word or kanji is heard as well as read. Nothing goes over the network and
// it works offline. It needs a Japanese voice on the device: iPhones and Android
// phones have one; a desktop without one stays silent rather than reading kana in
// an English voice. iOS only lets a page speak from inside a tap, so callers speak
// straight from their click handler.
//
// Sound on or off is a choice for the device, not the save slot, like the phone
// controls (src/ui/pad.ts). It starts on.

const STORE = 'kotomachi.voice';
/** A touch slower than the voice's normal pace, for a learner. */
const RATE = 0.9;

let chosen: SpeechSynthesisVoice | null = null;
let voicesKnown = false;
let on = load();

function synth(): SpeechSynthesis | undefined {
  try {
    return globalThis.speechSynthesis;
  } catch {
    return undefined;
  }
}

/** Whether this browser can speak at all. */
export function speechSupported(): boolean {
  return !!synth() && typeof globalThis.SpeechSynthesisUtterance === 'function';
}

/** The best Japanese voice on the device: ja-JP over other ja, voices on the device over network ones. */
export function pickJapaneseVoice<V extends Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'default'>>(voices: readonly V[]): V | null {
  const ja = voices.filter((v) => /^ja\b|^ja[-_]/i.test(v.lang));
  if (!ja.length) return null;
  const score = (v: V) => (/^ja[-_]jp$/i.test(v.lang) ? 4 : 0) + (v.localService ? 2 : 0) + (v.default ? 1 : 0);
  return [...ja].sort((a, b) => score(b) - score(a))[0]!;
}

function refreshVoices(): void {
  const s = synth();
  if (!s) return;
  try {
    const voices = s.getVoices();
    if (!voices.length) return;
    voicesKnown = true;
    chosen = pickJapaneseVoice(voices);
  } catch {
    // Some browsers throw while speech is starting up; try again on voiceschanged.
  }
}

if (speechSupported()) {
  refreshVoices();
  try {
    synth()!.addEventListener?.('voiceschanged', refreshVoices);
  } catch {
    // Older Safari has no events here; getVoices on each speak covers it.
  }
}

export function voiceOn(): boolean {
  return on;
}

export function setVoiceOn(value: boolean): void {
  on = value;
  if (!value) stopSpeaking();
  try {
    globalThis.localStorage?.setItem(STORE, value ? 'on' : 'off');
  } catch {
    // Private mode or blocked storage: the choice lasts until the page is closed.
  }
}

export function stopSpeaking(): void {
  try {
    synth()?.cancel();
  } catch {
    // Nothing to stop.
  }
}

/** Say Japanese text aloud, cutting off whatever was being said. Silent when sound is off or there's no Japanese voice. */
export function speak(text: string): void {
  const s = synth();
  if (!on || !text || !s || !speechSupported()) return;
  if (!chosen) refreshVoices();
  // The voice list is known and has no Japanese voice: stay quiet. While the list
  // is still loading, asking for ja-JP lets the browser pick its Japanese voice.
  if (voicesKnown && !chosen) return;
  try {
    if (s.speaking || s.pending) s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = chosen?.lang.replace('_', '-') ?? 'ja-JP';
    if (chosen) u.voice = chosen;
    u.rate = RATE;
    s.speak(u);
  } catch {
    // Speech is a nicety; never let it break a tap.
  }
}

/**
 * The kana to say for a word. A word that is just the particle は or へ is said わ or
 * え, as it is in a sentence; a speech engine given は alone says "ha".
 */
export function spokenForm(reading: string, pos = ''): string {
  if (/particle/.test(pos)) {
    if (reading === 'は') return 'わ';
    if (reading === 'へ') return 'え';
  }
  return reading;
}

function load(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORE) !== 'off';
  } catch {
    return true;
  }
}
