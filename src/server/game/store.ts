import { redis } from '@devvit/web/server';
import { CONSIGNORS } from './catalog';
import {
  DAILY_BUDGET,
  buildTables,
  generateDay,
  ghostEntries,
  suggestAllocation,
  settle,
  utcDayKey,
  GHOST_BIDDERS,
  GHOST_FLOOR,
  type Tables,
} from './engine';
import type { Crate, Entry, Settlement } from './types';
import { syncHallTag } from './reset';
import type { PublicCrate, RevealedCrate } from '../../shared/api';
import { DEFAULT_LOADOUT, normalizeLoadout, type ProfileLoadout } from '../../shared/profile';

/**
 * One day's world. Written once, server-side only, and never handed to the
 * client: it contains worth, rarity, editions and the curse/forgery rolls.
 */
export type DayRecord = {
  day: string;
  seed: string;
  crates: Crate[];
  suggestions: number[];
  /** The opening-night crowd, frozen so settlement is reproducible. */
  ghosts: Entry[];
};

type StoredBid = { bids: number[]; at: number };

const dayKey = (day: string) => `deadstock:day:${day}`;
const bidsKey = (day: string) => `deadstock:bids:${day}`;
const heatKey = (day: string) => `deadstock:heat:${day}`;
const profileKey = (userId: string) => `deadstock:profile:${userId}`;

export async function getProfile(userId: string): Promise<ProfileLoadout> {
  try {
    const raw = await redis.get(profileKey(userId));
    if (!raw) return DEFAULT_LOADOUT;
    const parsed: unknown = JSON.parse(raw);
    return normalizeLoadout(parsed);
  } catch {
    return DEFAULT_LOADOUT;
  }
}

export async function saveProfile(userId: string, loadout: ProfileLoadout): Promise<ProfileLoadout> {
  const clean = normalizeLoadout(loadout);
  await redis.set(profileKey(userId), JSON.stringify(clean));
  return clean;
}

/**
 * Estimator tables are deterministic, so every process computes the same ones.
 * They are only needed on the request that creates the day, never afterwards.
 */
let cachedTables: Tables | null = null;
function tables(): Tables {
  if (!cachedTables) cachedTables = buildTables(2000, 'prov-tables');
  return cachedTables;
}

/**
 * How often a warm instance re-reads the hall tag. Devvit keeps instances alive
 * across deploys, so checking once per process would miss a tag bump entirely;
 * checking on every request spends a Redis read for nothing. A minute is the
 * middle: a deploy becomes visible almost immediately, at one GET per minute.
 */
const TAG_CHECK_MS = 60_000;

let tagCheckedAt = 0;

/** Test hook: forget the last tag check so the next read re-validates. */
export function __resetHallTagCache(): void {
  tagCheckedAt = 0;
}

export async function getOrCreateDay(day: string = utcDayKey()): Promise<DayRecord> {
  // A rebuilt hall must be noticed before anything reads it.
  if (Date.now() - tagCheckedAt > TAG_CHECK_MS) {
    tagCheckedAt = Date.now();
    try {
      await syncHallTag(day);
    } catch (error) {
      // A failed reset must never stop the hall being served.
      console.error('hall tag check failed', error);
    }
  }

  const raw = await redis.get(dayKey(day));
  if (raw) return JSON.parse(raw) as DayRecord;

  const t = tables();
  const crates = generateDay(day);
  const record: DayRecord = {
    day,
    seed: day,
    crates,
    suggestions: suggestAllocation(crates, t),
    ghosts: ghostEntries(crates, t, GHOST_BIDDERS, day),
  };
  await redis.set(dayKey(day), JSON.stringify(record));
  return record;
}

export async function getBids(day: string): Promise<Record<string, StoredBid>> {
  const raw = await redis.hGetAll(bidsKey(day));
  const out: Record<string, StoredBid> = {};
  for (const [userId, value] of Object.entries(raw ?? {})) {
    try {
      out[userId] = JSON.parse(value) as StoredBid;
    } catch {
      // A corrupt entry must not take down the day for everyone else.
    }
  }
  return out;
}

export async function getHeat(day: string): Promise<number[]> {
  const raw = await redis.hGetAll(heatKey(day));
  return Array.from({ length: 5 }, (_, i) => Number.parseInt(raw?.[String(i)] ?? '0', 10) || 0);
}

export type LockResult =
  | { ok: true; players: number }
  | { ok: false; reason: 'already-locked' | 'conflict' };

/**
 * One entry per player per day.
 *
 * Primary path is HSETNX: it is atomic by itself (writes the field only if it is
 * absent), so there is no read-check-write window and no transaction to abort.
 * The watch/multi/exec path is kept as a fallback and is documented as supported
 * on TxClient in @devvit/redis.
 */
export async function lockBids(
  day: string,
  userId: string,
  bids: number[]
): Promise<LockResult> {
  const key = bidsKey(day);
  const payload = JSON.stringify({ bids, at: Date.now() } satisfies StoredBid);

  let written: unknown;
  try {
    written = await redis.hSetNX(key, userId, payload);
  } catch (error) {
    console.error('hSetNX unavailable, falling back to a tracked transaction', error);
    const txn = await redis.watch(key);
    // Read on the plain client: on a TxClient the command is queued and returns
    // the client itself, not the value.
    const existing = await redis.hGet(key, userId);
    if (existing) {
      await txn.unwatch();
      return { ok: false, reason: 'already-locked' };
    }
    await txn.multi();
    await txn.hSet(key, { [userId]: payload });
    const committed = await txn.exec();
    if (!committed) return { ok: false, reason: 'conflict' };
    written = true;
  }

  // HSETNX reports 0/false when the field already existed.
  if (!written) return { ok: false, reason: 'already-locked' };

  for (let i = 0; i < bids.length; i++) {
    if ((bids[i] ?? 0) > 0) await redis.hIncrBy(heatKey(day), String(i), 1);
  }

  // No settlement here: the bids are simply on the books. The day is settled
  // once, after it closes, and the player is handed the record tomorrow.
  const all = await getBids(day);
  return { ok: true, players: Object.keys(all).length };
}

/**
 * The ghosts that actually bid: enough to fill the room to GHOST_FLOOR entrants.
 * Once real players arrive they take the seats, and the club stops inventing
 * competition.
 */
export function ghostsFor(record: DayRecord, realEntrants: number): Entry[] {
  const seats = Math.max(0, GHOST_FLOOR - realEntrants);
  return record.ghosts.slice(0, seats);
}

/** Settle the whole room, then return just this player's sheet. */
export function settleFor(
  record: DayRecord,
  bids: Record<string, StoredBid>,
  userId: string
): Settlement {
  const entrants: Entry[] = Object.entries(bids).map(([id, stored]) => ({
    userId: id,
    bids: stored.bids,
    lockedAt: stored.at,
  }));
  const settled = settle(record.crates, [...ghostsFor(record, entrants.length), ...entrants], record.seed);
  return (
    settled.find((s) => s.userId === userId) ?? {
      userId,
      results: [],
      profit: 0,
      collectorsEye: 50,
      totalBid: 0,
    }
  );
}

export function toPublicCrates(
  record: DayRecord,
  heat: number[]
): PublicCrate[] {
  const byId = new Map(CONSIGNORS.map((c) => [c.id, c]));
  return record.crates.map((crate, i) => {
    const consignor = byId.get(crate.public.consignorId);
    return {
      index: i,
      seal: crate.public.seal,
      weight: crate.public.weight,
      consignor: consignor?.name ?? 'Unknown consignor',
      consignorNote: consignor?.note ?? '',
      rumor: crate.public.rumor,
      heat: heat[i] ?? 0,
      suggestion: record.suggestions[i] ?? 1,
    };
  });
}

export function reveal(crate: Crate): RevealedCrate {
  return {
    index: crate.index,
    itemId: crate.truth.itemId,
    name: crate.truth.name,
    rarity: crate.truth.rarity,
    stamp: crate.truth.stamp,
    provenance: crate.truth.provenance,
    value: crate.truth.realizedValue,
  };
}

export { DAILY_BUDGET };
