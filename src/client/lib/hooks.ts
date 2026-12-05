import { useEffect, useRef, useState } from 'react';

/** A Date that refreshes on an interval, for the close countdown and clock. */
export function useNow(intervalMs = 15_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Integer count from zero to the target once on mount. Used for the results
 * net; a settle timer guarantees the final number in throttled iframes.
 */
export function useCountUp(target: number, duration = 800): number {
  const [value, setValue] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const span = reduce ? 0 : duration;
    const started = performance.now();
    let raf = 0;
    const tick = (at: number): void => {
      const t = span <= 0 ? 1 : Math.min(1, (at - started) / span);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    const settle = window.setTimeout(() => setValue(target), span + 250);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [target, duration]);

  return value;
}

/** Re-triggerable flag for one-shot animations, e.g. the island stretch. */
export function usePulse(trigger: number): boolean {
  const [on, setOn] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const start = window.setTimeout(() => setOn(true), 0);
    const end = window.setTimeout(() => setOn(false), 460);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
  }, [trigger]);

  return on;
}
