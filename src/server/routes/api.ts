import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { DAILY_BUDGET, MAX_BID_PER_CRATE, utcDayKey } from '../game/engine';
import {
  getBids,
  getHeat,
  getOrCreateDay,
  getProfile,
  lockBids,
  saveProfile,
  toPublicCrates,
} from '../game/store';
import { dayKeyOffset, ensureDaySettled } from '../game/finalize';
import { readLatestSheet } from '../game/sheets';
import { normalizeLoadout } from '../../shared/profile';
import type { WalletView } from '../../shared/economy';
import { ensurePlayer, walletOf } from '../game/ledger';
import { refreshHouseStock } from '../game/house';
import { validateBids } from '../game/validate';
import { recordStreakDay, streakSummary } from '../game/streaks';
import { isSheet, type InitResponse, type PlaceResponse, type Sheet } from '../../shared/api';

export const api = new Hono();

const CRATE_COUNT = 5;
/** How many past days are searched for a result the player has not opened. */
const UNOPENED_LOOKBACK = 3;

async function safeUsername(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null;
  } catch {
    return null;
  }
}

function bodyField(body: unknown, key: string): unknown {
  if (typeof body !== 'object' || body === null) return undefined;
  return Object.fromEntries(Object.entries(body))[key];
}

api.get('/init', async (c) => {
  try {
    const day = utcDayKey();
    const record = await getOrCreateDay(day);
    const heat = await getHeat(day);
    const userId = context.userId ?? null;
    const bids = userId ? await getBids(day) : {};
    const mine = userId ? bids[userId] : undefined;
    const profile = userId ? await getProfile(userId) : undefined;
    const username = await safeUsername();

    // Every player has a wallet before they can bid; the starter cabinet is
    // claimed exactly once via HSETNX.
    let wallet: WalletView | undefined;
    if (userId) {
      await ensurePlayer(userId, username);
      // Today's shelf, and only today's: yesterday's is swept on the way in.
      await refreshHouseStock(day);
      wallet = await walletOf(userId);
    }

    // Previous days went to the hammer overnight. Settle any that the midnight
    // job has not reached yet (a quiet app, a scheduler hiccup), then hand the
    // player the newest record of theirs still unopened. The result is always a
    // *previous* day: today is still open for bidding.
    const streak = userId
      ? await streakSummary(userId, day)
      : { current: 0, best: 0 };

    let result: Sheet | null = null;
    if (userId) {
      // Only *closed* days are settled on read. Today has to be excluded from
      // that: settling it here would end the auction the moment anyone opened the
      // app. A moderator can force today closed with the menu item, and in that
      // case its sheet already exists — hence today is searched but never settled.
      const past = Array.from({ length: UNOPENED_LOOKBACK }, (_, i) => dayKeyOffset(i + 1));
      for (const day of past) await ensureDaySettled(day);
      const stored = await readLatestSheet(userId, [day, ...past]);
      result = stored && isSheet(stored) ? stored : null;
    }

    return c.json<InitResponse>({
      type: 'init',
      day,
      username,
      profile,
      wallet,
      crates: toPublicCrates(record, heat),
      budget: DAILY_BUDGET,
      cap: MAX_BID_PER_CRATE,
      // Locked means "your bids for today are in" — not "your day is settled".
      locked: Boolean(mine),
      streak: streak.current,
      bestStreak: streak.best,
      result,
      resultDay: result ? result.day : null,
    });
  } catch (error) {
    console.error('init failed', error);
    return c.json<InitResponse>(
      { type: 'error', message: 'Could not open the auction room.' },
      500
    );
  }
});

/**
 * Place today's bids.
 *
 * Deliberately returns no results. This is a blind auction: everyone bids during
 * the day, the hammer falls at midnight, and the reveal is waiting on the next
 * visit. Settling here would hand a player the outcome of a contest that has not
 * finished — and would let the last arrival rewrite a sheet already shown.
 */
api.post('/lock', async (c) => {
  const userId = context.userId;
  if (!userId) {
    return c.json<PlaceResponse>({ type: 'error', message: 'Sign in to bid.' }, 401);
  }

  try {
    const body: unknown = await c.req.json().catch(() => null);
    const validated = validateBids(bodyField(body, 'bids'), CRATE_COUNT, DAILY_BUDGET, MAX_BID_PER_CRATE);
    if (!validated.ok) {
      return c.json<PlaceResponse>({ type: 'error', message: validated.error }, 400);
    }

    const day = utcDayKey();
    await getOrCreateDay(day);
    const locked = await lockBids(day, userId, validated.bids);

    if (!locked.ok) {
      return c.json<PlaceResponse>(
        {
          type: 'error',
          message:
            locked.reason === 'already-locked'
              ? 'Your sheet is already in for today.'
              : 'Another bid landed at the same moment. Try again.',
        },
        409
      );
    }

    // A bid is what a streak counts, so it is recorded here and only here.
    const streak = await recordStreakDay(userId, day);

    return c.json<PlaceResponse>({
      type: 'placed',
      day,
      players: locked.players,
      totalBid: validated.bids.reduce((sum, bid) => sum + bid, 0),
      streak,
    });
  } catch (error) {
    console.error('lock failed', error);
    return c.json<PlaceResponse>(
      { type: 'error', message: 'The sheet would not take. Try again.' },
      500
    );
  }
});

api.post('/profile', async (c) => {
  const userId = context.userId;
  if (!userId) {
    return c.json({ type: 'error', message: 'Sign in to save profile.' }, 401);
  }
  try {
    const body: unknown = await c.req.json().catch(() => null);
    // Never trust the client's unlock list: it may only re-equip what the server
    // has already sold it. Otherwise a crafted POST unlocks the whole catalogue.
    const existing = await getProfile(userId);
    const incoming = normalizeLoadout(body);
    const allowed = new Set(existing.unlockedIds);
    const sanitized = normalizeLoadout({
      ...incoming,
      unlockedIds: incoming.unlockedIds.filter((id) => allowed.has(id)),
    });
    const saved = await saveProfile(userId, sanitized);
    return c.json({ type: 'ok', profile: saved });
  } catch (error) {
    console.error('profile save failed', error);
    return c.json({ type: 'error', message: 'Could not save profile.' }, 500);
  }
});
