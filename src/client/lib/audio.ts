/**
 * The audio graph.
 *
 * One AudioContext for the whole app, one soft limiter, and two buses so music
 * can sit under the sound effects. Everything is synthesised at runtime, so the
 * app ships no audio files and has no third-party licensing to declare.
 *
 * Browsers refuse to start audio before a gesture, so the context is created on
 * the first tap and `resume()` is called on every cue thereafter.
 */

type Buses = {
  music: GainNode;
  sfx: GainNode;
  opening: GainNode;
};

let ctx: AudioContext | null = null;
let buses: Buses | null = null;
let enabled = false;
let noiseCache: AudioBuffer | null = null;

/**
 * Mix levels. The music bus runs above unity on purpose: individual voices are
 * written at musical relative volumes (~0.03), so the station gain is what sets
 * the bed. The limiter downstream keeps the sum from clipping.
 */
const MASTER = 0.85;
export const MUSIC_LEVEL = 1.1;
const SFX_LEVEL = 1.15;

export function audioEnabled(): boolean {
  return enabled;
}

export function setAudioEnabled(next: boolean): void {
  enabled = next;
  if (next) {
    // Do not build the graph here: enabling at startup happens during render,
    // outside any user gesture. `sfx()` creates it on the first real cue, which
    // is always inside a click, so the browser lets it start.
    if (ctx) ensureAudio();
    return;
  }
  // Ramp to silence rather than cutting: a hard stop clicks.
  const ac = ctx;
  const b = buses;
  if (ac && b) {
    const now = ac.currentTime;
    b.music.gain.cancelScheduledValues(now);
    b.music.gain.setTargetAtTime(0, now, 0.06);
    b.sfx.gain.setTargetAtTime(0, now, 0.04);
  }
}

/**
 * Create (or resume) the graph. Safe to call from any handler; returns null in
 * environments without Web Audio.
 */
export function ensureAudio(): AudioContext | null {
  const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Ctor) return null;

  if (!ctx) {
    ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = MASTER;

    // A gentle limiter keeps stacked chiptune voices from clipping, which is
    // what makes cheap game audio sound harsh.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.22;

    const music = ctx.createGain();
    music.gain.value = enabled ? MUSIC_LEVEL : 0;
    const sfx = ctx.createGain();
    sfx.gain.value = enabled ? SFX_LEVEL : 0;
    const opening = ctx.createGain();
    opening.gain.value = SFX_LEVEL;

    music.connect(master);
    sfx.connect(master);
    opening.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);

    buses = { music, sfx, opening };
  }

  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** The two output buses, creating the graph if this is the first call. */
export function audioBuses(): Buses | null {
  const ac = ensureAudio();
  if (!ac) return null;
  if (!buses) return null;
  // Re-arm the levels if the player has just unmuted.
  if (enabled) {
    const now = ac.currentTime;
    if (buses.music.gain.value < MUSIC_LEVEL * 0.99) {
      buses.music.gain.setTargetAtTime(MUSIC_LEVEL, now, 0.08);
    }
    if (buses.sfx.gain.value < SFX_LEVEL * 0.99) {
      buses.sfx.gain.setTargetAtTime(SFX_LEVEL, now, 0.04);
    }
  }
  return buses;
}

/** Silence the graph while the tab is hidden. */
export function suspendAudio(): void {
  if (ctx && ctx.state === 'running') void ctx.suspend();
}

/** Pick the graph back up, if the player still wants sound. */
export function resumeAudio(): void {
  if (ctx && ctx.state === 'suspended' && enabled) void ctx.resume();
}

/** Duck the music under a loud cue, then let it back up. */
export function duckMusic(seconds = 0.5, depth = 0.35): void {
  const ac = ctx;
  const b = buses;
  if (!ac || !b || !enabled) return;
  const now = ac.currentTime;
  b.music.gain.cancelScheduledValues(now);
  b.music.gain.setTargetAtTime(MUSIC_LEVEL * depth, now, 0.02);
  b.music.gain.setTargetAtTime(MUSIC_LEVEL, now + seconds, 0.25);
}

/** A shared noise buffer, rebuilt only if the sample rate changes. */
export function noiseBuffer(ac: AudioContext, seconds = 1): AudioBuffer {
  if (noiseCache && noiseCache.sampleRate === ac.sampleRate) return noiseCache;
  const frames = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  noiseCache = buffer;
  return buffer;
}

/** Equal-tempered MIDI note to Hz. */
export function hz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** One enveloped oscillator voice. Every cue in the game is built from these. */
export type ToneSpec = {
  freq: number;
  /** Absolute AudioContext time. */
  at: number;
  dur: number;
  gain: number;
  type?: OscillatorType | undefined;
  attack?: number | undefined;
  release?: number | undefined;
  detune?: number | undefined;
  /** Glide target in Hz, reached by the end of `dur`. */
  slideTo?: number | undefined;
};

export function tone(ac: AudioContext, dest: AudioNode, spec: ToneSpec): void {
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = spec.type ?? 'sine';
  const at = spec.at;
  const dur = Math.max(0.01, spec.dur);
  const attack = Math.max(0.001, spec.attack ?? 0.005);
  const release = Math.max(0.01, spec.release ?? 0.12);

  osc.frequency.setValueAtTime(Math.max(20, spec.freq), at);
  if (spec.slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.slideTo), at + dur);
  }
  if (spec.detune) osc.detune.setValueAtTime(spec.detune, at);

  const peak = Math.max(0.0002, spec.gain);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.linearRampToValueAtTime(peak, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + attack + dur + release);

  osc.connect(amp).connect(dest);
  osc.start(at);
  osc.stop(at + attack + dur + release + 0.05);
}

/** A filtered noise burst: clicks, cracks, brushes, swishes. */
export type NoiseSpec = {
  at: number;
  dur: number;
  gain: number;
  /** Centre frequency of the band-pass, or the corner of the low-pass. */
  freq: number;
  filter?: 'bandpass' | 'highpass' | 'lowpass' | undefined;
  q?: number | undefined;
  /** Sweep the filter corner to this value by the end of the burst. */
  sweepTo?: number | undefined;
  /** Shape of the decay: 1 is linear, 2 is a snappier square fall-off. */
  shape?: number | undefined;
  /**
   * Seconds to ramp up before decaying. A struck sound starts instantly; a
   * scraped or rubbed one swells, and that swell is what ears hear as "sliding".
   */
  attack?: number | undefined;
};

export function noiseBurst(ac: AudioContext, dest: AudioNode, spec: NoiseSpec): void {
  const dur = Math.max(0.01, spec.dur);
  const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  const shape = spec.shape ?? 2;
  for (let i = 0; i < frames; i++) {
    const fade = (1 - i / frames) ** shape;
    data[i] = (Math.random() * 2 - 1) * fade;
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = spec.filter ?? 'bandpass';
  filter.frequency.setValueAtTime(Math.max(40, spec.freq), spec.at);
  if (spec.sweepTo !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.sweepTo), spec.at + dur);
  }
  filter.Q.value = spec.q ?? 0.9;

  const amp = ac.createGain();
  const peak = Math.max(0.0002, spec.gain);
  const attack = Math.max(0, spec.attack ?? 0);

  if (attack > 0) {
    // Swell then fall away: the signature of a scrape rather than a hit.
    amp.gain.setValueAtTime(0.0001, spec.at);
    amp.gain.linearRampToValueAtTime(peak, spec.at + Math.min(attack, dur * 0.9));
    amp.gain.exponentialRampToValueAtTime(0.0001, spec.at + dur);
  } else {
    amp.gain.value = peak;
  }

  src.connect(filter).connect(amp).connect(dest);
  src.start(spec.at);
  src.stop(spec.at + dur + 0.02);
}
