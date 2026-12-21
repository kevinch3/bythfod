import { test } from 'node:test';
import assert from 'node:assert/strict';
import { babble, cueAt, MAX_CAPTION } from '../src/core/babble.ts';

const LINE = 'Preside esta jornada Nia Pugh, que nunca faltó a un ensayo del coro, ni en los inviernos de viento. Diolch o galon.';

test('the captions together are exactly the text, in readable pieces', () => {
  const { cues } = babble(LINE);
  assert.equal(cues.map(c => c.text).join(' '), LINE);
  for (const c of cues) assert.ok(c.text.length <= MAX_CAPTION, c.text);
});

test('one syllable per vowel group, accents and Welsh vowels included', () => {
  const vowels = t => babble(t).syllables.map(s => s.vowel).join('');
  assert.equal(vowels('Volverán'), 'oea');
  assert.equal(vowels('dŵr'), 'u');
  assert.equal(vowels('Bythfod'), 'io');
  assert.equal(vowels('48'), 'ioio');
});

test('syllables follow one another and stay inside the speech', () => {
  const { syllables, dur } = babble(LINE);
  syllables.forEach((s, i) => {
    assert.ok(s.dur > 0 && s.pitch > 0.5 && s.pitch < 1.6);
    if (i) assert.ok(s.at >= syllables[i - 1].at + syllables[i - 1].dur - 1e-9);
  });
  assert.ok(syllables.at(-1).at < dur);
});

test('a long line is hurried to fit, and a short one is left alone', () => {
  assert.ok(Math.abs(babble(LINE, { fit: 3 }).dur - 3) < 1e-9);
  assert.equal(babble('Da iawn.', { fit: 30 }).dur, babble('Da iawn.').dur);
  assert.ok(babble(LINE, { rate: 0.8 }).dur > babble(LINE).dur);
});

test('the same line always sounds the same', () => {
  assert.deepEqual(babble(LINE), babble(LINE));
});

test('cueAt finds the caption for a moment, and none once it is over', () => {
  const { cues, dur } = babble(LINE);
  assert.equal(cueAt(cues, 0), cues[0]);
  assert.equal(cueAt(cues, dur), cues.at(-1), 'the last one lingers');
  assert.equal(cueAt(cues, dur + 5), null);
  assert.deepEqual(babble('').cues, []);
});
