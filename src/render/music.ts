import { Synth } from './synth.ts';
import type { InstrumentName, Note } from './synth.ts';
import { FOLK_SONGS } from './folk.ts';
import { FOLKLORE } from './folklore.ts';
import { HYMNS, singTune } from './hymns.ts';
import type { LanguageCode } from '../core/types.ts';
// The note data comes from the original chiptune demo (except the anthems, hymns and Welsh songs); each
// line is now played by a sampled instrument, and the recitations are spoken.

/** What the reciters say. Both are public-domain verse, one per programme language. */
const POEMS: Record<LanguageCode, string> = {
  // Evan James, "Hen Wlad Fy Nhadau" (1856)
  cy: 'Mae hen wlad fy nhadau yn annwyl i mi, gwlad beirdd a chantorion, enwogion o fri. '
    + 'Ei gwrol ryfelwyr, gwladgarwyr tra mad, dros ryddid collasant eu gwaed.',
  // Gustavo Adolfo Bécquer, Rima LIII (1871)
  es: 'Volverán las oscuras golondrinas en tu balcón sus nidos a colgar, '
    + 'y otra vez con el ala a sus cristales, jugando llamarán.',
};
export const SPEECH_LANG: Record<LanguageCode, string> = { cy: 'cy-GB', es: 'es-AR' };

/** Each piece drives the synth; MUSIC_BY_KIND maps a programme kind to them.
 *  `lang` is the item's language: only the spoken pieces use it. */
export const MUSIC: Record<string, (s: Synth, lang?: LanguageCode) => void> = {
  ...Object.fromEntries(Object.entries({ ...HYMNS, ...FOLK_SONGS }).map(([key, tune]) => [key, (s: Synth) => singTune(s, tune)])),
  ...Object.fromEntries(Object.entries(FOLKLORE).map(([key, piece]) => [key, (s: Synth) => piece.play(s, piece)])),
  choir(s: Synth): void {
    const bpm=78;
    s.track([
      ['G4',1],['A4',.5],['B4',.5],['G4',1],['G4',1],
      ['A4',1],['B4',1],['A4',.5],['G4',.5],
      ['D5',1],['C5',1],['B4',2],
      ['G4',2],['A4',1],['G4',3],
      ['C5',1],['B4',.5],['A4',.5],['G4',1],['A4',1],
      ['B4',1],['A4',1],['G4',1],['F#4',1],
      ['A4',1.5],['G4',.5],['F#4',1],['E4',1],
      ['G4',3.5],['R',.5],
    ], bpm, 'choir_aahs', 75);
    s.track([
      ['E4',1],['F#4',.5],['G4',.5],['E4',1],['E4',1],
      ['F#4',1],['G4',1],['F#4',.5],['E4',.5],
      ['B4',1],['A4',1],['G4',2],
      ['E4',2],['F#4',1],['E4',3],
      ['A4',1],['G4',.5],['F#4',.5],['E4',1],['F#4',1],
      ['G4',1],['F#4',1],['E4',1],['D4',1],
      ['F#4',1.5],['E4',.5],['D4',1],['C4',1],
      ['E4',3.5],['R',.5],
    ], bpm, 'choir_aahs', 62);
    s.track([
      ['G2',2],['D3',2],['A2',2],['D3',2],
      ['D3',2],['A3',2],['G2',4],
      ['C3',2],['F3',2],['G2',2],['D3',2],
      ['G2',4],['R',0],
    ], bpm, 'choir_aahs', 85);
  },
  solo(s: Synth): void {
    const bpm=70;
    s.track([
      ['E5',1.5],['D5',.5],['C5',1],['D5',1],
      ['E5',1],['E5',1],['E5',2],
      ['D5',1],['D5',1],['D5',2],
      ['E5',1],['G5',1],['G5',2],
      ['E5',1.5],['D5',.5],['C5',1],['D5',1],
      ['E5',1],['E5',1],['E5',1],['D5',1],
      ['D5',1],['E5',1],['D5',1],['C5',1],
      ['C5',4],
    ], bpm, 'voice_oohs', 85);
    s.track([
      ['C3',2],['G3',2],['C3',4],
      ['G2',2],['G3',2],['C3',2],['E3',2],
      ['C3',2],['G3',2],['C3',4],
      ['G2',4],['C3',4],
    ], bpm, 'choir_aahs', 50);
  },
  duo(s: Synth): void {
    const bpm=96;
    s.track([
      ['G5',1],['E5',1],['F5',1],['D5',1],
      ['E5',1],['C5',1],['D5',2],
      ['G5',1],['A5',1],['B5',1],['G5',1],
      ['A5',2],['G5',2],
      ['F5',1],['G5',1],['A5',2],
      ['G5',2],['E5',2],
      ['D5',1],['E5',1],['F5',1],['G5',1],
      ['C5',4],
    ], bpm, 'voice_oohs', 84);
    s.track([
      ['E5',1],['C5',1],['D5',1],['B4',1],
      ['C5',1],['A4',1],['B4',2],
      ['E5',1],['F5',1],['G5',1],['E5',1],
      ['F5',2],['E5',2],
      ['D5',1],['E5',1],['F5',2],
      ['E5',2],['C5',2],
      ['B4',1],['C5',1],['D5',1],['E5',1],
      ['A4',4],
    ], bpm, 'choir_aahs', 68);
    s.track([
      ['C3',2],['G2',2],['C3',2],['G3',2],
      ['C3',2],['D3',2],['G2',4],
      ['F3',2],['C3',2],['G2',2],['C3',2],
      ['G2',4],['C3',4],
    ], bpm, 'choir_aahs', 46);
  },
  violin(s: Synth): void {
    const bpm=62;
    const mel: Note[]=[
      ['A5',2],['G5',1],['F#5',1],
      ['E5',1.5],['D5',.5],['E5',2],
      ['F#5',1],['E5',1],['D5',1],['C#5',1],
      ['D5',4],
      ['A5',2],['B5',1],['C#6',1],
      ['D6',2],['C#6',2],
      ['B5',1.5],['A5',.5],['G5',1],['F#5',1],
      ['A5',4],
    ];
    s.track(mel, bpm, 'violin', 115);
    s.track([
      ['D3',2],['A3',2],['A2',4],
      ['D3',2],['A2',2],['D3',4],
      ['G3',2],['D3',2],['A2',4],
      ['D3',4],['A2',4],
    ], bpm, 'violin', 70);
  },
  trumpet(s: Synth): void {
    const bpm=110;
    s.track([
      ['C5',.5],['E5',.5],['G5',.5],['C6',.5],
      ['B5',1],['G5',.5],['A5',.5],
      ['G5',1],['E5',.5],['F5',.5],
      ['E5',2],['R',.5],
      ['G5',.5],['A5',.5],['B5',.5],['C6',.5],
      ['D6',1],['C6',.5],['B5',.5],
      ['A5',1],['G5',.5],['A5',.5],
      ['G5',2.5],['R',.5],
      ['C6',1],['B5',.5],['A5',.5],
      ['G5',1],['F5',.5],['E5',.5],
      ['D5',1],['C5',.5],['D5',.5],
      ['C5',2.5],['R',.5],
    ], bpm, 'trumpet', 86);
    s.track([
      ['C3',1],['G3',1],['C3',1],['G3',1],
      ['G2',2],['D3',2],['C3',2],['G2',2],
      ['C3',2.5],['R',.5],
      ['C3',2],['G3',2],['G2',2],['G3',2],
      ['D3',2],['G2',2],['C3',2.5],['R',.5],
      ['F3',2],['C3',2],['G2',2],['G3',2],
      ['C3',2.5],['R',.5],
    ], bpm, 'choir_aahs', 46);
  },
  recitation(s: Synth, lang: LanguageCode = 'cy'): void {
    s.say(POEMS[lang], { lang: SPEECH_LANG[lang], voice: 'reciter', rate: 0.85 });
  },
  cydadrodd(s: Synth, lang: LanguageCode = 'cy'): void {
    s.say(POEMS[lang], { lang: SPEECH_LANG[lang], voice: 'group', rate: 0.8 });
  },
  folk(s: Synth): void {
    const bpm = 84;
    s.track([
      ['G4',1],['A4',1],['B4',1],
      ['C5',2],['B4',1],
      ['A4',1],['G4',1],['A4',1],
      ['G4',3],
      ['D5',1],['D5',1],['C5',1],
      ['B4',2],['A4',1],
      ['G4',1],['A4',1],['B4',1],
      ['G4',3],
      ['E5',1],['E5',1],['D5',1],
      ['C5',2],['B4',1],
      ['A4',1],['B4',1],['C5',1],
      ['D5',3],
      ['G4',1],['A4',1],['B4',1],
      ['C5',1],['B4',1],['A4',1],
      ['G4',1],['A4',1],['G4',1],
      ['G4',3],
    ], bpm, 'voice_oohs', 82);
    s.track([
      ['G3',3],['C3',3],['D3',3],['G2',3],
      ['G3',3],['G3',3],['G2',3],['G2',3],
      ['C3',3],['G3',3],['F3',3],['G3',3],
      ['G2',3],['C3',3],['G2',3],['G2',3],
    ], bpm, 'choir_aahs', 50);
  },
  dance(s: Synth): void {
    const bpm = 138;
    s.track([
      ['E5',.5],['D5',.5],['C5',.5],['D5',.5],
      ['E5',.5],['E5',.5],['E5',1],
      ['D5',.5],['D5',.5],['D5',1],
      ['E5',.5],['G5',.5],['G5',1],
      ['E5',.5],['D5',.5],['C5',.5],['D5',.5],
      ['E5',.5],['E5',.5],['E5',.5],['E5',.5],
      ['D5',.5],['E5',.5],['D5',.5],['C5',.5],
      ['C5',2],
      ['G4',.5],['A4',.5],['B4',.5],['C5',.5],
      ['D5',.5],['E5',.5],['F5',.5],['G5',.5],
      ['A5',1],['G5',.5],['F5',.5],
      ['E5',1],['D5',1],
      ['C5',.5],['D5',.5],['E5',.5],['F5',.5],
      ['E5',.5],['D5',.5],['C5',.5],['B4',.5],
      ['A4',.5],['B4',.5],['C5',.5],['D5',.5],
      ['C5',2],
    ], bpm, 'violin', 115);
    s.track([
      ['C3',1],['G2',1],['C3',1],['G2',1],
      ['G2',1],['G3',1],['C3',2],
      ['C3',1],['G2',1],['C3',1],['G2',1],
      ['C3',2],['G2',2],
      ['F3',1],['C3',1],['F3',1],['C3',1],
      ['G2',2],['G3',2],
      ['C3',1],['G2',1],['G3',1],['G2',1],
      ['C3',4],
    ], bpm, 'violin', 70);
  },
  hymn(s: Synth): void {
    const bpm = 60;
    s.track([
      ['G4',2],['G4',1],['A4',2],['G4',1],
      ['F4',2],['E4',1],['D4',3],
      ['D4',2],['E4',1],['F4',2],['E4',1],
      ['D4',2],['C4',1],['D4',3],
      ['G4',2],['A4',1],['B4',2],['A4',1],
      ['C5',2],['B4',1],['A4',3],
      ['A4',2],['G4',1],['F4',2],['G4',1],
      ['E4',2],['D4',1],['C4',3],
    ], bpm, 'choir_aahs', 78);
    s.track([
      ['E4',3],['F4',3],
      ['C4',3],['B3',3],
      ['B3',3],['C4',3],
      ['A3',3],['B3',3],
      ['C4',3],['F4',3],
      ['E4',3],['F4',3],
      ['F4',3],['D4',3],
      ['C4',3],['G3',3],
    ], bpm, 'choir_aahs', 62);
    s.track([
      ['C3',3],['F2',3],
      ['G2',3],['G3',3],
      ['G2',3],['C3',3],
      ['D3',3],['G2',3],
      ['C3',3],['F3',3],
      ['A2',3],['D3',3],
      ['D3',3],['G2',3],
      ['C3',3],['G2',3],
    ], bpm, 'choir_aahs', 80);
  },
  delynnewydd(s: Synth): void {
    const bpm = 126;
    // Melody — violin: G major arpeggio figure (A), stepwise arch (B), forte drive (C)
    s.track([
      // A section ×2 (bars 3-6)
      ['G4',.5],['B4',.5],['D5',.5],['G5',.5], ['A5',2],
      ['G5',.5],['F#5',.5],['E5',.5],['D5',.5], ['B4',2],
      ['G4',.5],['B4',.5],['D5',.5],['G5',.5], ['A5',1],['B5',1],
      ['A5',.5],['G5',.5],['F#5',.5],['E5',.5], ['D5',2],
      // B section (bars 7-10)
      ['D5',1],['E5',1],['F#5',1],['G5',1],
      ['A5',2],['G5',1],['F#5',1],
      ['G5',1],['F#5',1],['E5',1],['D5',1],
      ['G4',4],
      // C section — forte, accented quarters (bars 11-14)
      ['G4',1],['A4',1],['B4',1],['D5',1],
      ['G5',2],['F#5',2],
      ['G4',1],['A4',1],['B4',1],['D5',1],
      ['G5',2],['G4',2],
    ], bpm, 'violin', 112);
    // Harmony — diatonic thirds below the melody
    s.track([
      ['E4',.5],['G4',.5],['B4',.5],['E5',.5], ['F#5',2],
      ['E5',.5],['D5',.5],['C5',.5],['B4',.5], ['G4',2],
      ['E4',.5],['G4',.5],['B4',.5],['E5',.5], ['F#5',1],['G5',1],
      ['F#5',.5],['E5',.5],['D5',.5],['C5',.5], ['B4',2],
      ['B4',1],['C5',1],['D5',1],['E5',1],
      ['F#5',2],['E5',1],['D5',1],
      ['E5',1],['D5',1],['C5',1],['B4',1],
      ['E4',4],
      ['E4',1],['F#4',1],['G4',1],['B4',1],
      ['E5',2],['D5',2],
      ['E4',1],['F#4',1],['G4',1],['B4',1],
      ['E5',2],['E4',2],
    ], bpm, 'violin', 84);
    // Bass — root–fifth quarter-note pulse
    s.track([
      ['G2',2],['D3',2],
      ['G2',2],['D3',2],
      ['G2',2],['D3',2],
      ['D3',2],['G2',2],
      ['G2',2],['D3',2],
      ['D3',2],['A2',2],
      ['G2',2],['D3',2],
      ['G2',4],
      ['G2',4],
      ['D3',4],
      ['G2',4],
      ['G2',2],['D3',2],
    ], bpm, 'violin', 70);
  },
  // Blas Parera, "Himno Nacional Argentino" (1813), as sung today: the first
  // stanza, then the last "Y los libres del mundo responden".
  anthemAr(s: Synth): void {
    const bpm=92;
    s.track([
      ['F4',.5],['G4',.5],['A4',.5],
      ['A#4',1],['A#4',.75],['D5',.25],['C5',.5],['A#4',.5],['A4',.75],['G4',.25],
      ['F4',1.5],['D4',.5],['A#3',1],['D4',.75],['F4',.25],
      ['D#4',1],['D#4',.75],['G4',.25],['F4',1],['G4',.75],['A4',.25],
      ['A#4',2],['R',.5],['A#3',.5],['A#3',.75],['C4',.25],
      ['D4',1],['D4',.75],['D4',.25],['D4',.5],['F4',.5],['E4',.5],['G4',.5],
      ['G4',1],['F4',1],['R',1],['F4',.75],['A4',.25],
      ['G4',1],['G4',.75],['A#4',.25],['E4',1],['E4',.75],['G4',.25],
      ['F4',2],['R',.5],['F4',.5],['G4',.5],['A4',.5],
      ['A#4',1],['A#4',.75],['A4',.25],['G4',.5],['F4',.5],['D#4',.75],['D4',.25],
      ['F4',1],['D#4',1],['R',1],['D#4',.5],['G4',.5],
      ['F4',.5],['A#4',.5],['A#4',.5],['D5',.5],['D5',.5],['C5',.5],['A#4',.5],['A4',.5],
      ['A#4',3],
    ], bpm, 'choir_aahs', 90);
    s.track([
      ['R',1.5],
      ['D4',4],['D4',4],['A#3',2],['C4',2],['D4',4],
      ['A#3',2],['A#3',2],['A3',4],['A#3',4],['A3',4],
      ['D4',2],['A#3',2],['A3',4],['D4',2],['C4',2],['D4',3],
    ], bpm, 'voice_oohs', 58);
    s.track([
      ['R',1.5],
      ['A#2',4],['A#2',4],['D#3',2],['F2',2],['A#2',4],
      ['A#2',2],['C3',2],['F2',4],['C3',4],['F2',4],
      ['A#2',2],['D#3',2],['F2',4],['F2',4],['A#2',3],
    ], bpm, 'choir_aahs', 78);
  },
  // Traditional: the first two lines and the start of the third.
  arHydYNos(s: Synth): void {
    const bpm=88;
    const line: Note[] = [
      ['G4',1.5],['F#4',.5],['E4',1],['G4',1], ['A4',1.5],['G4',.5],['F#4',1],['D4',1],
      ['E4',2],['F#4',1.5],['F#4',.5], ['G4',4],
    ];
    const bass: Note[] = [['G2',2],['E3',2],['C3',2],['D3',2],['C3',2],['D3',2],['G2',4]];
    s.track([...line, ...line], bpm, 'voice_oohs', 88);
    s.track([...bass, ...bass], bpm, 'choir_aahs', 52);
  },
  // Traditional lullaby.
  suoGan(s: Synth): void {
    const bpm=75;
    const line: Note[] = [
      ['G4',1.5],['A4',.5],['B4',.5],['D5',1.5], ['A4',1.5],['G4',.5],['B4',.5],['A4',1.5],
      ['G4',1.5],['A4',.5],['B4',.5],['D5',1.5], ['A4',1],['B4',1],['G4',2],
    ];
    const bass: Note[] = [['G2',4],['A2',4],['G2',4],['A2',2],['G2',2]];
    s.track([...line, ...line], bpm, 'voice_oohs', 86);
    s.track([...bass, ...bass], bpm, 'choir_aahs', 50);
  },
  // John Hughes (1872–1914), the verse of "Calon Lân".
  calonLan(s: Synth): void {
    const bpm=100;
    s.track([
      ['D4',.5],['G4',.5],
      ['B4',1.5],['G4',.5],['A4',.5],['B4',.5], ['G4',1],['D4',1],['E4',.5],['F#4',.5],
      ['G4',1.5],['E4',.5],['C5',.5],['B4',.5], ['B4',1],['A4',1],['D4',.5],['G4',.5],
      ['B4',1.5],['G4',.5],['A4',.5],['B4',.5], ['G4',1],['E4',1],['G4',.5],['F#4',.25],['E4',.25],
      ['D4',1.5],['G4',.5],['G4',.5],['F#4',.5], ['G4',2],
    ], bpm, 'choir_aahs', 86);
    s.track([
      ['R',1],['D4',3],['B3',3],['C4',3],['F#3',3],['D4',3],['C4',3],['B3',1.5],['C4',1.5],['B3',2],
    ], bpm, 'voice_oohs', 56);
    s.track([
      ['R',1],['G2',3],['G2',3],['C3',3],['D3',3],['G2',3],['C3',3],['D3',3],['G2',2],
    ], bpm, 'choir_aahs', 74);
  },
  // James James, "Hen Wlad Fy Nhadau" (1856): the chorus, "Gwlad, gwlad".
  anthemCy(s: Synth): void {
    const bpm=84;
    s.track([
      ['G4',3], ['C5',3],
      ['G4',1],['E4',1],['C4',1], ['C4',1],['B3',1],['C4',1],
      ['D4',2],['G4',1],
      ['G4',2],['E4',.5],['F4',.5], ['G4',2],['C5',1],
      ['C5',2],['A4',.5],['B4',.5], ['C5',2],['A4',1],
      ['G4',1],['E4',1],['C4',1], ['D4',1],['E4',1],['D4',1],
      ['C4',6],
    ], bpm, 'choir_aahs', 90);
    s.track([
      ['E4',3],['G4',3],['E4',3],['G3',3],['B3',3],
      ['E4',3],['E4',3],['F4',3],['F4',3],['E4',3],['B3',3],['G3',6],
    ], bpm, 'voice_oohs', 60);
    s.track([
      ['C3',3],['C3',3],['C3',3],['C3',3],['G2',3],
      ['C3',3],['C3',3],['F2',3],['F2',3],['C3',3],['G2',3],['C3',6],
    ], bpm, 'choir_aahs', 78);
  },
  ceremoni(s: Synth): void {
    const bpm = 108;
    // ─── Three fanfare calls (~7.1 s) ───────────────────────────────
    s.track([
      ['R',.5],
      ['C5',.4],['E5',.4],['G5',.4],['C6',1.5],['R',1.3],   // call 1
      ['C5',.4],['E5',.4],['G5',.4],['C6',1.5],['R',1.3],   // call 2
      ['C5',.3],['E5',.3],['G5',.3],['C6',.5],['G5',.3],['C6',2.0],['R',.5], // call 3
      // ─── Processional ─────────────────────────────────────────────
      ['G4',1],['A4',1],['B4',1],['C5',2],
      ['D5',1],['C5',1],['B4',2],
      ['A4',1],['G4',1],['A4',1],['B4',1],
      ['G4',4],
      // ─── Dance ────────────────────────────────────────────────────
      ['G5',.5],['A5',.5],['G5',.5],['F#5',.5],['G5',2],
      ['A5',.5],['B5',.5],['A5',.5],['G5',.5],['A5',2],
      ['D5',.5],['E5',.5],['F#5',.5],['G5',.5],['A5',2],
      ['G5',1],['F#5',1],['E5',1],['D5',1],
      ['G5',1],['A5',1],['G5',.5],['F#5',.5],['G5',2],
      ['G5',4],
    ], bpm, 'trumpet', 88);
    // ─── Harmony + bass enter after calls (~7.1 s) ──────────────────
    s.track([
      ['E5',1],['F#5',1],['G5',1],['A5',2],['B5',1],['A5',1],['G5',2],
      ['F#5',1],['E5',1],['F#5',1],['G5',1],['E5',4],
      ['E5',.5],['F#5',.5],['E5',.5],['D5',.5],['E5',2],
      ['F#5',.5],['G5',.5],['F#5',.5],['E5',.5],['F#5',2],
      ['B4',.5],['C5',.5],['D5',.5],['E5',.5],['F#5',2],
      ['E5',1],['D5',1],['C5',1],['B4',1],
      ['E5',1],['F#5',1],['E5',.5],['D5',.5],['E5',2],
      ['E5',4],
    ], bpm, 'choir_aahs', 60, 7.1);
    s.track([
      ['C3',2],['G2',2],['C3',2],['G2',2],
      ['G2',2],['D3',2],['C3',2],['G2',2],['G2',4],
      ['C3',1],['G2',1],['C3',1],['G2',1],
      ['C3',2],['G3',2],['C3',2],['G2',2],
      ['F3',1],['C3',1],['G2',1],['D3',1],
      ['G2',1],['G3',1],['C3',1],['G2',1],
      ['C3',4],
    ], bpm, 'choir_aahs', 70, 7.1);
  },
};

// Program kind → pool of MUSIC piece keys (picked per entrant via seeded rng).
/** Titles of the songs, hymns and dances a competition can name in its `songs`. */
export const SONGS: Record<string, string> = {
  arHydYNos: 'Ar Hyd y Nos',
  suoGan: 'Suo Gân',
  calonLan: 'Calon Lân',
  ...Object.fromEntries(Object.entries({ ...HYMNS, ...FOLK_SONGS, ...FOLKLORE }).map(([key, { title }]) => [key, title])),
};

export const MUSIC_BY_KIND = {
  solo:         ['solo', 'folk', 'hymn'],
  recitacion:   ['recitation'],
  cydadrodd:    ['cydadrodd'],
  coro:         ['choir', 'hymn'],
  conjunto:     ['choir', 'folk'],
  parti:        ['choir', 'folk'],
  deuawd:       ['duo'],
  dawns:        ['dance', 'delynnewydd'],
  instrumental: ['violin', 'trumpet', 'duo'],
  ceremony:     ['ceremoni'],
};

/** Every note the pieces play, by instrument, so the synth loads no more than that. */
export function notesUsed(): Partial<Record<InstrumentName, Set<string>>> {
  const used: Partial<Record<InstrumentName, Set<string>>> = {};
  const listener = new Synth(); // never booted: it makes no sound
  listener.track = (seq, _bpm, name) => {
    const notes = (used[name] ??= new Set());
    for (const [note, dur] of seq) if (note !== 'R' && dur > 0) notes.add(note);
    return 0;
  };
  for (const play of Object.values(MUSIC)) play(listener);
  return used;
}
