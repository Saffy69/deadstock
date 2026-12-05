/**
 * Chroma-key sprite loader.
 *
 * Every asset under /assets ships on a flat #FF00FF field. JPEG compression
 * smears that key into a ragged pink fringe, so a plain colour match leaves a
 * halo. We key the solid field out, then pull the residual magenta out of the
 * surviving edge pixels by clamping red/blue down toward green.
 *
 * Processed cells are cached as PNG data URLs, so a sheet is decoded and keyed
 * exactly once per session no matter how many cards ask for it.
 */

export type SpriteCrop = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type SpriteCell = {
  /** Sheet URL, e.g. "/assets/items/items_common.jpg". */
  src: string;
  /** Grid the sheet is sliced on. Defaults to a single cell. */
  cols?: number | undefined;
  rows?: number | undefined;
  /** Cell to take, zero-indexed, row-major. */
  col?: number | undefined;
  row?: number | undefined;
  /** Explicit pixel source rectangle for unevenly spaced sheets. */
  crop?: SpriteCrop | undefined;
};

const images = new Map<string, Promise<HTMLImageElement>>();
const cells = new Map<string, Promise<string>>();
const strips = new Map<string, Promise<string>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = images.get(src);
  if (cached) return cached;

  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`sprite failed to load: ${src}`));
    img.src = src;
  }).catch((error: unknown) => {
    images.delete(src);
    throw error;
  });

  images.set(src, pending);
  return pending;
}

/**
 * Clear magenta to transparent and neutralise the pink spill left behind by
 * JPEG. Runs in place on the canvas.
 */
function keyMagenta(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const frame = ctx.getImageData(0, 0, width, height);
  const px = frame.data;
  const total = width * height;
  const depth = new Int8Array(total);
  depth.fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Pass 1: Clear solid chroma field pixels and seed BFS from the keyed background.
  for (let idx = 0; idx < total; idx++) {
    const i = idx * 4;
    const r = px[i] ?? 0;
    const g = px[i + 1] ?? 0;
    const b = px[i + 2] ?? 0;
    const spill = Math.min(r, b) - g;

    if (spill > 55 && r > 140 && b > 130 && g < 130) {
      px[i + 3] = 0;
      depth[idx] = 0;
      queue[tail++] = idx;
    }
  }

  // Pass 2: Peel connected exterior magenta/rose/coral JPEG compression smear
  // inward by at most 4px from the transparent field without touching dark ink or interior reds.
  while (head < tail) {
    const cur = queue[head++]!;
    const d = depth[cur]!;
    if (d >= 4) continue;
    const cx = cur % width;
    const cy = (cur - cx) / width;

    const push = (nx: number, ny: number): void => {
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
      const nidx = ny * width + nx;
      if (depth[nidx] !== -1) return;
      const ni = nidx * 4;
      const r = px[ni] ?? 0;
      const g = px[ni + 1] ?? 0;
      const b = px[ni + 2] ?? 0;
      const nextDepth = d + 1;
      const isStrongHalo = r > 140 && r - g > 48 && b > 60 && b >= g - 35;
      const isNearRimSmear = nextDepth <= 2 && r > 125 && r - g > 38 && b > 50 && b >= g - 30;
      if (isStrongHalo || isNearRimSmear) {
        px[ni + 3] = 0;
        depth[nidx] = nextDepth;
        queue[tail++] = nidx;
      }
    };

    push(cx - 1, cy);
    push(cx + 1, cy);
    push(cx, cy - 1);
    push(cx, cy + 1);
  }

  // Pass 3: Drain any remaining subtle magenta cast on surviving edge pixels.
  for (let i = 0; i < px.length; i += 4) {
    if ((px[i + 3] ?? 0) === 0) continue;
    const r = px[i] ?? 0;
    const g = px[i + 1] ?? 0;
    const b = px[i + 2] ?? 0;
    const spill = Math.min(r, b) - g;
    if (spill > 24) {
      const cap = Math.min(255, g + 20);
      if (r > cap) px[i] = cap;
      if (b > cap) px[i + 2] = cap;
      if (spill > 80) {
        px[i + 3] = Math.max(0, 255 - (spill - 80) * 4);
      }
    }
  }

  ctx.putImageData(frame, 0, 0);
}

/** Tight crop around surviving pixels, so every cell renders at the same visual weight. */
function trimCanvas(source: HTMLCanvasElement, pad = 2): HTMLCanvasElement {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 24) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }

  if (right < left || bottom < top) return source;

  const x = Math.max(0, left - pad);
  const y = Math.max(0, top - pad);
  const w = Math.min(width, right + pad + 1) - x;
  const h = Math.min(height, bottom + pad + 1) - y;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')?.drawImage(source, x, y, w, h, 0, 0, w, h);
  return out;
}

function fit(source: HTMLCanvasElement, box: number): HTMLCanvasElement {
  const longest = Math.max(source.width, source.height);
  if (longest <= box) return source;

  const scale = box / longest;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * scale));
  out.height = Math.max(1, Math.round(source.height * scale));
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}

async function cellCanvas(
  cell: SpriteCell,
  box: number,
  tight: boolean
): Promise<HTMLCanvasElement> {
  const img = await loadImage(cell.src);
  let sx: number;
  let sy: number;
  let cw: number;
  let ch: number;

  if (cell.crop) {
    sx = Math.max(0, Math.floor(cell.crop.x));
    sy = Math.max(0, Math.floor(cell.crop.y));
    cw = Math.max(1, Math.min(img.naturalWidth - sx, Math.floor(cell.crop.w)));
    ch = Math.max(1, Math.min(img.naturalHeight - sy, Math.floor(cell.crop.h)));
  } else {
    const cols = Math.max(1, Math.floor(cell.cols ?? 1));
    const rows = Math.max(1, Math.floor(cell.rows ?? 1));
    cw = img.naturalWidth / cols;
    ch = img.naturalHeight / rows;
    const col = Math.min(cols - 1, Math.max(0, Math.floor(cell.col ?? 0)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(cell.row ?? 0)));
    sx = col * cw;
    sy = row * ch;
  }

  const raw = document.createElement('canvas');
  raw.width = Math.max(1, Math.round(cw));
  raw.height = Math.max(1, Math.round(ch));
  const ctx = raw.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas unavailable');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, sy, cw, ch, 0, 0, raw.width, raw.height);

  keyMagenta(ctx, raw.width, raw.height);
  // `tight: false` keeps the full cell so callers can position by percentage of
  // the source image (the crate's wax seal, for instance).
  return fit(tight ? trimCanvas(raw) : raw, box);
}

function cellKey(cell: SpriteCell): string {
  if (cell.crop) {
    return `${cell.src}|crop:${cell.crop.x},${cell.crop.y},${cell.crop.w},${cell.crop.h}`;
  }
  return `${cell.src}|${cell.cols ?? 1}x${cell.rows ?? 1}|${cell.col ?? 0},${cell.row ?? 0}`;
}

/** Resolve one keyed cell as a transparent PNG data URL. */
export function spriteUrl(cell: SpriteCell, box = 320, tight = true): Promise<string> {
  const key = `${cellKey(cell)}|${box}|${tight ? 'tight' : 'cell'}`;
  const cached = cells.get(key);
  if (cached) return cached;

  const pending = cellCanvas(cell, box, tight)
    .then((canvas) => canvas.toDataURL('image/png'))
    .catch((error: unknown) => {
      cells.delete(key);
      throw error;
    });

  cells.set(key, pending);
  return pending;
}

/**
 * Resolve several cells into one horizontal strip at a shared frame size, for
 * CSS `steps()` frame animation. Frames are centred so a spinning coin does not
 * jitter sideways.
 */
export function stripUrl(frames: SpriteCell[], box = 192): Promise<string> {
  const key = `${frames.map(cellKey).join('~')}|${box}`;
  const cached = strips.get(key);
  if (cached) return cached;

  const pending = Promise.all(frames.map((frame) => cellCanvas(frame, box, true)))
    .then((canvases) => {
      let width = 1;
      let height = 1;
      for (const canvas of canvases) {
        width = Math.max(width, canvas.width);
        height = Math.max(height, canvas.height);
      }

      const size = Math.max(width, height);
      const strip = document.createElement('canvas');
      strip.width = size * canvases.length;
      strip.height = size;
      const ctx = strip.getContext('2d');
      if (!ctx) throw new Error('canvas unavailable');
      ctx.imageSmoothingEnabled = false;

      canvases.forEach((canvas, i) => {
        ctx.drawImage(
          canvas,
          i * size + (size - canvas.width) / 2,
          (size - canvas.height) / 2
        );
      });

      return strip.toDataURL('image/png');
    })
    .catch((error: unknown) => {
      strips.delete(key);
      throw error;
    });

  strips.set(key, pending);
  return pending;
}
