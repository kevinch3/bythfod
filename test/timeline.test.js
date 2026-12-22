import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAM } from '../src/core/program.ts';
import { generateDayPlan } from '../src/core/roster.ts';
import { buildTimeline, STAGE_ACTS, OPENING, CLOSING, INTERVAL, MAX_VERDICT_DELAY, MAX_CALLS, verdictDelay } from '../src/core/timeline.ts';
import { makeRng } from '../src/core/rng.ts';
import { HYMNS } from '../src/render/hymns.ts';
import { MUSIC, MUSIC_BY_KIND, SONGS } from '../src/render/music.ts';

const plan = generateDayPlan(PROGRAM, 42);
const segments = buildTimeline(plan);
const byItem = ord => segments.filter(s => s.itemOrdinal === ord);
const items = plan.sessions.flatMap(s => s.items);

test('timeline is deterministic for the same plan', () => {
  assert.equal(JSON.stringify(buildTimeline(plan)), JSON.stringify(segments));
});

test('covers every item in running order', () => {
  const seen = [...new Set(segments.map(s => s.itemOrdinal))].filter(o => o > 0);
  assert.deepEqual(seen, items.map(i => i.ordinal));
});

test('a competitive item expands to intro, per-entrant perform+applause, recall, adjudicate, award, final applause', () => {
  const item = items.find(i => i.program.kind !== 'ceremony');
  const segs = byItem(item.ordinal).filter(s => !['bulletin', 'mishap', 'prelim'].includes(s.kind));
  const kinds = segs.map(s => s.kind);
  const expected = ['intro'];
  item.entrants.filter(e => !e.absent).forEach(() => expected.push('perform', 'applause'));
  expected.push('recall', 'adjudicate', 'award', 'applause'); // ovation for the winners
  assert.deepEqual(kinds, expected);
  const finale = segs[segs.length - 1];
  assert.equal(finale.stage.actType, 'empty', 'winners applause happens with the stage clear');
});

test('durations follow the plan: performs 8-14s, award scales with placements', () => {
  for (const item of items) {
    for (const seg of byItem(item.ordinal)) {
      assert.ok(seg.dur > 0);
      if (seg.kind === 'perform') assert.ok(seg.dur >= 8 && seg.dur <= 14, `perform ${seg.dur}`);
      if (seg.kind === 'award') {
        const places = item.placements === 'desierto' ? 0 : item.placements.length;
        assert.equal(seg.dur, 4 + 3.5 * places);
      }
    }
  }
});

test('perform segments carry a real music piece from the kind pool and a valid stage act', () => {
  for (const item of items) {
    for (const seg of byItem(item.ordinal).filter(s => s.kind === 'perform')) {
      assert.ok([...MUSIC_BY_KIND[item.program.kind], ...(item.program.songs ?? [])].includes(seg.music), `${seg.music} not in pool for ${item.program.kind}`);
      assert.ok(typeof MUSIC[seg.music] === 'function', `piece ${seg.music} missing`);
      assert.ok(STAGE_ACTS.includes(seg.stage.actType), `bad actType ${seg.stage.actType}`);
      assert.ok(seg.entrantIdx >= 0 && seg.entrantIdx < item.entrants.length);
    }
  }
});

test('intro segments announce with the comp number banner', () => {
  const item = items.find(i => i.program.kind !== 'ceremony');
  const intro = byItem(item.ordinal)[0];
  assert.equal(intro.stage.actType, 'announcer');
  assert.match(intro.banner, new RegExp(`${item.program.comp}`));
});

// Many seeds: which gap a verdict lands in is random, the rules are not.
const days = Array.from({ length: 40 }, (_, seed) => {
  const day = generateDayPlan(PROGRAM, seed);
  return { day, segs: buildTimeline(day) };
});

test('every verdict is read once, after its performances and within its session', () => {
  for (const { day, segs } of days) {
    for (const item of day.sessions.flatMap(s => s.items).filter(i => i.program.kind !== 'ceremony')) {
      const at = kind => segs.flatMap((s, i) => (s.itemOrdinal === item.ordinal && s.kind === kind ? [i] : []));
      assert.equal(at('recall').length, 1);
      assert.equal(at('award').length, 1);
      assert.ok(at('recall')[0] > at('perform').at(-1));
      assert.equal(at('award')[0], at('recall')[0] + 2, 'the verdict block stays together');
    }
    const order = segs.map(s => s.sessionId).filter((id, i, all) => id !== all[i - 1]);
    assert.deepEqual(order, day.sessions.map(s => s.id), 'no verdict spills into another session');
  }
});

test('other items play before a verdict, but never more than the maximum', () => {
  for (const { day, segs } of days) {
    for (const session of day.sessions) {
      session.items.forEach((item, pos) => {
        const recall = segs.findIndex(s => s.itemOrdinal === item.ordinal && s.kind === 'recall');
        if (recall < 0) return;
        const played = segs.slice(0, recall).filter(s => s.sessionId === session.id && s.kind === 'intro').length;
        const later = played - pos - 1;
        const isLast = pos === session.items.length - 1;
        assert.ok(later >= (isLast ? 0 : 1) && later <= MAX_VERDICT_DELAY, `waited ${later} items`);
      });
    }
  }
});

test('verdictDelay stays within its contract', () => {
  const rng = makeRng(7);
  for (let i = 0; i < 200; i++) {
    const d = verdictDelay(rng);
    assert.ok(Number.isInteger(d) && d >= 1 && d <= MAX_VERDICT_DELAY);
  }
});

test('every off-stage result is read once, between an introduction and its performance', () => {
  for (const { day, segs } of days) {
    const read = segs.filter(s => s.kind === 'bulletin').map(s => s.offstageIdx);
    assert.deepEqual(read.toSorted((a, b) => a - b), day.offstage.map((_, i) => i));
    segs.forEach((s, i) => {
      if (s.kind !== 'bulletin') return;
      assert.ok(['intro', 'prelim'].includes(segs[i - 1].kind));
      assert.ok(['perform', 'mishap'].includes(segs[i + 1].kind));
      assert.ok(i > 1, 'the show opens with a performance');
    });
  }
});

test('the day opens with the presidency and closes with its prizes and the anthem', () => {
  for (const { day, segs } of days) {
    const rites = o => segs.filter(s => s.itemOrdinal === o && s.rite).map(s => s.rite);
    assert.deepEqual(rites(OPENING), ['welcome', 'anthem', 'tribute']);
    assert.deepEqual(rites(CLOSING), [...day.honours.map(() => 'honour'), 'farewell', 'anthem']);
    assert.equal(segs[0].itemOrdinal, OPENING);
    assert.equal(segs.at(-1).itemOrdinal, CLOSING);
    assert.ok(segs.every(s => STAGE_ACTS.includes(s.stage.actType)));
  }
});

test('each anthem fits its segment, and the voices of anthems and songs end together', () => {
  const measure = piece => {
    const beats = [];
    let seconds = 0;
    MUSIC[piece]({ track(seq, bpm) {
      const total = seq.reduce((sum, [, d]) => sum + d, 0);
      beats.push(total);
      seconds = total * 60 / bpm;
    }, bombo(bar, bars) { beats.push(bar.length * bars / 2); } });
    assert.equal(new Set(beats).size, 1, `${piece}: ${beats}`);
    return seconds;
  };
  const anthems = segments.filter(s => s.rite === 'anthem');
  assert.deepEqual(anthems.map(s => s.music), ['anthemAr', 'anthemCy']);
  for (const s of anthems) assert.ok(measure(s.music) <= s.dur, s.music);
  // A performance lasts up to 14 s: no song may run out before that.
  for (const song of Object.keys(SONGS)) assert.ok(measure(song) >= 14, song);
});

test('own-choice competitions are sung with their songs, a different one each while they last', () => {
  for (const { day, segs } of days) {
    for (const item of day.sessions.flatMap(s => s.items).filter(i => i.program.songs)) {
      const { songs } = item.program;
      const sung = segs.filter(s => s.itemOrdinal === item.ordinal && s.kind === 'perform').map(s => s.music);
      assert.ok(sung.every(m => songs.includes(m) && SONGS[m]));
      assert.equal(new Set(sung).size, Math.min(sung.length, songs.length));
    }
  }
});

test('the second and third sessions start with a different hymn, sung to its end', () => {
  for (const { day, segs } of days) {
    const hymns = segs.filter(s => s.itemOrdinal === INTERVAL);
    assert.deepEqual(hymns.map(s => s.sessionId), day.sessions.slice(1).map(s => s.id));
    assert.equal(new Set(hymns.map(s => s.music)).size, hymns.length);
    for (const s of hymns) {
      assert.equal(segs.find(x => x.sessionId === s.sessionId), s, 'first in its session');
      const { bpm, voices } = HYMNS[s.music];
      const lengths = voices.map(v => v.reduce((sum, [, d]) => sum + d, 0) * 60 / bpm);
      assert.ok(lengths.every(l => Math.abs(l - lengths[0]) < 1e-9 && l < s.dur), s.music);
    }
  }
});

test('the main ceremony runs its scenes in order', () => {
  const counts = new Set();
  for (const { day, segs } of days) {
    const [hidden, ...others] = day.sessions.flatMap(s => s.items).filter(i => i.entrants.some(e => e.pseudonym));
    assert.equal(hidden.program.ceremony, 'bythfod');
    assert.equal(others.length, 0);
    const own = segs.filter(s => s.itemOrdinal === hidden.ordinal);
    const calls = own.filter(s => s.kind === 'summon').map(s => s.call);
    counts.add(calls.length);
    assert.deepEqual(calls, [1, 2, 3].slice(0, calls.length));
    assert.deepEqual(own.map(s => s.scene ?? s.kind), [
      'intro', 'court', 'sword', 'verdict', ...calls.map(() => 'summon'),
      'escort', 'poem', 'song', 'flowers', 'gift', 'applause',
    ]);
    assert.equal(own.reduce((t, s) => t + s.dur, 0), 110 + 5 * calls.length);
  }
  assert.deepEqual([...counts].sort(), Array.from({ length: MAX_CALLS }, (_, i) => i + 1));
});

test('the harp ceremony is shorter, with one call by name', () => {
  for (const { day, segs } of days) {
    const harp = day.sessions.flatMap(s => s.items).find(i => i.program.ceremony === 'delyn');
    const own = segs.filter(s => s.itemOrdinal === harp.ordinal);
    assert.deepEqual(own.map(s => s.scene ?? s.kind), ['intro', 'court', 'verdict', 'summon', 'escort', 'poem', 'song', 'gift', 'applause']);
    assert.equal(own.reduce((t, s) => t + s.dur, 0), 89);
  }
});

test('a ceremony keeps one set on stage', () => {
  for (const { day, segs } of days.slice(0, 10)) {
    for (const cer of day.sessions.flatMap(s => s.items).filter(i => i.program.kind === 'ceremony')) {
      for (const s of segs.filter(x => x.itemOrdinal === cer.ordinal && x.kind !== 'intro')) {
        assert.equal(s.stage.actType, 'ceremoni', `${s.kind}/${s.scene}`);
        assert.ok(s.stage.scene, `${s.kind} has no scene`);
      }
    }
  }
});

test('ceremony scenes play the court fanfare, a hymn and a dance', () => {
  for (const { day, segs } of days.slice(0, 10)) {
    const main = day.sessions.flatMap(s => s.items).find(i => i.program.ceremony === 'bythfod');
    const own = segs.filter(s => s.itemOrdinal === main.ordinal);
    assert.equal(own.find(s => s.scene === 'court').music, 'ceremoni');
    assert.ok(HYMNS[own.find(s => s.scene === 'song').music]);
    assert.equal(own.find(s => s.scene === 'flowers').music, 'delynnewydd');
  }
});

test('competitions keep their music and order', async () => {
  const { readFileSync } = await import('node:fs');
  const before = JSON.parse(readFileSync(new URL('./fixtures/perform-music.json', import.meta.url)));
  for (let seed = 1; seed <= 30; seed++) {
    const now = buildTimeline(generateDayPlan(PROGRAM, seed)).filter(s => s.kind === 'perform').map(s => [s.itemOrdinal, s.entrantIdx, s.music]);
    assert.deepEqual(now, before[seed], `seed ${seed}`);
  }
});

test('each day has one mishap of each kind, in different competitions', () => {
  for (const { day, segs } of days) {
    assert.deepEqual(day.mishaps.map(m => m.kind).sort(), ['absent', 'late', 'mic']);
    assert.equal(new Set(day.mishaps.map(m => m.itemOrdinal)).size, 3);
    for (const { kind, itemOrdinal, entrantIdx } of day.mishaps) {
      const item = day.sessions.flatMap(s => s.items).find(i => i.ordinal === itemOrdinal);
      const own = segs.filter(s => s.itemOrdinal === itemOrdinal);
      const at = own.findIndex(s => s.kind === 'mishap');
      const acts = own.filter(s => s.kind === 'perform').map(s => s.entrantIdx);
      const printed = item.entrants.map((_, i) => i);
      if (kind === 'absent') {
        assert.deepEqual(acts, printed.filter(i => i !== entrantIdx));
        assert.ok(!item.placements.some(p => p.entrantKey === item.entrants[entrantIdx].key), 'nobody wins without showing up');
        assert.ok(acts.length > 0);
      } else if (kind === 'late') {
        assert.deepEqual(acts, [...printed.filter(i => i !== entrantIdx), entrantIdx]);
        assert.notEqual(own[at + 1].entrantIdx, entrantIdx);
      } else {
        assert.deepEqual(acts, printed);
        assert.equal(own[at + 1].kind, 'perform');
        assert.equal(own[at + 1].entrantIdx, entrantIdx);
      }
    }
    assert.equal(segs.filter(s => s.kind === 'mishap').length, 3);
  }
});

test('four individual competitions a day announce who got through, before anyone performs', () => {
  for (const { day, segs } of days) {
    const held = day.sessions.flatMap(s => s.items).filter(i => i.prelim);
    assert.equal(held.length, 4);
    assert.equal(segs.filter(s => s.kind === 'prelim').length, 4);
    for (const item of held) {
      assert.equal(item.program.entrantType, 'IND');
      assert.ok(item.prelim.heard > item.entrants.length, 'someone stayed behind');
      const at = segs.findIndex(s => s.itemOrdinal === item.ordinal && s.kind === 'prelim');
      assert.equal(segs[at - 1].kind, 'intro');
      assert.equal(segs[at - 1].itemOrdinal, item.ordinal);
    }
  }
});
