import { test } from 'node:test';
import assert from 'node:assert/strict';
import { announcement, mishapLine, offstageResult, prelimLine, sceneLine, summonLine, verdictCall } from '../src/core/announce.ts';
import { PROGRAM } from '../src/core/program.ts';
import { generateDayPlan } from '../src/core/roster.ts';
import { createEngine, start, step } from '../src/core/engine.ts';
import { buildTimeline } from '../src/core/timeline.ts';

const plan = generateDayPlan(PROGRAM, 42);
const items = plan.sessions.flatMap(s => s.items);

test('a competition is announced by number and title, in its own language', () => {
  const es = items.find(i => i.program.language === 'es' && i.program.comp != null);
  const cy = items.find(i => i.program.language === 'cy' && i.program.comp != null);
  assert.deepEqual(announcement(es), { text: `Competencia ${es.program.comp}. ${es.program.label}.`, lang: 'es' });
  assert.deepEqual(announcement(cy), { text: `Cystadleuaeth ${cy.program.comp}. ${cy.program.label}.`, lang: 'cy' });
});

test('a ceremony has no number to read out', () => {
  const cer = items.find(i => i.program.kind === 'ceremony');
  assert.equal(announcement(cer).text, `${cer.program.label}.`);
});

test('the engine asks for an announcement as each item is introduced', () => {
  const st = createEngine(buildTimeline(plan));
  start(st);
  const first = st.segments.find(s => s.kind === 'intro');
  st.cursor = st.segments.indexOf(first);
  const fx = [];
  for (let t = 0; t < 2; t += 0.1) fx.push(...step(st, 0.1));
  assert.deepEqual(fx.filter(e => e.type === 'announce'), [{ type: 'announce', itemOrdinal: first.itemOrdinal }]);
});

test('a verdict is called by number, in the language of its competition', () => {
  const es = items.find(i => i.program.language === 'es' && i.program.comp != null);
  const cy = items.find(i => i.program.language === 'cy' && i.program.comp != null);
  assert.deepEqual(verdictCall(es), { text: `Veredicto de la competencia ${es.program.comp}.`, lang: 'es' });
  assert.deepEqual(verdictCall(cy), { text: `Beirniadaeth cystadleuaeth ${cy.program.comp}.`, lang: 'cy' });
});

test('an off-stage result names the first prize, or says it was withheld', () => {
  const base = { comp: 80, label: 'Tejido', theme: 'x', language: 'es', works: 3 };
  const prizes = [{ placement: '1', pseudonym: 'Bruma', name: 'Nia Pugh' }];
  assert.equal(offstageResult({ ...base, prizes }).text, 'Competencia 80, Tejido. Primer premio para Bruma, que es Nia Pugh.');
  assert.equal(offstageResult({ ...base, prizes: [] }).text, 'Competencia 80, Tejido. Premio desierto.');
});

test('each call for the hidden winner is worded differently and never gives the name away', () => {
  const lines = [1, 2, 3].map(call => summonLine('Bruma', call).text);
  assert.equal(new Set(lines).size, 3);
  for (const l of lines) assert.match(l, /«Bruma»/);
});

test('every mishap has a line in both languages', () => {
  for (const kind of ['absent', 'mic', 'late']) {
    const [es, cy] = ['es', 'cy'].map(lang => mishapLine(kind, 'Nia Pugh', lang));
    assert.notEqual(es.text, cy.text);
    if (kind !== 'mic') for (const l of [es, cy]) assert.match(l.text, /Nia Pugh/);
  }
});

test('the preliminary result says how many were heard and names everyone who got through', () => {
  for (const item of items.filter(i => i.prelim)) {
    const { text, lang } = prelimLine(item);
    assert.equal(lang, item.program.language);
    assert.ok(text.includes(String(item.prelim.heard)));
    for (const e of item.entrants) assert.ok(text.includes(e.displayName));
  }
});

test('scene lines never name a real place and read the chosen verses', () => {
  const item = items.find(i => i.program.ceremony === 'bythfod');
  assert.ok(sceneLine('escort', item).text.includes(item.entrants[0].hometown));
  assert.ok(sceneLine('escort', item).text.includes(item.entrants[0].displayName));
  for (const v of item.verses) assert.ok(sceneLine('poem', item).text.includes(v));
  for (const scene of ['court', 'song', 'flowers']) assert.equal(sceneLine(scene, item), null);
  for (const scene of ['sword', 'verdict', 'escort', 'poem', 'gift']) {
    const { text } = sceneLine(scene, item);
    assert.doesNotMatch(text, /silencio|oraci[oó]n|gweddi|undefined/i, scene);
  }
  assert.doesNotMatch(sceneLine('verdict', item).text, new RegExp(item.entrants[0].displayName));
});

test('the harp winner is called by name', () => {
  const { text } = summonLine('Ana Rees', 1, true);
  assert.ok(text.includes('Ana Rees'));
  assert.ok(!text.includes('«'));
});
