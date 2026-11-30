// The little sound menu off the ♪ button: music, sound effects and the voice that reads
// words aloud, each switched on and off on its own and remembered on this device.

import { sfx, sound } from '../audio/sound.ts';
import { clear, h } from './dom.ts';
import { setVoiceOn, speechSupported, voiceOn } from './voice.ts';

interface Row {
  label: string;
  note: string;
  on: () => boolean;
  set: (on: boolean) => void;
}

export class SoundMenu {
  readonly el: HTMLElement;
  private readonly rows: Row[];

  constructor(root: HTMLElement) {
    this.el = h('div', { class: 'sound-menu', hidden: true, role: 'dialog', 'aria-label': 'Sound' });
    this.rows = [
      { label: 'Music', note: 'A tune for each place (M)', on: () => sound.musicOn, set: (on) => sound.setMusic(on) },
      { label: 'Sound effects', note: 'Steps, doors, text and answers', on: () => sound.sfxOn, set: (on) => sound.setSfx(on) },
    ];
    if (speechSupported()) this.rows.push({ label: 'Read words aloud', note: 'When you tap a word', on: voiceOn, set: setVoiceOn });
    root.append(this.el);
    document.addEventListener('pointerdown', (e) => {
      if (this.open && e.target instanceof Node && !this.el.contains(e.target) && !(e.target as Element).closest?.('.sound-btn')) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.open) this.close();
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  toggle(): void {
    if (this.open) this.close();
    else this.show();
  }

  show(): void {
    this.render();
    this.el.hidden = false;
    this.el.querySelector<HTMLElement>('button')?.focus();
  }

  close(): void {
    this.el.hidden = true;
  }

  private render(): void {
    clear(this.el);
    this.el.append(
      h('div', { class: 'sound-title' }, 'Sound'),
      ...this.rows.map((r) => {
        const on = r.on();
        return h('button', {
          type: 'button', class: 'sound-row', role: 'switch', 'aria-checked': String(on),
          onclick: () => {
            r.set(!r.on());
            this.render();
            if (r.label === 'Sound effects' && r.on()) sfx('select');
            this.el.querySelector<HTMLElement>(`.sound-row:nth-of-type(${this.rows.indexOf(r) + 1})`)?.focus();
          },
        },
        h('span', { class: 'sound-label' }, r.label, h('span', { class: 'sound-note' }, r.note)),
        h('span', { class: `sound-switch${on ? ' on' : ''}`, 'aria-hidden': 'true' }, on ? 'On' : 'Off'));
      }),
    );
  }
}
