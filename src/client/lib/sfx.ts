/**
 * The sound kit.
 *
 * Every cue is synthesised from oscillators and filtered noise, so the app
 * ships no audio files. Each voice is written as a small arrangement rather than
 * a single beep: a crack is three detonations plus a snap, a coin is three
 * rising blips, a gavel is a strike plus a body thump.
 *
 * Loud cues duck the music so nothing turns to mush.
 */
import {
  audioBuses,
  audioEnabled,
  duckMusic,
  ensureAudio,
  noiseBurst,
  setAudioEnabled,
  tone,
} from './audio';

export type Voice =
  | 'coin'
  | 'thud'
  | 'stamp'
  | 'gavel'
  | 'chime'
  | 'lock'
  | 'tick'
  | 'paper'
  | 'wax'
  | 'burst'
  | 'fanfare'
  | 'knell'
  | 'sting'
  | 'deny'
  | 'wood'
  | 'slide'
  | 'tension';

export function sfxEnabled(): boolean {
  return audioEnabled();
}

export function setSfxEnabled(next: boolean): void {
  // Sound effects only. There is no background music: see music.ts.
  setAudioEnabled(next);
  // Coming back from mute, one quiet knock confirms the switch did something.
  // Only when the graph is already awake: during first render the context is
  // suspended, and queued notes would all fire at once on the first real tap.
  if (next) {
    const ac = ensureAudio();
    if (ac && ac.state === 'running') {
      window.setTimeout(() => {
        const buses = audioBuses();
        if (buses) wood(ac, buses.sfx, ac.currentTime + 0.01);
      }, 30);
    }
  }
}

type Cue = (ac: AudioContext, out: AudioNode, t: number) => void;

/** Three rising blips: crowns moving. */
const coin: Cue = (ac, out, t) => {
  const steps = [1046, 1318, 1568];
  steps.forEach((freq, index) => {
    tone(ac, out, {
      freq,
      at: t + index * 0.045,
      dur: 0.055,
      gain: 0.05,
      type: 'square',
      attack: 0.002,
      release: 0.09,
    });
    tone(ac, out, {
      freq: freq / 2,
      at: t + index * 0.045,
      dur: 0.05,
      gain: 0.02,
      type: 'sine',
      attack: 0.002,
      release: 0.08,
    });
  });
  noiseBurst(ac, out, { at: t, dur: 0.03, gain: 0.05, freq: 6000, filter: 'highpass', shape: 3 });
};

/** A crate set down on wood. */
const thud: Cue = (ac, out, t) => {
  tone(ac, out, {
    freq: 132,
    at: t,
    dur: 0.11,
    gain: 0.15,
    type: 'sine',
    attack: 0.003,
    release: 0.18,
    slideTo: 46,
  });
  noiseBurst(ac, out, {
    at: t,
    dur: 0.09,
    gain: 0.1,
    freq: 320,
    filter: 'lowpass',
    q: 1.1,
    shape: 2.5,
  });
};

/** A rubber stamp pressed onto paper. */
const stamp: Cue = (ac, out, t) => {
  noiseBurst(ac, out, {
    at: t,
    dur: 0.07,
    gain: 0.16,
    freq: 1300,
    sweepTo: 380,
    q: 1.4,
    shape: 2.4,
  });
  tone(ac, out, {
    freq: 104,
    at: t,
    dur: 0.07,
    gain: 0.12,
    type: 'triangle',
    attack: 0.002,
    release: 0.1,
    slideTo: 62,
  });
};

/** The hammer: a strike crack over a heavy wooden body. */
const gavel: Cue = (ac, out, t) => {
  noiseBurst(ac, out, {
    at: t,
    dur: 0.05,
    gain: 0.2,
    freq: 3200,
    sweepTo: 900,
    q: 1.2,
    shape: 3,
  });
  noiseBurst(ac, out, {
    at: t,
    dur: 0.16,
    gain: 0.13,
    freq: 700,
    filter: 'lowpass',
    shape: 2,
  });
  tone(ac, out, {
    freq: 168,
    at: t,
    dur: 0.16,
    gain: 0.18,
    type: 'triangle',
    attack: 0.002,
    release: 0.22,
    slideTo: 52,
  });
};

/** A soft, pleasant confirmation. */
const chime: Cue = (ac, out, t) => {
  for (const [freq, delay, gain] of [
    [880, 0, 0.035],
    [1320, 0.075, 0.028],
    [1760, 0.15, 0.018],
  ] as const) {
    tone(ac, out, {
      freq,
      at: t + delay,
      dur: 0.18,
      gain,
      type: 'triangle',
      attack: 0.008,
      release: 0.6,
    });
  }
};

/** A bolt sliding home: the lock-in confirmation. */
const lock: Cue = (ac, out, t) => {
  noiseBurst(ac, out, { at: t, dur: 0.03, gain: 0.09, freq: 5200, filter: 'highpass', shape: 3 });
  tone(ac, out, {
    freq: 96,
    at: t + 0.03,
    dur: 0.1,
    gain: 0.14,
    type: 'sine',
    attack: 0.002,
    release: 0.13,
    slideTo: 58,
  });
  noiseBurst(ac, out, {
    at: t + 0.03,
    dur: 0.05,
    gain: 0.07,
    freq: 900,
    filter: 'lowpass',
  });
};

/** A slider passing a notch. Deliberately tiny. */
const tick: Cue = (ac, out, t) => {
  noiseBurst(ac, out, { at: t, dur: 0.012, gain: 0.026, freq: 6800, filter: 'highpass', shape: 3 });
};

/** A paper sheet sliding open. */
const paper: Cue = (ac, out, t) => {
  noiseBurst(ac, out, {
    at: t,
    dur: 0.2,
    gain: 0.075,
    freq: 3600,
    sweepTo: 1100,
    q: 0.6,
    shape: 1.2,
  });
};

/** Brittle wax giving way: three crisp detonations and a low snap. */
const wax: Cue = (ac, out, t) => {
  const cracks = [
    [0, 4200, 0.055],
    [0.028, 3200, 0.05],
    [0.061, 2200, 0.06],
  ] as const;
  for (const [delay, freq, dur] of cracks) {
    noiseBurst(ac, out, {
      at: t + delay,
      dur,
      gain: 0.14,
      freq,
      sweepTo: freq * 0.35,
      q: 1.6,
      shape: 2.6,
    });
  }
  tone(ac, out, {
    freq: 210,
    at: t,
    dur: 0.09,
    gain: 0.1,
    type: 'square',
    attack: 0.002,
    release: 0.12,
    slideTo: 90,
  });
};

/** The boom: wax gone, crate open. */
const burst: Cue = (ac, out, t) => {
  noiseBurst(ac, out, {
    at: t,
    dur: 0.4,
    gain: 0.24,
    freq: 7000,
    sweepTo: 220,
    filter: 'lowpass',
    shape: 1.6,
  });
  tone(ac, out, {
    freq: 92,
    at: t,
    dur: 0.42,
    gain: 0.2,
    type: 'sine',
    attack: 0.004,
    release: 0.4,
    slideTo: 32,
  });
  noiseBurst(ac, out, {
    at: t + 0.02,
    dur: 0.3,
    gain: 0.08,
    freq: 1800,
    sweepTo: 600,
    q: 0.8,
  });
};

/** Winning: a short major arpeggio that resolves. */
const fanfare: Cue = (ac, out, t) => {
  const run = [65, 69, 72, 77]; // F A C F
  run.forEach((note, index) => {
    tone(ac, out, {
      freq: 440 * 2 ** ((note - 69) / 12),
      at: t + index * 0.1,
      dur: 0.16,
      gain: 0.06,
      type: 'triangle',
      attack: 0.006,
      release: 0.4,
    });
  });
  // The chord under the last note.
  for (const note of [53, 60, 65]) {
    tone(ac, out, {
      freq: 440 * 2 ** ((note - 69) / 12),
      at: t + 0.3,
      dur: 0.5,
      gain: 0.045,
      type: 'triangle',
      attack: 0.02,
      release: 1.1,
    });
  }
};

/** Missing out: a low bell, no drama. */
const knell: Cue = (ac, out, t) => {
  tone(ac, out, {
    freq: 110,
    at: t,
    dur: 0.4,
    gain: 0.09,
    type: 'sine',
    attack: 0.01,
    release: 1.4,
  });
  tone(ac, out, {
    freq: 165,
    at: t + 0.01,
    dur: 0.35,
    gain: 0.035,
    type: 'sine',
    attack: 0.01,
    release: 1.0,
  });
};

/** Rarity reveal: a fast shimmer, pitched up for the better tiers. */
const sting: Cue = (ac, out, t) => {
  const run = [1046, 1318, 1568, 2093];
  run.forEach((freq, index) => {
    tone(ac, out, {
      freq,
      at: t + index * 0.055,
      dur: 0.1,
      gain: 0.035,
      type: 'triangle',
      attack: 0.004,
      release: 0.5,
    });
  });
};

/** Refused: not enough crowns, or an illegal move. */
const deny: Cue = (ac, out, t) => {
  tone(ac, out, {
    freq: 232,
    at: t,
    dur: 0.09,
    gain: 0.055,
    type: 'square',
    attack: 0.004,
    release: 0.08,
    slideTo: 150,
  });
  noiseBurst(ac, out, { at: t, dur: 0.05, gain: 0.03, freq: 1200, filter: 'lowpass' });
};

const WOOD_STEP_URL = '/assets/sfx/step_wood_2.mp3';

let woodRawPromise: Promise<ArrayBuffer | null> | null = null;
let woodBuffer: AudioBuffer | null = null;
let woodDecodePromise: Promise<AudioBuffer | null> | null = null;
let stepSide = 0;

function fetchWoodRaw(): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!woodRawPromise) {
    woodRawPromise = fetch(WOOD_STEP_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  }
  return woodRawPromise;
}

// Start prefetching the MP3 bytes immediately so the very first click plays without delay.
void fetchWoodRaw();

function loadWoodSteps(ac: AudioContext): Promise<AudioBuffer | null> {
  if (woodBuffer) return Promise.resolve(woodBuffer);
  if (woodDecodePromise) return woodDecodePromise;
  woodDecodePromise = fetchWoodRaw()
    .then(async (raw) => {
      if (!raw) return null;
      woodBuffer = await ac.decodeAudioData(raw.slice(0));
      return woodBuffer;
    })
    .catch(() => {
      woodDecodePromise = null;
      return null;
    });
  return woodDecodePromise;
}

function playWoodBuffer(
  ac: AudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  at: number,
  gain: number,
  rate: number
): void {
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;

  const amp = ac.createGain();
  amp.gain.value = gain;

  src.connect(amp).connect(out);
  src.start(at);
}

/**
 * Real CC0 recording of a calm shoe step on a wooden floor (step_wood_2.mp3).
 * Alternates slightly in playback rate so consecutive clicks feel like natural footsteps.
 */
const wood: Cue = (ac, out, t) => {
  stepSide ^= 1;
  const rate = (stepSide === 0 ? 1.02 : 0.95) * (0.98 + Math.random() * 0.04);

  if (woodBuffer) {
    playWoodBuffer(ac, out, woodBuffer, t, 0.55, rate);
    return;
  }

  const requestedAt = performance.now();
  void loadWoodSteps(ac).then((loaded) => {
    if (!loaded || performance.now() - requestedAt > 200) return;
    playWoodBuffer(ac, out, loaded, ac.currentTime + 0.005, 0.55, rate);
  });
};

/**
 * Soft shoe-on-wood step along the lock slider, using the same downloaded recording.
 */
const slide: Cue = (ac, out, t) => {
  const rate = 0.92 + Math.random() * 0.16;
  if (woodBuffer) {
    playWoodBuffer(ac, out, woodBuffer, t, 0.25, rate);
    return;
  }
  void loadWoodSteps(ac);
};

/**
 * The suspense under a crate.
 *
 * A riser, not a sting: a low drone that creeps upward, air that swells through
 * a band-pass climbing past 2 kHz, and two soft heartbeats. It is mixed quiet on
 * purpose — the tension should be felt in the room, not announced.
 */
const tension: Cue = (ac, out, t) => {
  const length = 1.35;

  // Air: flat noise pushed through a band-pass that climbs, with a swell shape
  // rather than a decay, so it builds instead of snapping.
  const frames = Math.max(1, Math.floor(ac.sampleRate * length));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 4.5;
  filter.frequency.setValueAtTime(320, t);
  filter.frequency.exponentialRampToValueAtTime(2400, t + length);

  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(0.03, t + length * 0.72);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length);

  src.connect(filter).connect(amp).connect(out);
  src.start(t);
  src.stop(t + length + 0.05);

  // Drone: creeps from 46 Hz to 62 Hz, then ducks away as the wax gives.
  tone(ac, out, {
    freq: 46,
    at: t,
    dur: length,
    gain: 0.05,
    type: 'sine',
    attack: 0.5,
    release: 0.5,
    slideTo: 62,
  });

  // Two heartbeats, the second slightly louder: anticipation, not alarm.
  for (const [delay, gain] of [
    [0.16, 0.05],
    [0.62, 0.062],
  ] as const) {
    tone(ac, out, {
      freq: 78,
      at: t + delay,
      dur: 0.08,
      gain,
      type: 'sine',
      attack: 0.004,
      release: 0.12,
      slideTo: 44,
    });
  }
};

const CUES: Record<Voice, Cue> = {
  coin,
  thud,
  stamp,
  gavel,
  chime,
  lock,
  tick,
  paper,
  wax,
  burst,
  fanfare,
  knell,
  sting,
  deny,
  wood,
  slide,
  tension,
};

/** How long the music should duck for each cue, in seconds. 0 means no duck. */
const DUCK: Record<Voice, number> = {
  coin: 0,
  thud: 0.25,
  stamp: 0.3,
  gavel: 0.6,
  chime: 0,
  lock: 0.3,
  tick: 0,
  paper: 0,
  wax: 0.45,
  burst: 1.1,
  fanfare: 1.4,
  knell: 1.0,
  sting: 0.4,
  deny: 0.15,
  wood: 0,
  slide: 0,
  tension: 0,
};

const OPENING_VOICES: ReadonlySet<Voice> = new Set<Voice>([
  'tension',
  'wax',
  'burst',
  'knell',
  'sting',
  'fanfare',
]);

export function sfx(voice: Voice): void {
  const isOpening = OPENING_VOICES.has(voice);
  if (!isOpening && !audioEnabled()) return;
  const ac = ensureAudio();
  if (!ac) return;
  void loadWoodSteps(ac);
  const buses = audioBuses();
  if (!buses) return;

  const duck = DUCK[voice];
  if (duck > 0) duckMusic(duck, 0.4);

  const out = isOpening ? buses.opening : buses.sfx;
  CUES[voice](ac, out, ac.currentTime + 0.01);
}
