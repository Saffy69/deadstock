import type { CrateResultView } from '../../shared/api';
// One implementation, shared with the server's settlement comment.
import { dayLabel } from '../../shared/days';

export { dayLabel };

export function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

export function netLine(paid: number, worth: number, net: number): string {
  return `Paid ${paid}. Worth ${worth}. Net ${signed(net)}.`;
}

/** Hours and minutes until the next 00:00 UTC, e.g. "11:35". */
export function shortClock(now: Date): string {
  const end = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  const total = Math.max(0, Math.floor((end - now.getTime()) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

/**
 * How closely the player's bids tracked real worth, as 0-100. Spearman rank
 * correlation with tie averaging. Presentation only; the server never sees it.
 */
export function collectorsEye(bids: number[], values: number[]): number {
  const n = Math.min(bids.length, values.length);
  if (n < 2) return 50;

  const rank = (numbers: number[]): number[] => {
    const order = numbers
      .map((value, index) => ({ value, index }))
      .sort((a, b) => a.value - b.value);
    const ranks = new Array<number>(numbers.length).fill(0);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length) {
        const a = order[j + 1];
        const b = order[i];
        if (!a || !b || a.value !== b.value) break;
        j++;
      }
      const shared = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) {
        const at = order[k];
        if (at) ranks[at.index] = shared;
      }
      i = j + 1;
    }
    return ranks;
  };

  const rb = rank(bids.slice(0, n));
  const rv = rank(values.slice(0, n));
  const mean = (n + 1) / 2;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const a = (rb[i] ?? mean) - mean;
    const b = (rv[i] ?? mean) - mean;
    num += a * b;
    da += a * a;
    db += b * b;
  }
  const rho = da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
  return Math.round(((rho + 1) / 2) * 100);
}

export function eyeLine(score: number): string {
  if (score >= 78) return 'You read the room. Your money went where the value was.';
  if (score >= 58) return 'Mostly sound. A couple of lots got away from you.';
  if (score >= 40) return 'You bid by feel. The room noticed.';
  return 'You spent against the grain. Bold, at least.';
}

const SEAL_TAG: Record<string, string> = {
  bone: 'BONE',
  oxblood: 'OXBL',
  gold: 'GOLD',
  obsidian: 'OBMD',
};

/**
 * Spoiler-free daily grid: seals, bids and verdicts, never item names or worth.
 */
export function shareText(
  day: string,
  result: { results: CrateResultView[]; profit: number; players: number },
  seals: string[]
): string {
  const won = result.results.filter((r) => r.won).length;
  const lines = result.results.map((r) => {
    const seal = SEAL_TAG[seals[r.index] ?? ''] ?? '?';
    const bid = r.won ? `bid ${String(r.paid).padStart(2, ' ')}` : 'passed ';
    const verdict = r.won ? 'WON  ' : 'LOST ';
    const mark = r.revealed.stamp.toLowerCase();
    const delta = r.won ? signed(r.profit) : '0';
    return `${String(r.index + 1).padStart(2, '0')} ${seal}  ${bid}  ${verdict} ${mark} ${delta}`;
  });

  return [
    `DEADSTOCK ${dayLabel(day)}: ${won}/${result.results.length} won, ${signed(result.profit)} coins, ${result.players} players.`,
    ...lines,
  ].join('\n');
}

/** Two initials for an avatar circle. */
export function monogram(name: string): string {
  return name
    .split(/[_\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}
