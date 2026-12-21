// Audio engine: sampled General MIDI instruments and applause (smplr, streamed
// from a CDN) and the browser's speech synthesis for the announcer and the
// recitations. Nothing here is bundled or hosted by this repo.

/** One step of a track: note name (or 'R' for a rest) and duration in beats. */
export type Note = [string, number];

/** The sampled voices the pieces in music.ts are written for. */
export type InstrumentName = 'choir_aahs' | 'voice_oohs' | 'violin' | 'trumpet' | 'applause';

const INSTRUMENTS: readonly InstrumentName[] = ['choir_aahs', 'voice_oohs', 'violin', 'trumpet', 'applause'];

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
  Soundfont(ac: AudioContext, options: { instrument: string; destination: AudioNode }): SampledInstrument;
}

export interface SayOptions {
  /** BCP 47 tag; the voice is picked by its primary subtag. */
  lang?: string;
  rate?: number;
  pitch?: number;
}

/** Which voice languages to try, in order, for a requested language. */
const VOICE_FALLBACKS: Record<string, readonly string[]> = {
  // Welsh voices are rare; a British English voice reads Welsh text least badly.
  cy: ['cy', 'en-GB', 'en'],
  es: ['es-AR', 'es'],
};

/** The best installed voice for `lang`, or undefined to let the browser choose. */
export function pickVoice<V extends { lang: string }>(voices: readonly V[], lang: string): V | undefined {
  const primary = lang.split('-')[0] as string;
  const wanted = VOICE_FALLBACKS[primary] ?? [lang, primary];
  // Android reports tags with an underscore (es_AR).
  const tag = (v: V) => v.lang.replace('_', '-').toLowerCase();
  for (const want of wanted) {
    const hit = voices.find(v => tag(v) === want.toLowerCase() || tag(v).startsWith(`${want.toLowerCase()}-`));
    if (hit) return hit;
  }
  return undefined;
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
  private booting: Promise<boolean> | null = null;
  private readonly loadSmplr: () => Promise<SmplrModule>;

  constructor(loadSmplr: () => Promise<SmplrModule> = () => import(SMPLR_URL)) {
    this.loadSmplr = loadSmplr;
  }

  /**
   * Starts audio. Call from a user gesture: the context is created before the
   * first await. Resolves true once the first instrument can play, or false if
   * samples are unavailable or still loading after BOOT_WAIT_MS — the show
   * goes on either way, and instruments join as they arrive.
   */
  boot(): Promise<boolean> {
    if (this.booting) return this.booting;
    this.ac = new (window.AudioContext
      || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    this.out = this.ac.createGain(); this.out.gain.value = this.vol;
    this.out.connect(this.ac.destination);
    this.ready = true;
    // Chrome fills its voice list asynchronously; asking now means it is there
    // by the first announcement.
    if ('speechSynthesis' in window) speechSynthesis.getVoices();

    const first = this.loadInstruments(this.ac, this.out);
    const giveUp = new Promise<boolean>(res => setTimeout(() => res(false), BOOT_WAIT_MS));
    this.booting = Promise.race([first, giveUp]);
    return this.booting;
  }

  /** Resolves true when the first instrument is playable, false if none can be. */
  private async loadInstruments(ac: AudioContext, out: GainNode): Promise<boolean> {
    let Soundfont: SmplrModule['Soundfont'];
    try {
      ({ Soundfont } = await this.loadSmplr());
    } catch {
      return false;
    }
    const loads = INSTRUMENTS.map(async name => {
      const inst = Soundfont(ac, { instrument: name, destination: out });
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

  /** Speaks `text`, replacing whatever was being said. Silent when muted. */
  say(text: string, { lang = 'cy-GB', rate = 0.95, pitch = 1 }: SayOptions = {}): void {
    if (!('speechSynthesis' in window) || this.vol === 0) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = rate; u.pitch = pitch;
    const voice = pickVoice(speechSynthesis.getVoices(), lang);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    speechSynthesis.speak(u);
  }

  silence(): void {
    for (const inst of Object.values(this.inst)) inst.stop();
    this.nodes.forEach(n => { try { n.stop?.(); n.disconnect?.(); } catch(e){} });
    this.nodes = [];
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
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

  /** Master volume. Speech bypasses the gain node, so muting cancels it. */
  setVol(v: number): void {
    this.vol = v;
    if (this.out && this.ac) this.out.gain.linearRampToValueAtTime(v, this.ac.currentTime + 0.05);
    if (v === 0 && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
}
