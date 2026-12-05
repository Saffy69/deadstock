/**
 * The house shelf.
 *
 * A subreddit with one player still needs a market, so the club keeps a few
 * lots of its own in stock. The stock is drawn fresh each day from the common
 * and rare end of the catalogue — never the rarities that are supposed to come
 * off the rostrum — and yesterday's shelf is swept away, so the market reads as
 * today's market rather than a pile that has been growing since launch.
 */
import { redis } from '@devvit/web/server';
import { HOUSE_STOCK } from '../../shared/economy';
import { hash, makeItem, type Item } from '../../shared/items';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS } from '../../shared/lots';
import { KEYS, parseListing } from './ledger';

/** The shelf only ever holds lots a player could plausibly find in a cheap crate. */
const SHELF_LOTS = [...MEME_LOTS, ...GENZ_LOTS, ...SIGNATURE_LOTS].filter(
  (lot) => lot.rarity === 'common' || lot.rarity === 'rare'
);

export function houseListingId(day: string, slot: number): string {
  return `house-${day}-${slot}`;
}

/** Set once today's shelf has been put out, so a sold lot is not restocked. */
export function shelfKey(day: string): string {
  return `deadstock:house:shelf:${day}`;
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0 || 1;
  return () => {
    // xorshift32: small, deterministic, and good enough to shuffle a shelf.
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    value >>>= 0;
    return value / 4294967296;
  };
}

/**
 * Today's shelf: a stable selection for the day, so every player sees the same
 * five lots and a page refresh does not reshuffle the shop.
 */
export function shelfFor(day: string): Item[] {
  const rand = seededRandom(hash(`shelf:${day}`));
  const pool = [...SHELF_LOTS];

  // Fisher-Yates, then take a prefix. The pool is per-call, so the order of the
  // catalogue itself is never disturbed.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = pool[i];
    const b = pool[j];
    if (a && b) {
      pool[i] = b;
      pool[j] = a;
    }
  }

  const out: Item[] = [];
  for (let slot = 0; slot < HOUSE_STOCK; slot++) {
    const lot = pool[slot];
    if (!lot) break;
    const item = makeItem(lot, {
      salt: 500 + slot,
      acquired: day,
      uid: houseListingId(day, slot),
    });
    out.push(item);
  }
  return out;
}

/** What the house asks for a lot: a small premium over the club's estimate. */
export function shelfPrice(item: Item, day: string, slot: number): number {
  const rand = seededRandom(hash(`price:${day}:${slot}`));
  return Math.max(1, Math.round(item.resale * (0.96 + rand() * 0.3)));
}

/**
 * Put today's shelf out and take yesterday's back.
 *
 * Stocked exactly once per day: a lot a player has bought must stay sold, so the
 * shelf is not topped up again on the next page load. The whole day turns over
 * together, which is what makes the market feel like a daily market.
 */
export async function refreshHouseStock(day: string): Promise<number> {
  const stocked = await redis.get(shelfKey(day));
  if (stocked) return 0;

  const shelf = shelfFor(day);
  const wanted = new Set(shelf.map((_, slot) => houseListingId(day, slot)));

  // Sweep every house listing that is not part of today's shelf.
  const existing = await redis.hGetAll(KEYS.market);
  const stale: string[] = [];
  for (const [id, raw] of Object.entries(existing ?? {})) {
    if (!id.startsWith('house-')) continue;
    if (wanted.has(id)) continue;
    const listing = parseListing(id, raw);
    if (!listing) continue;
    stale.push(id);
  }
  if (stale.length > 0) await redis.hDel(KEYS.market, stale);

  let added = 0;
  for (let slot = 0; slot < shelf.length; slot++) {
    const item = shelf[slot];
    if (!item) continue;
    const id = houseListingId(day, slot);
    if (existing?.[id]) continue;
    await redis.hSet(KEYS.market, {
      [id]: JSON.stringify({
        item,
        price: shelfPrice(item, day, slot),
        sellerId: 'house',
        sellerName: 'the_house',
        listedAt: Date.now(),
      }),
    });
    added += 1;
  }

  // Only now: a half-written shelf retries on the next load.
  await redis.set(shelfKey(day), '1');
  return added;
}
