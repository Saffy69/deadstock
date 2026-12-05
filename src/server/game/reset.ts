/**
 * Rebuilding today's hall.
 *
 * A day is written once, so tuning it would otherwise mean waiting for midnight.
 * There are two doors to the same reset: a moderator menu item inside the
 * subreddit, and a build tag — bump it, deploy, and the next request notices the
 * tag moved and rebuilds the hall.
 *
 * Both refuse to touch a day that has already settled. A result a player has
 * seen is not something a dev tool gets to rewrite.
 */
import { redis } from '@devvit/web/server';
import { utcDayKey } from './engine';
import { HALL_TAG, HALL_TAG_KEY } from './hall-tag';

export type ResetResult =
  | { ok: true; day: string; cleared: string[] }
  | { ok: false; reason: 'settled' | 'players' };

/** The keys that make up one day's hall. Nothing else belongs to a day. */
export function dayKeys(day: string): string[] {
  return [
    `deadstock:day:${day}`,
    `deadstock:bids:${day}`,
    `deadstock:heat:${day}`,
    `deadstock:final:${day}`,
  ];
}

/** True once the day's books are closed. */
async function isSettled(day: string): Promise<boolean> {
  return Boolean(await redis.get(`deadstock:final:${day}`));
}

/**
 * Wipe one day's hall. Deliberately unconditional — the callers below decide
 * when that is allowed, so there is one place that knows which keys exist.
 */
async function clearDay(day: string): Promise<string[]> {
  const keys = dayKeys(day);
  for (const key of keys) await redis.del(key);
  return keys;
}

/**
 * The moderator reset: rebuild today, but only while the player is alone in the
 * room, so a result somebody already saw cannot silently change underneath them.
 */
export async function resetTodayHall(): Promise<ResetResult> {
  const day = utcDayKey();
  if (await isSettled(day)) return { ok: false, reason: 'settled' };

  const bids = await redis.hGetAll(`deadstock:bids:${day}`);
  if (Object.keys(bids ?? {}).length > 1) return { ok: false, reason: 'players' };

  return { ok: true, day, cleared: await clearDay(day) };
}

/**
 * The deploy reset. Called before any read of a day: if the code that built the
 * hall is newer than the hall in Redis, the hall is rebuilt from the new code.
 *
 * Returns true when a rebuild happened, so callers can say so in the logs.
 */
export async function syncHallTag(day: string = utcDayKey()): Promise<boolean> {
  // Only ever today. Midnight's finalize asks for yesterday's record, and
  // clearing it there would delete the bids the settlement is about to read.
  if (day !== utcDayKey()) return false;

  const stored = await redis.get(HALL_TAG_KEY);

  // No tag at all means the hall in Redis was built by code that had none — an
  // older deploy. That is exactly the case a rebuild is for, so fall through and
  // treat it as a mismatch rather than trusting the frozen day.
  if (stored === HALL_TAG) return false;

  // A settled day keeps its result for ever, tag or no tag.
  if (await isSettled(day)) {
    await redis.set(HALL_TAG_KEY, HALL_TAG);
    return false;
  }

  console.log(`hall tag ${stored ?? 'none'} -> ${HALL_TAG}; rebuilding ${day}`);
  await clearDay(day);
  await redis.set(HALL_TAG_KEY, HALL_TAG);
  return true;
}
