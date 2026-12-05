import type { ProfileLoadout } from './profile';
import type { WalletView } from './economy';

export type Rarity = 'common' | 'rare' | 'legendary' | 'mythic';
export type SealColor = 'bone' | 'oxblood' | 'gold' | 'obsidian';
export type WeightTell = 'light' | 'rattling' | 'heavy';
export type Stamp = 'AUTHENTIC' | 'CURSED' | 'FORGERY';

/** Everything the client is allowed to know before it locks in. */
export type PublicCrate = {
  index: number;
  seal: SealColor;
  weight: WeightTell;
  consignor: string;
  consignorNote: string;
  rumor: string;
  /** How many players have already put a bid on this crate. Count only. */
  heat: number;
  /** Sensible opening bid, filled in for the player. */
  suggestion: number;
};

export type RevealedCrate = {
  index: number;
  /** Catalog id, so the client can pick the matching item sprite. Display only. */
  itemId: string;
  name: string;
  rarity: Rarity;
  stamp: Stamp;
  /** The deadpan one-liner printed under the card. Display only. */
  provenance: string;
  /** What the crate was actually worth to its winner. */
  value: number;
};

export type CrateResultView = {
  index: number;
  won: boolean;
  paid: number;
  /** Bid that held the last winning slot. */
  cutoff: number;
  revealed: RevealedCrate;
  profit: number;
};

/**
 * One player's finished day.
 *
 * Written the moment the day settles and handed back the next day, so the reveal
 * is a record of what happened rather than a calculation made while the player
 * waits.
 */
export type Sheet = {
  type: 'locked';
  /** The day these bids were placed on. */
  day: string;
  totalPaid: number;
  totalValue: number;
  profit: number;
  results: CrateResultView[];
  /** How many players took part in that day. */
  players: number;
  /** That day's crate seals, so the animation shows the right boxes. */
  seals: SealColor[];
  /** What this player actually bid, so the read can be scored afterwards. */
  bids: number[];
};

export type InitResponse =
  | {
      type: 'init';
      day: string;
      username: string | null;
      profile?: ProfileLoadout | undefined;
      /** The caller's crown wallet and cabinet. Absent for anonymous views. */
      wallet?: WalletView | undefined;
      crates: PublicCrate[];
      budget: number;
      cap: number;
      /** True once this player has placed today's bids. */
      locked: boolean;
      /** Consecutive days this player has bid, up to and including today. */
      streak: number;
      /** Their best run ever, for the hall to brag about. */
      bestStreak: number;
      /** The last settled day this player took part in, awaiting its reveal. */
      result: Sheet | null;
      /** Which day that result belongs to. Null when there is none. */
      resultDay: string | null;
    }
  | { type: 'error'; message: string };

/** Bids placed today. The result follows overnight, not now. */
export type PlaceResponse =
  | {
      type: 'placed';
      day: string;
      players: number;
      totalBid: number;
      /** The run after today counts, so the hall can celebrate immediately. */
      streak: number;
    }
  | { type: 'error'; message: string };

export type LockRequest = { bids: number[] };

/** Kept as an alias so stored sheets and older call sites read the same. */
export type LockResponse = Sheet | { type: 'error'; message: string };

/* ------------------------------------------------------------------- guards */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIn<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && list.some((item) => item === value);
}

export const RARITIES: readonly Rarity[] = ['common', 'rare', 'legendary', 'mythic'];
export const SEALS: readonly SealColor[] = ['bone', 'oxblood', 'gold', 'obsidian'];
export const STAMPS: readonly Stamp[] = ['AUTHENTIC', 'CURSED', 'FORGERY'];

function isResultView(value: unknown): value is CrateResultView {
  if (!isRecord(value)) return false;
  const revealed = value.revealed;
  return (
    typeof value.index === 'number' &&
    typeof value.won === 'boolean' &&
    typeof value.paid === 'number' &&
    typeof value.cutoff === 'number' &&
    typeof value.profit === 'number' &&
    isRecord(revealed) &&
    typeof revealed.itemId === 'string' &&
    typeof revealed.name === 'string' &&
    isIn(RARITIES, revealed.rarity) &&
    isIn(STAMPS, revealed.stamp) &&
    typeof revealed.provenance === 'string' &&
    typeof revealed.value === 'number'
  );
}

/** Narrow a settled day that came off the wire. */
export function isSheet(value: unknown): value is Sheet {
  if (!isRecord(value)) return false;
  return (
    value.type === 'locked' &&
    typeof value.day === 'string' &&
    typeof value.totalPaid === 'number' &&
    typeof value.totalValue === 'number' &&
    typeof value.profit === 'number' &&
    typeof value.players === 'number' &&
    Array.isArray(value.results) &&
    value.results.every(isResultView) &&
    Array.isArray(value.seals) &&
    value.seals.every((seal) => isIn(SEALS, seal)) &&
    Array.isArray(value.bids) &&
    value.bids.every((bid) => typeof bid === 'number')
  );
}
