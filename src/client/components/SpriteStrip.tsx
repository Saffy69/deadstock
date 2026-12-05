import { useEffect, useState } from 'react';
import { stripUrl, type SpriteCell } from '../lib/sprite';

type Props = {
  frames: SpriteCell[];
  alt?: string;
  className?: string;
  box?: number;
  durationMs?: number;
  loop?: boolean;
};

/**
 * Animated pixel sprite strip built from chroma-keyed cells centered in equal
 * square slots, stepped cleanly without subpixel jitter.
 */
export function SpriteStrip({
  frames,
  alt = '',
  className = '',
  box = 160,
  durationMs = 760,
  loop = true,
}: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const count = Math.max(1, frames.length);

  useEffect(() => {
    let live = true;
    stripUrl(frames, box)
      .then((url) => {
        if (live) setSrc(url);
      })
      .catch(() => {
        if (live) setSrc(null);
      });
    return () => {
      live = false;
    };
  }, [frames, box]);

  if (!src) {
    return <span className={`spritestrip ${className}`.trim()} aria-hidden="true" />;
  }

  return (
    <span
      className={`spritestrip spritestrip--${count}${loop ? '' : ' is-once'} ${className}`.trim()}
      aria-hidden={alt === ''}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="spritestrip__img"
        style={{
          width: `${count * 100}%`,
          animationDuration: `${durationMs}ms`,
        }}
      />
    </span>
  );
}
