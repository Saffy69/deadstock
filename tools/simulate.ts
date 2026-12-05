/**
 * DEADSTOCK balance tournament (patch section C).
 *
 * Five strategies, 1,000 days, against the ghost crowd. Gates:
 *   1. no strategy wins the day more than 55% of the time
 *   2. MAX must not dominate
 *   3. TELLS beats SUGGESTED ~60% of days
 *   4. ties at the cap under 10% of crates
 * Also reports the Legendary-present / Legendary-absent profit swing.
 */
import {
  DAILY_BUDGET,
  buildTables,
  clampBid,
  estimateSmart,
  fitBudget,
  generateDay,
  ghostEntries,
  heatFor,
  resolveCrate,
  settle,
  suggestAllocation,
  type Tables,
} from '../src/server/game/engine';
import type { Crate, Entry } from '../src/server/game/types';

declare const process: { env: Record<string, string | undefined> };

const DAYS = Number(process.env.DAYS ?? 1000);
const GHOSTS = Number(process.env.GHOSTS ?? 60);

type Ctx = { crates: Crate[]; t: Tables; heat: number[] };
type Strategy = { name: string; bids: (ctx: Ctx) => number[] };

/** How far below your own valuation to bid. The winner's curse is real. */
const SHADE = { max: 1.0, spread: 1.0, tells: 0.95, herd: 0.95 };

const strategies: Strategy[] = [
  {
    // 40 on the single most promising crate, the rest by belief.
    name: 'MAX',
    bids: ({ crates, t }) => {
      const bids = crates.map((c) => clampBid(estimateSmart(t, c.public) * SHADE.spread));
      const top = crates
        .map((c) => ({ i: c.index, est: estimateSmart(t, c.public) }))
        .sort((a, b) => b.est - a.est)[0];
      if (top && top.est >= 30) bids[top.i] = 40;
      return fitBudget(bids);
    },
  },
  {
    // Proportional to belief, anchored to value.
    name: 'SPREAD',
    bids: ({ crates, t }) =>
      fitBudget(crates.map((c) => clampBid(estimateSmart(t, c.public) * SHADE.spread))),
  },
  {
    // Reads the tells, then shades further to survive the curse.
    name: 'TELLS',
    bids: ({ crates, t }) =>
      fitBudget(crates.map((c) => clampBid(estimateSmart(t, c.public) * SHADE.tells))),
  },
  {
    // The prefilled default.
    name: 'SUGGESTED',
    bids: ({ crates, t }) => suggestAllocation(crates, t),
  },
  {
    // Follows the heat meter, but never pays above its own valuation.
    name: 'HERD',
    bids: ({ crates, t, heat }) => {
      const total = heat.reduce((a, b) => a + b, 0) || 1;
      return fitBudget(
        crates.map((c, i) =>
          clampBid(
            Math.min(
              estimateSmart(t, c.public) * SHADE.herd,
              ((heat[i] ?? 0) / total) * DAILY_BUDGET
            )
          )
        )
      );
    },
  },
];

function main(): void {
  const t = buildTables();
  console.log(`EV tuning: prior mean realized value = ${t.prior.toFixed(1)} coins\n`);

  const profit: Record<string, number[]> = {};
  const dayWins: Record<string, number> = {};
  const legProfit: Record<string, number[]> = {};
  const noLegProfit: Record<string, number[]> = {};
  for (const s of strategies) {
    profit[s.name] = [];
    dayWins[s.name] = 0;
    legProfit[s.name] = [];
    noLegProfit[s.name] = [];
  }

  let tellsBeatsSuggested = 0;
  let cratesSeen = 0;
  let cratesWithTie = 0;
  let capCrates = 0;
  let capTies = 0;
  let legDays = 0;

  for (let day = 0; day < DAYS; day++) {
    const seed = `tour:${day}`;
    const crates = generateDay(seed);
    const ghosts = ghostEntries(crates, t, GHOSTS, seed);
    const heat = heatFor(crates, ghosts);
    const ctx: Ctx = { crates, t, heat };

    const entrants: Entry[] = strategies.map((s, i) => ({
      userId: `p${i}`,
      bids: s.bids(ctx),
      lockedAt: i, // irrelevant to settlement; kept for the type only
    }));

    const pool = [...ghosts, ...entrants];
    const settled = settle(crates, pool, seed);
    const byUser = new Map(settled.map((x) => [x.userId, x]));

    const hasBig = crates.some(
      (c) => c.truth.rarity === 'legendary' || c.truth.rarity === 'mythic'
    );
    if (hasBig) legDays += 1;

    let bestProfit = -Infinity;
    let bestName = '';
    strategies.forEach((s, i) => {
      const p = byUser.get(`p${i}`)?.profit ?? 0;
      profit[s.name]!.push(p);
      (hasBig ? legProfit : noLegProfit)[s.name]!.push(p);
      if (p > bestProfit) {
        bestProfit = p;
        bestName = s.name;
      }
    });
    if (bestName) dayWins[bestName]! += 1;

    if ((byUser.get('p2')?.profit ?? 0) > (byUser.get('p3')?.profit ?? 0)) {
      tellsBeatsSuggested += 1;
    }

    for (const crate of crates) {
      const outcome = resolveCrate(crate, pool, seed);
      cratesSeen += 1;
      if (outcome.tiedAtCutoff >= 2) cratesWithTie += 1;
      if (outcome.cutoff >= 40) {
        capCrates += 1;
        if (outcome.tiedAtCutoff >= 2) capTies += 1;
      }
    }
  }

  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);
  const pct = (n: number, d: number) => ((100 * n) / Math.max(d, 1)).toFixed(1);

  console.log('strategy      mean/day   total   day wins   vs SUGGESTED');
  console.log('─'.repeat(60));
  for (const s of strategies) {
    const p = profit[s.name]!;
    const winPct = pct(dayWins[s.name]!, DAYS);
    const vsSug =
      s.name === 'SUGGESTED'
        ? '—'
        : `${pct(
            p.filter((v, i) => v > (profit['SUGGESTED']![i] ?? 0)).length,
            DAYS
          )}%`;
    console.log(
      `${s.name.padEnd(12)} ${mean(p).toFixed(2).padStart(9)} ${p
        .reduce((a, b) => a + b, 0)
        .toFixed(0)
        .padStart(7)} ${(winPct + '%').padStart(10)} ${vsSug.padStart(14)}`
    );
  }

  console.log('\n' + '─'.repeat(60));
  console.log(`crates with 2+ bids tied at the cutoff: ${pct(cratesWithTie, cratesSeen)}%`);
  console.log(`crates clearing at the 40 cap:          ${pct(capCrates, cratesSeen)}%`);
  console.log(`cap crates decided by a tie draw:       ${pct(capTies, capCrates)}%`);

  console.log('\nLegendary/Mythic swing (mean profit per day):');
  console.log(`  days carrying one: ${pct(legDays, DAYS)}%`);
  for (const s of strategies) {
    console.log(
      `  ${s.name.padEnd(11)} with ${mean(legProfit[s.name]!)
        .toFixed(1)
        .padStart(6)}   without ${mean(noLegProfit[s.name]!).toFixed(1).padStart(6)}`
    );
  }

  const maxShare = (100 * Math.max(...strategies.map((s) => dayWins[s.name]!))) / DAYS;
  const topMean = strategies.reduce((a, b) => (mean(profit[a.name]!) > mean(profit[b.name]!) ? a : b));
  const tellsShare = (100 * tellsBeatsSuggested) / DAYS;
  const capTieRate = (100 * capTies) / Math.max(cratesSeen, 1);

  const checks: [string, boolean, string][] = [
    ['no strategy wins >55% of days', maxShare <= 55, `${maxShare.toFixed(1)}% (max)`],
    [
      'MAX is not dominant',
      topMean.name !== 'MAX',
      `top mean: ${topMean.name} @ ${mean(profit[topMean.name]!).toFixed(2)}`,
    ],
    ['TELLS beats SUGGESTED ~60%', tellsShare >= 55 && tellsShare <= 70, `${tellsShare.toFixed(1)}%`],
    ['cap ties under 10%', capTieRate < 10, `${capTieRate.toFixed(1)}%`],
  ];

  console.log('\nGates:');
  for (const [label, ok, detail] of checks) {
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(32)} ${detail}`);
  }
  const failed = checks.filter((c) => !c[1]).length;
  console.log(
    failed === 0 ? '\nAll gates passed.' : `\n${failed} gate(s) failing — tune numbers, not rules.`
  );
}

main();
