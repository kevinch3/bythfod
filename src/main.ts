// Bootstrap + effect interpreter: the only file that touches DOM, audio,
// network AND the engine. The engine emits data effects; this file gives
// them consequences (synth pieces, API awards, jury lines).
import { CONFIG } from './config.ts';
import type { DayPlan, ItemPlan } from './core/types.ts';
import type { Announcement } from './core/announce.ts';
import type { CeremonyScene, Rite, Segment } from './core/timeline.ts';
import type { Sandbox } from './api/sandbox.ts';
import { PROGRAM } from './core/program.ts';
import { generateDayPlan } from './core/roster.ts';
import { buildTimeline, INTERVAL, OPENING } from './core/timeline.ts';
import { makeRng } from './core/rng.ts';
import * as E from './core/engine.ts';
import { TemplateFeedbackGenerator, generateWithTimeout } from './core/feedback.ts';
import { Synth } from './render/synth.ts';
import { HYMNS } from './render/hymns.ts';
import { MUSIC, notesUsed, SONGS, SPEECH_LANG } from './render/music.ts';
import { announcement, mishapLine, offstageResult, prelimLine, riteLine, sceneLine, summonLine, verdictCall } from './core/announce.ts';
import { Captions } from './render/captions.ts';
import { StageRend } from './render/stage.ts';
import { JuryRend, judgeFor } from './render/jury.ts';
import { BoardRend } from './render/board.ts';
import { Hud } from './render/hud.ts';

const synth = new Synth();
// index.html always provides these; assert-public-build.mjs fails the build if
// the entry page loses its structure.
const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const stageRend = new StageRend($('stage'));
const juryRend = new JuryRend($('jury'));
const board = new BoardRend(document.body);
const captions = new Captions($('captions'));
synth.onCaptions = (cues, lang) => captions.show(cues, lang);
const feedbackGen = new TemplateFeedbackGenerator();
const paneJury = $('pane-jury');

let plan: DayPlan | null = null;
let itemsByOrdinal: Record<number, ItemPlan> = {};
let engine = E.createEngine([], {});
let speakNonce = 0;
let sandbox: Sandbox | null = null; // wired by Connect & Prepare (online mode)

function setupPlan(seed: number): DayPlan {
  plan = generateDayPlan(PROGRAM, seed, { compPrefix: CONFIG.COMP_PREFIX, year: CONFIG.SIM_YEAR });
  itemsByOrdinal = Object.fromEntries(plan.sessions.flatMap(s => s.items).map(i => [i.ordinal, i]));
  engine = E.createEngine(buildTimeline(plan), { itemsByOrdinal });
  hud.buildProgram(plan);
  board.setHeader(`${PROGRAM.festival} ${CONFIG.SIM_YEAR}, simulación (seed ${seed})`);
  board.reset();
  return plan;
}

// ── Effect interpreter ─────────────────────────────────────────────────────

function interpret(effects: E.Effect[]): void {
  for (const fx of effects) {
    switch (fx.type) {
      case 'music': {
        // Effects are interpreted as the engine enters a segment, so the cursor
        // is on the item being performed.
        const item = itemsByOrdinal[engine.segments[engine.cursor]?.itemOrdinal ?? -1];
        if (fx.piece) MUSIC[fx.piece]?.(synth, item?.program.language);
        break;
      }
      case 'silence':
        synth.silence();
        // Pausing silences too, but the caption should stay to be read.
        if (!engine.paused) captions.clear();
        break;
      case 'noise':
        synth.applause(5.5);
        captions.show([{ at: 0, end: 2.5, text: '[Aplausos]' }], 'es');
        break;
      case 'announce': handleAnnounce(fx.itemOrdinal, announcement); break;
      case 'recall': handleAnnounce(fx.itemOrdinal, verdictCall); break;
      case 'bulletin': handleBulletin(fx.offstageIdx); break;
      case 'rite': handleRite(fx.rite, fx.honourIdx); break;
      case 'summon': {
        // The main prize is called by pseudonym; any other winner, once by name.
        const winner = itemsByOrdinal[fx.itemOrdinal]?.entrants[0];
        if (winner) hostSays(summonLine(winner.pseudonym ?? winner.displayName, fx.call, !winner.pseudonym));
        break;
      }
      case 'scene': {
        const item = itemsByOrdinal[fx.itemOrdinal];
        const line = item && sceneLine(fx.scene, item);
        if (line) hostSays(line);
        break;
      }
      case 'prelim': handleAnnounce(fx.itemOrdinal, prelimLine); break;
      case 'mishap': {
        const item = itemsByOrdinal[fx.itemOrdinal];
        const name = item?.entrants[fx.entrantIdx]?.displayName;
        if (!item || !name) break;
        if (fx.mishap === 'mic' && engine.speed <= 1) synth.micTrouble();
        hostSays(mishapLine(fx.mishap, name, item.program.language));
        break;
      }
      case 'speak': handleSpeak(fx.itemOrdinal); break;
      case 'award': handleAward(fx.itemOrdinal); break;
    }
  }
}

function handleAnnounce(ordinal: number, line: (item: ItemPlan) => Announcement): void {
  const item = itemsByOrdinal[ordinal];
  if (item) hostSays(line(item));
}

/** One host has the Spanish lines and the other the Welsh. */
function hostSays({ text, lang }: Announcement): void {
  const seg = engine.segments[engine.cursor];
  synth.say(text, {
    lang: SPEECH_LANG[lang],
    voice: lang === 'cy' ? 'hostCy' : 'hostEs',
    // Leave a breath before whatever comes next.
    ...(seg && { fit: Math.max(1, seg.dur - 0.4) }),
    // Faster than real time only the captions can keep up.
    aloud: engine.speed <= 1,
  });
}

function handleRite(rite: Rite, honourIdx?: number): void {
  const line = plan && riteLine(rite, plan, honourIdx);
  if (line) hostSays(line);
}

function handleBulletin(offstageIdx: number): void {
  const result = plan?.offstage[offstageIdx];
  if (!result) return;
  // Decided by the sim, not the API: these go to the board in both modes.
  board.addOffstage(result);
  hud.markOffstageRead(result.comp, !result.prizes.length);
  hostSays(offstageResult(result));
}

function handleSpeak(ordinal: number): void {
  const item = itemsByOrdinal[ordinal];
  if (!item) return;
  const rng = makeRng((plan as DayPlan).seed).split('feedback').split(`item${ordinal}`).split(`n${speakNonce++}`);
  generateWithTimeout(feedbackGen, { item, rng }, CONFIG.FEEDBACK_TIMEOUT_MS, 'Diolch yn fawr — da iawn pawb.')
    .then(lines => E.setJuryLines(engine, lines));
}

function handleAward(ordinal: number): void {
  const item = itemsByOrdinal[ordinal];
  if (!item) return;
  hud.markAwarded(ordinal, item.placements === 'desierto');
  if (sandbox) {
    // Online: the poller adds board rows only once the API confirms them.
    sandbox.award(item).catch(err => hud.setSub(`Error de la API: ${err.message}`));
  } else if (item.placements !== 'desierto') {
    // Last prize first, so the first prize ends on top and in the footer.
    for (const p of item.placements.slice().reverse()) {
      board.addWinner({
        workId: p.entrantKey,
        placement: p.placement,
        displayName: item.entrants.find(e => e.key === p.entrantKey)?.displayName ?? '',
        item,
      });
    }
    if (!item.placements.some(p => p.placement === '1')) board.addWithheld(item);
  }
}

// ── HUD handlers ───────────────────────────────────────────────────────────

const hud = new Hud({
  onPlayPause() {
    if (!engine.started) begin(() => E.start(engine));
    else if (engine.paused) interpret(E.play(engine));
    else interpret(E.pause(engine));
  },
  onSpeed() {
    const i = CONFIG.SPEEDS.indexOf(engine.speed as (typeof CONFIG.SPEEDS)[number]);
    E.setSpeed(engine, CONFIG.SPEEDS[(i + 1) % CONFIG.SPEEDS.length] as number);
  },
  onJump(ordinal: number) { begin(() => E.jumpTo(engine, ordinal)); },
  onCaptions() { return captions.toggle(); },
  onVolume(v: number) { synth.setVol(v); },
  onStart({ seed }) {
    setupPlan(seed);
    hud.hideSetup();
    begin(() => E.start(engine));
  },
  async onConnect(values) {
    try {
      // Single entry point to the online path; absent from the static build.
      const { connect } = await import('./api/connect.ts');
      sandbox = await connect({
        values, config: CONFIG, plan: setupPlan(values.seed), board,
        log: m => hud.log(m),
        setStatus: (t: string) => { $('b-status').textContent = t; },
        getPosition: () => E.positionState(engine),
      });
      hud.hideSetup();
      begin(() => E.start(engine));
    } catch (err) {
      hud.log(`✘ ${err instanceof Error ? err.message : String(err)}`);
      hud.log('  ¿API corriendo en :3000? ¿CORS_ORIGIN incluye este origen?');
    }
  },
});

// Every way into the show passes through here. The first call must come from
// a user gesture: it creates the audio context, then holds the show until the
// first instrument has loaded (or boot() gives up waiting).
let starting = false;
async function begin(run: () => E.Effect[]): Promise<void> {
  if (starting) return;
  if (!synth.ready) {
    starting = true;
    hud.setSub('Llwytho… cargando sonidos');
    const sampled = await synth.boot(notesUsed());
    starting = false;
    if (!sampled) console.warn('bythfod: instrument samples not loaded yet — starting without them');
  }
  interpret(run());
}

// ── Main loop ──────────────────────────────────────────────────────────────

setupPlan(CONFIG.DEFAULT_SEED);
hud.showSetup();

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  interpret(E.step(engine, dt));
  if (!engine.paused) captions.tick(dt * engine.speed);

  const sSt = E.stageState(engine);
  const jSt = E.juryState(engine);
  const pos = E.positionState(engine);

  stageRend.render(sSt);
  juryRend.render(jSt);
  voiceJury(jSt);
  paneJury.classList.toggle('live', jSt.mode === 'speaking' || jSt.mode === 'announcing');
  hud.update(pos, engine);
  updateDeliberating();
  if (engine.started) {
    board.setNext(pos.nextItemOrdinal == null ? undefined : itemsByOrdinal[pos.nextItemOrdinal]);
  }

  const item = pos.itemOrdinal == null ? undefined : itemsByOrdinal[pos.itemOrdinal];
  if (item && pos.segKind && engine.started) {
    updateSubtitles(pos, item);
    updateAwardCaption(pos, sSt, item);
  } else if (engine.started) {
    updateRite();
  }
  requestAnimationFrame(loop);
}

// The jury's lines are already on its card, so they are voiced but not captioned.
let prevJuryLine = '';
function voiceJury({ mode, line }: ReturnType<typeof E.juryState>): void {
  const key = line ? `${engine.cursor}:${engine.lineIdx}:${line}` : '';
  if (key === prevJuryLine) return;
  prevJuryLine = key;
  if (!key || engine.speed > 1 || engine.paused) return;
  synth.say(line, { voice: 'judge', captions: false, rate: mode === 'announcing' ? 0.9 : 1, fit: Math.max(1, E.lineDuration(engine) - 0.3) });
}

// The competitions whose jury is still writing: a line under the channel bug,
// and a mark in the programme.
let prevPending = '';
const $deliberating = $('deliberating');
function updateDeliberating(): void {
  const ordinals = E.deliberating(engine);
  const key = ordinals.join();
  if (key === prevPending) return;
  prevPending = key;
  $deliberating.hidden = !ordinals.length;
  $('deliberating-list').textContent = ordinals.map(o => `Comp. ${itemsByOrdinal[o]?.program.comp}`).join(', ');
  hud.markDeliberating(ordinals);
}

// The opening, the closing and the hymns have no programme item: their captions come from the plan.
function updateRite(): void {
  const seg = engine.segments[engine.cursor];
  if (!plan || !seg) return;
  const key = `rite:${engine.cursor}`;
  if (key === prevSegKey) return;
  prevSegKey = key;
  const opening = seg.itemOrdinal === OPENING;
  hud.setName(opening ? 'Agoriad, apertura' : seg.itemOrdinal === INTERVAL ? 'Canu emynau, canta toda la sala' : 'Diweddglo, cierre');
  hud.setSub(PROGRAM.edition);
  $lt.hidden = !seg.rite;
  if (!seg.rite) return;
  const honour = plan.honours[seg.honourIdx ?? -1];
  const hymn = HYMNS[seg.music ?? ''];
  const [tag, name, info] = {
    welcome: ['Croeso', PROGRAM.festival, PROGRAM.venue],
    tribute: ['Preside', plan.president.name, plan.president.tribute],
    honour: ['Premio', honour?.name ?? '', `${honour?.title}. Ganó la Comp. ${honour?.comp}: ${honour?.compLabel}`],
    hymn: ['Emyn', hymn?.title ?? '', `Himno galés. ${hymn?.author}`],
    farewell: ['Diolch', 'Hasta el próximo eisteddfod', PROGRAM.venue],
    anthem: opening
      ? ['Himno', 'Himno Nacional Argentino', 'Vicente López y Planes y Blas Parera, 1813']
      : ['Himno', 'Hen Wlad Fy Nhadau', 'Himno galés. Evan James y James James, 1856'],
  }[seg.rite] as [string, string, string];
  $('lt-tag').textContent = tag;
  $('lt-name').textContent = name;
  $('lt-info').textContent = info;
}

/** What the strip under the stage says during each ceremony scene. */
const SCENE_SUBS: Record<CeremonyScene, string> = {
  court: 'Gorsedd: entra el círculo bárdico',
  sword: 'Seremoni y cleddyf, la ceremonia de la espada',
  verdict: 'Beirniadaeth: el jurado lee su veredicto',
  escort: 'La osgordd va a buscar a quien ganó',
  poem: 'Se lee el poema ganador',
  song: 'Cân y cadeirio, canción de homenaje',
  flowers: 'Dawns y blodau, la danza de las flores',
  gift: 'Rhodd, un recuerdo para quien ganó',
};

let prevSegKey = '';
function updateSubtitles(pos: ReturnType<typeof E.positionState>, item: ItemPlan): void {
  const seg = engine.segments[engine.cursor];
  const key = `${pos.itemOrdinal}:${pos.segKind}:${seg?.entrantIdx ?? seg?.call ?? seg?.scene ?? '-'}`;
  if (key === prevSegKey) return;
  prevSegKey = key;
  juryRend.setJudge(judgeFor(item.program.kind));
  updateLowerThird(pos, item, seg);
  hud.setName(item.program.kind === 'ceremony' ? item.program.label : `Comp. ${item.program.comp}: ${item.program.label}`);
  const SUBS = {
    intro: `Cyflwyniad, presentación: ${item.entrants.length} participante(s)`,
    perform: () => {
      const seg = engine.segments[engine.cursor];
      return `En escena: ${item.entrants[seg?.entrantIdx ?? 0]?.displayName ?? ''}`;
    },
    applause: 'Cymeradwyaeth, aplausos',
    rite: '',
    bulletin: 'Mientras se acomodan: resultados fuera de escena',
    recall: 'El jurado tiene su veredicto',
    adjudicate: 'Beirniadaeth: habla el jurado',
    award: 'Gwobrau, entrega de premios',
    prelim: 'Rhagbrawf, resultado de la preliminar',
    mishap: 'Un pequeño imprevisto',
    summon: 'Se busca a quien ganó, en algún lugar de la sala',
    scene: () => SCENE_SUBS[engine.segments[engine.cursor]?.scene ?? 'court'],
  };
  const sub = pos.segKind == null ? undefined : SUBS[pos.segKind];
  hud.setSub(typeof sub === 'function' ? sub() : sub ?? '');
}

// Broadcast-style caption on the stage: who is performing right now, or which
// earlier competition is being judged.
const $lt = $('lower-third');
function updateLowerThird(
  pos: ReturnType<typeof E.positionState>,
  item: ItemPlan,
  seg: Segment | undefined,
): void {
  const show = ['perform', 'scene', 'summon', 'prelim', 'mishap', 'bulletin', 'recall', 'adjudicate'].includes(pos.segKind ?? '');
  $lt.hidden = !show;
  if (!show) return;

  if (pos.segKind === 'summon') {
    const poet = item.entrants[0];
    $('lt-tag').textContent = 'Llamado';
    $('lt-name').textContent = poet?.pseudonym ? `«${poet.pseudonym}»` : poet?.displayName ?? '';
    $('lt-info').textContent = poet?.pseudonym
      ? `${['Primer', 'Segundo', 'Tercer'][(seg?.call ?? 1) - 1]} llamado`
      : item.program.label;
    return;
  }

  if (pos.segKind === 'scene') {
    const poet = item.entrants[0];
    const hymn = HYMNS[seg?.music ?? ''];
    const scene = seg?.scene ?? 'court';
    const [tag, name, info] = ({
      court: ['Gorsedd', item.program.label, 'Entra el círculo bárdico'],
      sword: ['Cleddyf', '¿Hay paz?', 'La espada nunca se desenvaina del todo'],
      verdict: ['Beirniadaeth', 'Veredicto del jurado', item.program.piece ?? ''],
      escort: ['Bardd', poet?.displayName ?? '', `De ${poet?.hometown ?? ''}${poet?.pseudonym ? `. Ganó con el seudónimo «${poet.pseudonym}»` : ''}`],
      poem: ['Cerdd', item.verses?.[0] ?? '', `Poema de ${poet?.displayName ?? ''}`],
      song: ['Teyrnged', hymn?.title ?? '', `Himno galés. ${hymn?.author ?? ''}`],
      flowers: ['Dawns y Blodau', 'Danza de las flores', `En honor de ${poet?.displayName ?? ''}`],
      gift: ['Rhodd', poet?.displayName ?? '', 'Recibe un recuerdo de la comisión'],
    } satisfies Record<CeremonyScene, [string, string, string]>)[scene];
    $('lt-tag').textContent = tag;
    $('lt-name').textContent = name;
    $('lt-info').textContent = info;
    return;
  }

  if (pos.segKind === 'bulletin') {
    const result = plan?.offstage[seg?.offstageIdx ?? -1];
    if (!result) { $lt.hidden = true; return; }
    const first = result.prizes.find(p => p.placement === '1');
    $('lt-tag').textContent = result.label;
    $('lt-name').textContent = first ? first.name : 'Premio desierto';
    $('lt-info').textContent = (first ? `Primer premio, «${first.pseudonym}». ` : '')
      + `Comp. ${result.comp}: «${result.theme}», ${result.works} trabajos`;
    return;
  }

  if (pos.segKind === 'recall' || pos.segKind === 'adjudicate') {
    $('lt-tag').textContent = 'Veredicto';
    $('lt-name').textContent = `Comp. ${item.program.comp}: ${item.program.label}`;
    $('lt-info').textContent = item.entrants.filter(e => !e.absent).map(e => e.displayName).join(', ');
    return;
  }

  if (pos.segKind === 'prelim') {
    $('lt-tag').textContent = 'Preliminar';
    $('lt-name').textContent = `Pasan ${item.entrants.length} de ${item.prelim?.heard}`;
    $('lt-info').textContent = item.entrants.map(e => e.displayName).join(', ');
    return;
  }

  if (pos.segKind === 'mishap' && seg?.mishap) {
    $('lt-tag').textContent = 'Imprevisto';
    $('lt-name').textContent = item.entrants[seg.entrantIdx ?? 0]?.displayName ?? '';
    $('lt-info').textContent = {
      absent: 'No se presenta', mic: 'Falla el micrófono', late: 'Viene en camino: actúa al final',
    }[seg.mishap];
    return;
  }

  const entrant = item.entrants[seg?.entrantIdx ?? 0];
  if (!entrant) { $lt.hidden = true; return; }
  $('lt-tag').textContent = 'En escena';
  $('lt-name').textContent = entrant.displayName;
  const parts = [];
  const piece = SONGS[seg?.music ?? ''] ?? item.program.piece;
  if (piece) parts.push(`«${piece}»`);
  if (entrant.members) parts.push(`${entrant.members} integrantes`);
  parts.push(`participante ${(seg?.entrantIdx ?? 0) + 1} de ${item.entrants.length}`);
  $('lt-info').textContent = parts.join(', ');
}

// While the jury reads the results over a shut stage, the lower third names
// each winner in sync with the announcement (engine's awardLineIdx).
let prevAwardKey = '';
function updateAwardCaption(
  pos: ReturnType<typeof E.positionState>,
  sSt: ReturnType<typeof E.stageState>,
  item: ItemPlan,
): void {
  if (pos.segKind !== 'award' || !sSt.awardOrder?.length) return;
  const idx = Math.min(sSt.awardLineIdx ?? 0, sSt.awardOrder.length - 1);
  const key = `${pos.itemOrdinal}:aw${idx}`;
  if (key === prevAwardKey) return;
  prevAwardKey = key;
  const place = sSt.awardOrder[idx];
  const placed = Array.isArray(item.placements) ? item.placements.filter(p => p.placement === place) : [];
  const names = placed.flatMap(p => item.entrants.find(e => e.key === p.entrantKey)?.displayName ?? []);
  if (!place) return;
  $lt.hidden = false;
  $('lt-tag').textContent = 'Gwobr';
  $('lt-name').textContent = names.length ? names.join(' y ') : 'Desierto';
  $('lt-info').textContent = (E.PLACE_LABELS[place] ?? place) + (names.length > 1 && place !== 'mencion' ? ', compartido' : '');
}

requestAnimationFrame(loop);
