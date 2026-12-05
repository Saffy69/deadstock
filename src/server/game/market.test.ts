/**
 * End-to-end tests for the crown economy, run against an in-memory Redis.
 *
 * These are the tests that matter for a shipped game: they assert that crowns
 * and items move together, that a rejected trade moves nothing, and that a
 * replayed settlement cannot duplicate a lot.
 */
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createFakeRedis } from './fakeRedis';
import { HOUSE_STOCK, START_CROWNS } from '../../shared/economy';
import type { Sheet } from '../../shared/api';
import type { DigestEntry } from './digest';

const redis = createFakeRedis();

/** Calls the app makes to reddit, so the digest can be asserted rather than assumed. */
const redditCalls: { comments: string[]; flairs: { username: string; text: string }[] } = {
  comments: [],
  flairs: [],
};

mock.module('@devvit/web/server', {
  namedExports: {
    redis,
    context: { userId: 'u1', subredditName: 'club', postId: 't3_clubpost' },
    reddit: {
      getCurrentUsername: async () => 'tester',
      submitComment: async (options: { text: string }) => {
        redditCalls.comments.push(options.text);
        return { id: 't1_test' };
      },
      setUserFlair: async (options: { username: string; text?: string }) => {
        redditCalls.flairs.push({ username: options.username, text: options.text ?? '' });
      },
    },
    scheduler: { runJob: async () => 'job' },
  },
});

const ledger = await import('./ledger');
const market = await import('./market');

const A = 'user-alpha';
const B = 'user-beta';

async function fresh(): Promise<void> {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  await ledger.ensurePlayer(B, 'beta');
}

function firstItemUid(userId: string, at = 0): string {
  const keys = Object.keys(redis.__hash(ledger.KEYS.cabinet(userId)));
  return keys[at] ?? '';
}

await test('a new player gets the opening balance and a starter cabinet exactly once', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const crowns = await ledger.crownsOf(A);
  assert.equal(crowns, START_CROWNS);
  assert.equal(Object.keys(redis.__hash(ledger.KEYS.cabinet(A))).length, 4);

  await ledger.ensurePlayer(A, 'alpha');
  assert.equal(await ledger.crownsOf(A), START_CROWNS);
  assert.equal(Object.keys(redis.__hash(ledger.KEYS.cabinet(A))).length, 4);
});

await test('listing and buying moves the item and the crowns, and nothing else', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  const listed = await market.listItem(A, 'alpha', uid, 120);
  assert.ok(listed.ok);
  assert.equal(await ledger.cabinetItem(A, uid), null);
  assert.equal((await ledger.readMarket(A)).length, 1);

  const listingId = `l-${uid}`;
  const bought = await market.buyListing(B, 'beta', listingId);
  assert.ok(bought.ok);

  assert.equal(await ledger.crownsOf(B), START_CROWNS - 120);
  assert.equal(await ledger.crownsOf(A), START_CROWNS + 120);
  assert.deepEqual(await ledger.cabinetItem(B, uid), item);
  assert.equal((await ledger.readMarket(B)).length, 0);
});

await test('a player cannot buy their own lot, or spend crowns they do not have', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.listItem(A, 'alpha', uid, 100);

  const own = await market.buyListing(A, 'alpha', `l-${uid}`);
  assert.equal(own.ok, false);

  const tooDear = await market.buyListing(B, 'beta', `l-${uid}`);
  assert.ok(tooDear.ok);

  const second = firstItemUid(A);
  await market.listItem(A, 'alpha', second, 999_999);
  const broke = await market.buyListing(B, 'beta', `l-${second}`);
  assert.equal(broke.ok, false);
  // The failed purchase must not have touched either balance.
  assert.equal(await ledger.crownsOf(B), START_CROWNS - 100);
});

await test('cancelling a listing puts the lot back in the cabinet', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.listItem(A, 'alpha', uid, 50);
  const cancelled = await market.cancelListing(A, `l-${uid}`);
  assert.ok(cancelled.ok);
  assert.ok(await ledger.cabinetItem(A, uid));
  assert.equal((await ledger.readMarket(A)).length, 0);
});

await test('the house buys at a discount, straight into crowns', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  const sold = await market.sellToHouse(A, uid);
  assert.ok(sold.ok);
  assert.equal(await ledger.cabinetItem(A, uid), null);
  assert.ok((await ledger.crownsOf(A)) > START_CROWNS);
});

await test('an auction settles to the top bid above reserve, and pays the seller', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  await market.consign(A, 'alpha', uid, 100, 150);
  const auctionId = `a-${uid}`;

  assert.ok((await market.placeBid(B, 'beta', auctionId, 150)).ok);
  assert.ok((await market.placeBid(B, 'beta', auctionId, 200)).ok);

  // A bid under the step is refused.
  const low = await market.placeBid(B, 'beta', auctionId, 201);
  assert.equal(low.ok, false);

  // Force the clock past the close, then settle.
  await closeAuction(auctionId);
  const outcome = await market.settleAuction(auctionId);
  assert.ok(outcome);
  assert.equal(outcome.winnerId, B);
  assert.equal(outcome.amount, 200);

  assert.equal(await ledger.crownsOf(B), START_CROWNS - 200);
  assert.equal(await ledger.crownsOf(A), START_CROWNS + 200);
  assert.ok(await ledger.cabinetItem(B, uid));
  assert.equal((await ledger.readRostrum(A)).length, 0);
});

await test('an auction under reserve returns the lot to its seller', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.consign(A, 'alpha', uid, 100, 400);
  const auctionId = `a-${uid}`;
  assert.ok((await market.placeBid(B, 'beta', auctionId, 120)).ok);

  await closeAuction(auctionId);
  const outcome = await market.settleAuction(auctionId);
  assert.ok(outcome);
  assert.equal(outcome.winnerId, null);
  assert.ok(await ledger.cabinetItem(A, uid));
  assert.equal(await ledger.crownsOf(B), START_CROWNS);
});

await test('settling twice cannot mint a second copy', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.consign(A, 'alpha', uid, 100, 100);
  const auctionId = `a-${uid}`;
  assert.ok((await market.placeBid(B, 'beta', auctionId, 100)).ok);
  await closeAuction(auctionId);

  const first = await market.settleAuction(auctionId);
  const second = await market.settleAuction(auctionId);
  assert.ok(first);
  assert.equal(second, null);
  assert.equal(Object.keys(redis.__hash(ledger.KEYS.cabinet(B))).length, 5);
});

await test('accepting a trade swaps both lots and the crowns attached to it', async () => {
  await fresh();
  const mine = firstItemUid(A);
  const theirs = firstItemUid(B);

  const offered = await market.createOffer(A, 'alpha', B, mine, theirs, 40, 'a fair swap');
  assert.ok(offered.ok);

  const inbox = await ledger.readOffers(B);
  assert.equal(inbox.length, 1);
  const offer = inbox[0];
  assert.ok(offer);

  const accepted = await market.acceptOffer(B, offer.id);
  assert.ok(accepted.ok);

  assert.ok(await ledger.cabinetItem(B, mine));
  assert.ok(await ledger.cabinetItem(A, theirs));
  assert.equal(await ledger.crownsOf(B), START_CROWNS + 40);
  assert.equal(await ledger.crownsOf(A), START_CROWNS - 40);
  assert.equal((await ledger.readOffers(B)).length, 0);
});

await test('wearing a badge is capped and toggles', async () => {
  await fresh();
  const first = firstItemUid(A, 0);
  const second = firstItemUid(A, 1);
  const third = firstItemUid(A, 2);
  const fourth = firstItemUid(A, 3);

  await ledger.wearBadge(A, first);
  await ledger.wearBadge(A, second);
  await ledger.wearBadge(A, third);
  await ledger.wearBadge(A, fourth);
  assert.equal((await ledger.badgesOf(A)).length, 3);

  // The first badge was pushed out when the fourth went on, so wearing it again
  // pins it to the front rather than removing it.
  await ledger.wearBadge(A, first);
  assert.deepEqual(await ledger.badgesOf(A), [first, fourth, third]);

  // Wearing something already pinned takes it off.
  await ledger.wearBadge(A, third);
  assert.equal((await ledger.badgesOf(A)).includes(third), false);
});

/** Move one auction's close time into the past, the way the cron tick would find it. */
async function closeAuction(auctionId: string): Promise<void> {
  const raw = redis.__hash(ledger.KEYS.rostrum)[auctionId];
  assert.ok(raw);
  const parsed: unknown = JSON.parse(raw);
  assert.equal(typeof parsed, 'object');
  const record = { ...(parsed as Record<string, unknown>) };
  record.closesAt = Date.now() - 1;
  await redis.hSet(ledger.KEYS.rostrum, { [auctionId]: JSON.stringify(record) });
}

/* ------------------------------------------------------------- finalisation */

const finalize = await import('./finalize');
const store = await import('./store');

async function seedDay(day: string, sheets: Record<string, number[]>): Promise<void> {
  await store.getOrCreateDay(day);
  for (const [userId, bids] of Object.entries(sheets)) {
    await redis.hSet(`deadstock:bids:${day}`, {
      [userId]: JSON.stringify({ bids, at: Date.now() }),
    });
  }
}

await test('the midnight pass makes every cabinet match the final settlement', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  await ledger.ensurePlayer(B, 'beta');

  const day = '2026-12-05';
  await seedDay(day, {
    [A]: [40, 0, 0, 0, 0],
    [B]: [0, 40, 0, 0, 0],
  });

  // A locked first and was shown a provisional win on crate 0.
  const provisional = await store.getOrCreateDay(day);
  const item = await ledger.cabinetItem(A, firstItemUid(A));
  assert.ok(item);
  await redis.hSet(ledger.KEYS.cabinet(A), {
    [`w-${day}-0-${A}`]: JSON.stringify({ ...item, uid: `w-${day}-0-${A}` }),
    [`w-${day}-3-${A}`]: JSON.stringify({ ...item, uid: `w-${day}-3-${A}` }),
  });

  const result = await finalize.finalizeDay(day);
  assert.equal(result.players, 2);

  const record = await store.getOrCreateDay(day);
  const bids = await store.getBids(day);
  const entrants = Object.entries(bids).map(([userId, stored]) => ({
    userId,
    bids: stored.bids,
    lockedAt: stored.at,
  }));
  const engine = await import('./engine');
  const settled = engine.settle(record.crates, [...provisional.ghosts, ...entrants], record.seed);

  for (const sheet of settled) {
    if (!bids[sheet.userId]) continue;
    const wanted = sheet.results.filter((r) => r.won).map((r) => r.index).sort();
    const owned = Object.keys(redis.__hash(ledger.KEYS.cabinet(sheet.userId)))
      .filter((uid) => uid.startsWith(`w-${day}-`))
      .map((uid) => Number.parseInt(uid.slice(`w-${day}-`.length).split('-')[0] ?? '-1', 10))
      .filter((index) => index >= 0)
      .sort();
    assert.deepEqual(owned, wanted);
  }

  // Crate 3 was never won, so that provisional copy must be gone.
  const stale = redis.__hash(ledger.KEYS.cabinet(A))[`w-${day}-3-${A}`];
  assert.equal(stale, undefined);
});

await test('running the midnight pass twice changes nothing', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-06';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });

  const first = await finalize.finalizeDay(day);
  const before = redis.__hash(ledger.KEYS.cabinet(A));
  const second = await finalize.finalizeDay(day);
  const after = redis.__hash(ledger.KEYS.cabinet(A));

  assert.deepEqual(after, before);
  assert.equal(second.granted + second.reclaimed, 0);
  assert.ok(first.players >= 1);
});

/* ------------------------------------------------------------- club boards */

await test('boards track real crowns and cabinets, with no invented members', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');

  const before = await redis.__set(ledger.KEYS.boardWealth);
  assert.deepEqual(before, {});

  await ledger.refreshBoards(A);
  const wealth = await redis.__set(ledger.KEYS.boardWealth);
  const collection = await redis.__set(ledger.KEYS.boardCollection);

  // Exactly one member: the real player. Nothing seeded, nobody invented.
  assert.deepEqual(Object.keys(wealth), [A]);
  assert.deepEqual(Object.keys(collection), [A]);
  assert.equal(wealth[A], START_CROWNS);
  assert.ok((collection[A] ?? 0) > 0);
});

await test("today's board records the player's own profit and is overwritten, not added to", async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-07';

  await ledger.setBoardToday(day, A, 24);
  await ledger.setBoardToday(day, A, 24);
  assert.equal((await redis.__set(ledger.KEYS.boardToday(day)))[A], 24);

  await ledger.setBoardToday(day, A, -7);
  assert.equal((await redis.__set(ledger.KEYS.boardToday(day)))[A], -7);
});

/* ----------------------------------------------------------- the ghost crowd */

const engine = await import('./engine');

await test('a lone player faces a small room, not sixty phantoms', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-08';
  const record = await store.getOrCreateDay(day);

  const one = store.ghostsFor(record, 1);
  const six = store.ghostsFor(record, 6);
  const many = store.ghostsFor(record, 30);

  assert.equal(one.length, engine.GHOST_FLOOR - 1);
  assert.equal(six.length, 0);
  assert.equal(many.length, 0);
});

await test('a lone player can win a crate by bidding above the ghost floor', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-09';
  const record = await store.getOrCreateDay(day);

  // Bid the cap on crate 0 and nothing elsewhere.
  await redis.hSet(`deadstock:bids:${day}`, {
    [A]: JSON.stringify({ bids: [40, 0, 0, 0, 0], at: Date.now() }),
  });
  const bids = await store.getBids(day);
  const sheet = store.settleFor(record, bids, A);

  // With a handful of ghosts a max bid clears: the player owns crate 0.
  assert.equal(sheet.results[0]?.won, true);
});

/* ------------------------------------------------------------- the house shelf */

const house = await import('./house');

await test('the shelf is common and rare lots only, and changes with the day', async () => {
  const monday = house.shelfFor('2026-12-07');
  const tuesday = house.shelfFor('2026-12-08');

  assert.equal(monday.length, HOUSE_STOCK);
  for (const item of monday) {
    assert.ok(item.rarity === 'common' || item.rarity === 'rare', `${item.rarity} on the shelf`);
  }
  // Same day, same shelf: a refresh must not reshuffle the shop.
  assert.deepEqual(
    house.shelfFor('2026-12-07').map((item) => item.uid),
    monday.map((item) => item.uid)
  );
  // A new day brings new stock.
  assert.notDeepEqual(
    tuesday.map((item) => item.itemId),
    monday.map((item) => item.itemId)
  );
  // No lot appears twice on one shelf.
  assert.equal(new Set(monday.map((item) => item.itemId)).size, monday.length);
});

await test("a player can buy the house's stock, and yesterday's shelf is swept away", async () => {
  await fresh();
  await house.refreshHouseStock('2026-12-07');
  const yesterday = await ledger.readMarket(A);
  assert.equal(yesterday.length, HOUSE_STOCK);

  await house.refreshHouseStock('2026-12-08');
  const today = await ledger.readMarket(A);
  assert.equal(today.length, HOUSE_STOCK);
  assert.ok(today.every((listing) => listing.id.startsWith('house-2026-12-08-')));

  const first = today[0];
  assert.ok(first);
  const before = await ledger.crownsOf(B);

  const bought = await market.buyListing(B, 'beta', first.id);
  assert.ok(bought.ok);
  // The lot lands in the cabinet and the buyer pays; the house banks nothing.
  assert.ok(await ledger.cabinetItem(B, first.item.uid));
  assert.equal(await ledger.crownsOf(B), before - first.price);
  assert.equal(await ledger.crownsOf('house'), 0);
  assert.equal((await ledger.readMarket(B)).some((entry) => entry.id === first.id), false);
});

/* ------------------------------------------------------------------ demands */

await test('a demand moves the lot to the buyer and the crowns to the seller', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  const posted = await market.postWant(B, 'beta', item.itemId, 90);
  assert.ok(posted.ok);

  const open = (await ledger.readWants(A)).filter((want) => want.buyerId === B);
  assert.equal(open.length, 1);
  const want = open[0];
  assert.ok(want);
  assert.equal(want.maxPrice, 90);
  assert.equal(want.mine, false);

  const sold = await market.fulfilWant(A, 'alpha', want.id, uid);
  assert.ok(sold.ok);

  assert.equal(await ledger.cabinetItem(A, uid), null);
  assert.ok(await ledger.cabinetItem(B, uid));
  assert.equal(await ledger.crownsOf(B), START_CROWNS - 90);
  assert.equal(await ledger.crownsOf(A), START_CROWNS + 90);
  assert.equal((await ledger.readWants(A)).length, 0);
});

await test('a demand will not take the wrong lot, and cannot be filled twice', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const other = firstItemUid(A, 1);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  await market.postWant(B, 'beta', item.itemId, 90);
  const want = (await ledger.readWants(A))[0];
  assert.ok(want);

  const wrong = await market.fulfilWant(A, 'alpha', want.id, other);
  assert.equal(wrong.ok, false);

  assert.ok((await market.fulfilWant(A, 'alpha', want.id, uid)).ok);
  const twice = await market.fulfilWant(A, 'alpha', want.id, uid);
  assert.equal(twice.ok, false);
});

await test('a player cannot fill their own demand, and only their own can be withdrawn', async () => {
  await fresh();
  const uid = firstItemUid(A);
  const item = await ledger.cabinetItem(A, uid);
  assert.ok(item);

  await market.postWant(A, 'alpha', item.itemId, 90);
  const want = (await ledger.readWants(A))[0];
  assert.ok(want);
  assert.equal(want.mine, true);

  const own = await market.fulfilWant(A, 'alpha', want.id, uid);
  assert.equal(own.ok, false);

  const notMine = await market.cancelWant(B, want.id);
  assert.equal(notMine.ok, false);

  assert.ok((await market.cancelWant(A, want.id)).ok);
  assert.equal((await ledger.readWants(A)).length, 0);
});

await test('a lot bought from the house stays sold for the rest of the day', async () => {
  await fresh();
  const day = '2026-12-12';
  await house.refreshHouseStock(day);

  const first = (await ledger.readMarket(A))[0];
  assert.ok(first);
  assert.ok((await market.buyListing(B, 'beta', first.id)).ok);

  // A later page load must not put it back on the shelf.
  const added = await house.refreshHouseStock(day);
  assert.equal(added, 0);
  const shelf = await ledger.readMarket(B);
  assert.equal(shelf.length, HOUSE_STOCK - 1);
  assert.equal(shelf.some((listing) => listing.id === first.id), false);
});

/* ------------------------------------------------------------ resetting a day */

const win = await import('./win');
const reset = await import('./reset');
const hallTag = await import('./hall-tag');

await test('a hall built before the tag existed is rebuilt once, then left alone', async () => {
  redis.__reset();
  const day = engine.utcDayKey();
  await redis.set(`deadstock:day:${day}`, '{"old":true}');

  const first = await reset.syncHallTag(day);
  assert.equal(first, true);
  assert.equal(await redis.get(`deadstock:day:${day}`), undefined);
  assert.equal(await redis.get(hallTag.HALL_TAG_KEY), hallTag.HALL_TAG);

  // Same tag twice: the second read must not wipe the hall again.
  assert.equal(await reset.syncHallTag(day), false);
});

await test('a new tag wipes the day so the next read regenerates it', async () => {
  redis.__reset();
  const day = engine.utcDayKey();
  await reset.syncHallTag(day);
  // A player has bid.
  await redis.hSet(`deadstock:bids:${day}`, { [A]: JSON.stringify({ bids: [10, 0, 0, 0, 0], at: 1 }) });
  await redis.set(`deadstock:day:${day}`, '{"stale":true}');

  // Simulate a deploy that shipped a different tag.
  await redis.set(hallTag.HALL_TAG_KEY, 'previous-build');
  const rebuilt = await reset.syncHallTag(day);

  assert.equal(rebuilt, true);
  assert.equal(await redis.hGet(`deadstock:bids:${day}`, A), undefined);
  assert.equal(await redis.get(`deadstock:day:${day}`), undefined);
  assert.equal(await redis.get(hallTag.HALL_TAG_KEY), hallTag.HALL_TAG);
});

await test('a settled day keeps its result even when the tag moves', async () => {
  redis.__reset();
  const day = engine.utcDayKey();
  await reset.syncHallTag(day);
  await redis.set(`deadstock:day:${day}`, '{"final":true}');
  await redis.set(`deadstock:final:${day}`, '1');

  await redis.set(hallTag.HALL_TAG_KEY, 'previous-build');
  const rebuilt = await reset.syncHallTag(day);

  assert.equal(rebuilt, false);
  assert.equal(await redis.get(`deadstock:day:${day}`), '{"final":true}');
  assert.equal(await redis.get(hallTag.HALL_TAG_KEY), hallTag.HALL_TAG);
});

await test('the moderator reset refuses once two players have locked in', async () => {
  redis.__reset();
  // The menu resets today, so the test has to use the key the server will read.
  const day = engine.utcDayKey();
  await reset.syncHallTag(day);
  await redis.hSet(`deadstock:bids:${day}`, {
    [A]: JSON.stringify({ bids: [10, 0, 0, 0, 0], at: 1 }),
    [B]: JSON.stringify({ bids: [0, 10, 0, 0, 0], at: 2 }),
  });
  const result = await reset.resetTodayHall();
  assert.equal(result.ok, false);
  assert.ok(await redis.hGet(`deadstock:bids:${day}`, A));
});

await test('a past day is never rebuilt, so midnight can still settle it', async () => {
  redis.__reset();
  const yesterday = '2026-12-19';
  await redis.set(`deadstock:day:${yesterday}`, '{"yesterday":true}');
  await redis.hSet(`deadstock:bids:${yesterday}`, { [A]: JSON.stringify({ bids: [1, 0, 0, 0, 0], at: 1 }) });
  await redis.set(hallTag.HALL_TAG_KEY, 'previous-build');

  const rebuilt = await reset.syncHallTag(yesterday);

  assert.equal(rebuilt, false);
  assert.equal(await redis.get(`deadstock:day:${yesterday}`), '{"yesterday":true}');
  assert.ok(await redis.hGet(`deadstock:bids:${yesterday}`, A));
  // The tag is untouched too: today still owes itself a rebuild.
  assert.equal(await redis.get(hallTag.HALL_TAG_KEY), 'previous-build');
});

await test('reading a day rebuilds it once the tag moves, and serves the same hall before that', async () => {
  redis.__reset();
  const day = engine.utcDayKey();

  // First read: creates today's hall and records the tag.
  const first = await store.getOrCreateDay(day);
  assert.equal(first.day, day);
  await redis.hSet(`deadstock:bids:${day}`, { [A]: JSON.stringify({ bids: [5, 0, 0, 0, 0], at: 1 }) });

  // A deploy shipped a new tag: the next read must not serve the old hall.
  await redis.set(hallTag.HALL_TAG_KEY, 'previous-build');
  store.__resetHallTagCache();
  const rebuilt = await store.getOrCreateDay(day);

  assert.equal(rebuilt.day, day);
  assert.equal(await redis.hGet(`deadstock:bids:${day}`, A), undefined);
  assert.equal(await redis.get(hallTag.HALL_TAG_KEY), hallTag.HALL_TAG);
  // Regenerated from the same seed, so the crates themselves are unchanged.
  assert.deepEqual(
    rebuilt.crates.map((crate) => crate.public.seal),
    first.crates.map((crate) => crate.public.seal)
  );
});

await test('a lot won at lock-in is not duplicated by the midnight pass', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-06';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });

  // Exactly what POST /api/lock grants, using the shared uid helper.
  const record = await store.getOrCreateDay(day);
  // The same sheet POST /api/lock settles and grants from.
  const wonAtLock = store
    .settleFor(record, await store.getBids(day), A)
    .results.filter((r) => r.won);
  const source = await ledger.cabinetItem(A, firstItemUid(A));
  assert.ok(source);
  for (const result of wonAtLock) {
    const uid = win.winUid(day, result.index, A);
    await redis.hSet(ledger.KEYS.cabinet(A), { [uid]: JSON.stringify({ ...source, uid }) });
  }

  await finalize.finalizeDay(day);

  // One copy per won crate — not the lock's copy plus the reconcile's.
  const uids = Object.keys(redis.__hash(ledger.KEYS.cabinet(A))).filter((uid) =>
    uid.startsWith(win.winPrefix(day))
  );
  const indexes = uids.map((uid) => Number.parseInt(uid.slice(win.winPrefix(day).length).split('-')[0] ?? '-1', 10));
  assert.equal(new Set(indexes).size, indexes.length, `duplicates in ${uids.join(', ')}`);
  assert.deepEqual(indexes.filter((i) => i >= 0).sort(), wonAtLock.map((r) => r.index).sort());
});

/* --------------------------------------------------------- the day's cycle */

const sheetsModule = await import('./sheets');

await test('placing bids settles nothing: the day is still open', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = engine.utcDayKey();
  await store.getOrCreateDay(day);

  const locked = await store.lockBids(day, A, [20, 0, 0, 0, 0]);
  assert.ok(locked.ok);
  // No result exists yet, for anyone.
  assert.equal(await ledger.cabinetItem(A, `w-${day}-0-${A}`), null);
  assert.equal(await sheetsModule.readSheet(day, A), null);
  // The bid is on the books and counted.
  assert.equal(locked.players, 1);
  const bids = await store.getBids(day);
  assert.deepEqual(bids[A]?.bids, [20, 0, 0, 0, 0]);
});

await test('the day settles overnight and leaves a sheet for each player', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  await ledger.ensurePlayer(B, 'beta');
  const day = '2026-12-11';
  await seedDay(day, {
    [A]: [40, 0, 0, 0, 0],
    [B]: [0, 40, 0, 0, 0],
  });

  // Nothing to show before the hammer.
  assert.equal(await sheetsModule.readSheet(day, A), null);

  await finalize.finalizeDay(day);

  const sheet = await sheetsModule.readSheet(day, A);
  assert.ok(sheet);
  assert.equal(sheet.day, day);
  assert.equal(sheet.results.length, 5);
  assert.deepEqual(sheet.bids, [40, 0, 0, 0, 0]);
  assert.equal(sheet.seals.length, 5);
  assert.ok(sheet.players >= 2);

  // The other player has their own record, with their own bids.
  const theirs = await sheetsModule.readSheet(day, B);
  assert.ok(theirs);
  assert.deepEqual(theirs.bids, [0, 40, 0, 0, 0]);
});

await test('a stale day is settled on read, so a missed cron never hides a result', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-10';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });
  // No final marker: pretend the midnight job never ran.
  assert.equal(await redis.get(`deadstock:final:${day}`), undefined);
  assert.equal(await sheetsModule.readSheet(day, A), null);

  await finalize.ensureDaySettled(day);

  assert.ok(await sheetsModule.readSheet(day, A));
  assert.equal(await redis.get(`deadstock:final:${day}`), '1');
});

await test('settling a day twice leaves one sheet, not two', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-13';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });

  await finalize.finalizeDay(day);
  const first = await sheetsModule.readSheet(day, A);
  await finalize.finalizeDay(day);
  const again = await sheetsModule.readSheet(day, A);

  assert.ok(first);
  assert.deepEqual(again, first);
});

/* ------------------------------------------------------------------ streaks */

const streaks = await import('./streaks');

await test('a streak counts consecutive days and stops at the first gap', async () => {
  redis.__reset();
  const today = engine.utcDayKey();
  const yesterday = finalize.dayKeyOffset(1);
  const twoDaysAgo = finalize.dayKeyOffset(2);
  const lastWeek = finalize.dayKeyOffset(7);

  // Three days in a row ending today.
  await streaks.recordStreakDay(A, lastWeek);
  await streaks.recordStreakDay(A, twoDaysAgo);
  await streaks.recordStreakDay(A, yesterday);
  const count = await streaks.recordStreakDay(A, today);

  assert.equal(count, 3);
  assert.equal(await streaks.streakFor(A, today), 3);
});

await test('a gap breaks the run, and the best run is remembered', async () => {
  redis.__reset();
  const today = engine.utcDayKey();

  // Two days on, one off, then one on.
  await streaks.recordStreakDay(A, finalize.dayKeyOffset(5));
  await streaks.recordStreakDay(A, finalize.dayKeyOffset(4));
  await streaks.recordStreakDay(A, finalize.dayKeyOffset(2));
  await streaks.recordStreakDay(A, today);

  const summary = await streaks.streakSummary(A, today);
  assert.equal(summary.current, 1, 'the run restarted at the gap');
  assert.equal(summary.best, 2, 'the earlier two-day run is still the best');
});

await test('bidding twice in one day counts once', async () => {
  redis.__reset();
  const today = engine.utcDayKey();
  await streaks.recordStreakDay(A, today);
  const again = await streaks.recordStreakDay(A, today);

  assert.equal(again, 1);
  assert.deepEqual(await streaks.streakDays(A), [today]);
});

/* ------------------------------------------------------------------- digest */

const digest = await import('./digest');

function entryFor(userId: string, username: string, profits: number[], wins: number[]): DigestEntry {
  const sheet: Sheet = {
    type: 'locked',
    day: '2026-12-04',
    totalPaid: 40,
    totalValue: 60,
    profit: profits.reduce((a, b) => a + b, 0),
    results: profits.map((profit, index) => ({
      index,
      won: wins.includes(index),
      paid: wins.includes(index) ? 20 : 0,
      cutoff: 10,
      profit,
      revealed: {
        index,
        itemId: `lot-${index}`,
        name: `Lot ${index}`,
        rarity: index === 0 ? 'legendary' : 'common',
        stamp: 'AUTHENTIC',
        provenance: 'Provenance.',
        value: wins.includes(index) ? 20 + profit : 0,
      },
    })),
    players: 4,
    seals: ['bone', 'bone', 'bone', 'bone', 'bone'],
    bids: [20, 20, 0, 0, 0],
  };
  return { userId, username, sheet, streak: 11 };
}

await test('the settlement comment ranks players by net and names the best read', () => {
  const body = digest.digestBody('2026-12-04', [
    entryFor('u1', 'alpha', [30, 0], [0]),
    entryFor('u2', 'beta', [-12, 0], [1]),
  ]);

  assert.ok(body.includes('Dec 4'));
  assert.ok(body.includes('u/alpha') && body.includes('u/beta'));
  // Best net first, and the winner is called out.
  assert.ok(body.indexOf('u/alpha') < body.indexOf('u/beta'));
  assert.ok(body.includes('Best read of the room'));
  // The legendary lot is flagged, so the thread has something to be jealous of.
  assert.ok(body.includes('legendary'));
});

await test('a day with no bidders says so rather than posting an empty table', () => {
  const body = digest.digestBody('2026-12-04', []);
  assert.ok(body.includes('Nobody bid'));
  assert.equal(body.includes('1.'), false);
});

await test('flair text is short enough for reddit to accept it', () => {
  const text = digest.flairText(entryFor('u1', 'alpha', [30, 0], [0]).sheet);
  assert.ok(text.length <= 64, `flair was ${text.length} chars`);
  assert.ok(text.includes('+30'));
});

await test('a settled day comments once on the post and flairs every player', async () => {
  redis.__reset();
  redditCalls.comments.length = 0;
  redditCalls.flairs.length = 0;

  await ledger.ensurePlayer(A, 'alpha');
  await ledger.ensurePlayer(B, 'beta');
  const day = '2026-12-14';
  await seedDay(day, {
    [A]: [40, 0, 0, 0, 0],
    [B]: [0, 40, 0, 0, 0],
  });

  await finalize.finalizeDay(day);

  assert.equal(redditCalls.comments.length, 1, 'one comment for the day');
  const body = redditCalls.comments[0] ?? '';
  assert.ok(body.includes('u/alpha') || body.includes('u/beta'), 'it names players');

  // One flair per entrant, carrying their own net.
  assert.equal(redditCalls.flairs.length, 2);
  for (const flair of redditCalls.flairs) {
    assert.ok(flair.text.includes('lots'), `flair read "${flair.text}"`);
  }
});

await test('settling the same day twice does not comment twice', async () => {
  redis.__reset();
  redditCalls.comments.length = 0;

  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-15';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });

  await finalize.finalizeDay(day);
  // The midnight job re-runs over a closed day: `ensureDaySettled` must short-circuit.
  await finalize.ensureDaySettled(day);

  assert.equal(redditCalls.comments.length, 1);
});

await test('a settlement with reddit refusing still books the day', async () => {
  redis.__reset();
  redditCalls.comments.length = 0;
  redditCalls.flairs.length = 0;

  await ledger.ensurePlayer(A, 'alpha');
  const day = '2026-12-16';
  await seedDay(day, { [A]: [40, 0, 0, 0, 0] });

  // Simulate a subreddit with flair turned off and a locked thread.
  const server = await import('@devvit/web/server');
  const original = server.reddit.setUserFlair;
  const originalComment = server.reddit.submitComment;
  server.reddit.setUserFlair = async () => {
    throw new Error('flair disabled');
  };
  server.reddit.submitComment = async () => {
    throw new Error('thread locked');
  };

  try {
    const result = await finalize.finalizeDay(day);

    // The messy social parts failed…
    assert.equal(result.digest.commented, false);
    assert.equal(result.digest.flaired, 0);
    assert.ok(result.digest.errors.length >= 2);
    // …and the day was still settled: sheet stored, marker set.
    assert.equal(await redis.get(`deadstock:final:${day}`), '1');
    assert.ok(await sheetsModule.readSheet(day, A));
  } finally {
    server.reddit.setUserFlair = original;
    server.reddit.submitComment = originalComment;
  }
});

/* --------------------------------------------------- settling by hand (demo) */

await test('settle-outstanding closes yesterday first, then the open day', async () => {
  redis.__reset();
  await ledger.ensurePlayer(A, 'alpha');
  const today = engine.utcDayKey();

  // A bid today, nothing yesterday: the demo case.
  await seedDay(today, { [A]: [40, 0, 0, 0, 0] });

  const first = await finalize.settleOutstanding();
  assert.equal(first.day, today, 'it must fall through to the open day');
  assert.ok(first.result);
  assert.equal(await redis.get(`deadstock:final:${today}`), '1');

  // The sheet is what the hall will open, so it must exist.
  assert.ok(await sheetsModule.readSheet(today, A));

  // Running it again has nothing left to do.
  const again = await finalize.settleOutstanding();
  assert.equal(again.result, null);
});

await test('settle-outstanding says so when nobody has bid at all', async () => {
  redis.__reset();
  const outcome = await finalize.settleOutstanding();
  assert.equal(outcome.result, null);
  assert.equal(outcome.reason, 'empty');
});

/* ------------------------------------------------- closing a lot before time */

await test('a seller can close a lot early once a bid meets the reserve', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.consign(A, 'alpha', uid, 100, 150);
  const auctionId = `a-${uid}`;

  // The clock has not run out, so the cron would leave it alone.
  const early = await market.settleAuction(auctionId);
  assert.equal(early, null, 'unforced settlement must still respect closesAt');

  // No bids yet: nothing to close.
  assert.equal((await market.closeAuctionEarly(A, auctionId)).ok, false);

  assert.ok((await market.placeBid(B, 'beta', auctionId, 160)).ok);

  const before = await ledger.crownsOf(B);
  const closed = await market.closeAuctionEarly(A, auctionId);
  assert.ok(closed.ok);

  // The same settlement ran: lot to the bidder, crowns to the seller.
  assert.ok(await ledger.cabinetItem(B, uid));
  assert.equal(await ledger.crownsOf(B), before - 160);
  assert.equal((await ledger.readRostrum(A)).length, 0);

  // Closing it again is refused, not a second charge.
  const twice = await market.closeAuctionEarly(A, auctionId);
  assert.equal(twice.ok, false);
});

await test('a lot under reserve cannot be closed early, and only the seller may try', async () => {
  await fresh();
  const uid = firstItemUid(A);
  await market.consign(A, 'alpha', uid, 100, 400);
  const auctionId = `a-${uid}`;

  assert.ok((await market.placeBid(B, 'beta', auctionId, 120)).ok);

  // Under reserve: refused, and the lot stays on the rostrum.
  const tooLow = await market.closeAuctionEarly(A, auctionId);
  assert.equal(tooLow.ok, false);
  assert.equal((await ledger.readRostrum(A)).length, 1);

  // Someone who is not the seller cannot close it, even at a good price.
  const notMine = await market.closeAuctionEarly(B, auctionId);
  assert.equal(notMine.ok, false);
  assert.equal((await ledger.readRostrum(A)).length, 1);
});
