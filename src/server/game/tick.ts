/**
 * The periodic work the club does for itself: closing auctions, clearing stale
 * listings, keeping the market stocked, and warming the next day's crates.
 *
 * Both the cron endpoints and the moderator menu call these directly, so there
 * is exactly one implementation of each job.
 */
import { redis } from '@devvit/web/server';
import { utcDayKey } from './engine';
import {
  KEYS,
  asRecord,
  parseJson,
  parseListing,
  pushFeed,
  readRostrum,
  refreshBoards,
} from './ledger';
import { refreshHouseStock } from './house';
import { settleAuction } from './market';
import { getOrCreateDay } from './store';
import { finalizeDay, previousDayKey } from './finalize';

const LISTING_TTL_MS = 14 * 24 * 3600_000;
const WANT_TTL_MS = 10 * 24 * 3600_000;

/** Close every auction whose clock has run out. */
export async function closeDueAuctions(): Promise<number> {
  const open = await readRostrum('scheduler');
  let closed = 0;
  for (const auction of open) {
    if (auction.closesAt > Date.now()) continue;
    const outcome = await settleAuction(auction.id);
    if (outcome) closed += 1;
  }
  return closed;
}

/** Return stale listings to their sellers; the house's own stock just drops. */
export async function expireOldListings(): Promise<number> {
  const raw = await redis.hGetAll(KEYS.market);
  const cutoff = Date.now() - LISTING_TTL_MS;
  let expired = 0;

  for (const [id, value] of Object.entries(raw ?? {})) {
    const listing = parseListing(id, value);
    if (!listing || listing.listedAt > cutoff) continue;

    if (listing.sellerId === 'house') {
      await redis.hDel(KEYS.market, [id]);
      expired += 1;
      continue;
    }

    const tx = await redis.watch(KEYS.market, KEYS.cabinet(listing.sellerId));
    const stillListed = await redis.hGet(KEYS.market, id);
    if (!stillListed) {
      await tx.unwatch();
      continue;
    }
    await tx.multi();
    await tx.hDel(KEYS.market, [id]);
    await tx.hSet(KEYS.cabinet(listing.sellerId), {
      [listing.item.uid]: JSON.stringify(listing.item),
    });
    if (await tx.exec()) {
      expired += 1;
      await pushFeed(listing.sellerId, 'A stale listing came back to your cabinet.');
      await refreshBoards(listing.sellerId);
    }
  }
  return expired;
}

/** Put out today's shelf and take in yesterday's. */
export async function restockHouse(day: string): Promise<void> {
  await refreshHouseStock(day);
}

/** Drop demands nobody filled; they would otherwise sit on the board for ever. */
export async function expireWants(): Promise<number> {
  const raw = await redis.hGetAll(KEYS.wants);
  const cutoff = Date.now() - WANT_TTL_MS;
  const stale: string[] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const want = asRecord(parseJson(value));
    const created = want && typeof want.createdAt === 'number' ? want.createdAt : 0;
    if (created < cutoff) stale.push(id);
  }
  if (stale.length === 0) return 0;
  await redis.hDel(KEYS.wants, stale);
  return stale.length;
}

export type TickResult = { day: string; closed: number; expired: number };

export async function runMarketTick(): Promise<TickResult> {
  const day = utcDayKey();
  const closed = await closeDueAuctions();
  const expired = await expireOldListings();
  await expireWants();
  await restockHouse(day);
  return { day, closed, expired };
}

export async function runDailyRollover(): Promise<TickResult & { finalized: string }> {
  const day = utcDayKey();
  // Close the books on yesterday before opening today.
  const finalized = previousDayKey();
  await finalizeDay(finalized);
  // Warm the new day so the first visitor never waits on generation.
  await getOrCreateDay(day);
  const tick = await runMarketTick();
  return { ...tick, finalized };
}
