import type { ItemPlan, Mishap, Placement, PlacementDraw } from './types.ts';
import type { CeremonyScene, Rite, Segment, StageDirection } from './timeline.ts';
// Show engine: steps a Segment[] with bythfod's rhythm (fades wrap ITEMS, not
// segments). Pure module — no DOM/audio/network. step() mutates the state
// object and returns effects (data) for main.js to interpret:
//   {type:'music', piece} {type:'silence'} {type:'noise'}
//   {type:'award', itemOrdinal} {type:'speak', itemOrdinal} {type:'announce', itemOrdinal}
//   {type:'recall', itemOrdinal} {type:'bulletin', offstageIdx}
// An item's performances and its verdict are separate runs of segments: other
// items play in between (see timeline.ts).
const FADE_IN = 1.4, FADE_IN_VISUAL = 1.1, FADE_OUT = 1.1, FADE_OUT_VISUAL = 0.9;

/** A data effect: the engine describes what should happen, main.ts does it. */
export type Effect =
  | { type: 'music'; piece: string | undefined }
  | { type: 'silence' }
  | { type: 'noise' }
  /** The announcer introduces this item aloud. */
  | { type: 'announce'; itemOrdinal: number }
  /** The announcer calls an earlier item back for its verdict. */
  | { type: 'recall'; itemOrdinal: number }
  /** The announcer reads an off-stage result; it joins the winners list. */
  | { type: 'bulletin'; offstageIdx: number }
  /** The hosts call the hidden winner by pseudonym. */
  | { type: 'summon'; itemOrdinal: number; call: number }
  /** A ceremony scene begins: the hosts say its line, if it has one. */
  | { type: 'scene'; scene: CeremonyScene; itemOrdinal: number }
  /** The hosts say who got through the preliminary round. */
  | { type: 'prelim'; itemOrdinal: number }
  /** Something went wrong and the hosts explain it. */
  | { type: 'mishap'; mishap: Mishap['kind']; itemOrdinal: number; entrantIdx: number }
  /** A beat of the opening or the closing: the hosts say its line. */
  | { type: 'rite'; rite: Rite; honourIdx: number | undefined }
  /** Record this item's results — main.ts calls sandbox.award(). */
  | { type: 'award'; itemOrdinal: number }
  /** Ask for jury lines for this item; they arrive via setJuryLines(). */
  | { type: 'speak'; itemOrdinal: number };

/** The show's mutable state. Advanced only through step() and the verbs below. */
export interface EngineState {
  segments: Segment[];
  itemsByOrdinal: Record<number, ItemPlan>;
  cursor: number;
  phase: 'idle' | 'fade-in' | 'segment' | 'fade-out' | 'done';
  timer: number;
  speed: number;
  paused: boolean;
  started: boolean;
  overlay: number;
  lines: string[];
  lineIdx: number;
  lineClock: number;
}

export const PLACE_LABELS = {
  mencion: 'Mención', 3: '3ydd · Tercer premio', 2: '2il · Segundo premio', 1: '1af · Primer premio',
};
const AWARD_ORDER: Placement[] = ['mencion', '3', '2', '1']; // ascending drama

function awardOrderFor(item: ItemPlan): Placement[] {
  if (!item) return [];
  const { placements } = item;
  if (placements === 'desierto') return [];
  // First prize is always announced, if only to say that nobody won it.
  return AWARD_ORDER.filter(pl => pl === '1' || placements.some(p => p.placement === pl));
}

export function createEngine(
  segments: Segment[],
  { itemsByOrdinal = {} }: { itemsByOrdinal?: Record<number, ItemPlan> } = {},
): EngineState {
  return {
    segments, itemsByOrdinal,
    cursor: 0, phase: 'idle', timer: 0,
    speed: 1, paused: false, started: false, overlay: 1,
    lines: [], lineIdx: 0, lineClock: 0,
  };
}

/** The current segment. Callers only reach this while the cursor is in range. */
const seg = (st: EngineState): Segment => st.segments[st.cursor] as Segment;

function enterSegment(st: EngineState): Effect[] {
  st.timer = 0;
  st.lines = []; st.lineIdx = 0; st.lineClock = 0;
  const s = seg(st);
  switch (s.kind) {
    case 'intro': return [{ type: 'silence' }, { type: 'announce', itemOrdinal: s.itemOrdinal }];
    case 'bulletin': return [{ type: 'silence' }, { type: 'bulletin', offstageIdx: s.offstageIdx ?? 0 }];
    case 'rite':
      if (!s.rite) return [];
      return [
        { type: 'silence' }, { type: 'rite', rite: s.rite, honourIdx: s.honourIdx },
        ...(s.music ? [{ type: 'music', piece: s.music } as const] : []),
      ];
    case 'summon': return [{ type: 'silence' }, { type: 'summon', itemOrdinal: s.itemOrdinal, call: s.call ?? 1 }];
    case 'prelim': return [{ type: 'silence' }, { type: 'prelim', itemOrdinal: s.itemOrdinal }];
    case 'mishap':
      if (!s.mishap) return [];
      return [{ type: 'silence' }, { type: 'mishap', mishap: s.mishap, itemOrdinal: s.itemOrdinal, entrantIdx: s.entrantIdx ?? 0 }];
    case 'scene': {
      if (!s.scene) return [];
      const fx: Effect[] = [s.music ? { type: 'music', piece: s.music } : { type: 'silence' }];
      // The poet is found: the hall cheers and the result goes on the board, once.
      if (s.scene === 'escort') fx.push({ type: 'noise' }, { type: 'award', itemOrdinal: s.itemOrdinal });
      fx.push({ type: 'scene', scene: s.scene, itemOrdinal: s.itemOrdinal });
      return fx;
    }
    case 'recall': return [{ type: 'silence' }, { type: 'recall', itemOrdinal: s.itemOrdinal }];
    case 'perform': return [{ type: 'music', piece: s.music }];
    case 'applause': return [{ type: 'silence' }, { type: 'noise' }];
    case 'adjudicate': return [{ type: 'silence' }, { type: 'speak', itemOrdinal: s.itemOrdinal }];
    case 'award':
      st.lines = awardLines(st.itemsByOrdinal[s.itemOrdinal]);
      return [{ type: 'award', itemOrdinal: s.itemOrdinal }];
    default: return [];
  }
}

function awardLines(item: ItemPlan): string[] {
  if (!item) return [];
  if (item.placements === 'desierto') {
    return ['El jurado declara el premio DESIERTO — neb yn deilwng.'];
  }
  const byKey = Object.fromEntries(item.entrants.map(e => [e.key, e.displayName]));
  const drawn: PlacementDraw[] = item.placements;
  return awardOrderFor(item).map(place => {
    const names = drawn.filter(p => p.placement === place).map(p => byKey[p.entrantKey]);
    if (!names.length) return `${PLACE_LABELS[place]}: desierto, neb yn deilwng`;
    return `${PLACE_LABELS[place]}${names.length > 1 && place !== 'mencion' ? ', compartido' : ''}: ${names.join(' y ')}`;
  });
}

export function start(st: EngineState): Effect[] {
  st.started = true; st.phase = 'fade-in'; st.cursor = 0;
  st.timer = 0; st.overlay = 1;
  return [];
}

export function pause(st: EngineState): Effect[] { st.paused = true; return [{ type: 'silence' }]; }
export function play(st: EngineState): Effect[] { st.paused = false; return []; }
export function setSpeed(st: EngineState, speed: number): Effect[] { st.speed = speed; return []; }

export function step(st: EngineState, dtReal: number): Effect[] {
  if (!st.started || st.paused || st.phase === 'done' || st.phase === 'idle') return [];
  const dt = dtReal * st.speed;
  st.timer += dt;

  if (st.phase === 'fade-in') {
    st.overlay = Math.max(0, 1 - st.timer / FADE_IN_VISUAL);
    if (st.timer > FADE_IN) { st.phase = 'segment'; return enterSegment(st); }
    return [];
  }

  if (st.phase === 'segment') {
    st.overlay = 0;
    tickJuryLines(st, dt);
    const s = seg(st);
    if (st.timer > s.dur) {
      const next = st.segments[st.cursor + 1];
      if (next && next.itemOrdinal === s.itemOrdinal) {
        st.cursor += 1;
        return enterSegment(st);
      }
      st.phase = 'fade-out'; st.timer = 0;
      return [{ type: 'silence' }];
    }
    return [];
  }

  if (st.phase === 'fade-out') {
    st.overlay = Math.min(1, st.timer / FADE_OUT_VISUAL);
    if (st.timer > FADE_OUT) {
      if (st.cursor + 1 >= st.segments.length) {
        st.phase = 'done'; st.overlay = 1;
        return [{ type: 'silence' }];
      }
      st.cursor += 1; st.phase = 'fade-in'; st.timer = 0; st.overlay = 1;
      return [];
    }
    return [];
  }
  return [];
}

/** Seconds the current jury line has: results get equal shares, feedback goes by length. */
export function lineDuration(st: EngineState): number {
  const { dur, kind } = seg(st);
  if (kind !== 'adjudicate') return dur / Math.max(1, st.lines.length);
  // The constant leaves short lines a moment to be read.
  const weight = (line = '') => line.length + 12;
  const total = st.lines.reduce((sum, line) => sum + weight(line), 0);
  return total ? dur * weight(st.lines[st.lineIdx]) / total : dur;
}

function tickJuryLines(st: EngineState, dt: number): Effect[] {
  const s = seg(st);
  if ((s.kind !== 'adjudicate' && s.kind !== 'award') || st.lines.length === 0) return [];
  st.lineClock += dt;
  if (st.lineClock > lineDuration(st) && st.lineIdx < st.lines.length - 1) {
    st.lineIdx += 1; st.lineClock = 0;
  }
  return [];
}

/** Feed adjudication lines (from a FeedbackGenerator) into the current segment. */
export function setJuryLines(st: EngineState, lines: string[]): Effect[] {
  if (seg(st)?.kind === 'adjudicate') { st.lines = lines; st.lineIdx = 0; st.lineClock = 0; }
  return [];
}

export function skipItem(st: EngineState): Effect[] {
  if (!st.started || st.phase === 'done') return [];
  const ord = seg(st).itemOrdinal;
  let i = st.cursor;
  while (i + 1 < st.segments.length && st.segments[i + 1].itemOrdinal === ord) i += 1;
  st.cursor = i;
  st.phase = 'fade-out'; st.timer = 0;
  return [{ type: 'silence' }];
}

export function skipSegment(st: EngineState): Effect[] {
  if (st.phase !== 'segment') return [];
  st.timer = seg(st).dur + 0.001;
  return [{ type: 'silence' }];
}

export function jumpTo(st: EngineState, ordinal: number): Effect[] {
  const idx = st.segments.findIndex(s => s.itemOrdinal === ordinal);
  if (idx < 0) return [];
  st.started = true;
  st.cursor = idx; st.phase = 'fade-in'; st.timer = 0; st.overlay = 1;
  return [{ type: 'silence' }];
}

// ── Derived render states ──────────────────────────────────────────────────

/**
 * What the stage renderer needs for the current frame. Declared explicitly
 * because the award fields exist only on the award segment, and inference
 * would otherwise produce a union the caller cannot read them from.
 */
export interface StageView {
  actType: string;
  phase: string;
  overlay: number;
  n: number;
  spotMode: string;
  actT: number;
  banner?: string | null;
  awardOrder?: Placement[];
  awardLineIdx?: number;
  /** Ceremonies only: which scene the standing set shows. */
  scene?: StageDirection['scene'];
}

export function stageState(st: EngineState): StageView {
  const s = seg(st);
  const base = { actType: '', phase: 'idle', overlay: st.overlay, banner: null, spotMode: 'center', n: 1, actT: 0 };
  if (!st.started || st.phase === 'done' || st.phase === 'idle') return { ...base, overlay: 1 };
  if (st.phase === 'fade-in' || st.phase === 'fade-out' || !s) return base;

  const stage = s.stage;
  // A ceremony keeps one set on stage: every view of it says which scene it is in.
  if (stage.scene) {
    const phase = s.kind === 'applause' ? 'applause' : s.kind === 'summon' ? 'announcing' : 'performing';
    // The hall goes dark while a spotlight looks for the winner.
    const overlay = s.kind === 'summon' ? 0.45 : 0;
    return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase, overlay, actT: st.timer, scene: stage.scene };
  }
  switch (s.kind) {
    case 'rite':
      return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase: s.music ? 'performing' : 'announcing', overlay: 0, actT: st.timer };
    case 'mishap':
      // With a dead microphone the performer is already up there, and stays for the act.
      return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase: s.mishap === 'mic' ? 'performing' : 'announcing', overlay: 0, actT: st.timer };
    case 'intro':
    case 'bulletin':
    case 'prelim':
    case 'summon':
    case 'recall':
      return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase: 'announcing', overlay: 0 };
    case 'perform':
      return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase: 'performing', banner: s.banner, overlay: 0, actT: st.timer };
    case 'applause':
      return { ...base, actType: stage.actType, n: stage.n, spotMode: stage.spotMode, phase: 'applause', overlay: 0, actT: st.timer };
    case 'adjudicate':
      // Empty, darkened stage — the house lights go down while the jury speaks
      // (eases to 0.6 over the first half-second of the segment).
      return { ...base, actType: 'empty', n: 0, spotMode: 'center', phase: 'performing', overlay: Math.min(0.6, st.timer * 1.2) };
    case 'award':
      // The jury reads results from the table: the stage stays shut (dark,
      // empty, no action). awardOrder/awardLineIdx drive the caption that
      // names each winner as they are announced (mención → 3 → 2 → 1).
      return {
        ...base, actType: 'empty', n: 0, spotMode: 'center', phase: 'performing',
        banner: s.banner, overlay: 0.6, actT: st.timer,
        awardOrder: awardOrderFor(st.itemsByOrdinal[s.itemOrdinal]),
        awardLineIdx: st.lineIdx,
      };
    default:
      return base;
  }
}

export function juryState(st: EngineState) {
  const off = { mode: 'off', line: '', lineT: 0 };
  if (!st.started || st.phase !== 'segment') return off;
  const s = seg(st);
  const line = st.lines[st.lineIdx] ?? '';
  switch (s.kind) {
    case 'intro': case 'bulletin': case 'recall': case 'perform': case 'applause': case 'mishap': case 'prelim': case 'scene':
      return { mode: 'listening', line: '', lineT: 0 };
    case 'adjudicate':
      return { mode: 'speaking', line, lineT: st.lineClock };
    case 'award':
      return { mode: 'announcing', line, lineT: st.lineClock };
    default: return off;
  }
}

export function positionState(st: EngineState) {
  const s = seg(st);
  if (!s) return { itemOrdinal: null, nextItemOrdinal: null, segKind: null, sessionId: null, done: st.phase === 'done' };
  // What takes the stage next, not whose verdict is read next.
  let next: number | null = null;
  for (let i = st.cursor + 1; i < st.segments.length; i++) {
    if (st.segments[i].kind === 'intro' && st.segments[i].itemOrdinal !== s.itemOrdinal) { next = st.segments[i].itemOrdinal; break; }
  }
  return { itemOrdinal: s.itemOrdinal, nextItemOrdinal: next, segKind: s.kind, sessionId: s.sessionId, done: st.phase === 'done' };
}

/** Items that have performed and are still waiting for their verdict, oldest first. */
export function deliberating(st: EngineState): number[] {
  if (!st.started || st.phase === 'done') return [];
  const waiting = new Set<number>();
  for (const s of st.segments.slice(0, st.cursor)) {
    if (s.kind === 'perform') waiting.add(s.itemOrdinal);
    else if (s.kind === 'adjudicate') waiting.delete(s.itemOrdinal);
  }
  // The item on air is either still performing or being judged right now.
  waiting.delete(seg(st).itemOrdinal);
  return [...waiting];
}
