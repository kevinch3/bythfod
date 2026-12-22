// DayPlan → flat Segment[] the engine steps through. Pure module.
// Segment: { kind, itemOrdinal, sessionId, entrantIdx?, dur, stage, music?, banner? }
import { makeRng } from './rng.ts';
import type { DayPlan, Entrant, ItemPlan, Kind, Mishap, Rng } from './types.ts';
import { HYMNS, tuneLength } from '../render/hymns.ts';
import { MUSIC_BY_KIND } from '../render/music.ts';

// Act types the vendored StageRend knows how to build ('empty'/'award' added in M3).
export const STAGE_ACTS = [
  'choir', 'solo', 'duo', 'violin', 'trumpet', 'reciter', 'trio',
  'dancer', 'longways', 'ceremoni', 'announcer', 'president', 'poet', 'empty', 'award',
];

/** What the stage renderer should draw for a segment. */
export interface StageDirection {
  actType: string;
  n: number;
  spotMode: string;
  /** Ceremonies only: which scene the standing set is showing. */
  scene?: CeremonyScene | 'summon' | 'applause';
}

/** The scenes a ceremony is made of, besides the calls for its winner. */
export type CeremonyScene = 'court' | 'sword' | 'verdict' | 'escort' | 'poem' | 'song' | 'flowers' | 'gift';

/** Which scenes each ceremony has, in order. The winner is called between the verdict and the escort. */
export const CEREMONY_SCENES: Record<string, CeremonyScene[]> = {
  bythfod: ['court', 'sword', 'verdict', 'escort', 'poem', 'song', 'flowers', 'gift'],
  delyn: ['court', 'verdict', 'escort', 'poem', 'song', 'gift'],
};

/** How long each scene lasts, in seconds. */
export const SCENE_DUR: Record<CeremonyScene, number> = {
  court: 8, sword: 12, verdict: 14, escort: 14, poem: 14, song: 16, flowers: 14, gift: 6,
};
const CALL_DUR = 5;
const CEREMONY_APPLAUSE = 6;

/** The opening, the closing and the hymns between sessions belong to no programme item; these stand in for one. */
export const OPENING = 0;
export const CLOSING = -1;
export const INTERVAL = -2;

/** The beats of the opening, the intervals and the closing. */
export type Rite = 'welcome' | 'tribute' | 'honour' | 'farewell' | 'anthem' | 'hymn';

/** One beat of the show. `dur` is seconds at speed 1. */
export interface Segment {
  kind: 'intro' | 'bulletin' | 'perform' | 'applause' | 'recall' | 'adjudicate' | 'award' | 'rite' | 'summon' | 'scene' | 'mishap' | 'prelim';
  itemOrdinal: number;
  sessionId: string;
  dur: number;
  stage: StageDirection;
  entrantIdx?: number;
  /** Bulletins only: which of the plan's off-stage results is read. */
  offstageIdx?: number;
  rite?: Rite;
  /** Ceremony scenes only. */
  scene?: CeremonyScene;
  /** Summons only: which call this is, from 1. */
  call?: number;
  /** Mishaps only: what went wrong; `entrantIdx` says to whom. */
  mishap?: Mishap['kind'];
  /** Honour rites only: which of the plan's closing prizes is given. */
  honourIdx?: number;
  music?: string;
  banner?: string;
}

const INSTRUMENTAL_ACT = { violin: 'violin', trumpet: 'trumpet', duo: 'duo' };

function stageFor(kind: Kind, entrant: Entrant, music: string): StageDirection {
  switch (kind) {
    case 'solo': return { actType: 'solo', n: 1, spotMode: 'center' };
    case 'recitacion': return { actType: 'reciter', n: 1, spotMode: 'center' };
    case 'cydadrodd': return { actType: 'choir', n: entrant.members || 4, spotMode: 'choir' };
    case 'coro':
    case 'conjunto':
    case 'parti': return { actType: 'choir', n: entrant.members || 8, spotMode: 'choir' };
    case 'deuawd': return { actType: 'duo', n: 2, spotMode: 'duo' };
    case 'dawns': {
      // Group entrants carry `members`; the sibling branches above default the
      // same way, so a dance entrant without one is drawn as a couple.
      const dancers = entrant.members ?? 2;
      return dancers <= 2
        ? { actType: 'dancer', n: dancers, spotMode: dancers === 2 ? 'duo' : 'center' }
        : { actType: 'longways', n: dancers, spotMode: 'choir' };
    }
    case 'instrumental':
      return { actType: INSTRUMENTAL_ACT[music as keyof typeof INSTRUMENTAL_ACT] ?? 'duo', n: 2, spotMode: 'center' };
    default: return { actType: 'solo', n: 1, spotMode: 'center' };
  }
}

/** No jury keeps a competition waiting for more than this many later items. */
export const MAX_VERDICT_DELAY = 3;
/** The most times a hidden winner is called before standing up. */
export const MAX_CALLS = 3;

/**
 * How many more items go by before this jury is ready (1 to MAX_VERDICT_DELAY).
 *
 * At the 2026 Eisteddfod del Chubut most verdicts came an hour or more after
 * the call, two or three competitions later; a quick one is the exception.
 */
export function verdictDelay(rng: Rng): number {
  return rng.pick([1, 2, 2, 3]);
}

/** A verdict waiting for its gap; `from` and `ready` are positions in the session. */
interface PendingVerdict {
  from: number;
  ready: number;
  segments: Segment[];
}

/**
 * Remove and return the verdicts to read after item `at`: the oldest one that
 * is ready, plus any that cannot wait longer. The last gap of a session clears
 * them all, so nobody goes home without a result.
 */
function takeDue(pending: PendingVerdict[], at: number, isLast: boolean): PendingVerdict[] {
  const oldestReady = pending.find(v => v.ready <= at);
  const due = pending.filter(v => isLast || v === oldestReady || at - v.from >= MAX_VERDICT_DELAY);
  for (const v of due) pending.splice(pending.indexOf(v), 1);
  return due;
}

const HOSTS: StageDirection = { actType: 'announcer', n: 2, spotMode: 'announcer' };

function openingSegments(sessionId: string): Segment[] {
  const base = { itemOrdinal: OPENING, sessionId };
  const choir: StageDirection = { actType: 'choir', n: 12, spotMode: 'choir' };
  const chair: StageDirection = { actType: 'president', n: 1, spotMode: 'center' };
  return [
    { ...base, kind: 'rite', rite: 'welcome', dur: 10, stage: HOSTS },
    { ...base, kind: 'rite', rite: 'anthem', dur: 33, music: 'anthemAr', stage: choir },
    { ...base, kind: 'applause', dur: 4, stage: choir },
    { ...base, kind: 'rite', rite: 'tribute', dur: 12, stage: chair },
    { ...base, kind: 'applause', dur: 4, stage: chair },
  ];
}

function closingSegments(sessionId: string, honours: number): Segment[] {
  const base = { itemOrdinal: CLOSING, sessionId };
  const choir: StageDirection = { actType: 'choir', n: 12, spotMode: 'choir' };
  const prizes = Array.from({ length: honours }, (_, honourIdx): Segment[] => [
    { ...base, kind: 'rite', rite: 'honour', honourIdx, dur: 8, stage: HOSTS },
    { ...base, kind: 'applause', dur: 4, stage: HOSTS },
  ]).flat();
  return [
    ...prizes,
    { ...base, kind: 'rite', rite: 'farewell', dur: 7, stage: HOSTS },
    { ...base, kind: 'rite', rite: 'anthem', dur: 30, music: 'anthemCy', stage: choir },
    { ...base, kind: 'applause', dur: 5.8, stage: choir },
  ];
}

/** The scenes of a ceremony, with the calls for its winner before they are fetched. */
function ceremonySegments(item: ItemPlan, base: { itemOrdinal: number; sessionId: string }, root: Rng): Segment[] {
  const set = (scene: StageDirection['scene']): StageDirection => ({ actType: 'ceremoni', n: 1, spotMode: 'center', scene });
  // Only a pseudonym is known for the main prize: it is called until its owner stands up.
  // Anyone else is called once, by name.
  const calls = item.entrants[0]?.pseudonym ? root.split('summons').int(1, MAX_CALLS) : 1;
  const song = root.split('ceremony').split(`song${item.ordinal}`).pick(Object.keys(HYMNS));
  const music: Partial<Record<CeremonyScene, string>> = { court: 'ceremoni', song, flowers: 'delynnewydd' };
  const out: Segment[] = [];
  for (const scene of CEREMONY_SCENES[item.program.ceremony ?? ''] ?? CEREMONY_SCENES.delyn) {
    if (scene === 'escort') {
      for (let call = 1; call <= calls; call++) out.push({ ...base, kind: 'summon', call, dur: CALL_DUR, stage: set('summon') });
    }
    const piece = music[scene];
    out.push({ ...base, kind: 'scene', scene, dur: SCENE_DUR[scene], stage: set(scene), ...(piece ? { music: piece } : {}) });
  }
  out.push({ ...base, kind: 'applause', dur: CEREMONY_APPLAUSE, stage: set('applause') });
  return out;
}

/** Time for the jury to say something to every entrant, in seconds. */
export function feedbackTime(entrants: number): number {
  return 7 + 6 * entrants;
}

export function buildTimeline(dayPlan: DayPlan): Segment[] {
  const root = makeRng(dayPlan.seed);
  const timelineRng = root.split('timeline');
  // Its own stream, so when a verdict lands never changes what is performed.
  const verdictRng = root.split('verdicts');
  const songRng = root.split('songs');
  // Off-stage results are spread over the day, one per gap. Never in the first:
  // the show opens with a performance.
  const competing = dayPlan.sessions.flatMap(s => s.items).filter(i => i.program.kind !== 'ceremony');
  const bulletinAt = new Map(
    root.split('bulletins').shuffle(competing.slice(1).map(i => i.ordinal))
      .slice(0, dayPlan.offstage.length)
      .map((ordinal, offstageIdx) => [ordinal, offstageIdx]),
  );
  const segments: Segment[] = openingSegments(dayPlan.sessions[0]?.id ?? '');

  const hymns = root.split('hymns').shuffle(Object.keys(HYMNS));
  for (const [nth, session] of dayPlan.sessions.entries()) {
    // Every session but the first starts with the whole hall singing a hymn.
    const music = nth > 0 ? hymns[nth % hymns.length] : undefined;
    const hymn = music && HYMNS[music];
    if (hymn) {
      segments.push({
        itemOrdinal: INTERVAL, sessionId: session.id, kind: 'rite', rite: 'hymn', music,
        dur: tuneLength(hymn) + 1.5, stage: { actType: 'choir', n: 12, spotMode: 'choir' },
      });
    }
    const pending: PendingVerdict[] = [];
    const readVerdicts = (at: number): void => {
      for (const v of takeDue(pending, at, at === session.items.length - 1)) segments.push(...v.segments);
    };

    for (const [at, item] of session.items.entries()) {
      const rng = timelineRng.split(`item${item.ordinal}`);
      const { kind } = item.program;
      const base = { itemOrdinal: item.ordinal, sessionId: session.id };
      const compNo = item.program.comp;
      const banner = kind === 'ceremony'
        ? item.program.label.toUpperCase()
        : `COMP.${compNo} · ${item.program.label.toUpperCase()}`;

      if (kind === 'ceremony') {
        segments.push({ ...base, kind: 'intro', dur: 6, banner, stage: HOSTS });
        segments.push(...ceremonySegments(item, base, root));
        readVerdicts(at);
        continue;
      }

      segments.push({ ...base, kind: 'intro', dur: 4, banner, stage: { actType: 'announcer', n: 2, spotMode: 'announcer' } });

      // Who got through from the preliminary round.
      if (item.prelim) segments.push({ ...base, kind: 'prelim', dur: 5 + 1.5 * item.entrants.length, stage: HOSTS });

      // While the first performers settle in, the hosts read an off-stage result.
      const offstageIdx = bulletinAt.get(item.ordinal);
      if (offstageIdx !== undefined) {
        segments.push({ ...base, kind: 'bulletin', offstageIdx, dur: 8, stage: { actType: 'announcer', n: 2, spotMode: 'announcer' } });
      }

      const songs = songRng.split(`item${item.ordinal}`).shuffle(item.program.songs ?? []);
      const mishap = dayPlan.mishaps.find(m => m.itemOrdinal === item.ordinal);
      const late: Segment[] = [];
      item.entrants.forEach((entrant: Entrant, entrantIdx: number) => {
        // Drawn even when a song replaces it, so the rest of the day stays the same.
        const drawn = rng.pick(MUSIC_BY_KIND[kind as keyof typeof MUSIC_BY_KIND] ?? MUSIC_BY_KIND.solo);
        const music = songs[entrantIdx % songs.length] ?? drawn;
        const stage = stageFor(kind, entrant, music);
        const act: Segment[] = [
          { ...base, kind: 'perform', entrantIdx, dur: rng.int(8, 14), banner, music, stage },
          { ...base, kind: 'applause', entrantIdx, dur: 3, stage },
        ];
        if (mishap?.entrantIdx !== entrantIdx) { segments.push(...act); return; }

        const { kind: what } = mishap;
        // Nobody walks into an empty spotlight; a dead microphone catches them already on stage.
        const scene = what === 'absent' ? { actType: 'empty', n: 0, spotMode: 'center' } : what === 'mic' ? stage : HOSTS;
        segments.push({ ...base, kind: 'mishap', mishap: what, entrantIdx, dur: 7, stage: scene });
        if (what === 'mic') segments.push(...act);
        if (what === 'late') late.push(...act);
      });
      segments.push(...late);

      const places = item.placements === 'desierto' ? 0 : item.placements.length;
      const verdict: Segment[] = [
        // The host calls the competition back: others have played since.
        { ...base, kind: 'recall', dur: 4, banner, stage: { actType: 'announcer', n: 2, spotMode: 'announcer' } },
        { ...base, kind: 'adjudicate', dur: Math.max(rng.int(10, 16), feedbackTime(item.entrants.filter(e => !e.absent).length)), stage: { actType: 'empty', n: 0, spotMode: 'center' } },
        { ...base, kind: 'award', dur: 4 + 3.5 * places, banner, stage: { actType: 'award', n: places, spotMode: 'center' } },
        // Ovation for the winners: lights back up, crowd claps, stage stays clear.
        { ...base, kind: 'applause', dur: 4, stage: { actType: 'empty', n: 0, spotMode: 'center' } },
      ];
      pending.push({ from: at, ready: at + verdictDelay(verdictRng.split(`item${item.ordinal}`)), segments: verdict });
      readVerdicts(at);
    }
  }
  segments.push(...closingSegments(dayPlan.sessions.at(-1)?.id ?? '', dayPlan.honours.length));
  return segments;
}
