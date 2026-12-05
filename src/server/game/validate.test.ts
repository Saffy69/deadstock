import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBids } from './validate';

const COUNT = 5;
const BUDGET = 100;
const CAP = 40;

void test('accepts a legal sheet', () => {
  const r = validateBids([20, 20, 20, 20, 20], COUNT, BUDGET, CAP);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.total, 100);
});

void test('rejects a sheet over the budget', () => {
  const r = validateBids([40, 40, 40, 0, 0], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects a bid over the per-crate cap', () => {
  const r = validateBids([41, 0, 20, 0, 0], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects fractional coins', () => {
  const r = validateBids([10.5, 0, 0, 0, 0], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects negative bids', () => {
  const r = validateBids([-5, 20, 0, 0, 0], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects the wrong number of crates', () => {
  const r = validateBids([10, 10, 10], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects an all-zero sheet', () => {
  const r = validateBids([0, 0, 0, 0, 0], COUNT, BUDGET, CAP);
  assert.equal(r.ok, false);
});

void test('rejects non-array payloads', () => {
  assert.equal(validateBids({ bids: [1] }, COUNT, BUDGET, CAP).ok, false);
  assert.equal(validateBids(null, COUNT, BUDGET, CAP).ok, false);
  assert.equal(validateBids('10', COUNT, BUDGET, CAP).ok, false);
});
