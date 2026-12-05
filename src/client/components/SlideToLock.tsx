import { useRef, useState } from 'react';
import { sfx } from '../lib/sfx';

type Props = {
  onLock: () => void;
  busy: boolean;
  done: boolean;
};

const THUMB = 44;
const PAD = 3;
const THRESHOLD = 0.85;
/** How often a drag rubs the wood: fast enough to feel continuous, not a buzz. */
const RUB_MS = 55;
/** Minimum thumb travel per rub, in pixels, so holding still stays silent. */
const RUB_TRAVEL = 7;

/** Slide-to-lock. Drag past 85% or press Enter on the thumb. */
export function SlideToLock({ onLock, busy, done }: Props) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLButtonElement | null>(null);
  const drag = useRef<{ startX: number; startOffset: number; max: number } | null>(null);
  // Last time a scrape played, and where the thumb was, so distance can drive it.
  const rub = useRef<{ at: number; x: number }>({ at: 0, x: 0 });
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  // The live position, mirrored in a ref: `release` must read where the thumb
  // actually ended up, not where the last committed render says it was.
  const pos = useRef(0);
  // A slide fires once. Without this a pointerup plus a stray keypress could
  // lock the sheet twice.
  const fired = useRef(false);

  const moveTo = (next: number): void => {
    pos.current = next;
    setX(next);
  };

  const maxFor = (): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const thumbWidth = thumbRef.current?.offsetWidth ?? THUMB;
    return Math.max(0, el.clientWidth - thumbWidth - PAD * 2);
  };

  const release = (): void => {
    const run = drag.current;
    drag.current = null;
    setDragging(false);
    if (!run || fired.current) return;

    const max = run.max > 0 ? run.max : maxFor();
    // Read the ref, and demand a real journey: a stray tap or a track that has
    // not been measured yet must never lock the day in.
    const reached = max > 0 ? pos.current / max : 0;
    if (max > 0 && reached >= THRESHOLD) {
      fired.current = true;
      moveTo(max);
      sfx('lock');
      onLock();
    } else {
      moveTo(0);
    }
  };

  const label = done ? 'Bids locked in' : busy ? 'Locking in' : 'Slide to lock in';

  return (
    <div
      ref={trackRef}
      className={`lock${done ? ' is-done' : ''}${busy ? ' is-busy' : ''}`}
      aria-busy={busy}
    >
      <span className="lock__label">{label}</span>
      <button
        ref={thumbRef}
        type="button"
        className="lock__thumb"
        data-silent=""
        style={{
          left: `${PAD + x}px`,
          transition: dragging ? 'none' : 'left 380ms cubic-bezier(0.3, 1.3, 0.4, 1)',
        }}
        aria-label="Slide to lock in. Press Enter to lock."
        disabled={busy || done}
        onPointerDown={(event) => {
          if (busy || done) return;
          drag.current = { startX: event.clientX, startOffset: x, max: maxFor() };
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
          rub.current = { at: performance.now(), x: pos.current };
          sfx('wood');
        }}
        onPointerMove={(event) => {
          const run = drag.current;
          if (!run) return;
          const next = Math.max(0, Math.min(run.max, run.startOffset + (event.clientX - run.startX)));
          moveTo(next);

          // Scrape by distance as well as time: a slow drag still sounds like
          // sliding, and a fast flick does not machine-gun.
          const now = performance.now();
          const travelled = Math.abs(next - rub.current.x);
          if (now - rub.current.at >= RUB_MS && travelled >= RUB_TRAVEL) {
            rub.current = { at: now, x: next };
            sfx('slide');
          }
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!busy && !done && !fired.current) {
              fired.current = true;
              sfx('lock');
              onLock();
            }
          }
        }}
      >
        <span aria-hidden="true">{done ? '✓' : '›'}</span>
      </button>
    </div>
  );
}
