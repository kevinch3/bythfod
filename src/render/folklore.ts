import type { Note, Synth } from './synth.ts';
// Two original pieces in Argentine folk genres, written for this project: the
// programme's own "Chacarera del puerto" and "Ciudad de sal". Only the
// rhythms and forms are traditional.

/** A strummed chord: a low string and three upper ones. */
type Chord = readonly [string, string, string, string];

const CHORDS = {
  Am: ['A2', 'E3', 'A3', 'C4'],
  C: ['C3', 'E3', 'G3', 'C4'],
  G: ['G2', 'D3', 'G3', 'B3'],
  F: ['F2', 'F3', 'A3', 'C4'],
  Dm: ['D3', 'A3', 'D4', 'F4'],
  E7: ['E2', 'E3', 'G#3', 'D4'],
  Gm: ['G2', 'D3', 'G3', 'A#3'],
  C7: ['C3', 'E3', 'A#3', 'C4'],
  A7: ['A2', 'E3', 'G3', 'C#4'],
} as const satisfies Record<string, Chord>;
type ChordName = keyof typeof CHORDS;

/** One 6/8 bar is 3 quarter-note beats; a pattern is written in its six eighths. */
interface Piece {
  title: string;
  bpm: number;
  chords: readonly ChordName[];
  play(s: Synth, piece: Piece): void;
}

const names = (bars: string) => bars.trim().split(/\s+/) as ChordName[];

/** Chacarera guitar: chords in two beats of three against a bass in three beats of two. */
function strum(s: Synth, { chords, bpm }: Piece): void {
  const bass = chords.flatMap((c): Note[] => [['R', 1], [CHORDS[c][0], 1], [CHORDS[c][1], 1]]);
  s.track(bass, bpm, 'acoustic_guitar_nylon', 72);
  for (const string of [1, 2, 3] as const) {
    s.track(chords.flatMap((c): Note[] => {
      const n = CHORDS[c][string];
      return [[n, 1], [n, .5], [n, 1], [n, .5]];
    }), bpm, 'acoustic_guitar_nylon', 44);
  }
}

/** Zamba guitar: a held bass under an arpeggio that climbs and falls back. */
function arpeggio(s: Synth, { chords, bpm }: Piece): void {
  s.track(chords.flatMap((c): Note[] => [[CHORDS[c][0], 2], [CHORDS[c][1], 1]]), bpm, 'acoustic_guitar_nylon', 88);
  s.track(chords.flatMap((c): Note[] => {
    const [, low, mid, high] = CHORDS[c];
    return [['R', .5], [low, .5], [mid, .5], [high, .5], [mid, .5], [low, .5]];
  }), bpm, 'acoustic_guitar_nylon', 66);
}

const VIOLIN_INTRO: Note[] = [
  ['R',.5],['F5',.5],['F5',.5],['E5',.5],['D5',.5],['F5',.5], ['E5',1],['C5',.5],['A4',1],['R',.5],
  ['R',.5],['D5',.5],['D5',.5],['C5',.5],['B4',.5],['D5',.5], ['C5',1],['A4',.5],['A4',1],['R',.5],
  ['R',.5],['B4',.5],['C5',.5],['D5',.5],['B4',.5],['G#4',.5], ['A4',1.5],['R',1.5],
];
const VERSE: Note[] = [
  ['R',.5],['A4',.5],['C5',.5],['E5',.5],['E5',.5],['D5',.5], ['E5',1],['C5',.5],['C5',1.5],
  ['R',.5],['D5',.5],['D5',.5],['D5',.5],['C5',.5],['B4',.5], ['C5',1],['G4',.5],['G4',1.5],
  ['R',.5],['A4',.5],['A4',.5],['C5',.5],['C5',.5],['A4',.5], ['B4',1],['C5',.5],['B4',1.5],
  ['R',.5],['E5',.5],['D5',.5],['C5',.5],['B4',.5],['G#4',.5], ['A4',3],
];
const CHACARERA_CHORUS: Note[] = [
  ['R',.5],['A5',.5],['A5',.5],['G5',.5],['F5',.5],['E5',.5], ['G5',1],['E5',.5],['E5',1.5],
  ['R',.5],['F5',.5],['F5',.5],['E5',.5],['D5',.5],['B4',.5], ['E5',1],['C5',.5],['C5',1.5],
  ['R',.5],['D5',.5],['F5',.5],['A5',.5],['F5',.5],['D5',.5], ['E5',1],['C5',.5],['A4',1.5],
  ['R',.5],['E5',.5],['D5',.5],['C5',.5],['B4',.5],['G#4',.5], ['A4',3],
];

const ZAMBA_CLOSE: Note[] = [
  ['F4',1],['G4',.5],['A4',1],['C5',.5], ['A#4',1],['A4',.5],['G4',1],['G4',.5],
  ['A4',1],['A#4',.5],['A4',.5],['G4',.5],['E4',.5],
];
const ZAMBA_VERSE: Note[] = [
  ['R',5.5],['A4',.5],
  ['D5',1],['A4',.5],['A4',1],['A4',.5], ['A#4',1],['A4',.5],['G4',1],['G4',.5],
  ['A4',1],['G4',.5],['E4',1],['G4',.5], ['F4',2.5],['D4',.5],
  ...ZAMBA_CLOSE, ['F4',1],['E4',.5],['D4',1],['D4',.5],
  ...ZAMBA_CLOSE, ['D4',2.5],['A4',.5],
];
const ZAMBA_FALL: Note[] = [
  ['A#4',1],['A4',.5],['G4',1],['A#4',.5], ['A4',1],['G4',.5],['F4',1],['A4',.5],
  ['G4',1],['F4',.5],['E4',.5],['C#4',.5],['E4',.5],
];
const ZAMBA_CHORUS: Note[] = [
  ['D5',1],['D5',.5],['A#4',1],['D5',.5], ['E5',1],['D5',.5],['C5',1],['C5',.5],
  ['C5',1],['A4',.5],['F4',1],['A4',.5], ['C5',2.5],['C5',.5],
  ...ZAMBA_FALL, ['F4',1],['E4',.5],['D4',1],['A4',.5],
  ...ZAMBA_FALL, ['D4',3],
];

const INTRO_CHORDS = 'Dm Am E7 Am E7 Am';
const VERSE_CHORDS = 'Am C G C F E7 E7 Am';

export const FOLKLORE: Record<string, Piece> = {
  // Chacarera: introduction, verse, interlude, verse, chorus.
  chacareraDelPuerto: {
    title: 'Chacarera del puerto', bpm: 165,
    chords: names(`${INTRO_CHORDS} ${VERSE_CHORDS} ${INTRO_CHORDS} ${VERSE_CHORDS} F C E7 Am Dm Am E7 Am`),
    play(s, piece) {
      s.track([...VIOLIN_INTRO, ...VERSE, ...VIOLIN_INTRO, ...VERSE, ...CHACARERA_CHORUS], piece.bpm, 'violin', 120);
      strum(s, piece);
      s.bombo('r.brb.', piece.chords.length, piece.bpm);
    },
  },
  // Zamba: two bars of guitar, a verse and a chorus of twelve bars each.
  ciudadDeSal: {
    title: 'Ciudad de sal', bpm: 82,
    chords: names('Dm A7 Dm Gm A7 Dm F C7 A7 Dm F C7 A7 Dm Gm C7 F F Gm Dm A7 Dm Gm Dm A7 Dm'),
    play(s, piece) {
      s.track([...ZAMBA_VERSE, ...ZAMBA_CHORUS], piece.bpm, 'voice_oohs', 80);
      arpeggio(s, piece);
      s.bombo('b.rrb.', piece.chords.length, piece.bpm);
    },
  },
};
