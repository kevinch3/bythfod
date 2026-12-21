// Audio engine: sampled General MIDI instruments and applause (smplr, streamed
// from a CDN) and generated, made-up speech for everyone who talks. Nothing
// here is bundled or hosted by this repo.
import { babble } from '../core/babble.ts';
import type { BabbleOptions, Cue } from '../core/babble.ts';
import { utter } from './voice.ts';
import type { VoiceName } from './voice.ts';

/** One step of a track: note name (or 'R' for a rest) and duration in beats. */
export type Note = [string, number];

/** The sampled voices the pieces in music.ts are written for. */
export type InstrumentName = 'choir_aahs' | 'voice_oohs' | 'violin' | 'trumpet' | 'acoustic_guitar_nylon' | 'applause';

const INSTRUMENTS: readonly InstrumentName[] = ['choir_aahs', 'voice_oohs', 'violin', 'trumpet', 'acoustic_guitar_nylon', 'applause'];

// Pinned: an unversioned URL would follow whatever smplr releases next.
const SMPLR_URL = 'https://unpkg.com/smplr@1.3.0/dist/index.mjs';

/** Master gain with sound on. Above 1 because the samples are recorded quiet:
 *  measured peaks stay under 0.4 at this setting. */
export const MASTER_VOLUME = 1.5;

/** Pitches for successive applause takes, so overlaps do not phase. */
const CLAP_NOTES = ['C4', 'G3', 'E4'] as const;

/** How long boot() holds the show for the first instrument before starting anyway. */
const BOOT_WAIT_MS = 8000;

/** The slice of a smplr instrument this file uses. */
export interface SampledInstrument {
  ready: Promise<void>;
  start(event: { note: string; time: number; duration: number; velocity: number }): unknown;
  stop(): void;
}

/** The slice of the smplr module this file uses. */
export interface SmplrModule {
  Soundfont(ac: AudioContext, options: {
    instrument: string;
    destination: AudioNode;
    notesToLoad?: { notes: (string | number)[]; fallback: 'nearest' };
  }): SampledInstrument;
}

/** The notes each instrument is asked to play, by name. */
export type NotesUsed = Partial<Record<InstrumentName, ReadonlySet<string>>>;

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * The MIDI notes to decode so every one in `notes` is at most a semitone from
 * a sample. Decoded audio is big, over 1 MB a note: all 88 notes of every
 * instrument took some 500 MB, and phones closed the page.
 */
export function samplesFor(notes: Iterable<string>): number[] {
  const midi = [...notes].map(n => (SEMITONE[n[0] ?? ''] ?? 0) + (n[1] === '#' ? 1 : 0) + 12 * (Number(n.at(-1)) + 1));
  return [...new Set(midi.map(m => 3 * Math.round(m / 3)))].sort((a, b) => a - b);
}

export interface SayOptions extends BabbleOptions {
  /** BCP 47 tag of the text, for the captions. */
  lang?: string;
  voice?: VoiceName;
  /** False for a line that is already on screen somewhere else. */
  captions?: boolean;
  /** False to only caption the line. */
  aloud?: boolean;
}

export class Synth {
  /** Created on boot(), which must follow a user gesture. */
  ac: AudioContext | null = null;
  out: GainNode | null = null;
  /** Instruments whose samples have arrived; a missing one plays nothing. */
  inst: Partial<Record<InstrumentName, SampledInstrument>> = {};
  /** Generated-applause nodes, so silence() can stop them. */
  nodes: (AudioNode & { stop?: (when?: number) => void })[] = [];
  vol = MASTER_VOLUME;
  /** The audio context is up: applause works, and tracks play once sampled. */
  ready = false;
  /** Told what is being said, so it can be captioned. */
  onCaptions: ((cues: readonly Cue[], lang: string) => void) | null = null;
  /** Cuts short whoever is talking. */
  private hush: () => void = () => {};
  private booting: Promise<boolean> | null = null;
  private readonly loadSmplr: () => Promise<SmplrModule>;

  constructor(loadSmplr: () => Promise<SmplrModule> = () => import(SMPLR_URL)) {
    this.loadSmplr = loadSmplr;
  }

  /**
   * Starts audio. Call from a user gesture: the context is created before the
   * first await. Resolves true once the first instrument can play, or false if
   * samples are unavailable or still loading after BOOT_WAIT_MS — the show
   * goes on either way, and instruments join as they arrive. Only what `notes`
   * needs is decoded; an instrument it leaves out is not loaded.
   */
  boot(notes: NotesUsed): Promise<boolean> {
    if (this.booting) return this.booting;
    this.ac = new (window.AudioContext
      || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    this.out = this.ac.createGain(); this.out.gain.value = this.vol;
    this.out.connect(this.ac.destination);
    this.ready = true;

    const first = this.loadInstruments(this.ac, this.out, { ...notes, applause: new Set(CLAP_NOTES) });
    const giveUp = new Promise<boolean>(res => setTimeout(() => res(false), BOOT_WAIT_MS));
    this.booting = Promise.race([first, giveUp]);
    return this.booting;
  }

  /** Resolves true when the first instrument is playable, false if none can be. */
  private async loadInstruments(ac: AudioContext, out: GainNode, notes: NotesUsed): Promise<boolean> {
    let Soundfont: SmplrModule['Soundfont'];
    try {
      ({ Soundfont } = await this.loadSmplr());
    } catch {
      return false;
    }
    const loads = INSTRUMENTS.filter(name => notes[name]?.size).map(async name => {
      const inst = Soundfont(ac, {
        instrument: name, destination: out,
        notesToLoad: { notes: samplesFor(notes[name] ?? []), fallback: 'nearest' },
      });
      await inst.ready;
      this.inst[name] = inst;
    });
    // Promise.any: the first to finish wins; it rejects only if all fail.
    return Promise.any(loads).then(() => true, () => false);
  }

  /** Schedules a sequence; returns how long it will sound, in seconds. */
  track(seq: Note[], bpm: number, name: InstrumentName, velocity = 80, delay = 0): number {
    const inst = this.inst[name];
    if (!this.ready || !this.ac || !inst) return 0;
    const spb = 60 / bpm;
    const t0 = this.ac.currentTime;
    let t = t0 + delay + 0.05;
    for (const [note, dur] of seq) {
      if (note !== 'R' && dur > 0) inst.start({ note, time: t, duration: dur * spb * 0.95, velocity });
      t += dur * spb;
    }
    return t - t0;
  }

  /**
   * A bombo: `bar` is one 6/8 bar in eighths, `b` for the drumhead, `r` for
   * the rim and `.` for a rest, repeated `bars` times. Generated, not sampled.
   */
  bombo(bar: string, bars: number, bpm: number): void {
    if (!this.ready || !this.ac || !this.out) return;
    const { ac, out } = this;
    const eighth = 30 / bpm;
    const t0 = ac.currentTime + 0.05;
    for (let i = 0; i < bar.length * bars; i++) {
      const hit = bar[i % bar.length];
      if (hit !== 'b' && hit !== 'r') continue;
      const head = hit === 'b';
      const t = t0 + i * eighth;
      const osc = ac.createOscillator(), g = ac.createGain();
      osc.type = head ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(head ? 120 : 900, t);
      osc.frequency.exponentialRampToValueAtTime(head ? 62 : 500, t + (head ? 0.09 : 0.03));
      g.gain.setValueAtTime(head ? 0.12 : 0.035, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (head ? 0.32 : 0.05));
      osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + 0.35);
      this.nodes.push(osc, g);
    }
  }

  /** Says `text` in made-up speech, replacing whatever was being said. */
  say(text: string, { lang = 'cy', voice = 'hostEs', captions = true, aloud = true, ...pace }: SayOptions = {}): void {
    const speech = babble(text, pace);
    this.hush();
    if (captions) this.onCaptions?.(speech.cues, lang);
    if (aloud && this.ready && this.ac && this.out) this.hush = utter(this.ac, this.out, speech, voice);
  }

  silence(): void {
    for (const inst of Object.values(this.inst)) inst.stop();
    this.nodes.forEach(n => { try { n.stop?.(); n.disconnect?.(); } catch(e){} });
    this.nodes = [];
    this.hush();
  }

  /**
   * Claps for `dur` seconds. The sampled clap swells and dies in about 3.3 s,
   * so longer applause is overlapping takes at different pitches. Until that
   * sample has loaded (or with no connection) it is generated noise instead.
   */
  applause(dur: number): void {
    const inst = this.inst.applause;
    if (!this.ready || !this.ac || !inst) { this.noise(dur, 0.25); return; }
    const TAKE = 3.2, EVERY = 2;
    const t0 = this.ac.currentTime + 0.05;
    for (let at = 0, i = 0; at < dur - 0.5; at += EVERY, i++) {
      inst.start({
        note: CLAP_NOTES[i % CLAP_NOTES.length] as string,
        time: t0 + at, duration: Math.min(TAKE, dur - at), velocity: 100,
      });
    }
  }

  /** Generated applause: the fallback for applause(). */
  noise(dur: number, vol = 0.13): void {
    if (!this.ready) return;
    const ac = this.ac as AudioContext;
    const out = this.out as GainNode;
    const sr = ac.sampleRate;
    const buf = ac.createBuffer(1, Math.ceil(sr*dur), sr);
    const d = buf.getChannelData(0);
    for (let i=0;i<d.length;i++) {
      const t = i/sr;
      const env = t<0.5 ? t/0.5 : t>dur-1.2 ? (dur-t)/1.2 : 1;
      const pulse = Math.sin(t*16)>0.15 ? 1 : 0.22;
      d[i] = (Math.random()*2-1)*env*pulse;
    }
    const src = ac.createBufferSource(); src.buffer = buf;
    const flt = ac.createBiquadFilter();
    flt.type='bandpass'; flt.frequency.value=1200; flt.Q.value=0.7;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(flt); flt.connect(g); g.connect(out);
    src.start(); src.stop(ac.currentTime+dur);
    this.nodes.push(src, flt, g);
  }

  /** A dead microphone: a crackle and a short squeal. */
  micTrouble(): void {
    if (!this.ready || !this.ac || !this.out) return;
    this.noise(1.6, 0.06);
    const t = this.ac.currentTime + 0.4;
    const osc = this.ac.createOscillator(), g = this.ac.createGain();
    osc.frequency.setValueAtTime(1500, t);
    osc.frequency.linearRampToValueAtTime(1900, t + 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.35);
    g.gain.linearRampToValueAtTime(0, t + 0.8);
    osc.connect(g); g.connect(this.out);
    osc.start(t); osc.stop(t + 0.85);
    this.nodes.push(osc, g);
  }

  /** Master volume. */
  setVol(v: number): void {
    this.vol = v;
    if (this.out && this.ac) this.out.gain.linearRampToValueAtTime(v, this.ac.currentTime + 0.05);
  }
}
