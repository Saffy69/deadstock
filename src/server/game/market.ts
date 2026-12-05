/**
 * Market, rostrum and trade operations.
 *
 * Every mutation runs inside a Redis WATCH/MULTI/EXEC block over the exact keys
 * it touches, so a balance check and the matching debit commit together or not
 * at all. `exec()` returning null means a watched key moved underneath us and
 * the whole block is retried — never partially applied.
 */
import { redis } from '@devvit/web/server';
import { lotById } from '../../shared/items';
import {
  AUCTION_HOURS,
  MARKET_MAX_PRICE,
  MARKET_MIN_PRICE,
  ROSTRUM_BID_STEP,
  WANTS_PER_PLAYER,
  type AuctionView,
  type MarketListing,
} from '../../shared/economy';
import {
  KEYS,
  cabinetItem,
  crownsOf,
  displayName,
  parseAuction,
  parseItemJson,
  parseListing,
  parseOffer,
  parseWant,
  pushFeed,
  readWants,
  refreshBoards,
} from './ledger';

type Tx = Awaited<ReturnType<typeof redis.watch>>;

export type Failure = { ok: false; message: string; status: number };
export type OpResult = { ok: true } | Failure;
export type OpResultOf<T> = { ok: true; value: T } | Failure;

const BUSY_STATUS = 409;
const BUSY_MESSAGE = 'The ledger was busy. Try that again.';

/**
 * Run a watch/multi/exec block, retrying when a watched key changes.
 * `work` queues its writes and returns the value to hand back on commit.
 */
async function transactValue<T>(
  keys: string[],
  work: (tx: Tx) => Promise<OpResultOf<T>>
): Promise<OpResultOf<T>> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const tx = await redis.watch(...keys);
    const outcome = await work(tx);
    if (!outcome.ok) {
      await tx.unwatch();
      return outcome;
    }
    const committed = await tx.exec();
    if (committed) return outcome;
  }
  return { ok: false, status: BUSY_STATUS, message: BUSY_MESSAGE };
}

async function transact(keys: string[], work: (tx: Tx) => Promise<OpResult>): Promise<OpResult> {
  const result = await transactValue<undefined>(keys, async (tx) => {
    const outcome = await work(tx);
    return outcome.ok ? { ok: true, value: undefined } : outcome;
  });
  return result.ok ? { ok: true } : result;
}

function fail(message: string, status = 400): Failure {
  return { ok: false, message, status };
}

function clampPrice(price: number): number {
  if (!Number.isFinite(price)) return MARKET_MIN_PRICE;
  return Math.min(MARKET_MAX_PRICE, Math.max(MARKET_MIN_PRICE, Math.round(price)));
}

/* ------------------------------------------------------------------- market */

export async function listItem(
  userId: string,
  name: string | null,
  uid: string,
  price: number
): Promise<OpResult> {
  const clean = clampPrice(price);
  const listingId = `l-${uid}`;
  const sellerName = await displayName(userId, name);

  const outcome = await transact([KEYS.cabinet(userId), KEYS.market], async (tx) => {
    const raw = await redis.hGet(KEYS.cabinet(userId), uid);
    if (!raw) return fail('That lot is not in your cabinet.');
    await tx.multi();
    await tx.hDel(KEYS.cabinet(userId), [uid]);
    await tx.hSet(KEYS.market, {
      [listingId]: JSON.stringify({
        item: JSON.parse(raw),
        price: clean,
        sellerId: userId,
        sellerName,
        listedAt: Date.now(),
      }),
    });
    return { ok: true };
  });

  if (outcome.ok) {
    await pushFeed(userId, `You listed a lot at ${clean} crowns.`);
    await refreshBoards(userId);
  }
  return outcome;
}

export async function buyListing(
  userId: string,
  name: string | null,
  listingId: string
): Promise<OpResult> {
  const buyerName = await displayName(userId, name);

  const outcome = await transactValue<{ item: string; sellerId: string; price: number }>(
    [KEYS.market, KEYS.crowns, KEYS.cabinet(userId)],
    async (tx) => {
      const rawListing = await redis.hGet(KEYS.market, listingId);
      const listing = parseListing(listingId, rawListing);
      if (!listing) return fail('That lot has already gone.', 404);
      if (listing.sellerId === userId) return fail('That is your own lot.');

      const buyerCrowns = Number.parseInt((await redis.hGet(KEYS.crowns, userId)) ?? '0', 10) || 0;
      if (buyerCrowns < listing.price) return fail('Not enough crowns.');

      // The buyer always pays. The house is not a player, so its takings go
      // nowhere rather than onto the board as a phantom collector.
      const toSeller = listing.sellerId !== 'house';

      await tx.multi();
      await tx.hDel(KEYS.market, [listingId]);
      await tx.hIncrBy(KEYS.crowns, userId, -listing.price);
      if (toSeller) await tx.hIncrBy(KEYS.crowns, listing.sellerId, listing.price);
      await tx.hSet(KEYS.cabinet(userId), { [listing.item.uid]: JSON.stringify(listing.item) });
      return {
        ok: true,
        value: { item: listing.item.name, sellerId: listing.sellerId, price: listing.price },
      };
    }
  );

  if (!outcome.ok) return outcome;

  const { item, sellerId, price } = outcome.value;
  await pushFeed(userId, `You bought ${item} for ${price} crowns.`);
  await refreshBoards(userId);
  if (sellerId !== 'house') {
    await pushFeed(sellerId, `${buyerName} bought your ${item} for ${price} crowns.`);
    await refreshBoards(sellerId);
  }
  return { ok: true };
}

export async function cancelListing(userId: string, listingId: string): Promise<OpResult> {
  const outcome = await transact([KEYS.market, KEYS.cabinet(userId)], async (tx) => {
    const listing = parseListing(listingId, await redis.hGet(KEYS.market, listingId));
    if (!listing) return fail('That lot is no longer listed.', 404);
    if (listing.sellerId !== userId) return fail('That lot is not yours.', 403);
    await tx.multi();
    await tx.hDel(KEYS.market, [listingId]);
    await tx.hSet(KEYS.cabinet(userId), { [listing.item.uid]: JSON.stringify(listing.item) });
    return { ok: true };
  });
  if (outcome.ok) await refreshBoards(userId);
  return outcome;
}

/** The house always buys, at 86% of the club's estimate. */
export async function sellToHouse(userId: string, uid: string): Promise<OpResult> {
  const outcome = await transact([KEYS.cabinet(userId), KEYS.crowns], async (tx) => {
    const raw = await redis.hGet(KEYS.cabinet(userId), uid);
    const item = parseItemJson(raw);
    if (!item) return fail('That lot is not in your cabinet.');
    const proceeds = Math.max(1, Math.round(item.resale * 0.86));
    await tx.multi();
    await tx.hDel(KEYS.cabinet(userId), [uid]);
    await tx.hIncrBy(KEYS.crowns, userId, proceeds);
    return { ok: true };
  });
  if (outcome.ok) {
    await pushFeed(userId, 'The house bought a lot from you.');
    await refreshBoards(userId);
  }
  return outcome;
}

/**
 * Post a standing demand: "I will pay up to N for one of these."
 *
 * Nothing is escrowed — crowns stay with the buyer until somebody actually sells
 * into the demand — so a demand can only fail to fill, never strand money. A
 * player keeps at most WANTS_PER_PLAYER open at once, and reposting the same lot
 * replaces the old price instead of stacking a second row.
 */
export async function postWant(
  userId: string,
  name: string | null,
  itemId: string,
  price: number
): Promise<OpResult> {
  const lot = lotById(itemId);
  if (!lot) return fail('No such lot in the catalogue.');
  const clean = clampPrice(price);
  const wantId = `w-${userId}-${itemId}`;
  const buyerName = await displayName(userId, name);

  const outcome = await transact([KEYS.wants], async (tx) => {
    const open = await readWants(userId);
    const others = open.filter((want) => want.buyerId === userId && want.id !== wantId);
    if (others.length >= WANTS_PER_PLAYER) {
      return fail(`You already have ${WANTS_PER_PLAYER} lots on your want list.`);
    }
    await tx.multi();
    await tx.hSet(KEYS.wants, {
      [wantId]: JSON.stringify({
        itemId,
        name: lot.name,
        rarity: lot.rarity,
        maxPrice: clean,
        buyerId: userId,
        buyerName,
        createdAt: Date.now(),
      }),
    });
    return { ok: true };
  });

  if (outcome.ok) await pushFeed(userId, `You are asking for ${lot.name} at ${clean} crowns.`);
  return outcome;
}

export async function cancelWant(userId: string, wantId: string): Promise<OpResult> {
  const outcome = await transact([KEYS.wants], async (tx) => {
    const want = parseWant(wantId, await redis.hGet(KEYS.wants, wantId));
    if (!want) return fail('That demand is already gone.', 404);
    if (want.buyerId !== userId) return fail('That demand is not yours.', 403);
    await tx.multi();
    await tx.hDel(KEYS.wants, [wantId]);
    return { ok: true };
  });
  return outcome;
}

/**
 * Sell one of your lots into somebody's demand. The item leaves your cabinet and
 * lands in theirs, and their crowns — not escrowed ones — come to you.
 */
export async function fulfilWant(
  userId: string,
  name: string | null,
  wantId: string,
  uid: string
): Promise<OpResult> {
  const sellerName = await displayName(userId, name);

  const outcome = await transactValue<{ item: string; buyerId: string; price: number }>(
    [KEYS.wants, KEYS.cabinet(userId), KEYS.crowns],
    async (tx) => {
      const want = parseWant(wantId, await redis.hGet(KEYS.wants, wantId));
      if (!want) return fail('That demand has been withdrawn.', 404);
      if (want.buyerId === userId) return fail('That is your own demand.');

      const raw = await redis.hGet(KEYS.cabinet(userId), uid);
      const item = parseItemJson(raw);
      if (!item) return fail('That lot is not in your cabinet.');
      if (raw === undefined) return fail('That lot is not in your cabinet.');
      if (item.itemId !== want.itemId) return fail(`They are asking for ${want.name}.`);

      const buyerCrowns =
        Number.parseInt((await redis.hGet(KEYS.crowns, want.buyerId)) ?? '0', 10) || 0;
      if (buyerCrowns < want.maxPrice) {
        return fail(`${want.buyerName} cannot cover that price any more.`);
      }

      await tx.multi();
      await tx.hDel(KEYS.wants, [wantId]);
      await tx.hDel(KEYS.cabinet(userId), [uid]);
      await tx.hSet(KEYS.cabinet(want.buyerId), { [uid]: raw });
      await tx.hIncrBy(KEYS.crowns, want.buyerId, -want.maxPrice);
      await tx.hIncrBy(KEYS.crowns, userId, want.maxPrice);
      return {
        ok: true,
        value: { item: item.name, buyerId: want.buyerId, price: want.maxPrice },
      };
    }
  );

  if (!outcome.ok) return outcome;

  const { item, buyerId, price } = outcome.value;
  await pushFeed(userId, `${item} sold into a demand for ${price} crowns.`);
  await pushFeed(buyerId, `Your demand filled: ${item}, ${price} crowns from ${sellerName}.`);
  await refreshBoards(userId);
  await refreshBoards(buyerId);
  return { ok: true };
}

/* ----------------------------------------------------------------- rostrum */

export async function consign(
  userId: string,
  name: string | null,
  uid: string,
  start: number,
  reserve: number
): Promise<OpResult> {
  const cleanStart = clampPrice(start);
  const cleanReserve = Math.max(cleanStart, clampPrice(reserve));
  const sellerName = await displayName(userId, name);
  const auctionId = `a-${uid}`;

  const outcome = await transact([KEYS.cabinet(userId), KEYS.rostrum], async (tx) => {
    const raw = await redis.hGet(KEYS.cabinet(userId), uid);
    if (!raw) return fail('That lot is not in your cabinet.');
    await tx.multi();
    await tx.hDel(KEYS.cabinet(userId), [uid]);
    await tx.hSet(KEYS.rostrum, {
      [auctionId]: JSON.stringify({
        item: JSON.parse(raw),
        start: cleanStart,
        reserve: cleanReserve,
        bids: [],
        sellerId: userId,
        sellerName,
        closesAt: Date.now() + AUCTION_HOURS * 3600_000,
      }),
    });
    return { ok: true };
  });

  if (outcome.ok) {
    await pushFeed(userId, 'You sent a lot to the rostrum.');
    await refreshBoards(userId);
  }
  return outcome;
}

export function topBid(auction: AuctionView): AuctionView['bids'][number] | undefined {
  return [...auction.bids].sort((a, b) => b.amount - a.amount)[0];
}

export async function placeBid(
  userId: string,
  name: string | null,
  auctionId: string,
  amount: number
): Promise<OpResult> {
  if (!Number.isFinite(amount)) return fail('That is not a bid.');
  const clean = Math.round(amount);
  const bidderName = await displayName(userId, name);

  const outcome = await transact([KEYS.rostrum, KEYS.crowns], async (tx) => {
    const auction = parseAuction(auctionId, await redis.hGet(KEYS.rostrum, auctionId));
    if (!auction) return fail('That auction has closed.', 404);
    if (auction.sellerId === userId) return fail('You cannot bid on your own lot.');
    if (Date.now() >= auction.closesAt) return fail('That auction has closed.');

    const top = topBid(auction);
    const floor = top ? top.amount + ROSTRUM_BID_STEP : auction.start;
    if (clean < floor) return fail(`The next bid is ${floor} crowns.`);

    const crowns = Number.parseInt((await redis.hGet(KEYS.crowns, userId)) ?? '0', 10) || 0;
    if (clean > crowns) return fail('Not enough crowns.');

    const bids = [...auction.bids, { bidderId: userId, name: bidderName, amount: clean, at: Date.now() }];
    await tx.multi();
    await tx.hSet(KEYS.rostrum, { [auctionId]: JSON.stringify({ ...auction, bids }) });
    return { ok: true };
  });

  if (outcome.ok) await pushFeed(userId, `You bid ${clean} crowns on the rostrum.`);
  return outcome;
}

/* ------------------------------------------------------------------- trades */

export async function createOffer(
  fromId: string,
  fromName: string | null,
  sellerId: string,
  giveUid: string,
  wantUid: string,
  crowns: number,
  note: string
): Promise<OpResult> {
  if (fromId === sellerId) return fail('You cannot trade with yourself.');
  const offerId = `o-${fromId}-${giveUid}-${wantUid}`;
  const name = await displayName(fromId, fromName);
  const sweetener = Math.max(0, Math.min(99_999, Math.round(crowns)));

  const outcome = await transact(
    [KEYS.cabinet(fromId), KEYS.cabinet(sellerId), KEYS.offers(sellerId)],
    async (tx) => {
      const rawGive = await redis.hGet(KEYS.cabinet(fromId), giveUid);
      const rawWant = await redis.hGet(KEYS.cabinet(sellerId), wantUid);
      if (!rawGive) return fail('You do not own the lot you are offering.');
      if (!rawWant) return fail('They no longer own that lot.');
      await tx.multi();
      await tx.hSet(KEYS.offers(sellerId), {
        [offerId]: JSON.stringify({
          fromId,
          fromName: name,
          give: JSON.parse(rawGive),
          want: JSON.parse(rawWant),
          crowns: sweetener,
          note: note.slice(0, 140),
        }),
      });
      return { ok: true };
    }
  );

  if (outcome.ok) await pushFeed(sellerId, `${name} put a trade on your table.`);
  return outcome;
}

export async function acceptOffer(userId: string, offerId: string): Promise<OpResult> {
  const outcome = await transact(
    [
      KEYS.offers(userId),
      KEYS.cabinet(userId),
      KEYS.crowns,
    ],
    async (tx) => {
      const raw = await redis.hGet(KEYS.offers(userId), offerId);
      const offer = parseOffer(offerId, raw);
      if (!offer) return fail('That offer has gone.', 404);

      const rawWant = await redis.hGet(KEYS.cabinet(userId), offer.want.uid);
      if (!rawWant) return fail('You no longer own that lot.');
      const rawGive = await redis.hGet(KEYS.cabinet(offer.fromId), offer.give.uid);
      if (!rawGive) return fail('They no longer own the lot they offered.');

      const theirCrowns =
        Number.parseInt((await redis.hGet(KEYS.crowns, offer.fromId)) ?? '0', 10) || 0;
      if (theirCrowns < offer.crowns) return fail('They cannot cover the crowns in that offer.');

      await tx.multi();
      await tx.hDel(KEYS.offers(userId), [offerId]);
      await tx.hDel(KEYS.cabinet(userId), [offer.want.uid]);
      await tx.hDel(KEYS.cabinet(offer.fromId), [offer.give.uid]);
      await tx.hSet(KEYS.cabinet(userId), { [offer.give.uid]: rawGive });
      await tx.hSet(KEYS.cabinet(offer.fromId), { [offer.want.uid]: rawWant });
      if (offer.crowns > 0) {
        await tx.hIncrBy(KEYS.crowns, userId, offer.crowns);
        await tx.hIncrBy(KEYS.crowns, offer.fromId, -offer.crowns);
      }
      return { ok: true };
    }
  );

  if (outcome.ok) {
    await pushFeed(userId, 'You took a trade.');
    await refreshBoards(userId);
  }
  return outcome;
}

export async function declineOffer(userId: string, offerId: string): Promise<OpResult> {
  await redis.hDel(KEYS.offers(userId), [offerId]);
  return { ok: true };
}

/* ---------------------------------------------------------------- read-only */

export async function listingById(listingId: string): Promise<MarketListing | null> {
  return parseListing(listingId, await redis.hGet(KEYS.market, listingId));
}

export async function itemInCabinet(userId: string, uid: string) {
  return cabinetItem(userId, uid);
}

export async function balanceOf(userId: string): Promise<number> {
  return crownsOf(userId);
}


/* --------------------------------------------------------------- settlement */

export type AuctionOutcome = {
  auctionId: string;
  sellerId: string;
  winnerId: string | null;
  amount: number;
  itemUid: string;
};

/**
 * Close one auction. The highest bid at or above the reserve takes the lot and
 * pays for it; anything else returns the lot to the seller. Every move is one
 * transaction, so a crash can never lose the item or double-charge the buyer.
 *
 * `force` lets a seller bring the hammer down before the clock runs out — the
 * same settlement, just without waiting for `closesAt`. The caller is responsible
 * for checking that the requester is the seller.
 */
export async function settleAuction(
  auctionId: string,
  options: { force?: boolean } = {}
): Promise<AuctionOutcome | null> {
  const force = options.force === true;

  // First read, untracked, only to learn which cabinet keys to watch.
  const preview = parseAuction(auctionId, await redis.hGet(KEYS.rostrum, auctionId));
  if (!preview) return null;
  if (!force && preview.closesAt > Date.now()) return null;

  const topPreview = topBid(preview);
  const keys = [KEYS.rostrum, KEYS.crowns, KEYS.cabinet(preview.sellerId)];
  if (topPreview) keys.push(KEYS.cabinet(topPreview.bidderId));

  const result = await transactValue<AuctionOutcome>(keys, async (tx) => {
    const auction = parseAuction(auctionId, await redis.hGet(KEYS.rostrum, auctionId));
    if (!auction) return { ok: false, message: 'gone', status: 404 };
    if (!force && auction.closesAt > Date.now()) return { ok: false, message: 'open', status: 409 };

    const top = topBid(auction);
    const winningBid = top && top.amount >= auction.reserve ? top : undefined;

    if (winningBid) {
      const balance =
        Number.parseInt((await redis.hGet(KEYS.crowns, winningBid.bidderId)) ?? '0', 10) || 0;
      if (balance >= winningBid.amount) {
        await tx.multi();
        await tx.hDel(KEYS.rostrum, [auctionId]);
        await tx.hIncrBy(KEYS.crowns, winningBid.bidderId, -winningBid.amount);
        await tx.hIncrBy(KEYS.crowns, auction.sellerId, winningBid.amount);
        await tx.hSet(KEYS.cabinet(winningBid.bidderId), {
          [auction.item.uid]: JSON.stringify(auction.item),
        });
        return {
          ok: true,
          value: {
            auctionId,
            sellerId: auction.sellerId,
            winnerId: winningBid.bidderId,
            amount: winningBid.amount,
            itemUid: auction.item.uid,
          },
        };
      }
    }

    await tx.multi();
    await tx.hDel(KEYS.rostrum, [auctionId]);
    await tx.hSet(KEYS.cabinet(auction.sellerId), {
      [auction.item.uid]: JSON.stringify(auction.item),
    });
    return {
      ok: true,
      value: {
        auctionId,
        sellerId: auction.sellerId,
        winnerId: null,
        amount: 0,
        itemUid: auction.item.uid,
      },
    };
  });

  if (!result.ok) return null;

  const outcome = result.value;
  if (outcome.winnerId) {
    await pushFeed(outcome.winnerId, 'You won a lot on the rostrum.');
    await pushFeed(outcome.sellerId, 'Your lot sold on the rostrum.');
    await refreshBoards(outcome.winnerId);
  } else {
    await pushFeed(outcome.sellerId, 'Your lot came back unsold.');
  }
  await refreshBoards(outcome.sellerId);
  return outcome;
}

/**
 * Bring the hammer down early, on the seller's word.
 *
 * Without this the "close the lot early" button had nothing behind it: an
 * auction could only end when its 12-hour clock ran out, and a seller who had a
 * bid they liked had no way to take it. Settlement is identical — top bid at or
 * above reserve wins, anything else comes back — it just skips the wait.
 */
export async function closeAuctionEarly(userId: string, auctionId: string): Promise<OpResult> {
  const auction = parseAuction(auctionId, await redis.hGet(KEYS.rostrum, auctionId));
  if (!auction) return fail('That lot has already closed.', 404);
  if (auction.sellerId !== userId) return fail('That is not your lot.', 403);

  const top = topBid(auction);
  if (!top) return fail('No bids yet. Let it run a while longer.');
  if (top.amount < auction.reserve) {
    return fail(`The top bid of ${top.amount} is under your ${auction.reserve} reserve.`);
  }

  const outcome = await settleAuction(auctionId, { force: true });
  if (!outcome) return fail('That lot has already closed.', 404);
  if (!outcome.winnerId) return fail('The lot came back to you — the winning bid could not pay.');
  return { ok: true };
}
