/**
 * Procedural chiptune. **Currently unused.**
 *
 * The score is switched off: nothing in the app imports this module, so Vite
 * tree-shakes it out of the bundle and the game is silent apart from event
 * sound effects. It is kept here because the score is written and working — to
 * bring it back, import `startMusic` in `game.tsx` on the first gesture and call
 * `setMusicTrack` on phase changes.
 *
 * Original notes:
 *
 * The score is written in code, not shipped as an audio file: nothing to
 * license, nothing to download, and the music can follow the game's mood.
 *
 * Two tracks share one sequencer:
 *   hall   — warm F major, 68 bpm, no drums, soft pads and a sparse bell. This
 *            is the room the player sits in.
 *   reveal — D minor, 92 bpm, a low drone, a clock-like tick and a rising line.
 *            This is the twenty seconds of suspense.
 *
 * Timing is scheduled a quarter-second ahead against `AudioContext.currentTime`,
 * so notes land on the audio clock rather than on timer jitter.
 */
import {
  MUSIC_LEVEL,
  audioBuses,
  audioEnabled,
  ensureAudio,
  hz,
  noiseBurst,
  tone,
} from './audio';

export type TrackId = 'hall' | 'reveal';

const LOOKAHEAD = 0.3;
const TICK_MS = 40;

/** Chord tones, one chord per bar, four bars to the loop. */
const HALL_CHORDS: number[][] = [
  [53, 57, 60, 64, 67], // Fmaj9
  [50, 53, 57, 60, 64], // Dm9
  [46, 50, 53, 57], // Bbmaj7
  [48, 53, 55, 58, 62], // C9sus
];

const HALL_ROOTS = [41, 38, 34, 36]; // F2, D2, Bb1, C2

const REVEAL_ROOTS = [38, 34, 31, 33];

let timer: number | null = null;
let track: TrackId = 'hall';
let bar = 0;
let nextBar = 0;

/**
 * One bar of the hall. Only a pad and a low root: this is room tone, not a tune.
 * The arpeggio and the bell that lived here read as "waiting on a menu" and got
 * in the way, so they are gone.
 */
function hallBar(ac: AudioContext, dest: AudioNode, index: number, at: number, beat: number): void {
  const chord = HALL_CHORDS[index % HALL_CHORDS.length] ?? [53, 57, 60];
  const root = HALL_ROOTS[index % HALL_ROOTS.length] ?? 41;
  const barLength = beat * 4;

  // Pad: the chord's top three tones, slow swell, barely there.
  for (const note of chord.slice(-3)) {
    tone(ac, dest, {
      freq: hz(note),
      at,
      dur: barLength,
      gain: 0.02,
      type: 'triangle',
      attack: 1.2,
      release: 1.6,
    });
  }

  // One low root per bar. No fifth, no rhythm: it just holds the floor.
  tone(ac, dest, {
    freq: hz(root),
    at,
    dur: barLength * 0.9,
    gain: 0.05,
    type: 'sine',
    attack: 0.18,
    release: 1.0,
  });
}

/**
 * One bar of the reveal: a drone and a clock. No melody, no rising line — the
 * tension comes from the pulse and from what the player is waiting for.
 */
function revealBar(ac: AudioContext, dest: AudioNode, index: number, at: number, beat: number): void {
  const root = REVEAL_ROOTS[index % REVEAL_ROOTS.length] ?? 38;
  const barLength = beat * 4;

  tone(ac, dest, {
    freq: hz(root),
    at,
    dur: barLength,
    gain: 0.055,
    type: 'triangle',
    attack: 0.4,
    release: 0.7,
  });
  tone(ac, dest, {
    freq: hz(root + 3),
    at,
    dur: barLength,
    gain: 0.03,
    type: 'sine',
    attack: 0.5,
    release: 0.7,
  });

  // The tick is the whole idea. Quiet, dry, every half beat.
  for (let step = 0; step < 8; step++) {
    noiseBurst(ac, dest, {
      at: at + step * (beat / 2),
      dur: 0.045,
      gain: step % 2 === 0 ? 0.014 : 0.007,
      freq: 3400,
      filter: 'highpass',
      q: 0.8,
      shape: 3,
    });
  }
}

function tick(): void {
  const ac = ensureAudio();
  if (!ac || !audioEnabled()) return;
  const buses = audioBuses();
  if (!buses) return;

  if (nextBar < ac.currentTime) nextBar = ac.currentTime + 0.05;

  const bpm = track === 'hall' ? 56 : 84;
  const beat = 60 / bpm;

  while (nextBar < ac.currentTime + LOOKAHEAD) {
    if (track === 'hall') hallBar(ac, buses.music, bar, nextBar, beat);
    else revealBar(ac, buses.music, bar, nextBar, beat);
    nextBar += beat * 4;
    bar += 1;
  }
}

/** Begin (or continue) the score. Call once from a user gesture. */
export function startMusic(next: TrackId = 'hall'): void {
  if (!ensureAudio()) return;
  track = next;
  if (timer !== null) return;
  bar = 0;
  nextBar = 0;
  timer = window.setInterval(tick, TICK_MS);
  tick();
}

export function stopMusic(): void {
  if (timer === null) return;
  window.clearInterval(timer);
  timer = null;
}

/**
 * Change track. The scheduler restarts at a bar boundary so the new mood enters
 * cleanly instead of cutting the old one mid-phrase.
 */
export function setMusicTrack(next: TrackId): void {
  if (track === next) return;
  track = next;
  bar = 0;
  // Nothing to cross-fade if the player has sound off.
  if (!audioEnabled()) return;
  const ac = ensureAudio();
  if (!ac) return;
  const buses = audioBuses();
  if (!buses) return;
  const now = ac.currentTime;
  buses.music.gain.cancelScheduledValues(now);
  buses.music.gain.setTargetAtTime(0.0001, now, 0.05);
  buses.music.gain.setTargetAtTime(MUSIC_LEVEL, now + 0.35, 0.18);
  nextBar = now + 0.4;
}

export function currentTrack(): TrackId {
  return track;
}
