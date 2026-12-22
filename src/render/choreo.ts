// Folk dance choreography: where each dancer stands at a given moment. Pure
// module (no DOM), in the stage's logical units (x across, footY into depth).
// A dance is a run of figures; between two figures the dancers walk from where
// the last one left them, so nobody jumps.

export type Dance = 'solo' | 'duo' | 'longways' | 'flowers';
type P = [number, number];

/** The part of the stage the dancers use; the ring of a group dance sits on its ellipse. */
export const DANCE_FLOOR = { x0: 60, x1: 196, y0: 112, y1: 152, cx: 128, cy: 132, rx: 48, ry: 11 };

interface Figure {
  dur: number;
  /** Where dancer `i` of `n` stands, `u` from 0 to 1 through the figure. */
  at: (i: number, n: number, u: number) => P;
}

/** Seconds the dancers take to walk from one figure into the next. */
const WALK = 1.6;
const smooth = (u: number): number => u * u * (3 - 2 * u);

const { cx, cy, rx, ry } = DANCE_FLOOR;

// ── Longways set: couples in two facing lines ─────────────────────────────

const cols = (n: number): number => Math.ceil(n / 2);
const gapOf = (n: number): number => { const c = cols(n); return c > 1 ? Math.min(22, 104 / (c - 1)) : 16; };
const colX = (col: number, n: number): number => cx + (col - (cols(n) - 1) / 2) * gapOf(n);
/**
 * Dancer i: even ones in the upstage line, odd ones facing them downstage. Seen
 * from the hall the lines are staggered by half a place, so nobody hides anybody.
 */
const line = (i: number, n: number): P => [colX(Math.floor(i / 2), n) + (i % 2 ? 1 : -1) * gapOf(n) / 4, i % 2 ? 145 : 119];

/** A place on the ring for each dancer, in an order that keeps lines from crossing on the way there. */
const ringAngle = (i: number, n: number): number => {
  const c = cols(n), col = Math.floor(i / 2);
  const k = i % 2 ? c + (c - 1 - col) - (n % 2 ? 1 : 0) : col;
  return Math.PI - (k + 0.5) * (2 * Math.PI / n);
};
const onRing = (theta: number, scale = 1): P => [cx + rx * scale * Math.cos(theta), cy - ry * scale * Math.sin(theta)];

/** How far round the ring goes before coming back, in radians. */
const RING_SWEEP = 1.2;
const RING_DUR = 4.5;

const LONGWAYS: Figure[] = [
  // The two lines, facing.
  { dur: 2, at: (i, n) => line(i, n) },
  // Advance and retire: both lines meet in the middle and step back.
  { dur: 2.5, at: (i, n, u) => { const [x, y] = line(i, n); return [x, y + (i % 2 ? -1 : 1) * 7 * Math.sin(u * Math.PI)]; } },
  // Everyone joins hands in a ring: round to the left, then back to the right.
  { dur: RING_DUR, at: (i, n, u) => onRing(ringAngle(i, n) + RING_SWEEP * Math.sin(u * Math.PI)) },
  // Couples swing: partners turn around each other.
  {
    dur: 3.5, at: (i, n, u) => {
      const col = Math.floor(i / 2), alone = n % 2 === 1 && col === cols(n) - 1;
      const phi = u * 3.5 * 2 + (i % 2 ? Math.PI : 0) + Math.PI / 2;
      const r = alone ? 2 : 6;
      return [colX(col, n) + r * Math.cos(phi), cy + 2 * Math.sin(phi)];
    },
  },
  // Back to the ring, into the middle and out again.
  { dur: 3, at: (i, n, u) => onRing(ringAngle(i, n), 1 - 0.4 * Math.sin(u * Math.PI)) },
  // Home to the lines.
  { dur: 2.5, at: (i, n) => line(i, n) },
];

// ── A couple ──────────────────────────────────────────────────────────────

const DUO: Figure[] = [
  { dur: 2, at: i => [i ? 144 : 112, cy] },
  // Swing round each other and end on the other side.
  { dur: 3, at: (i, _n, u) => { const phi = u * Math.PI + (i ? 0 : Math.PI); return [cx + 16 * Math.cos(phi), cy + 3 * Math.sin(phi)]; } },
  // Promenade together, side to side.
  { dur: 3.5, at: (i, _n, u) => [cx + 30 * Math.sin(u * 2 * Math.PI) + (i ? -6 : 6), cy + 2] },
  // Swing back home.
  { dur: 3, at: (i, _n, u) => { const phi = u * Math.PI + (i ? Math.PI : 0); return [cx + 16 * Math.cos(phi), cy + 3 * Math.sin(phi)]; } },
];

// ── One dancer: a figure of eight ─────────────────────────────────────────

const SOLO: Figure[] = [
  { dur: 9, at: (_i, _n, u) => { const a = u * 2 * Math.PI; return [cx + 30 * Math.sin(a), cy + 6 * Math.sin(2 * a)]; } },
];

// ── The flower dance before the chair ─────────────────────────────────────

const FLOWER_CENTRE: P = [128, 145];
const flowerRing = (i: number, n: number, turn: number, scale = 1): P =>
  [FLOWER_CENTRE[0] + 28 * scale * Math.cos(i * 2 * Math.PI / n + turn), FLOWER_CENTRE[1] + 5 * scale * Math.sin(i * 2 * Math.PI / n + turn)];
const FLOWER_TURN = 0.9;

const FLOWERS: Figure[] = [
  // A ring that turns.
  { dur: 3.5, at: (i, n, u) => flowerRing(i, n, u * 3.5 * FLOWER_TURN) },
  // Into the middle and out.
  { dur: 3, at: (i, n, u) => flowerRing(i, n, 3.5 * FLOWER_TURN, 1 - 0.5 * Math.sin(u * Math.PI)) },
  // The ring turns the other way.
  { dur: 3, at: (i, n, u) => flowerRing(i, n, 3.5 * FLOWER_TURN - u * 3 * FLOWER_TURN) },
  // An arc at the poet's feet, where the flowers are laid.
  { dur: Infinity, at: (i, n) => { const k = i - (n - 1) / 2; return [128 + k * 12, 140 + Math.abs(k) * 1.5]; } },
];

const DANCES: Record<Dance, { figures: Figure[]; loop: boolean }> = {
  solo: { figures: SOLO, loop: true },
  duo: { figures: DUO, loop: true },
  longways: { figures: LONGWAYS, loop: true },
  flowers: { figures: FLOWERS, loop: false },
};

/** When the flower girls kneel to lay their flowers, in seconds from the start of the dance. */
export const FLOWERS_KNEEL = 3.5 + 3 + 3 + WALK;

/** Where each of `n` dancers stands `t` seconds into the dance. */
export function formation(dance: Dance, n: number, t: number): P[] {
  const { figures, loop } = DANCES[dance];
  const period = figures.reduce((s, f) => s + f.dur, 0);
  let local = loop ? ((t % period) + period) % period : Math.max(0, t);
  let k = 0;
  while (k < figures.length - 1 && local >= figures[k]!.dur) { local -= figures[k]!.dur; k++; }
  const fig = figures[k]!;
  // Where the previous figure left everyone (for the very first figure, where the dance starts).
  const prev = k > 0 ? figures[k - 1]! : loop ? figures[figures.length - 1]! : fig;
  const fromU = k > 0 || loop ? 1 : 0;
  const w = smooth(Math.min(1, local / WALK));
  const u = Number.isFinite(fig.dur) ? local / fig.dur : 0;
  return Array.from({ length: n }, (_, i) => {
    const [x0, y0] = prev.at(i, n, fromU);
    const [x1, y1] = fig.at(i, n, u);
    return [x0 + (x1 - x0) * w, y0 + (y1 - y0) * w];
  });
}
