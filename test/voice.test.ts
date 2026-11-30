import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickJapaneseVoice, speak, speechSupported, spokenForm } from '../src/ui/voice.ts';

const v = (lang: string, localService = true, isDefault = false) => ({ lang, localService, default: isDefault, name: lang });

test('the Japanese voice is picked: ja-JP first, then voices on the device', () => {
  assert.equal(pickJapaneseVoice([v('en-US', true, true), v('ja-JP', false), v('ja-JP', true)])?.localService, true);
  assert.equal(pickJapaneseVoice([v('en-GB'), v('ja_JP')])?.lang, 'ja_JP');
  assert.equal(pickJapaneseVoice([v('ja'), v('ja-JP', false)])?.lang, 'ja-JP');
});

test('no Japanese voice means none is picked', () => {
  assert.equal(pickJapaneseVoice([v('en-US'), v('jv-ID'), v('zh-CN')]), null);
  assert.equal(pickJapaneseVoice([]), null);
});

test('the particles は and へ are said わ and え', () => {
  assert.equal(spokenForm('は', 'particle'), 'わ');
  assert.equal(spokenForm('へ', 'particle'), 'え');
  assert.equal(spokenForm('は', 'noun'), 'は'); // 歯, a tooth
  assert.equal(spokenForm('こんにちは', 'set phrase'), 'こんにちは');
});

test('without speech in the browser, speaking does nothing and does not throw', () => {
  assert.equal(speechSupported(), false);
  speak('こんにちは');
});
