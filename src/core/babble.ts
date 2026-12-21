// Turns a line of text into made-up speech: syllables with a vowel, a consonant
// and a pitch, plus the closed captions that go with them. Pure module; the
// sound itself is made in render/voice.ts.

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
/** What a syllable starts with: nothing, a burst (p, t, k), a hiss (s, f) or a hum (m, n, l). */
export type Onset = 'none' | 'stop' | 'hiss' | 'hum';

export interface Syllable {
  /** Seconds from the start of the speech. */
  at: number;
  dur: number;
  vowel: Vowel;
  onset: Onset;
  /** Multiplies the speaker's own pitch. */
  pitch: number;
}

export interface Cue {
  at: number;
  end: number;
  text: string;
}

export interface Speech {
  dur: number;
  syllables: Syllable[];
  cues: Cue[];
}

export interface BabbleOptions {
  /** 1 is a brisk announcer; lower is slower. */
  rate?: number;
  /** Seconds available: a longer line is said faster to fit. */
  fit?: number;
}

const SYLLABLE = 0.15;
const COMMA = 0.18;
const STOP = 0.32;
/** The longest caption shown at once, in characters. */
export const MAX_CAPTION = 64;
/** A caption stays up this long after its last syllable, unless another follows. */
const LINGER = 0.9;

// y and w are vowels in Welsh, and this only has to sound plausible.
const VOWELS: Record<string, Vowel> = { a: 'a', e: 'e', i: 'i', y: 'i', o: 'o', u: 'u', w: 'u' };
/** A digit is said as two syllables, about what it takes in either language. */
const DIGIT: readonly Vowel[] = ['i', 'o'];

function onsetOf(consonants: string): Onset {
  const c = consonants.at(-1) ?? '';
  if (!c) return 'none';
  if ('ptkcbdgq'.includes(c)) return 'stop';
  if ('sfzjxhv'.includes(c)) return 'hiss';
  return 'hum';
}

/** The vowels of a word, each with the consonant before it. */
function syllablesOf(word: string): { vowel: Vowel; onset: Onset }[] {
  // NFD splits accents off their letters, so á and ŵ read as a and w.
  const plain = word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const out: { vowel: Vowel; onset: Onset }[] = [];
  for (const [, consonants = '', vowels, digit] of plain.matchAll(/([^aeiouyw\d]*)(?:([aeiouyw]+)|(\d))/g)) {
    if (digit) DIGIT.forEach(vowel => out.push({ vowel, onset: 'hum' }));
    else out.push({ vowel: VOWELS[(vowels as string)[0] as string] as Vowel, onset: onsetOf(consonants.replace(/[^a-z]/g, '')) });
  }
  return out;
}

/** Splits a line into captions of at most MAX_CAPTION, after punctuation when it can. */
function captionsOf(words: string[]): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  for (const word of words) {
    const length = [...current, word].join(' ').length;
    const sentenceOver = /[.!?]$/.test(current.at(-1) ?? '') && current.join(' ').length > MAX_CAPTION / 2;
    if (current.length && (length > MAX_CAPTION || sentenceOver)) { out.push(current); current = []; }
    current.push(word);
  }
  if (current.length) out.push(current);
  return out;
}

export function babble(text: string, { rate = 1, fit }: BabbleOptions = {}): Speech {
  const syllables: Syllable[] = [];
  const cues: Cue[] = [];
  let t = 0;
  let n = 0;
  for (const caption of captionsOf(text.split(/\s+/).filter(Boolean))) {
    const at = t;
    for (const word of caption) {
      const parts = syllablesOf(word);
      const ends = /[.!?]["»)]*$/.test(word);
      parts.forEach(({ vowel, onset }, i) => {
        const last = ends && i === parts.length - 1;
        const dur = SYLLABLE * (last ? 1.5 : i === parts.length - 1 ? 1.1 : 0.95);
        // A slow wave over the phrase, a lift at the start of each word, and a
        // fall (or a rise, for a question) at the end of a sentence.
        const lift = i === 0 ? 0.07 : 0;
        const close = last ? (word.includes('?') ? 0.25 : -0.18) : 0;
        syllables.push({ at: t, dur, vowel, onset, pitch: 1 + 0.09 * Math.sin(n * 1.7) + lift + close });
        t += dur;
        n += 1;
      });
      if (ends) t += STOP;
      else if (/[,;:—]$/.test(word)) t += COMMA;
    }
    cues.push({ at, end: t, text: caption.join(' ') });
  }

  const scale = Math.min(1 / rate, fit && t > 0 ? fit / t : Infinity);
  const dur = t * scale;
  return {
    dur,
    syllables: syllables.map(s => ({ ...s, at: s.at * scale, dur: s.dur * scale })),
    cues: cues.map((c, i) => ({
      text: c.text,
      at: c.at * scale,
      end: c.end * scale + (i === cues.length - 1 ? LINGER : 0),
    })),
  };
}

/** The caption showing `t` seconds into the speech, or null. */
export function cueAt(cues: readonly Cue[], t: number): Cue | null {
  return cues.find(c => t >= c.at && t < c.end) ?? null;
}
