import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Synth, samplesFor } from '../src/render/synth.ts';
import { MUSIC, notesUsed } from '../src/render/music.ts';

// A Synth that is "booted" without a browser: a clock and recording instruments.
function rig(names = ['choir_aahs', 'voice_oohs', 'violin', 'trumpet', 'acoustic_guitar_nylon']) {
  const s = new Synth();
  const started = [];
  const stopped = [];
  s.ac = { currentTime: 10 };
  s.ready = true;
  for (const name of names) {
    s.inst[name] = {
      ready: Promise.resolve(),
      start: ev => started.push({ name, ...ev }),
      stop: () => stopped.push(name),
    };
  }
  return { s, started, stopped };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);

test('track schedules each note on the beat and skips rests', () => {
  const { s, started } = rig();
  const len = s.track([['C4', 1], ['R', 1], ['E4', 2]], 120, 'violin', 70);
  assert.deepEqual(started.map(n => n.note), ['C4', 'E4']);
  near(started[0].time, 10.05);
  near(started[1].time, 11.05);          // one beat of C4 + one of rest, 0.5 s each
  near(started[1].duration, 2 * 0.5 * 0.95);
  assert.equal(started[1].velocity, 70);
  near(len, 0.05 + 4 * 0.5);
});

test('track honours the start delay', () => {
  const { s, started } = rig();
  s.track([['G4', 1]], 60, 'trumpet', 80, 7.1);
  near(started[0].time, 10 + 7.1 + 0.05);
});

test('track is a no-op before boot and for an instrument still loading', () => {
  assert.equal(new Synth().track([['C4', 1]], 120, 'violin'), 0);
  const { s, started } = rig(['trumpet']);
  assert.equal(s.track([['C4', 1]], 120, 'violin'), 0);
  assert.equal(started.length, 0);
});

test('applause overlaps sampled takes to fill its length', () => {
  const { s, started } = rig(['applause']);
  s.applause(5.5);
  assert.deepEqual(started.map(n => +(n.time - 10.05).toFixed(2)), [0, 2, 4]);
  near(started[2].duration, 1.5);        // the last take ends with the applause
  assert.ok(new Set(started.map(n => n.note)).size === 3, 'each take at its own pitch');
});

test('applause falls back to generated noise until the sample has loaded', () => {
  const { s, started } = rig(['violin']);
  const noises = [];
  s.noise = dur => noises.push(dur);
  s.applause(4);
  assert.deepEqual(noises, [4]);
  assert.equal(started.length, 0);
});

test('silence stops every loaded instrument', () => {
  const { s, stopped } = rig();
  s.silence();
  assert.deepEqual(stopped.sort(), ['acoustic_guitar_nylon', 'choir_aahs', 'trumpet', 'violin', 'voice_oohs']);
});

test('every piece plays on a known instrument, with notes smplr can read', () => {
  for (const [piece, play] of Object.entries(MUSIC)) {
    const { s, started } = rig();
    const said = [];
    s.say = (text, opts) => said.push({ text, ...opts });
    play(s, 'es');
    assert.ok(started.length + said.length > 0, `${piece} made no sound`);
    for (const n of started) {
      assert.match(n.note, /^[A-G]#?\d$/, `${piece}: bad note ${n.note}`);
      assert.ok(n.duration > 0 && n.velocity > 0 && n.velocity <= 127, `${piece}: bad event`);
    }
  }
});

test('the recitations are spoken, in the language of the item', () => {
  for (const piece of ['recitation', 'cydadrodd']) {
    const { s, started } = rig();
    const said = [];
    s.say = (text, opts) => said.push({ text, ...opts });
    MUSIC[piece](s, 'es');
    MUSIC[piece](s, 'cy');
    assert.equal(started.length, 0, `${piece} must not play notes`);
    assert.deepEqual(said.map(u => u.lang), ['es-AR', 'cy-GB']);
    assert.notEqual(said[0].text, said[1].text);
  }
});

test('a line is captioned even when it is not said aloud, and the jury can opt out', () => {
  const { s } = rig();
  const captioned = [];
  s.onCaptions = (cues, lang) => captioned.push({ cues, lang });
  s.say('Competencia 31. Solo.', { lang: 'es-AR', aloud: false });
  s.say('Da iawn.', { captions: false, aloud: false });
  assert.equal(captioned.length, 1);
  assert.equal(captioned[0].lang, 'es-AR');
  assert.equal(captioned[0].cues[0].text, 'Competencia 31. Solo.');
});

test('samplesFor stays within a semitone of every note, with few samples', () => {
  assert.deepEqual(samplesFor(['A4', 'C4', 'C#4', 'B3']), [60, 69]);
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const all = [2, 3, 4, 5].flatMap(o => names.map(n => n + o));
  const samples = samplesFor(all);
  all.forEach((_, i) => assert.ok(samples.some(s => Math.abs(s - (36 + i)) <= 1)));
  assert.ok(samples.length <= all.length / 3 + 1);
});

test('booting decodes only a few dozen notes, enough for every piece', async () => {
  const asked = {};
  const s = new Synth(async () => ({
    Soundfont(_ac, { instrument, notesToLoad }) {
      asked[instrument] = notesToLoad;
      return { ready: Promise.resolve(), start() {}, stop() {} };
    },
  }));
  const node = { gain: { value: 0 }, connect() {} };
  globalThis.window = { AudioContext: class { createGain() { return node; } } };
  try {
    assert.equal(await s.boot(notesUsed()), true);
  } finally {
    delete globalThis.window;
  }
  // Each one is over 1 MB once decoded, and phones close a page that takes too much.
  const total = Object.values(asked).reduce((sum, { notes }) => sum + notes.length, 0);
  assert.ok(total > 0 && total <= 70, `${total} samples`);
  assert.ok(Object.values(asked).every(n => n.fallback === 'nearest'));
  for (const [name, notes] of Object.entries(notesUsed())) assert.deepEqual(asked[name].notes, samplesFor(notes));
});
