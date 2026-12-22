// Randomizer: PROGRAM + seed → DayPlan (shuffled running order, entrants,
// pre-drawn placements). Pure module.
//
// Stream design: every concern gets its own rng stream split from the seed
// (order / names / cast / placements), and item-level streams are keyed by the
// item's printed ordinal — so a different running order, or re-drawing one
// item's winners, never changes anyone's name or a neighbouring item's cast.
import { makeRng } from './rng.ts';
import type {
  DayPlan, Entrant, Honour, ItemPlan, Kind, Mishap, OffstageComp, OffstageResult, Placement, PlacementDraw, PlacementResult, Program, ProgramItem, Rng,
} from './types.ts';
import { makeNameGen, PLACES } from './names.ts';
import { VERSES } from './verses.ts';

const GROUP_SIZES = {
  coro: [6, 12], conjunto: [3, 6], parti: [4, 8], dawns: [2, 10],
  deuawd: [2, 2], cydadrodd: [3, 5], instrumental: [2, 4],
};

export class TodoError extends Error {}

/**
 * TODO(you) — Learning contribution #1 (~8 lines).
 *
 * Decide who wins. Given the entrant keys of ONE item (1-5 of them) and an
 * rng ({next, int, pick, chance, shuffle}), return either the string
 * 'desierto' (award withheld — only sensible for a lone weak entrant) or an
 * array of {entrantKey, placement} with placement in '1'|'2'|'3'|'mencion'.
 *
 * The contract the tests in test/roster.test.js encode:
 *   - 1 entrant  → 'desierto' sometimes (~20% feels right), else 1st.
 *   - 2 entrants → 1st always; 2nd sometimes; never 3rd/mención.
 *   - 3-4        → podium up to 1-2-3 (you choose whether 2nd/3rd can be withheld).
 *   - 5          → full podium 1-2-3, plus at most one mención.
 *   - Never place the same entrant twice.
 *
 * Trade-offs to consider: shuffle the keys first so position in the entry
 * list carries no luck? Should mención require ≥4 entrants (real eisteddfod
 * juries differ on this)? A flat rng.chance per extra award, or a decaying
 * probability? Your call — the tests only pin the outer contract.
 */
export function drawPlacements(entrantKeys: string[], rng: Rng): PlacementResult {
  throw new TodoError('drawPlacements: TODO(you) — see the docblock in js/core/roster.ts');
}

/**
 * TODO(you) — Learning contribution #2 (~7 lines).
 *
 * Fisher-Yates over the NON-fixed positions only: return a new array, same
 * length and members as `items`, where every index i with isFixed(items[i])
 * still holds its original element, and the rest are shuffled with `rng`.
 *
 * Trade-offs: extract-shuffle-reinsert (simple, but be careful to reinsert at
 * the original fixed indexes) vs an in-place index-mapped Fisher-Yates
 * (no second pass, trickier bounds). Both can be unbiased — the classic bug
 * is using rng on a range that includes already-placed elements.
 */
export function shuffleKeepingFixed<T>(items: T[], isFixed: (item: T) => boolean, rng: Rng): T[] {
  throw new TodoError('shuffleKeepingFixed: TODO(you) — see the docblock in js/core/roster.ts');
}

// Provisional fallbacks so the whole sim stays runnable before the TODOs are
// implemented: entry order wins, printed order stands. Replaced automatically
// the moment the real functions stop throwing TodoError.
function fallbackPlacements(entrantKeys: string[]): PlacementDraw[] {
  const P: Placement[] = ['1', '2', '3'];
  return entrantKeys.slice(0, 3).map((key, i) => ({ entrantKey: key, placement: P[i] as Placement }));
}

function orTodoFallback<T>(fn: () => T, fallback: () => T): T {
  try { return fn(); }
  catch (e) { if (e instanceof TodoError) return fallback(); throw e; }
}

/** How often a jury keeps the first prize back, or shares one: the 2008–2010 rates. */
const FIRST_WITHHELD = 0.13;
const SHARED = 0.14;

/**
 * The jury's last word on a draw. It may keep the first prize back, moving
 * everyone down one, or let two neighbours share a prize. Either way nobody
 * overtakes anybody: whoever was drawn first is still the best placed.
 */
export function settlePlacements(drawn: PlacementResult, rng: Rng): PlacementResult {
  if (drawn === 'desierto') return drawn;
  const RANK: readonly Placement[] = ['1', '2', '3', 'mencion'];
  const down = (p: Placement): Placement => RANK[Math.min(RANK.indexOf(p) + 1, RANK.length - 1)] as Placement;
  const up = (p: Placement): Placement => RANK[RANK.indexOf(p) - 1] ?? p;
  const roll = rng.next();
  if (roll < FIRST_WITHHELD) return drawn.map(d => ({ ...d, placement: down(d.placement) }));

  const podium = drawn.filter(d => d.placement !== 'mencion').length;
  if (roll < FIRST_WITHHELD + SHARED && podium > 1) {
    // The one after a shared prize moves up with it: 1-1-2 or 1-2-2.
    const from = RANK.indexOf(rng.int(1, podium - 1) === 1 ? '2' : '3');
    return drawn.map(d => (d.placement !== 'mencion' && RANK.indexOf(d.placement) >= from ? { ...d, placement: up(d.placement) } : d));
  }
  return drawn;
}

export function generateDayPlan(
  program: Program,
  seed: number,
  { compPrefix = 'BY', year = 2099 }: { compPrefix?: string; year?: number } = {},
): DayPlan {
  const root = makeRng(seed);
  const orderRng = root.split('order');
  const namesRng = root.split('names');
  const castRng = root.split('cast');
  const placeRng = root.split('placements');
  const settleRng = root.split('settle');

  const [poet = ''] = makeNameGen(root.split('poet')).pseudonyms(1);

  let nextOrdinal = 0;
  const sessions = program.sessions.map((session, si) => {
    const withOrdinal = session.items.map(item => ({ item, ordinal: ++nextOrdinal }));
    const arranged = orTodoFallback(
      () => shuffleKeepingFixed(withOrdinal, x => x.item.kind === 'ceremony', orderRng.split(session.id)),
      () => withOrdinal,
    );
    return {
      id: session.id,
      label: session.label,
      items: arranged.map((x, slot) => buildItemPlan(x.item, x.ordinal, si, slot)),
    };
  });

  function buildItemPlan(item: ProgramItem, ordinal: number, si: number, slot: number): ItemPlan {
    const cast = castRng.split(`item${ordinal}`);
    const gen = makeNameGen(namesRng.split(`item${ordinal}`));
    const count = item.kind === 'ceremony' ? 1 : cast.int(1, 5);

    const entrants: Entrant[] = Array.from({ length: count }, (_, i): Entrant => {
      const key = `e${ordinal}-${i + 1}`;
      if (item.entrantType === 'IND') {
        const person = gen.person();
        const entrant = { key, displayName: `${person.name} ${person.surname}`, person };
        return item.ceremony === 'bythfod' ? { ...entrant, pseudonym: poet } : entrant;
      }
      // Not every group kind declares a size range; 3-6 is the general default.
      const [lo, hi] = GROUP_SIZES[item.kind as keyof typeof GROUP_SIZES] ?? [3, 6];
      // Drawn even when the competition fixes the size, so the rest of the day stays the same.
      const drawn = cast.int(lo, hi);
      return { key, displayName: gen.group(item.kind), members: item.size ?? drawn };
    });

    const placements: PlacementResult = item.kind === 'ceremony'
      ? [{ entrantKey: entrants[0]!.key, placement: '1' }]
      : settlePlacements(orTodoFallback(
          () => drawPlacements(entrants.map(e => e.key), placeRng.split(`item${ordinal}`)),
          () => fallbackPlacements(entrants.map(e => e.key)),
        ), settleRng.split(`item${ordinal}`));

    return {
      ordinal,
      compId: `${compPrefix}${year}${String(ordinal).padStart(2, '0')}`,
      rank: si * 100 + slot,
      program: item,
      entrants,
      placements,
    };
  }

  const offstageRng = root.split('offstage');
  const offstage = (program.offstage ?? []).map(c => judgeOffstage(c, offstageRng.split(`comp${c.comp}`)));

  const presidentRng = root.split('president');
  const { name, surname } = makeNameGen(presidentRng).person();
  const president = { name: `${name} ${surname}`, tribute: presidentRng.pick(TRIBUTES) };

  holdPrelims(sessions.flatMap(s => s.items), root.split('prelims'));
  const mishaps = drawMishaps(sessions.flatMap(s => s.items), root.split('mishaps'));
  for (const { kind, itemOrdinal, entrantIdx } of mishaps) {
    const entrant = sessions.flatMap(s => s.items).find(i => i.ordinal === itemOrdinal)?.entrants[entrantIdx];
    if (entrant && kind === 'absent') entrant.absent = true;
  }

  dressCeremonies(sessions.flatMap(s => s.items), root.split('ceremony'));

  return { seed, sessions, offstage, president, mishaps, honours: pickHonours(sessions.flatMap(s => s.items), root.split('honours')) };
}

/** Where each ceremony winner comes from, and the lines of their poem read on stage. */
export function dressCeremonies(items: ItemPlan[], rng: Rng): void {
  for (const item of items.filter(i => i.program.kind === 'ceremony')) {
    const own = rng.split(`item${item.ordinal}`);
    const [winner] = item.entrants;
    if (winner) winner.hometown = own.pick(PLACES);
    item.verses = own.shuffle(VERSES[item.program.language]).slice(0, 3);
  }
}

/** How many competitions a day were thinned out beforehand. */
const PRELIMS = 4;

/** Marks the crowded individual competitions whose entrants had to qualify. */
function holdPrelims(items: ItemPlan[], rng: Rng): void {
  const crowded = items.filter(i => i.program.kind !== 'ceremony' && i.program.entrantType === 'IND' && i.entrants.length >= 3);
  for (const item of rng.shuffle(crowded).slice(0, PRELIMS)) {
    item.prelim = { heard: item.entrants.length + rng.split(`item${item.ordinal}`).int(2, 7) };
  }
}

/**
 * One mishap of each kind, in different competitions. Whoever is missing is
 * someone the jury did not place, so the winners stay who they were.
 */
function drawMishaps(items: ItemPlan[], rng: Rng): Mishap[] {
  const free = items.filter(i => i.program.kind !== 'ceremony');
  const draw = (kind: Mishap['kind'], candidates: (item: ItemPlan) => number[]): Mishap[] => {
    const own = rng.split(kind);
    const options = free.filter(i => candidates(i).length);
    if (!options.length) return [];
    const item = own.pick(options);
    free.splice(free.indexOf(item), 1);
    return [{ kind, itemOrdinal: item.ordinal, entrantIdx: own.pick(candidates(item)) }];
  };
  const indexes = (item: ItemPlan) => item.entrants.map((_, i) => i);
  return [
    ...draw('absent', item => {
      const { placements, entrants } = item;
      if (placements === 'desierto') return [];
      return indexes(item).filter(i => !placements.some(p => p.entrantKey === entrants[i]?.key));
    }),
    // Only one voice alone depends on the microphone.
    ...draw('mic', item => (['solo', 'recitacion'].includes(item.program.kind) ? indexes(item) : [])),
    // Whoever is last already cannot be moved to the end.
    ...draw('late', item => indexes(item).slice(0, -1)),
  ];
}

const TRIBUTES = [
  'que enseñó galés a tres generaciones de Porth Awel',
  'que durante treinta años abrió y cerró las puertas de esta sala',
  'que cosió los trajes de casi todos los grupos de danza del valle',
  'que nunca faltó a un ensayo del coro, ni en los inviernos de viento',
  'que guardó los programas de cada eisteddfod desde el primero',
];

/** The closing prizes: a first place of the day, drawn from each discipline. */
function pickHonours(items: ItemPlan[], rng: Rng): Honour[] {
  const best = (title: string, kind: Kind): Honour[] => {
    const leaders = items.filter(i => i.program.kind === kind).flatMap(i => {
      const top = i.placements === 'desierto' ? undefined : i.placements[0];
      const entrant = i.entrants.find(e => e.key === top?.entrantKey);
      return entrant ? [{ won: top?.placement === '1', title, name: entrant.displayName, comp: i.program.comp ?? 0, compLabel: i.program.label }] : [];
    });
    const winners = leaders.filter(l => l.won);
    if (!winners.length) return [];
    // Drawn among all, so one withheld prize does not reshuffle the others' luck.
    const drawn = rng.split(kind).pick(leaders);
    const { won: _won, ...honour } = drawn.won ? drawn : rng.split(`${kind} again`).pick(winners);
    return [honour];
  };
  return [...best('Mejor solista del día', 'solo'), ...best('Mejor coro del día', 'coro')];
}

/** About one off-stage prize in twelve is withheld, as in the 2008–2010 results. */
const WITHHELD = 0.08;

function judgeOffstage(comp: OffstageComp, rng: Rng): OffstageResult {
  const works = rng.int(2, 9);
  if (rng.chance(WITHHELD)) return { ...comp, works, prizes: [] };

  const gen = makeNameGen(rng.split('names'));
  // The jury only ranks a shortlist, the size drawPlacements is written for.
  const shortlist = gen.pseudonyms(Math.min(works, 5));
  const drawn = orTodoFallback(
    () => drawPlacements(shortlist, rng.split('placements')),
    () => fallbackPlacements(shortlist),
  );
  if (drawn === 'desierto') return { ...comp, works, prizes: [] };
  const prizes = drawn.map(({ entrantKey, placement }) => {
    const { name, surname } = gen.person();
    return { placement, pseudonym: entrantKey, name: `${name} ${surname}` };
  });
  return { ...comp, works, prizes };
}

/** Re-roll one item's winners with a fresh stream (nonce bumps per redraw). */
export function redrawPlacements(item: ItemPlan, seed: number, nonce: number): PlacementResult {
  if (item.program.kind === 'ceremony') return item.placements;
  const rng = makeRng(seed).split('placements').split(`item${item.ordinal}`).split(`redraw${nonce}`);
  const present = item.entrants.filter(e => !e.absent).map(e => e.key);
  return settlePlacements(orTodoFallback(
    () => drawPlacements(present, rng),
    () => fallbackPlacements(present),
  ), rng.split('settle'));
}
