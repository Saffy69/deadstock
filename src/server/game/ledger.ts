/**
 * Server-side ledger. The only place crowns and cabinet items are written.
 *
 * Layout:
 *   deadstock:crowns            hash  userId -> integer
 *   deadstock:name              hash  userId -> display name
 *   deadstock:seed              hash  userId -> '1' once the starter cabinet is granted
 *   deadstock:cab:<userId>      hash  item.uid -> item JSON
 *   deadstock:badges:<userId>   string JSON string[]
 *   deadstock:feed:<userId>     string JSON string[]
 *   deadstock:board:wealth      zset  userId -> crowns
 *   deadstock:board:collection  zset  userId -> cabinet resale total
 *   deadstock:board:today       zset  userId -> profit booked today
 *
 * Reads assemble a WalletView; writes go through the helpers below so every
 * balance change is an atomic Redis command rather than a read-modify-write.
 */
import { redis } from '@devvit/web/server';
import {
  FEED_LIMIT,
  START_CROWNS,
  type AuctionView,
  type MarketListing,
  type TradeOfferView,
  type WalletView,
  type WantView,
} from '../../shared/economy';
import { isItem, lotById, makeItem, type Item } from '../../shared/items';
import type { Rarity } from '../../shared/api';

export const KEYS = {
  crowns: 'deadstock:crowns',
  names: 'deadstock:name',
  seeded: 'deadstock:seed',
  cabinet: (userId: string) => `deadstock:cab:${userId}`,
  badges: (userId: string) => `deadstock:badges:${userId}`,
  feed: (userId: string) => `deadstock:feed:${userId}`,
  market: 'deadstock:market',
  wants: 'deadstock:wants',
  rostrum: 'deadstock:rostrum',
  auctionBids: (auctionId: string) => `deadstock:auc:bids:${auctionId}`,
  offers: (userId: string) => `deadstock:offers:${userId}`,
  boardWealth: 'deadstock:board:wealth',
  boardCollection: 'deadstock:board:collection',
  /** Today's board is keyed by day, so midnight needs no reset job. */
  boardToday: (day: string) => `deadstock:board:today:${day}`,
} as const;

/** Starter cabinet: cheap, cheerful, and enough to trade with on day one. */
const STARTER_IDS = [
  'genz-matcha',
  'meme-this-is-fine',
  'meme-screenshot',
  'meme-notes-apology',
];

export function parseJson(raw: string | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseItemJson(raw: string | undefined): Item | null {
  const parsed = parseJson(raw);
  return isItem(parsed) ? parsed : null;
}

export function parseStringList(raw: string | undefined): string[] {
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((entry): entry is string => typeof entry === 'string');
}

export async function crownsOf(userId: string): Promise<number> {
  const raw = await redis.hGet(KEYS.crowns, userId);
  const value = Number.parseInt(raw ?? '0', 10);
  return Number.isFinite(value) ? value : 0;
}

async function cabinetOf(userId: string): Promise<Item[]> {
  const raw = await redis.hGetAll(KEYS.cabinet(userId));
  const items: Item[] = [];
  for (const value of Object.values(raw ?? {})) {
    const item = parseItemJson(value);
    if (item) items.push(item);
  }
  return items.sort((a, b) => b.worth - a.worth);
}

export async function cabinetItem(userId: string, uid: string): Promise<Item | null> {
  return parseItemJson(await redis.hGet(KEYS.cabinet(userId), uid));
}

export function collectionValue(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.resale, 0);
}

/**
 * Give a player their opening balance and starter lots exactly once.
 * HSETNX makes the claim atomic, so two parallel first-loads cannot both seed.
 */
export async function ensurePlayer(userId: string, name: string | null): Promise<void> {
  const claimed = await redis.hSetNX(KEYS.crowns, userId, String(START_CROWNS));
  if (claimed) {
    await redis.hSet(KEYS.seeded, { [userId]: '1' });
    const today = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < STARTER_IDS.length; i++) {
      const lotId = STARTER_IDS[i];
      const lot = lotId ? lotById(lotId) : undefined;
      if (!lot) continue;
      const item = makeItem(lot, { salt: 1000 + i, acquired: today, uid: `start-${userId}-${i}` });
      await redis.hSet(KEYS.cabinet(userId), { [item.uid]: JSON.stringify(item) });
    }
  }
  if (name) await redis.hSet(KEYS.names, { [userId]: name });
}

export async function displayName(userId: string, fallback?: string | null): Promise<string> {
  const stored = await redis.hGet(KEYS.names, userId);
  if (stored) return stored;
  if (fallback) return fallback;
  return `collector_${userId.slice(-4)}`;
}

export async function grantItem(userId: string, item: Item): Promise<boolean> {
  // hSetNX: a replayed grant (a retried lock, a re-run of the daily job) is a no-op.
  const added = await redis.hSetNX(KEYS.cabinet(userId), item.uid, JSON.stringify(item));
  return Boolean(added);
}

export async function removeItem(userId: string, uid: string): Promise<boolean> {
  const existed = await redis.hGet(KEYS.cabinet(userId), uid);
  if (!existed) return false;
  await redis.hDel(KEYS.cabinet(userId), [uid]);
  await unwearBadge(userId, uid);
  return true;
}

export async function addCrowns(userId: string, amount: number): Promise<void> {
  if (amount === 0) return;
  await redis.hIncrBy(KEYS.crowns, userId, Math.round(amount));
}

export async function badgesOf(userId: string): Promise<string[]> {
  return parseStringList(await redis.get(KEYS.badges(userId)));
}

export async function wearBadge(userId: string, uid: string): Promise<string[]> {
  const current = await badgesOf(userId);
  const next = current.includes(uid) ? current.filter((entry) => entry !== uid) : [uid, ...current].slice(0, 3);
  await redis.set(KEYS.badges(userId), JSON.stringify(next));
  return next;
}

export async function unwearBadge(userId: string, uid: string): Promise<void> {
  const current = await badgesOf(userId);
  if (!current.includes(uid)) return;
  await redis.set(
    KEYS.badges(userId),
    JSON.stringify(current.filter((entry) => entry !== uid))
  );
}

export async function feedOf(userId: string): Promise<string[]> {
  return parseStringList(await redis.get(KEYS.feed(userId)));
}

export async function pushFeed(userId: string, line: string): Promise<void> {
  const current = await feedOf(userId);
  const next = [line, ...current].slice(0, FEED_LIMIT);
  await redis.set(KEYS.feed(userId), JSON.stringify(next));
}

/** Recompute this player's rows on the club boards. Cheap: one cabinet read. */
export async function refreshBoards(userId: string, todayDelta = 0): Promise<void> {
  const [crowns, items] = await Promise.all([crownsOf(userId), cabinetOf(userId)]);
  await redis.zAdd(KEYS.boardWealth, { member: userId, score: crowns });
  await redis.zAdd(KEYS.boardCollection, { member: userId, score: collectionValue(items) });
  if (todayDelta !== 0) {
    const day = new Date().toISOString().slice(0, 10);
    await redis.zIncrBy(KEYS.boardToday(day), userId, todayDelta);
  }
}

/** Write a player's row on one day's profit board, as an absolute value. */
export async function setBoardToday(day: string, userId: string, value: number): Promise<void> {
  await redis.zAdd(KEYS.boardToday(day), { member: userId, score: value });
}

export async function walletOf(userId: string): Promise<WalletView> {
  const [crowns, items, badges, feed, listings, wants, auctions, offers] = await Promise.all([
    crownsOf(userId),
    cabinetOf(userId),
    badgesOf(userId),
    feedOf(userId),
    readMarket(userId),
    readWants(userId),
    readRostrum(userId),
    readOffers(userId),
  ]);
  return { crowns, items, badges, feed, listings, wants, auctions, offers };
}

/* -------------------------------------------------------------- market reads */

export async function readMarket(userId: string): Promise<WalletView['listings']> {
  const raw = await redis.hGetAll(KEYS.market);
  const out: WalletView['listings'] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const listing = parseListing(id, value);
    if (listing) out.push({ ...listing, mine: listing.sellerId === userId });
  }
  return out.sort((a, b) => b.listedAt - a.listedAt);
}

export async function readWants(userId: string): Promise<WantView[]> {
  const raw = await redis.hGetAll(KEYS.wants);
  const out: WantView[] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const want = parseWant(id, value);
    if (want) out.push({ ...want, mine: want.buyerId === userId });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export async function readRostrum(userId: string): Promise<WalletView['auctions']> {
  const raw = await redis.hGetAll(KEYS.rostrum);
  const out: WalletView['auctions'] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const auction = parseAuction(id, value);
    if (auction) out.push({ ...auction, mine: auction.sellerId === userId });
  }
  return out.sort((a, b) => a.closesAt - b.closesAt);
}

export async function readOffers(userId: string): Promise<WalletView['offers']> {
  const raw = await redis.hGetAll(KEYS.offers(userId));
  const out: WalletView['offers'] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const offer = parseOffer(id, value);
    if (offer) out.push(offer);
  }
  return out;
}

/* ------------------------------------------------------------------- guards */

/** Narrow any unknown into a plain object without a type assertion. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return Object.fromEntries(Object.entries(value));
}

function readBids(value: unknown): AuctionView['bids'] {
  if (!Array.isArray(value)) return [];
  const out: AuctionView['bids'] = [];
  for (const entry of value) {
    const bid = asRecord(entry);
    if (!bid) continue;
    const { bidderId, name, amount, at } = bid;
    if (typeof bidderId !== 'string' || typeof name !== 'string') continue;
    if (typeof amount !== 'number' || typeof at !== 'number') continue;
    out.push({ bidderId, name, amount, at });
  }
  return out;
}

export function parseListing(id: string, raw: string | undefined): MarketListing | null {
  const v = asRecord(parseJson(raw));
  if (!v) return null;
  const item = isItem(v.item) ? v.item : null;
  if (!item) return null;
  if (typeof v.price !== 'number' || typeof v.sellerId !== 'string') return null;
  if (typeof v.sellerName !== 'string' || typeof v.listedAt !== 'number') return null;
  return {
    id,
    item,
    price: v.price,
    sellerId: v.sellerId,
    sellerName: v.sellerName,
    mine: false,
    listedAt: v.listedAt,
  };
}

export function parseWant(id: string, raw: string | undefined): WantView | null {
  const v = asRecord(parseJson(raw));
  if (!v) return null;
  if (typeof v.itemId !== 'string' || typeof v.name !== 'string') return null;
  if (typeof v.rarity !== 'string' || typeof v.maxPrice !== 'number') return null;
  if (typeof v.buyerId !== 'string' || typeof v.buyerName !== 'string') return null;
  if (typeof v.createdAt !== 'number') return null;
  return {
    id,
    itemId: v.itemId,
    name: v.name,
    rarity: v.rarity as Rarity,
    maxPrice: v.maxPrice,
    buyerId: v.buyerId,
    buyerName: v.buyerName,
    mine: false,
    createdAt: v.createdAt,
  };
}

export function parseAuction(id: string, raw: string | undefined): AuctionView | null {
  const v = asRecord(parseJson(raw));
  if (!v) return null;
  const item = isItem(v.item) ? v.item : null;
  if (!item) return null;
  if (typeof v.start !== 'number' || typeof v.reserve !== 'number') return null;
  if (typeof v.sellerId !== 'string' || typeof v.sellerName !== 'string') return null;
  if (typeof v.closesAt !== 'number') return null;
  return {
    id,
    item,
    start: v.start,
    reserve: v.reserve,
    bids: readBids(v.bids),
    sellerId: v.sellerId,
    sellerName: v.sellerName,
    mine: false,
    closesAt: v.closesAt,
  };
}

export function parseOffer(id: string, raw: string | undefined): TradeOfferView | null {
  const v = asRecord(parseJson(raw));
  if (!v) return null;
  const give = isItem(v.give) ? v.give : null;
  const want = isItem(v.want) ? v.want : null;
  if (!give || !want) return null;
  if (typeof v.fromId !== 'string' || typeof v.fromName !== 'string') return null;
  if (typeof v.crowns !== 'number' || typeof v.note !== 'string') return null;
  return { id, fromId: v.fromId, fromName: v.fromName, give, want, crowns: v.crowns, note: v.note };
}
