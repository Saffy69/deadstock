import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTables,
  generateDay,
  ghostEntries,
  resolveCrate,
  settle,
} from './engine';
import { rngFrom } from './rng';
import type { Crate, Entry } from './types';

const tables = buildTables(600, 'test-tables');

void test('settlement is deterministic for a given seed', () => {
  const crates = generateDay('2026-12-03');
  const ghosts = ghostEntries(crates, tables, 40, 'test-ghosts');
  const a = settle(crates, ghosts, 'daily-seed');
  const b = settle(crates, ghosts, 'daily-seed');
  assert.deepEqual(a, b);
});

void test('lock-in time never affects who wins', () => {
  const crates = generateDay('2026-12-04');
  const ghosts = ghostEntries(crates, tables, 40, 'test-ghosts-2');
  const shuffle = rngFrom('reshuffle');
  const reordered: Entry[] = ghosts.map((e) => ({
    ...e,
    lockedAt: Math.floor(shuffle() * 1e9),
  }));

  const a = settle(crates, ghosts, 'daily-seed');
  const b = settle(crates, reordered, 'daily-seed');
  assert.deepEqual(
    a.map((s) => s.results.map((r) => r.won)),
    b.map((s) => s.results.map((r) => r.won))
  );
});

void test('a tie at the cutoff is drawn from the seed, not from arrival order', () => {
  const crate: Crate = {
    index: 0,
    truth: {
      itemId: 'tie-test',
      name: 'Tie Test',
      rarity: 'legendary',
      worth: 50,
      stamp: 'AUTHENTIC',
      realizedValue: 50,
      editions: 1,
      consignorId: 'finch',
      tags: [],
      provenance: '',
    },
    public: { index: 0, seal: 'gold', weight: 'heavy', consignorId: 'finch', rumor: '' },
  };

  const entries: Entry[] = Array.from({ length: 20 }, (_, i) => ({
    userId: `u${i}`,
    bids: [10],
    lockedAt: i, // u0 always "arrived first"
  }));

  const first = resolveCrate(crate, entries, 'tie-seed');
  const second = resolveCrate(crate, entries, 'tie-seed');
  assert.equal(first.winners.size, 1, 'exactly one edition is awarded');
  assert.equal(first.tiedAtCutoff, 20, 'all twenty bids sit on the cutoff');
  assert.deepEqual([...first.winners], [...second.winners], 'same seed, same winner');

  // The earliest bidder must not be the systematic winner.
  let earliestWins = 0;
  for (let s = 0; s < 300; s++) {
    if (resolveCrate(crate, entries, `seed-${s}`).winners.has('u0')) earliestWins += 1;
  }
  assert.ok(
    earliestWins < 45,
    `earliest bidder won ${earliestWins}/300 draws — tiebreak is not random`
  );
});
