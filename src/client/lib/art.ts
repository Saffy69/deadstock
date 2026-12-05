/**
 * Asset map for the presentation layer. Pixel world art is pre-keyed and
 * palette-matched; interface chrome is pure CSS.
 */
import type { Rarity, SealColor, Stamp } from '../../shared/api';
import type { SpriteCell, SpriteCrop } from './sprite';

type Sheet = { src: string; cols: number; rows: number };

export const HALL = '/assets/scene/hall.png';
export const FLAME = '/assets/scene/flame.png';
export const CONCIERGE = '/assets/scene/concierge.png';
export const GAVEL = '/assets/scene/gavel.png';

/** Native scene grid, used for percentage placement. */
export const SCENE = { width: 220, height: 300 } as const;

/** The coin sheet has uneven frame widths; explicit crops keep every coin whole. */
const COIN_SHEET = '/assets/effects/coin_spin.jpg';
export const COIN: SpriteCell = {
  src: COIN_SHEET,
  crop: { x: 4, y: 120, w: 456, h: 528 },
};
export const COIN_TILT: SpriteCell = {
  src: COIN_SHEET,
  crop: { x: 476, y: 120, w: 328, h: 528 },
};
export const COIN_EDGE: SpriteCell = {
  src: COIN_SHEET,
  crop: { x: 862, y: 120, w: 92, h: 528 },
};
export const COIN_TILT_BACK: SpriteCell = {
  src: COIN_SHEET,
  crop: { x: 1002, y: 120, w: 348, h: 528 },
};
export const COIN_FRAMES: SpriteCell[] = [COIN, COIN_TILT, COIN_EDGE, COIN_TILT_BACK];

const SPARKLE_SHEET = '/assets/effects/sparkle_strip.jpg';
export const SPARKLE_FRAMES: SpriteCell[] = [
  { src: SPARKLE_SHEET, crop: { x: 96, y: 180, w: 130, h: 408 } },
  { src: SPARKLE_SHEET, crop: { x: 334, y: 180, w: 256, h: 408 } },
  { src: SPARKLE_SHEET, crop: { x: 634, y: 180, w: 408, h: 408 } },
  { src: SPARKLE_SHEET, crop: { x: 1064, y: 180, w: 280, h: 408 } },
];

const CONFETTI_SHEET = '/assets/effects/confetti_burst.png';
export const CONFETTI_FRAMES: SpriteCell[] = [0, 1, 2, 3].map((col) => ({
  src: CONFETTI_SHEET,
  cols: 4,
  rows: 1,
  col,
  row: 0,
}));

const SEALS_SHEET = '/assets/ui/seals_and_badges.png';
export const RARITY_SEAL_CELL: Record<Rarity, SpriteCell> = {
  common: { src: SEALS_SHEET, cols: 5, rows: 2, col: 0, row: 0 },
  rare: { src: SEALS_SHEET, cols: 5, rows: 2, col: 1, row: 0 },
  legendary: { src: SEALS_SHEET, cols: 5, rows: 2, col: 2, row: 0 },
  mythic: { src: SEALS_SHEET, cols: 5, rows: 2, col: 3, row: 0 },
};

export const RARITY_WAX_COLOR: Record<Rarity, string> = {
  common: '#EFE2C0',
  rare: '#E5484D',
  legendary: '#FFD25A',
  mythic: '#7B4BD8',
};

export const CRATE: Record<SealColor, SpriteCell> = {
  bone: { src: '/assets/crates/crate_seal_cream.jpg' },
  oxblood: { src: '/assets/crates/crate_seal_red.jpg' },
  gold: { src: '/assets/crates/crate_seal_gold.jpg' },
  obsidian: { src: '/assets/crates/crate_seal_black.jpg' },
};

export const OPEN_CRATE: SpriteCell = { src: '/assets/crates/crate_open.jpg' };

export const ITEMS: Record<Rarity, Sheet> = {
  common: { src: '/assets/items/items_common.jpg', cols: 4, rows: 2 },
  rare: { src: '/assets/items/items_rare.jpg', cols: 4, rows: 2 },
  legendary: { src: '/assets/items/items_legendary.jpg', cols: 2, rows: 2 },
  mythic: { src: '/assets/items/items_mythic.jpg', cols: 2, rows: 2 },
};

const GENZ: Record<Rarity, Sheet> = {
  common: { src: '/assets/items/items_genz_common.jpg', cols: 4, rows: 2 },
  rare: { src: '/assets/items/items_genz_rare_memes.jpg', cols: 4, rows: 2 },
  legendary: { src: '/assets/items/items_genz_legendary.jpg', cols: 2, rows: 2 },
  mythic: { src: '/assets/items/items_genz_memes.jpg', cols: 4, rows: 2 },
};

/** Uneven sprite crops measured cleanly on items_genz_memes.jpg (1376x768). */
const GENZ_MEME_CROPS: SpriteCrop[] = [
  { x: 22, y: 20, w: 294, h: 370 },
  { x: 340, y: 20, w: 364, h: 370 },
  { x: 728, y: 20, w: 264, h: 370 },
  { x: 1026, y: 20, w: 334, h: 370 },
  { x: 22, y: 404, w: 294, h: 354 },
  { x: 340, y: 404, w: 364, h: 354 },
  { x: 728, y: 404, w: 264, h: 354 },
  { x: 1026, y: 404, w: 334, h: 354 },
];

const GENZ_CELL_MAP: Record<string, SpriteCell> = {
  // Common Gen-Z sheet (4x2)
  'genz-matcha': { src: GENZ.common.src, cols: 4, rows: 2, col: 0, row: 0 },
  'genz-tumbler': { src: GENZ.common.src, cols: 4, rows: 2, col: 1, row: 0 },
  'genz-clog': { src: GENZ.common.src, cols: 4, rows: 2, col: 2, row: 0 },
  'genz-tamagotchi': { src: GENZ.common.src, cols: 4, rows: 2, col: 3, row: 0 },
  'genz-tote': { src: GENZ.common.src, cols: 4, rows: 2, col: 0, row: 1 },
  'genz-headphones': { src: GENZ.common.src, cols: 4, rows: 2, col: 1, row: 1 },
  'genz-oatmilk': { src: GENZ.common.src, cols: 4, rows: 2, col: 2, row: 1 },
  'genz-flipphone': { src: GENZ.common.src, cols: 4, rows: 2, col: 3, row: 1 },
  // Rare Gen-Z sheet (4x2)
  'genz-ringlight': { src: GENZ.rare.src, cols: 4, rows: 2, col: 0, row: 0 },
  'genz-keyboard': { src: GENZ.rare.src, cols: 4, rows: 2, col: 1, row: 0 },
  'genz-skull': { src: GENZ.rare.src, cols: 4, rows: 2, col: 2, row: 0 },
  'meme-retired-format': { src: GENZ.rare.src, cols: 4, rows: 2, col: 3, row: 0 },
  'genz-frog': { src: GENZ.rare.src, cols: 4, rows: 2, col: 0, row: 1 },
  'genz-crt': { src: GENZ.rare.src, cols: 4, rows: 2, col: 1, row: 1 },
  'meme-brunch': { src: GENZ.rare.src, cols: 4, rows: 2, col: 2, row: 1 },
  'genz-plush': { src: GENZ.rare.src, cols: 4, rows: 2, col: 3, row: 1 },
  // Legendary Gen-Z sheet (2x2)
  'genz-touch-grass': { src: GENZ.legendary.src, cols: 2, rows: 2, col: 0, row: 0 },
  'genz-verified-cup': { src: GENZ.legendary.src, cols: 2, rows: 2, col: 1, row: 0 },
  'genz-fire-orb': { src: GENZ.legendary.src, cols: 2, rows: 2, col: 0, row: 1 },
  'genz-halo-cap': { src: GENZ.legendary.src, cols: 2, rows: 2, col: 1, row: 1 },
  // Mythic / Iconic Gen-Z Memes sheet (custom cropped bounds)
  'genz-mittens': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[0] },
  'meme-this-is-fine': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[1] },
  'genz-laser-bust': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[2] },
  'genz-stonks': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[3] },
  'genz-suit-frog': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[4] },
  'meme-doge-glass': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[5] },
  'genz-tinfoil': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[6] },
  'genz-golden-throne': { src: GENZ.mythic.src, crop: GENZ_MEME_CROPS[7] },
};

/** Catalog ids with an obviously right picture, mapped to their sheet cell. */
const ITEM_CELL: Record<string, number> = {
  'one-sock': 0,
  'gerald-hat': 1,
  'waffle-air': 3,
  'lake-sea-glass': 3,
  'prewar-gravel': 3,
  'heads-pennies': 3,
  'library-dust': 3,
  'tuesday-rain': 3,
  'sorry-spoon': 7,
  'goose-monocle': 0,
  'haunted-lawnmower': 1,
  'backwards-clock': 6,
  'phone-1994': 6,
  'bridge-ohio': 0,
  'meme-doge-glass': 1,
  'meme-group-chat': 3,
  'thirteen-hour-watch': 1,
};

const PORTRAITS: { match: string; src: string }[] = [
  { match: 'Finch', src: '/assets/portraits/finch_estate.jpg' },
  { match: 'Marlowe', src: '/assets/portraits/marlowe_daughters.jpg' },
  { match: 'Wednesday', src: '/assets/portraits/captain_brisk.jpg' },
  { match: 'Kessler', src: '/assets/portraits/dr_voss.jpg' },
  { match: 'Harrow', src: '/assets/portraits/ohio_bridge.jpg' },
  { match: 'Anselm', src: '/assets/portraits/madame_quill.jpg' },
  { match: 'Oyelaran', src: '/assets/portraits/uncle_gus.jpg' },
  { match: 'Attic', src: '/assets/portraits/sister_marigold.jpg' },
];

export const SEAL_LABEL: Record<SealColor, string> = {
  bone: 'Bone seal',
  oxblood: 'Oxblood seal',
  gold: 'Gold seal',
  obsidian: 'Obsidian seal',
};

export const SEAL_COLOR: Record<SealColor, string> = {
  bone: '#EFE2C0',
  oxblood: '#A3302A',
  gold: '#C99A3E',
  obsidian: '#1A120D',
};

export const WEIGHT_LABEL = {
  light: 'Feels light',
  rattling: 'Rattling',
  heavy: 'Feels heavy',
} as const;

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export const STAMP_TEXT: Record<Stamp, string> = {
  AUTHENTIC: 'Authentic',
  CURSED: 'Cursed',
  FORGERY: 'Forgery',
};

/** FNV-1a. Same id always lands on the same cell, on every device. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function itemCell(itemId: string, rarity: Rarity): SpriteCell {
  const genz = GENZ_CELL_MAP[itemId];
  if (genz) return genz;
  const sheet = ITEMS[rarity];
  const known = ITEM_CELL[itemId];
  const index = known ?? hash(itemId) % (sheet.cols * sheet.rows);
  return {
    src: sheet.src,
    cols: sheet.cols,
    rows: sheet.rows,
    col: index % sheet.cols,
    row: Math.floor(index / sheet.cols),
  };
}

/** Gen-z lot ids have their own sheets; the catalog does not use them yet. */
export function genzCell(itemId: string, rarity: Rarity): SpriteCell {
  const sheet = GENZ[rarity];
  const index = hash(itemId) % (sheet.cols * sheet.rows);
  return {
    src: sheet.src,
    cols: sheet.cols,
    rows: sheet.rows,
    col: index % sheet.cols,
    row: Math.floor(index / sheet.cols),
  };
}

export function portraitFor(consignor: string): string {
  const hit = PORTRAITS.find((entry) => consignor.includes(entry.match));
  if (hit) return hit.src;
  const list = PORTRAITS[hash(consignor) % PORTRAITS.length];
  return list ? list.src : '/assets/portraits/dr_voss.jpg';
}

/** Where each lot stands in the hall, in fractions of the scene box. */
export type Seat = { left: number; bottom: number; width: number; row: 'back' | 'front' };

export const SEATS: Seat[] = [
  { left: 0.0545, bottom: 0.35, width: 0.209, row: 'back' },
  { left: 0.3955, bottom: 0.35, width: 0.209, row: 'back' },
  { left: 0.7365, bottom: 0.35, width: 0.209, row: 'back' },
  { left: 0.209, bottom: 0.1467, width: 0.291, row: 'front' },
  { left: 0.5, bottom: 0.1467, width: 0.291, row: 'front' },
];

export const AVATAR_COLORS = ['#E0645C', '#4FA58F', '#B8733A', '#A9B8A5', '#EFE2C0'];
