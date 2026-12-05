/**
 * Crown economy endpoints.
 *
 * Every route answers with the caller's full wallet snapshot, so the client has
 * exactly one shape to apply and never has to reconcile a partial update.
 */
import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import {
  PROFILE_EFFECTS,
  PROFILE_FRAMES,
  PROFILE_THEMES,
  PROFILE_TITLES,
  hasUnlocked,
  normalizeLoadout,
  optionKey,
} from '../../shared/profile';
import type { BoardRow, EconomyResponse, BoardsResponse } from '../../shared/economy';
import { utcDayKey } from '../game/engine';
import { getProfile, saveProfile } from '../game/store';
import {
  KEYS,
  asRecord,
  ensurePlayer,
  pushFeed,
  walletOf,
  wearBadge,
} from '../game/ledger';
import { refreshHouseStock } from '../game/house';
import {
  acceptOffer,
  buyListing,
  cancelListing,
  closeAuctionEarly,
  consign,
  cancelWant,
  createOffer,
  declineOffer,
  fulfilWant,
  listItem,
  placeBid,
  postWant,
  sellToHouse,
  type OpResult,
} from '../game/market';

export const economy = new Hono();

async function currentUserId(): Promise<string | null> {
  return context.userId ?? null;
}

async function currentName(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null;
  } catch {
    return null;
  }
}

async function snapshot(userId: string): Promise<EconomyResponse> {
  const [wallet, profile] = await Promise.all([walletOf(userId), getProfile(userId)]);
  return {
    type: 'economy',
    day: utcDayKey(),
    username: await currentName(),
    wallet,
    profile,
  };
}

function bodyNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bodyString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

async function readBody(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  const parsed = await c.req.json().catch(() => null);
  return asRecord(parsed) ?? {};
}

/** Run an operation, then answer with the fresh wallet. */
async function settleOp(
  userId: string,
  run: () => Promise<OpResult>
): Promise<Response> {
  const outcome = await run();
  if (!outcome.ok) {
    return Response.json({ type: 'error', message: outcome.message } satisfies EconomyResponse, {
      status: outcome.status,
    });
  }
  return Response.json(await snapshot(userId));
}

economy.get('/', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to trade.' }, 401);
  const name = await currentName();
  await ensurePlayer(userId, name);
  // Today's shelf, refreshed once a day so the market turns over.
  await refreshHouseStock(utcDayKey());
  return c.json(await snapshot(userId));
});

economy.post('/list', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    listItem(userId, name, bodyString(body.uid), bodyNumber(body.price))
  );
});

economy.post('/buy', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to buy.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () => buyListing(userId, name, bodyString(body.id)));
});

economy.post('/cancel', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => cancelListing(userId, bodyString(body.id)));
});

economy.post('/sell', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => sellToHouse(userId, bodyString(body.uid)));
});

economy.post('/want', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to ask.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    postWant(userId, name, bodyString(body.itemId), bodyNumber(body.price))
  );
});

economy.post('/unwant', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to ask.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => cancelWant(userId, bodyString(body.id)));
});

economy.post('/fulfil', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    fulfilWant(userId, name, bodyString(body.id), bodyString(body.uid))
  );
});

economy.post('/settle', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => closeAuctionEarly(userId, bodyString(body.id)));
});

economy.post('/consign', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to sell.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    consign(userId, name, bodyString(body.uid), bodyNumber(body.start), bodyNumber(body.reserve))
  );
});

economy.post('/bid', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to bid.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    placeBid(userId, name, bodyString(body.id), bodyNumber(body.amount))
  );
});

economy.post('/offer', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to trade.' }, 401);
  const body = await readBody(c);
  const name = await currentName();
  return settleOp(userId, () =>
    createOffer(
      userId,
      name,
      bodyString(body.to),
      bodyString(body.give),
      bodyString(body.want),
      bodyNumber(body.crowns),
      bodyString(body.note)
    )
  );
});

economy.post('/accept', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to trade.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => acceptOffer(userId, bodyString(body.id)));
});

economy.post('/decline', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to trade.' }, 401);
  const body = await readBody(c);
  return settleOp(userId, () => declineOffer(userId, bodyString(body.id)));
});

economy.post('/wear', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to dress.' }, 401);
  const body = await readBody(c);
  await wearBadge(userId, bodyString(body.uid));
  return c.json(await snapshot(userId));
});

/** Buy (if needed) and equip one customisation. */
economy.post('/customize', async (c) => {
  const userId = await currentUserId();
  if (!userId) return c.json<EconomyResponse>({ type: 'error', message: 'Sign in to dress.' }, 401);
  const body = await readBody(c);
  const slot = bodyString(body.slot);
  const id = bodyString(body.id);

  const options =
    slot === 'frame'
      ? PROFILE_FRAMES
      : slot === 'theme'
        ? PROFILE_THEMES
        : slot === 'title'
          ? PROFILE_TITLES
          : slot === 'effect'
            ? PROFILE_EFFECTS
            : null;
  if (!options) return c.json<EconomyResponse>({ type: 'error', message: 'Unknown slot.' }, 400);

  const option = options.find((entry) => entry.id === id);
  if (!option) return c.json<EconomyResponse>({ type: 'error', message: 'Unknown option.' }, 400);

  const current = await getProfile(userId);
  const owned = hasUnlocked(current, option.slot, option.id);

  if (!owned && option.cost > 0) {
    const tx = await redis.watch(KEYS.crowns);
    const raw = await redis.hGet(KEYS.crowns, userId);
    const crowns = Number.parseInt(raw ?? '0', 10) || 0;
    if (crowns < option.cost) {
      await tx.unwatch();
      return c.json<EconomyResponse>({ type: 'error', message: 'Not enough crowns.' }, 400);
    }
    await tx.multi();
    await tx.hIncrBy(KEYS.crowns, userId, -option.cost);
    const committed = await tx.exec();
    if (!committed) {
      return c.json<EconomyResponse>({ type: 'error', message: 'Try that again.' }, 409);
    }
  }

  const unlockedIds = owned
    ? current.unlockedIds
    : [...current.unlockedIds, optionKey(option.slot, option.id)];

  const next = normalizeLoadout({
    ...current,
    unlockedIds,
    ...(option.slot === 'frame' ? { frameId: option.id } : {}),
    ...(option.slot === 'theme' ? { themeId: option.id } : {}),
    ...(option.slot === 'title' ? { titleId: option.id } : {}),
    ...(option.slot === 'effect' ? { effectId: option.id } : {}),
  });

  await saveProfile(userId, next);
  if (!owned && option.cost > 0) await pushFeed(userId, `You bought ${option.name}.`);
  return c.json(await snapshot(userId));
});

/* ------------------------------------------------------------------- boards */

async function board(
  key: string,
  userId: string,
  limit: number
): Promise<BoardRow[]> {
  const rows = await redis.zRange(key, 0, limit - 1, { reverse: true, by: 'rank' });
  const ids = rows.map((row) => row.member);
  const names = ids.length > 0 ? await redis.hMGet(KEYS.names, ids) : [];
  const profiles = await Promise.all(ids.map((id) => getProfile(id)));
  return rows.map((row, index) => {
    const name = names[index];
    const loadout = profiles[index];
    return {
      userId: row.member,
      name: typeof name === 'string' ? name : `collector_${row.member.slice(-4)}`,
      avatarId: loadout ? loadout.avatarId : 'classic',
      value: Math.round(row.score),
      rank: index + 1,
      mine: row.member === userId,
      loadout,
    };
  });
}

economy.get('/boards', async (c) => {
  const userId = (await currentUserId()) ?? '';
  try {
    const [wealth, collection, today] = await Promise.all([
      board(KEYS.boardWealth, userId, 20),
      board(KEYS.boardCollection, userId, 20),
      board(KEYS.boardToday(utcDayKey()), userId, 20),
    ]);
    return c.json<BoardsResponse>({ type: 'boards', wealth, collection, today });
  } catch (error) {
    console.error('boards failed', error);
    return c.json<BoardsResponse>({ type: 'error', message: 'The boards are being reprinted.' }, 500);
  }
});
