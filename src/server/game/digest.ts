/**
 * Talking about the day.
 *
 * Three things a settled day owes the community, all of them best-effort: a
 * comment on the daily post naming the winners, a flair on each player carrying
 * their net, and nothing at all if the platform says no.
 *
 * Every call here is wrapped: a subreddit that has flair disabled, a post that
 * was deleted, an API hiccup — none of those may break the settlement itself.
 * The money and the lots move first, in `finalizeDay`; this only reports.
 */
import { context, reddit } from '@devvit/web/server';
import type { T3 } from '@devvit/shared-types/tid.js';
import type { Sheet } from '../../shared/api';
import { dayLabel } from '../../shared/days';
import { currentPost } from '../core/post';

export type DigestEntry = {
  userId: string;
  username: string;
  sheet: Sheet;
  /** Days bid in a row ending on this day. A run is worth bragging about. */
  streak: number;
};

export type DigestResult = { commented: boolean; flaired: number; errors: string[] };

/** Net for the day, signed, as the comment prints it. */
function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function rarityCount(sheet: Sheet, rarity: string): number {
  return sheet.results.filter((row) => row.won && row.revealed.rarity === rarity).length;
}

/** One line per player, best net first. */
function standings(entries: DigestEntry[]): string[] {
  const sorted = [...entries].sort((a, b) => b.sheet.profit - a.sheet.profit);
  return sorted.map((entry, index) => {
    const wins = entry.sheet.results.filter((row) => row.won);
    const lots = wins.length === 1 ? '1 lot' : `${wins.length} lots`;
    const mythic = rarityCount(entry.sheet, 'mythic');
    const legendary = rarityCount(entry.sheet, 'legendary');
    const shine =
      mythic > 0 ? ' · 🟥 mythic' : legendary > 0 ? ' · 🟨 legendary' : '';
    // A run of 2+ is worth printing: it is the thing that brings people back.
    const run = entry.streak >= 2 ? ` · 🔥 ${entry.streak}-day run` : '';
    return `${index + 1}. **u/${entry.username}** — ${signed(entry.sheet.profit)} coins, ${lots}${shine}${run}`;
  });
}

/**
 * The comment the daily post gets at settlement.
 *
 * Deliberately a scoreboard, not a summary: it names who made money, so the
 * thread has something to argue with.
 */
export function digestBody(day: string, entries: DigestEntry[]): string {
  const header = `## ${dayLabel(day)} — the hammer has fallen`;
  if (entries.length === 0) {
    return `${header}\n\nNobody bid on the hall today. Five crates went back on the shelf unopened.`;
  }

  const lines = standings(entries.slice(0, 20));
  const more =
    entries.length > 20 ? `\n\n…and ${entries.length - 20} more collectors also bid.` : '';

  const totalWon = entries.reduce(
    (sum, entry) => sum + entry.sheet.results.filter((row) => row.won).length,
    0
  );
  const best = [...entries].sort((a, b) => b.sheet.profit - a.sheet.profit)[0];

  const verdict =
    best && best.sheet.profit > 0
      ? `\n\nBest read of the room: **u/${best.username}**, ${signed(best.sheet.profit)} coins.`
      : '\n\nNobody came out ahead today. The house does not apologise.';

  const footer =
    `\n\n${entries.length} collector${entries.length === 1 ? '' : 's'} bid, ` +
    `${totalWon} lot${totalWon === 1 ? '' : 's'} changed hands. ` +
    `Winners: open the hall to see what the wax was hiding. ` +
    `A new day is on the shelf now.`;

  return `${header}\n\n${lines.join('\n')}${more}${verdict}${footer}`;
}

/** The flair text for one player's day. Kept short — flair truncates hard. */
export function flairText(sheet: Sheet): string {
  const wins = sheet.results.filter((row) => row.won).length;
  return `${signed(sheet.profit)} today · ${wins}/${sheet.results.length} lots`;
}

/**
 * Post the day's scoreboard to the post the hall is running in, and flair every
 * player with their net. Never throws.
 */
export async function announceDay(day: string, entries: DigestEntry[]): Promise<DigestResult> {
  const errors: string[] = [];
  let commented = false;
  let flaired = 0;

  // The hall post wins: a lazy settle can be triggered from any post a player
  // happens to open, and the announcement belongs on the thread that ran the day.
  const stored = await currentPost();
  const postId: T3 | undefined = stored?.id ?? context.postId;
  const subredditName = stored?.subreddit ?? context.subredditName;

  if (postId) {
    try {
      await reddit.submitComment({ id: postId, text: digestBody(day, entries), runAs: 'APP' });
      commented = true;
    } catch (error) {
      errors.push(`comment: ${String(error)}`);
      console.error('daily comment failed', error);
    }
  }

  if (subredditName) {
    for (const entry of entries) {
      try {
        await reddit.setUserFlair({
          subredditName,
          username: entry.username,
          text: flairText(entry.sheet),
        });
        flaired += 1;
      } catch (error) {
        // One player without flair is not a reason to stop the rest.
        errors.push(`flair ${entry.username}: ${String(error)}`);
      }
    }
  }

  return { commented, flaired, errors };
}
