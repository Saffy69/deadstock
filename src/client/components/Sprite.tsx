import { useEffect, useState } from 'react';
import { spriteUrl, type SpriteCell } from '../lib/sprite';

type Props = {
  cell: SpriteCell;
  alt: string;
  className?: string;
  /** Longest processed edge in device pixels. */
  box?: number;
  /** Crop to the artwork. Turn off to keep the source cell geometry. */
  trim?: boolean;
};

/** One chroma-keyed cell, cached across the session. */
export function Sprite({ cell, alt, className, box = 320, trim = true }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const { src: sheet, cols, rows, col, row, crop } = cell;
  const cx = crop?.x;
  const cy = crop?.y;
  const cw = crop?.w;
  const ch = crop?.h;

  useEffect(() => {
    let live = true;
    const resolvedCrop =
      cx !== undefined && cy !== undefined && cw !== undefined && ch !== undefined
        ? { x: cx, y: cy, w: cw, h: ch }
        : undefined;
    spriteUrl({ src: sheet, cols, rows, col, row, crop: resolvedCrop }, box, trim)
      .then((url) => {
        if (live) setSrc(url);
      })
      .catch(() => {
        if (live) setSrc(null);
      });
    return () => {
      live = false;
    };
  }, [sheet, cols, rows, col, row, cx, cy, cw, ch, box, trim]);
  if (!src) {
    return <span className={className} aria-hidden="true" />;
  }

  return <img className={className} src={src} alt={alt} draggable={false} />;
}
