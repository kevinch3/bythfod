// The sound of made-up speech: a buzz shaped by three vowel resonances, plus
// noise for the consonants. Generated on the spot, so it costs no download.
import type { Speech, Vowel } from '../core/babble.ts';

export type VoiceName = 'hostEs' | 'hostCy' | 'judge' | 'reciter' | 'group';

interface Voice {
  /** Speaking pitch in Hz. */
  pitch: number;
  /** Shifts the resonances: above 1 sounds like a smaller speaker. */
  size: number;
  /** Detune of each voice speaking at once, in cents. */
  voices: readonly number[];
}

const VOICES: Record<VoiceName, Voice> = {
  hostEs: { pitch: 185, size: 1.12, voices: [0] },
  hostCy: { pitch: 118, size: 0.98, voices: [0] },
  judge: { pitch: 142, size: 1.03, voices: [0] },
  reciter: { pitch: 165, size: 1.08, voices: [0] },
  group: { pitch: 150, size: 1.05, voices: [-1200, -14, 0, 17] },
};

/** The first three resonances of each vowel, in Hz. */
const FORMANTS: Record<Vowel, readonly [number, number, number]> = {
  a: [780, 1250, 2550],
  e: [480, 1850, 2550],
  i: [310, 2200, 2950],
  o: [480, 880, 2450],
  u: [340, 780, 2300],
};
const FORMANT_GAIN = [1, 0.55, 0.22] as const;
/** Keeps speech just above the sampled choir, measured by average loudness. */
const LOUDNESS = 0.38;

/** Schedules `speech` from now; the returned function cuts it short. */
export function utter(ac: BaseAudioContext, out: AudioNode, speech: Speech, name: VoiceName): () => void {
  const { pitch, size, voices } = VOICES[name];
  const t0 = ac.currentTime + 0.05;
  const end = t0 + speech.dur + 0.2;

  const master = ac.createGain();
  master.gain.value = LOUDNESS / Math.sqrt(voices.length);
  master.connect(out);

  // The voiced part: buzz → resonances → loudness of each syllable.
  const level = ac.createGain();
  level.gain.value = 0;
  level.connect(master);
  const formants = FORMANT_GAIN.map(gain => {
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 7;
    const g = ac.createGain();
    g.gain.value = gain;
    filter.connect(g);
    g.connect(level);
    return filter;
  });
  const buzzes = voices.map(cents => {
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.value = cents;
    osc.frequency.value = pitch;
    formants.forEach(f => osc.connect(f));
    osc.start(t0);
    osc.stop(end);
    return osc;
  });

  // The unvoiced part: one stretch of noise, opened for each consonant.
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const hiss = ac.createBiquadFilter();
  hiss.type = 'bandpass';
  hiss.Q.value = 1.2;
  const breath = ac.createGain();
  breath.gain.value = 0;
  noise.connect(hiss);
  hiss.connect(breath);
  breath.connect(master);
  noise.start(t0);
  noise.stop(end);

  for (const s of speech.syllables) {
    const at = t0 + s.at;
    const lead = s.onset === 'none' ? 0 : s.dur * 0.25;
    buzzes.forEach(o => o.frequency.setTargetAtTime(pitch * s.pitch, at, 0.03));
    formants.forEach((f, i) => f.frequency.setTargetAtTime((FORMANTS[s.vowel][i] as number) * size, at + lead * 0.5, 0.022));
    if (s.onset === 'hum') level.gain.setTargetAtTime(0.35, at, 0.012);
    if (s.onset === 'stop' || s.onset === 'hiss') {
      const stop = s.onset === 'stop';
      hiss.frequency.setValueAtTime(stop ? 2200 : 5200, at);
      breath.gain.setTargetAtTime(stop ? 0.22 : 0.13, at, 0.004);
      breath.gain.setTargetAtTime(0, at + lead * (stop ? 0.5 : 1), 0.01);
    }
    level.gain.setTargetAtTime(1, at + lead, 0.014);
    level.gain.setTargetAtTime(0.06, at + s.dur * 0.82, 0.022);
  }
  level.gain.setTargetAtTime(0, t0 + speech.dur, 0.03);

  const stopAll = () => {
    for (const n of [...buzzes, noise]) { try { n.stop(); } catch { /* already over */ } }
    master.disconnect();
  };
  noise.onended = () => master.disconnect();
  return stopAll;
}
