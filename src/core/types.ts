// The shapes the sim passes between its modules. Kept here so the learning
// stubs in roster.ts and feedback.ts can state their contracts in types rather
// than only in prose — a return type of `PlacementDraw[] | 'desierto'` is the
// same promise the docblock makes, but checkable.
//
// Deliberately no generics: these types are read by someone implementing an
// eight-line function, and should not require untangling first.

export type { Rng } from './rng.ts';

/** What is being performed — drives casting, music and staging. */
export type Kind =
  | 'solo' | 'recitacion' | 'cydadrodd' | 'coro' | 'conjunto' | 'parti'
  | 'deuawd' | 'dawns' | 'instrumental' | 'ceremony';

/** Sim language code; maps to eistedglobal's competition.language. */
export type LanguageCode = 'es' | 'cy';

/** Individual or group, shared by competitions and participants. */
export type EntrantType = 'IND' | 'GRU';

/** The placements a jury can award. Matches the API's work.placement. */
export type Placement = '1' | '2' | '3' | 'mencion';

/** One printed line of the programme. */
export interface ProgramItem {
  kind: Kind;
  label: string;
  language: LanguageCode;
  entrantType: EntrantType;
  /** Competition number as printed; absent for ceremonies. */
  comp?: number;
  piece?: string;
  author?: string;
  /** Pieces the entrants bring instead of a stock one, as keys of SONGS in render/music.ts. */
  songs?: string[];
  /** Groups only: how many members every entrant brings, when the competition fixes it. */
  size?: number;
  /** Ceremonies only: they are pinned to a printed slot and a clock time. */
  ceremony?: string;
  fixedSlot?: number;
  time?: string;
}

export interface ProgramSession {
  id: string;
  label: string;
  items: ProgramItem[];
}

/**
 * A competition judged before the day: writing, crafts, cooking, archery.
 * Nobody performs it; the hosts read its result between two acts.
 */
export interface OffstageComp {
  comp: number;
  /** What was made or done, as the host says it: "Tejido", "Cocina". */
  label: string;
  theme: string;
  language: LanguageCode;
}

export interface Program {
  festival: string;
  edition: string;
  venue: string;
  sessions: ProgramSession[];
  offstage: OffstageComp[];
}

/** A person, when the entrant is an individual. */
export interface Person {
  name: string;
  surname: string;
}

/** Whoever takes the stage for one item: one person, or a group of n. */
export interface Entrant {
  key: string;
  displayName: string;
  person?: Person;
  members?: number;
  /** Set only for the main ceremony, whose winner entered unseen. */
  pseudonym?: string;
  /** On the programme, but not in the hall when called. */
  absent?: boolean;
  /** Ceremony winners only: the (fictional) place they come from. */
  hometown?: string;
}

/** One entrant's result. */
export interface PlacementDraw {
  entrantKey: string;
  placement: Placement;
}

/** Either a full set of results, or nobody was worthy. */
export type PlacementResult = PlacementDraw[] | 'desierto';

/** A programme item once the draw has been made. */
export interface ItemPlan {
  /** 1-based, monotonic across the whole day. */
  ordinal: number;
  /** The API competition id this item owns, e.g. BY209901. */
  compId: string;
  /** Running (drawn) order, distinct from printed order. */
  rank: number;
  program: ProgramItem;
  entrants: Entrant[];
  placements: PlacementResult;
  /** Held before the day: how many were heard. `entrants` are the ones who got through. */
  prelim?: { heard: number };
  /** Ceremonies only: the lines of the winning poem read on stage. */
  verses?: string[];
}

export interface PlanSession {
  id: string;
  label: string;
  items: ItemPlan[];
}

/** One prize in an off-stage competition; entries are signed with a pseudonym. */
export interface OffstagePrize {
  placement: Placement;
  pseudonym: string;
  name: string;
}

/** An off-stage competition with its result already decided. */
export interface OffstageResult extends OffstageComp {
  /** How many entries were sent in. */
  works: number;
  /** Empty when the prize was withheld. */
  prizes: OffstagePrize[];
}

/** Who presides over the day: thanked at the opening, then shown to a chair. */
export interface President {
  name: string;
  /** Completes "Preside esta jornada <name>, …". */
  tribute: string;
}

/**
 * Something small that goes wrong: nobody comes when called, the microphone
 * dies, or someone is running late and performs last.
 */
export interface Mishap {
  kind: 'absent' | 'mic' | 'late';
  itemOrdinal: number;
  entrantIdx: number;
}

/** A closing prize, given to one of the day's own winners. */
export interface Honour {
  title: string;
  name: string;
  /** The competition it was won in. */
  comp: number;
  compLabel: string;
}

/** A whole festival day, derived deterministically from a seed. */
export interface DayPlan {
  seed: number;
  sessions: PlanSession[];
  offstage: OffstageResult[];
  president: President;
  honours: Honour[];
  /** At most one per competition. */
  mishaps: Mishap[];
}
