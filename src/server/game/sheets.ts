/**
 * The sealed record of a settled day.
 *
 * A day's bids are placed blind and settled once, overnight. What that produces
 * is written here, per player, and handed back on the next visit — so the hall
 * can show "the results are in" and then open the crates as a playback of a
 * decision already made, not as a calculation happening in front of the player.
 *
 * Layout:
 *   deadstock:sheet:<day>:<userId>   string  JSON Sheet
 */
import { redis } from '@devvit/web/server';
import { isSheet, type Sheet, type SealColor } from '../../shared/api';
import { reveal, type DayRecord } from './store';
import type { Settlement } from './types';

export function sheetKey(day: string, userId: string): string {
  return `deadstock:sheet:${day}:${userId}`;
}

/** Assemble one player's finished day from the settled room. */
export function buildSheet(
  record: DayRecord,
  settlement: Settlement,
  players: number,
  bids: number[]
): Sheet {
  const seals: SealColor[] = [];
  for (const crate of record.crates) seals[crate.index] = crate.public.seal;

  const results = settlement.results.map((row) => {
    const crate = record.crates[row.index];
    return {
      index: row.index,
      won: row.won,
      paid: row.paid,
      cutoff: row.cutoff,
      profit: row.profit,
      revealed: crate
        ? reveal(crate)
        : {
            index: row.index,
            itemId: 'unknown',
            name: 'Unknown lot',
            rarity: 'common' as const,
            stamp: 'AUTHENTIC' as const,
            provenance: 'The paperwork went missing in the night.',
            value: 0,
          },
    };
  });

  return {
    type: 'locked',
    day: record.day,
    totalPaid: results.reduce((sum, row) => sum + row.paid, 0),
    totalValue: results.reduce((sum, row) => sum + (row.won ? row.revealed.value : 0), 0),
    profit: settlement.profit,
    results,
    players,
    seals,
    bids,
  };
}

/** Write a finished day. Overwrites, so a re-run stores the same sheet twice. */
export async function saveSheet(day: string, userId: string, sheet: Sheet): Promise<void> {
  await redis.set(sheetKey(day, userId), JSON.stringify(sheet));
}

/**
 * The newest finished day this player has not seen yet.
 *
 * Looking back further than a single night matters: a player who skips a visit
 * still deserves to open the crates they paid for, rather than losing the reveal
 * because they were away when the hammer fell.
 */
export async function readLatestSheet(
  userId: string,
  days: string[]
): Promise<Sheet | null> {
  for (const day of days) {
    const sheet = await readSheet(day, userId);
    if (sheet) return sheet;
  }
  return null;
}

/** Read back a player's finished day, if it exists and still parses. */
export async function readSheet(day: string, userId: string): Promise<Sheet | null> {
  const raw = await redis.get(sheetKey(day, userId));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isSheet(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
