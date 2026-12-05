/**
 * Daily streaks.
 *
 * The club only pays out for a day you actually turned up and bid on, so the
 * streak is a short list of days rather than a counter: a counter cannot tell
 * "yesterday" from "last Tuesday", and a streak that survives a skipped day is
 * not a streak.
 *
 * Layout:
 *   deadstock:streak:<userId>   string  JSON { days: string[] }  (newest first)
 */
import { redis } from '@devvit/web/server';
import { dayKeyOffset } from './finalize';

/** How many days are remembered. Enough for a long streak, cheap to store. */
const KEEP = 60;

function streakKey(userId: string): string {
  return `deadstock:streak:${userId}`;
}

function parse(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return [];
    const days = Object.fromEntries(Object.entries(parsed))['days'];
    if (!Array.isArray(days)) return [];
    return days.filter((day): day is string => typeof day === 'string');
  } catch {
    return [];
  }
}

/** Every day this player has bid on, newest first. */
export async function streakDays(userId: string): Promise<string[]> {
  return parse(await redis.get(streakKey(userId)));
}

/**
 * Record a bid for the day. Idempotent: bidding twice on the same day cannot
 * count twice, because the day is already in the list.
 */
export async function recordStreakDay(userId: string, day: string): Promise<number> {
  const days = await streakDays(userId);
  if (days.includes(day)) return countUpTo(days, day);
  const next = [day, ...days].slice(0, KEEP);
  await redis.set(streakKey(userId), JSON.stringify({ days: next }));
  return countUpTo(next, day);
}

/**
 * How many consecutive days end on `day`.
 *
 * Counts backwards from `day`, so yesterday's streak keeps its number while
 * today is still undecided — the hall can say "day 4 in a row" right up until
 * the player's own bid breaks or confirms it.
 */
export function countUpTo(days: string[], day: string): number {
  const present = new Set(days);
  let streak = 0;
  for (let back = 0; back < KEEP; back++) {
    // The day being counted has to be today (or the day asked about); from there
    // walk back one day at a time.
    const cursor = dayKeyOffset(back, new Date(`${day}T12:00:00Z`));
    if (!present.has(cursor)) break;
    streak += 1;
  }
  return streak;
}

/** The streak as it stands for `day`, without recording anything. */
export async function streakFor(userId: string, day: string): Promise<number> {
  return countUpTo(await streakDays(userId), day);
}

/**
 * The longest run this player ever managed.
 *
 * Cheap to derive from the whole list: walk the days in order and count runs.
 * Kept separate from the current streak so a broken run still leaves a record
 * worth showing — "best 11" is the thing a returning player is trying to beat.
 */
export function bestStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const ordered = [...new Set(days)].sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1];
    const current = ordered[i];
    if (!previous || !current) continue;
    const gap = Date.parse(`${current}T00:00:00Z`) - Date.parse(`${previous}T00:00:00Z`);
    run = gap === 86_400_000 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}

/** Current run plus the all-time best, for the hall. */
export async function streakSummary(
  userId: string,
  day: string
): Promise<{ current: number; best: number }> {
  const days = await streakDays(userId);
  return {
    current: countUpTo(days, day),
    best: Math.max(bestStreak(days), countUpTo(days, day)),
  };
}
