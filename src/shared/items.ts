/**
 * One item factory, shared by the client and the server.
 *
 * Every field of an Item is derived from the lot seed plus an integer salt, so
 * the server can mint an item and the client can render it without ever
 * exchanging the derivation rules. Two different processes given the same
 * (lot, salt) produce byte-identical JSON.
 */
import type { Rarity, Stamp } from './api';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS, type LotSeed } from './lots';

export type Item = {
  uid: string;
  itemId: string;
  name: string;
  rarity: Rarity;
  stamp: Stamp;
  /** What the lot was worth when it was won. */
  worth: number;
  /** Approximate resale right now. */
  resale: number;
  provenance: string;
  tags: string[];
  edition: number;
  editions: number;
  acquired: string;
};

const STAMP_FACTOR: Record<Stamp, number> = {
  AUTHENTIC: 1,
  CURSED: 0.72,
  FORGERY: 0.34,
};

const RARITY_BUZZ: Record<Rarity, number> = {
  common: 1.06,
  rare: 1.4,
  legendary: 1.75,
  mythic: 2.2,
};

/** How many of each rarity exist across a season, for the edition stamp. */
export const EDITIONS: Record<Rarity, number> = {
  common: 40,
  rare: 14,
  legendary: 5,
  mythic: 2,
};

export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Club estimate for a lot, before the per-item jitter. */
export function estimateResale(worth: number, rarity: Rarity, stamp: Stamp): number {
  return Math.max(1, Math.round(worth * RARITY_BUZZ[rarity] * STAMP_FACTOR[stamp]));
}

export function editionsFor(rarity: Rarity): number {
  return EDITIONS[rarity];
}

/** A stable worth inside the lot's band, so the same seed always reads the same. */
function worthFor(lot: LotSeed, salt: number): number {
  const [lo, hi] = lot.band;
  const t = ((hash(`${lot.id}:${salt}`) % 1000) / 1000) ** 0.8;
  return Math.round(lo + (hi - lo) * t);
}

function resaleFor(worth: number, rarity: Rarity, stamp: Stamp, salt: number): number {
  const jitter = 0.92 + ((hash(`sale:${worth}:${salt}`) % 100) / 100) * 0.2;
  return Math.max(1, Math.round(estimateResale(worth, rarity, stamp) * jitter));
}

export function lotById(id: string): LotSeed | undefined {
  return [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS].find((lot) => lot.id === id);
}

const CATALOG: LotSeed[] = [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS];

export function catalogLots(): LotSeed[] {
  return CATALOG;
}

export type MakeItemOptions = {
  salt: number;
  stamp?: Stamp;
  acquired?: string;
  worth?: number;
  /** Override the uid so a replayed grant cannot mint a second copy. */
  uid?: string;
};

export function makeItem(lot: LotSeed, options: MakeItemOptions): Item {
  const salt = options.salt;
  const stamp = options.stamp ?? 'AUTHENTIC';
  const worth = options.worth ?? worthFor(lot, salt);
  const editions = EDITIONS[lot.rarity];
  return {
    uid:
      options.uid ??
      `${lot.id}-${salt.toString(36)}-${(hash(`${lot.id}${salt}`) % 46656).toString(36)}`,
    itemId: lot.id,
    name: lot.name,
    rarity: lot.rarity,
    stamp,
    worth,
    resale: resaleFor(worth, lot.rarity, stamp, salt),
    provenance: lot.provenance,
    tags: lot.tags,
    edition: 1 + (hash(`${lot.id}:ed:${salt}`) % editions),
    editions,
    acquired: options.acquired ?? new Date().toISOString().slice(0, 10),
  };
}

/** Narrow unknown JSON into an Item. Never trust a value that came off the wire. */
export function isItem(value: unknown): value is Item {
  if (typeof value !== 'object' || value === null) return false;
  const v: Record<string, unknown> = { ...value };
  return (
    typeof v.uid === 'string' &&
    typeof v.itemId === 'string' &&
    typeof v.name === 'string' &&
    typeof v.rarity === 'string' &&
    typeof v.stamp === 'string' &&
    typeof v.worth === 'number' &&
    typeof v.resale === 'number' &&
    typeof v.edition === 'number' &&
    typeof v.editions === 'number' &&
    typeof v.acquired === 'string' &&
    Array.isArray(v.tags)
  );
}
