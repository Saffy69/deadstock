/**
 * Final settlement.
 *
 * A player's sheet is settled the moment they lock, against the room as it
 * stands, so the reveal is instant. Later arrivals can still outbid them, so at
 * midnight the day is settled once more over everyone who took part, and every
 * cabinet is reconciled to that final sheet: lots that were only provisionally
 * won are taken back, lots that were won outright are added.
 *
 * Reconciliation is idempotent — running it twice on the same day is a no-op.
 */
import { redis } from '@devvit/web/server';
import { makeItem, lotById, hash } from '../../shared/items';
import { settle, type Tables } from './engine';
import type { Entry } from './types';
import { KEYS, displayName, grantItem, pushFeed, refreshBoards, setBoardToday } from './ledger';
import { getBids, getOrCreateDay, ghostsFor, type DayRecord } from './store';
import { buildSheet, saveSheet } from './sheets';
import { winPrefix, winUid } from './win';
import { announceDay, type DigestEntry, type DigestResult } from './digest';
import { streakFor } from './streaks';

function buildEntry(bids: Record<string, { bids: number[]; at: number }>): Entry[] {
  return Object.entries(bids).map(([userId, stored]) => ({
    userId,
    bids: stored.bids,
    lockedAt: stored.at,
  }));
}

export type FinalizeResult = {
  day: string;
  players: number;
  granted: number;
  reclaimed: number;
  /** What the day said about itself: the comment and the flairs. */
  digest: DigestResult;
};

/**
 * Settle one day over every entrant and align each cabinet with the outcome.
 * Safe to re-run: the second pass finds nothing to change.
 */
export async function finalizeDay(day: string): Promise<FinalizeResult> {
  const record: DayRecord = await getOrCreateDay(day);
  const bids = await getBids(day);
  const entrants = buildEntry(bids);
  if (entrants.length === 0) {
    return {
      day,
      players: 0,
      granted: 0,
      reclaimed: 0,
      digest: { commented: false, flaired: 0, errors: [] },
    };
  }

  const ghosts = ghostsFor(record, entrants.length);
  // Everyone who actually took part that day: real players plus the club's own
  // bidders. The results screen reports it, so it has to be the settled figure.
  const roomSize = entrants.length + ghosts.length;

  const settled = settle(record.crates, [...ghosts, ...entrants], record.seed);

  let granted = 0;
  let reclaimed = 0;
  const digest: DigestEntry[] = [];

  for (const sheet of settled) {
    // The club's own ghosts have no cabinet to reconcile.
    if (!bids[sheet.userId]) continue;

    const wanted = new Map<number, string>();
    for (const result of sheet.results) {
      if (!result.won) continue;
      wanted.set(result.index, winUid(day, result.index, sheet.userId));
    }

    const cabinetKey = KEYS.cabinet(sheet.userId);
    const owned = await redis.hKeys(cabinetKey);
    const prefix = winPrefix(day);

    for (const uid of owned) {
      if (!uid.startsWith(prefix)) continue;
      const index = Number.parseInt(uid.slice(prefix.length).split('-')[0] ?? '', 10);
      const keep = wanted.has(index);
      if (!keep) {
        await redis.hDel(cabinetKey, [uid]);
        reclaimed += 1;
      }
    }

    for (const [index, uid] of wanted) {
      const crate = record.crates[index];
      if (!crate) continue;
      const lot = lotById(crate.truth.itemId);
      if (!lot) continue;
      const item = makeItem(lot, {
        salt: hash(`${day}:${index}`) % 100_000,
        stamp: crate.truth.stamp,
        worth: crate.truth.realizedValue,
        acquired: day,
        uid,
      });
      if (await grantItem(sheet.userId, item)) granted += 1;
    }

    if (wanted.size > 0) await pushFeed(sheet.userId, `Today's lots are final.`);
    await refreshBoards(sheet.userId);
    // Absolute, not incremental: the provisional figure written at lock-in is
    // replaced by the settled one, so a re-run cannot double-count.
    await setBoardToday(day, sheet.userId, sheet.profit);
    // The player's own record of the day, to be opened tomorrow.
    const stored = buildSheet(record, sheet, roomSize, bids[sheet.userId]?.bids ?? []);
    await saveSheet(day, sheet.userId, stored);
    digest.push({
      userId: sheet.userId,
      username: await displayName(sheet.userId),
      sheet: stored,
      streak: await streakFor(sheet.userId, day),
    });
  }

  await redis.set(`deadstock:final:${day}`, '1');

  // The books are closed and the lots are moved; only now does the day talk
  // about itself. Best-effort: a missing post or flair permission cannot undo a
  // settlement that already happened.
  const announced = await announceDay(day, digest);

  return { day, players: entrants.length, granted, reclaimed, digest: announced };
}

/**
 * Settle a closed day if it has not been settled yet.
 *
 * The midnight job is the normal path, but a subreddit can go quiet and the
 * scheduler can miss a tick. Doing it lazily on the next read means a player
 * never opens the app to an empty "results pending" state because a cron did not
 * fire. `finalizeDay` is idempotent, so a double call is harmless.
 */
export async function ensureDaySettled(day: string): Promise<FinalizeResult | null> {
  const bids = await getBids(day);
  if (Object.keys(bids).length === 0) return null;
  if (await redis.get(`deadstock:final:${day}`)) return null;
  return finalizeDay(day);
}

/**
 * Settle whatever is outstanding, for the moderator tool.
 *
 * The midnight job always closes **yesterday**. A moderator testing the game has
 * bid **today**, though, and there is no way to make that day pass — so this
 * closes the open day too, after yesterday. It reports which day it booked, so
 * the toast cannot claim a settlement that did not happen.
 */
export async function settleOutstanding(): Promise<
  { day: string; result: FinalizeResult } | { day: string; result: null; reason: 'settled' | 'empty' }
> {
  const yesterday = previousDayKey();
  const today = dayKeyOffset(0);

  for (const day of [yesterday, today]) {
    const bids = await getBids(day);
    if (Object.keys(bids).length === 0) {
      if (day === today) return { day, result: null, reason: 'empty' };
      continue;
    }
    if (await redis.get(`deadstock:final:${day}`)) {
      if (day === today) return { day, result: null, reason: 'settled' };
      continue;
    }
    return { day, result: await finalizeDay(day) };
  }

  return { day: yesterday, result: null, reason: 'empty' };
}

/** Yesterday's UTC key, for the midnight job. */
export function previousDayKey(now = new Date()): string {
  return dayKeyOffset(1, now);
}

/** `days` days before `now`, as a UTC day key. */
export function dayKeyOffset(days: number, now = new Date()): string {
  return new Date(now.getTime() - days * 24 * 3600_000).toISOString().slice(0, 10);
}

export type { Tables };
