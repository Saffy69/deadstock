/**
 * Builds realistic /api/init and /api/lock payloads straight from the engine so
 * the client can be rendered and inspected without Redis or a Reddit session.
 * Writes to dist/client/mock.json.
 *
 * The shapes mirror the real routes: `/api/lock` only acknowledges the sheet, and
 * yesterday's settled result arrives through `/api/init`.
 */
import {
  DAILY_BUDGET,
  MAX_BID_PER_CRATE,
  buildTables,
  generateDay,
  ghostEntries,
  settle,
  suggestAllocation,
} from '../src/server/game/engine';
import { CONSIGNORS } from '../src/server/game/catalog';
import { DEFAULT_LOADOUT } from '../src/shared/profile';
import { previewWallet } from './preview-wallet';
import type { Crate, Entry, Settlement } from '../src/server/game/types';
import type { Sheet } from '../src/shared/api';

declare const process: {
  argv: string[];
  stdout: { write: (s: string) => void };
};

const day = process.argv[2] ?? '2026-12-03';
const tables = buildTables(2000, 'prov-tables');
const crates = generateDay(day);
const suggestions = suggestAllocation(crates, tables);
const ghosts: Entry[] = ghostEntries(crates, tables, 60, day);

const byId = new Map(CONSIGNORS.map((c) => [c.id, c]));
const heat = [3, 1, 0, 5, 2];

const byIdIndex = new Map(crates.map((crate) => [crate.index, crate]));

function publicCrates(): unknown[] {
  return crates.map((crate, i) => {
    const consignor = byId.get(crate.public.consignorId);
    return {
      index: i,
      seal: crate.public.seal,
      weight: crate.public.weight,
      consignor: consignor?.name ?? 'Unknown',
      consignorNote: consignor?.note ?? '',
      rumor: crate.public.rumor,
      heat: heat[i] ?? 0,
      suggestion: suggestions[i] ?? 1,
    };
  });
}

/** The previous day's settled sheet, exactly as the server stores it. */
function sheetFor(settled: Settlement, sourceCrates: Crate[], bids: number[], at: string): Sheet {
  const seals: Sheet['seals'] = [];
  for (const crate of sourceCrates) seals[crate.index] = crate.public.seal;

  const results = settled.results.map((row) => {
    const crate = byIdIndex.get(row.index) ?? sourceCrates[row.index];
    return {
      index: row.index,
      won: row.won,
      paid: row.paid,
      cutoff: row.cutoff,
      profit: row.profit,
      revealed: {
        index: row.index,
        itemId: row.truth.itemId,
        name: row.truth.name,
        rarity: row.truth.rarity,
        stamp: row.truth.stamp,
        provenance: crate ? crate.truth.provenance : row.truth.provenance,
        value: row.truth.realizedValue,
      },
    };
  });

  return {
    type: 'locked',
    day: at,
    totalPaid: results.reduce((sum, row) => sum + row.paid, 0),
    totalValue: results.reduce((sum, row) => sum + (row.won ? row.revealed.value : 0), 0),
    profit: settled.profit,
    results,
    players: 7,
    seals,
    bids,
  };
}

const me: Entry = { userId: 'mock-user', bids: suggestions, lockedAt: Date.now() };
const settled = settle(crates, [...ghosts, me], day).find((sheet) => sheet.userId === 'mock-user')!;

const previousDay = new Date(new Date(`${day}T12:00:00Z`).getTime() - 86_400_000)
  .toISOString()
  .slice(0, 10);

const sheet = sheetFor(settled, crates, suggestions, previousDay);

const init = {
  type: 'init',
  day,
  username: 'test_curator',
  crates: publicCrates(),
  budget: DAILY_BUDGET,
  cap: MAX_BID_PER_CRATE,
  // Today is still open: the sheet for yesterday is what is waiting.
  locked: false,
  streak: 0,
  bestStreak: 0,
  result: null,
  resultDay: null,
  // The preview's furnished club. Supplied here rather than in the app, so the
  // shipped client has no invented state to fall back on.
  wallet: previewWallet(day),
  profile: DEFAULT_LOADOUT,
};

/** Same hall, but yesterday has settled and is waiting to be opened. */
const initWithResult = {
  ...init,
  streak: 4,
  bestStreak: 9,
  result: sheet,
  resultDay: sheet.day,
};

/** The player has already put today's bids in. */
const initPlaced = {
  ...initWithResult,
  locked: true,
  result: null,
  resultDay: null,
};

const placed = {
  type: 'placed',
  day,
  players: 7,
  totalBid: suggestions.reduce((sum, bid) => sum + bid, 0),
  streak: 5,
};

process.stdout.write(
  JSON.stringify({ init, initWithResult, initPlaced, sheet, placed }, null, 2)
);
