import { CATALOG, CONSIGNORS, type CatalogItem, type Consignor } from './catalog';
import { chance, pick, randInt, rngFrom, weighted, type Rng } from './rng';
import {
  BANDS,
  EDITIONS,
  type Crate,
  type CratePublic,
  type CrateResult,
  type Entry,
  type Rarity,
  type SealColor,
  type Settlement,
  type Stamp,
  type WeightTell,
} from './types';

export const MAX_BID_PER_CRATE = 40;
export const DAILY_BUDGET = 100;
export const GHOST_BIDDERS = 60;
/**
 * How many ghosts actually take part. The club fills to this many entrants and
 * no further, so a quiet subreddit still has a room while a busy one competes
 * only against real people. Without the cap, sixty phantoms outbid a lone player
 * on every crate, which reads as the game being rigged.
 */
export const GHOST_FLOOR = 6;
/** Prefill sits just under the typical clearing price, so "tap and go" is viable. */
export const SUGGEST_RATIO = 0.88;
/** How hard the casual ghost crowd bids, relative to its seal-based valuation. */
export const GHOST_RATIO = 0.72;

/** Rare gets cursed; Legendary and Mythic can be forged outright. */
export const CURSE_RATE: Record<Rarity, number> = {
  common: 0,
  rare: 0.3,
  legendary: 0,
  mythic: 0,
};
export const FORGERY_RATE: Record<Rarity, number> = {
  common: 0,
  rare: 0,
  legendary: 0.35,
  mythic: 0.55,
};
/** A cursed crate is worth this fraction of its printed worth. */
export const CURSE_FACTOR = 0.5;

const SEAL_BY_RARITY: Record<Rarity, SealColor> = {
  common: 'bone',
  rare: 'oxblood',
  legendary: 'gold',
  mythic: 'obsidian',
};
const SEAL_ORDER: readonly SealColor[] = ['bone', 'oxblood', 'gold', 'obsidian'];

/**
 * Lineup shapes, not independent rarity draws. Most days carry no Legendary or
 * Mythic at all, so the big lots stay an event rather than the default.
 */
const SHAPES: readonly [Rarity[], number][] = [
  [['common', 'common', 'common', 'common', 'rare'], 0.34],
  [['common', 'common', 'common', 'rare', 'rare'], 0.28],
  [['common', 'common', 'rare', 'rare', 'rare'], 0.14],
  [['common', 'common', 'common', 'rare', 'legendary'], 0.12],
  [['common', 'common', 'rare', 'rare', 'legendary'], 0.07],
  [['common', 'common', 'common', 'rare', 'mythic'], 0.05],
];

const TRUE_RUMORS: readonly string[] = [
  'The seal is older than the crate. That is not how crates are sealed.',
  'I have held this one. It was lighter then.',
  'The consignor wrote the lot number twice. They do not do that.',
  'There is tobacco in the grain. This has been somewhere.',
  'The certificate is laminated. Certificates are not laminated.',
  'You can hear the paper move. Paper should not move.',
  'The wax has been warmed and set again. Someone opened this.',
  'Two labels under one label. The top one is newer than the bottom.',
];
const SHILL_RUMORS: readonly string[] = [
  'Museum-grade. Unquestionably real.',
  'Two collectors have already called about this lot.',
  'The finest example I have seen in forty years.',
  'Provenance is impeccable. Ignore the smell.',
  'You will not see another of these at this price.',
  'The estate has asked me to say this is important.',
  'Bought at the same sale as the Anselm pieces. Draw your own conclusions.',
  'The weight alone tells you what this is.',
];

export function utcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ *
 * Day generation
 * ------------------------------------------------------------------ */

export function generateDay(seed: string): Crate[] {
  const rng = rngFrom(seed);
  const crates = chooseLineup(rng).map((item, index) => buildCrate(rng, item, index));
  addDecoy(rng, crates);
  return crates;
}

function chooseLineup(rng: Rng): CatalogItem[] {
  for (let attempt = 0; attempt < 80; attempt++) {
    const shape = weighted(rng, SHAPES);
    const used = new Set<string>();
    const picks: CatalogItem[] = [];
    let ok = true;
    for (const rarity of shape) {
      const pool = CATALOG.filter((it) => it.rarity === rarity && !used.has(it.id));
      if (pool.length === 0) {
        ok = false;
        break;
      }
      const item = pick(rng, pool);
      used.add(item.id);
      picks.push(item);
    }
    if (ok && picks.length === 5) return picks;
  }
  return CATALOG.slice(0, 5);
}

function buildCrate(rng: Rng, item: CatalogItem, index: number): Crate {
  const band = BANDS[item.rarity];
  const worth = randInt(rng, band[0], band[1]);

  let stamp: Stamp = 'AUTHENTIC';
  let realizedValue = worth;
  if (chance(rng, CURSE_RATE[item.rarity])) {
    stamp = 'CURSED';
    realizedValue = Math.round(worth * CURSE_FACTOR);
  } else if (chance(rng, FORGERY_RATE[item.rarity])) {
    stamp = 'FORGERY';
    realizedValue = 0;
  }

  const consignor = pickConsignor(rng, item.rarity);
  const seal = noisySeal(rng, item.rarity);
  const weight = noisyWeight(rng, realizedValue);
  const rumor = chance(rng, consignor.honesty)
    ? pick(rng, TRUE_RUMORS)
    : pick(rng, SHILL_RUMORS);

  return {
    index,
    truth: {
      itemId: item.id,
      name: item.name,
      rarity: item.rarity,
      worth,
      stamp,
      realizedValue,
      editions: EDITIONS[item.rarity],
      consignorId: consignor.id,
      tags: item.tags,
      provenance: item.provenance,
    },
    public: { index, seal, weight, consignorId: consignor.id, rumor },
  };
}

/**
 * A Common dressed as a prize. Roughly every other day, one cheap lot wears a
 * gold or obsidian seal. Reading the seal alone walks straight into it.
 */
function addDecoy(rng: Rng, crates: Crate[]): void {
  if (!chance(rng, 0.45)) return;
  const commons = crates.filter((c) => c.truth.rarity === 'common');
  if (commons.length === 0) return;
  const target = pick(rng, commons);
  target.public.seal = chance(rng, 0.7) ? 'gold' : 'obsidian';
}

function pickConsignor(rng: Rng, rarity: Rarity): Consignor {
  return weighted(
    rng,
    CONSIGNORS.map((c) => [c, c.weights[rarity]] as [Consignor, number])
  );
}

function noisySeal(rng: Rng, rarity: Rarity): SealColor {
  const exact = SEAL_BY_RARITY[rarity];
  if (chance(rng, 0.72)) return exact;
  if (chance(rng, 0.64)) {
    const i = SEAL_ORDER.indexOf(exact);
    const j = Math.max(0, Math.min(SEAL_ORDER.length - 1, i + (chance(rng, 0.5) ? 1 : -1)));
    return SEAL_ORDER[j] as SealColor;
  }
  return pick(rng, SEAL_ORDER);
}

function noisyWeight(rng: Rng, realizedValue: number): WeightTell {
  const base: WeightTell =
    realizedValue < 15 ? 'light' : realizedValue < 50 ? 'rattling' : 'heavy';
  if (!chance(rng, 0.2)) return base;
  const others = (['light', 'rattling', 'heavy'] as const).filter((w) => w !== base);
  return pick(rng, others);
}

/* ------------------------------------------------------------------ *
 * Public-information estimators
 *
 *  - naive:  seal only (what the prefill price is built on)
 *  - smart:  seal + weight + consignor (what a regular learns over weeks)
 * Both read public tells only, so neither is cheating.
 * ------------------------------------------------------------------ */

type Bucket = { n: number; sum: number };

export type Tables = {
  prior: number;
  bySeal: Record<string, Bucket>;
  bySealWeight: Record<string, Bucket>;
  byCombo: Record<string, Bucket>;
};

function bump(map: Record<string, Bucket>, key: string, value: number): void {
  const b = map[key];
  if (b) {
    b.n += 1;
    b.sum += value;
  } else {
    map[key] = { n: 1, sum: value };
  }
}

function comboKey(p: CratePublic): string {
  return `${p.seal}|${p.weight}|${p.consignorId}`;
}

/** Sample the world so the estimators know the actual relation of tells to value. */
export function buildTables(days = 4000, seed = 'tables'): Tables {
  const bySeal: Record<string, Bucket> = {};
  const bySealWeight: Record<string, Bucket> = {};
  const byCombo: Record<string, Bucket> = {};
  let n = 0;
  let sum = 0;
  for (let d = 0; d < days; d++) {
    for (const crate of generateDay(`${seed}:${d}`)) {
      const v = crate.truth.realizedValue;
      const p = crate.public;
      bump(bySeal, p.seal, v);
      bump(bySealWeight, `${p.seal}|${p.weight}`, v);
      bump(byCombo, comboKey(p), v);
      n += 1;
      sum += v;
    }
  }
  return { prior: sum / Math.max(n, 1), bySeal, bySealWeight, byCombo };
}

function meanOf(b: Bucket | undefined, minSamples = 12): number | undefined {
  if (!b || b.n < minSamples) return undefined;
  return b.sum / b.n;
}

export function estimateNaive(t: Tables, p: CratePublic): number {
  return meanOf(t.bySeal[p.seal]) ?? t.prior;
}

export function estimateSmart(t: Tables, p: CratePublic): number {
  return (
    meanOf(t.byCombo[comboKey(p)]) ??
    meanOf(t.bySealWeight[`${p.seal}|${p.weight}`]) ??
    estimateNaive(t, p)
  );
}

export function clampBid(n: number): number {
  return Math.min(MAX_BID_PER_CRATE, Math.max(1, Math.round(n)));
}

/** The pre-filled suggestion: "recent typical price for a crate that looks like this." */
export function suggestBid(t: Tables, p: CratePublic): number {
  return clampBid(estimateNaive(t, p) * SUGGEST_RATIO);
}

/**
 * The default state of the bid screen. Value-anchored, not budget-normalised:
 * the coins are a ceiling, never a target. Spending all 100 is the rookie error.
 */
export function suggestAllocation(crates: Crate[], t: Tables): number[] {
  const bids = crates.map((c) => clampBid(estimateNaive(t, c.public) * SUGGEST_RATIO));
  return fitBudget(bids);
}

/** Scale bids down proportionally so the entry never exceeds the daily budget. */
export function fitBudget(bids: number[], budget = DAILY_BUDGET): number[] {
  const total = bids.reduce((a, b) => a + b, 0);
  if (total <= budget) return bids;
  const scaled = bids.map((b) => Math.max(1, Math.floor((b * budget) / total)));
  let left = budget - scaled.reduce((a, b) => a + b, 0);
  const order = scaled.map((b, i) => [b, i] as [number, number]).sort((x, y) => y[0] - x[0]);
  let k = 0;
  while (left > 0 && order.length > 0) {
    const idx = order[k % order.length]![1];
    if (scaled[idx]! < MAX_BID_PER_CRATE) {
      scaled[idx] = scaled[idx]! + 1;
      left -= 1;
    }
    k += 1;
    if (k > 1000) break;
  }
  return scaled;
}

/** Bid counts only, never amounts. What the heat meter shows the player. */
export function heatFor(crates: Crate[], entries: Entry[]): number[] {
  return crates.map((c) =>
    entries.reduce((n, e) => n + ((e.bids[c.index] ?? 0) > 0 ? 1 : 0), 0)
  );
}

/* ------------------------------------------------------------------ *
 * Ghost crowd
 * ------------------------------------------------------------------ */

/**
 * The opening-night crowd. Casual: prices crates from the seal plus its own
 * noise, which is what a pool of mixed-skill players actually looks like.
 */
export function ghostEntries(
  crates: Crate[],
  t: Tables,
  count = GHOST_BIDDERS,
  seed = 'ghosts'
): Entry[] {
  const rng = rngFrom(seed);
  const out: Entry[] = [];
  for (let g = 0; g < count; g++) {
    const raw = crates.map((crate) =>
      clampBid(estimateNaive(t, crate.public) * GHOST_RATIO * (0.7 + rng() * 0.6))
    );
    // Everyone bids something on every crate — no unbidded lots to snipe — then
    // funds their favourites with what is left.
    const bids = crates.map(() => 2);
    let spent = 2 * crates.length;
    const order = raw
      .map((bid, i) => [bid, i] as [number, number])
      .sort((a, b) => b[0] - a[0]);
    for (const [bid, i] of order) {
      const extra = Math.max(0, bid - bids[i]!);
      if (extra > 0 && spent + extra <= DAILY_BUDGET) {
        bids[i] = bid;
        spent += extra;
      }
    }
    for (const [bid, i] of order) {
      if (bids[i] === 2 && spent + bid - 2 <= DAILY_BUDGET) {
        bids[i] = bid;
        spent += bid - 2;
      }
    }
    out.push({
      userId: `ghost:${seed}:${g}`,
      bids,
      lockedAt: Math.floor(rng() * 86_400_000),
    });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Settlement
 *
 * Ties at the cutoff edition are resolved by a seeded shuffle of
 * (daily seed + crate id). Lock-in time is never consulted, so settlement is
 * deterministic and replayable.
 * ------------------------------------------------------------------ */

/** Fisher-Yates on a PRNG derived from the seed string. */
function shuffleSeeded<T>(items: readonly T[], seed: string): T[] {
  const rng = rngFrom(seed);
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i]!;
    a[i] = a[j]!;
    a[j] = tmp;
  }
  return a;
}

export type CrateOutcome = {
  winners: Set<string>;
  cutoff: number;
  /** How many bids sat exactly on the cutoff, i.e. how crowded the draw was. */
  tiedAtCutoff: number;
};

export function resolveCrate(crate: Crate, entries: Entry[], seed: string): CrateOutcome {
  const bids = entries
    .map((e) => ({ userId: e.userId, bid: e.bids[crate.index] ?? 0 }))
    .filter((x) => x.bid > 0)
    .sort((a, b) => b.bid - a.bid); // no lock-in in the comparator, by design

  if (bids.length === 0) {
    return { winners: new Set(), cutoff: 0, tiedAtCutoff: 0 };
  }

  const slot = crate.truth.editions;
  const cutoff = bids[Math.min(slot, bids.length) - 1]!.bid;
  const above = bids.filter((x) => x.bid > cutoff);
  const tied = bids.filter((x) => x.bid === cutoff);
  const need = Math.max(0, slot - above.length);

  const drawn = shuffleSeeded(tied, `${seed}:${crate.truth.itemId}:${crate.index}`).slice(
    0,
    need
  );

  return {
    winners: new Set([...above.map((x) => x.userId), ...drawn.map((x) => x.userId)]),
    cutoff,
    tiedAtCutoff: tied.length,
  };
}

export function settle(crates: Crate[], entries: Entry[], seed: string): Settlement[] {
  const outcomes = crates.map((c) => resolveCrate(c, entries, seed));

  return entries.map((entry) => {
    const results: CrateResult[] = [];
    for (const crate of crates) {
      const outcome = outcomes[crate.index]!;
      const myBid = entry.bids[crate.index] ?? 0;
      const won = myBid > 0 && outcome.winners.has(entry.userId);
      const paid = won ? myBid : 0;
      const realized = won ? crate.truth.realizedValue : 0;
      results.push({
        index: crate.index,
        won,
        paid,
        realizedValue: realized,
        profit: realized - paid,
        truth: crate.truth,
        cutoff: outcome.cutoff,
      });
    }

    return {
      userId: entry.userId,
      results,
      profit: results.reduce((s, r) => s + r.profit, 0),
      collectorsEye: collectorsEye(
        entry.bids,
        crates.map((c) => c.truth.realizedValue)
      ),
      totalBid: entry.bids.reduce((a, b) => a + b, 0),
    };
  });
}

/* ------------------------------------------------------------------ *
 * Collector's Eye: rank correlation between what you bid and what things
 * were actually worth. Rewards a good read even when you lose the lot.
 * ------------------------------------------------------------------ */

function ranks(xs: number[]): number[] {
  const order = xs.map((v, i) => [v, i] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j += 1;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k]![1]] = avg;
    i = j + 1;
  }
  return out;
}

export function collectorsEye(bids: number[], values: number[]): number {
  const n = bids.length;
  if (n < 2) return 50;
  const rb = ranks(bids);
  const rv = ranks(values);
  const mb = rb.reduce((a, b) => a + b, 0) / n;
  const mv = rv.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let db = 0;
  let dv = 0;
  for (let i = 0; i < n; i++) {
    const a = rb[i]! - mb;
    const b = rv[i]! - mv;
    num += a * b;
    db += a * a;
    dv += b * b;
  }
  const rho = db === 0 || dv === 0 ? 0 : num / Math.sqrt(db * dv);
  return Math.round(((rho + 1) / 2) * 100);
}
