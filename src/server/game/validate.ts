/**
 * Server-side bid validation. Pure, so it can be unit tested without Redis.
 * The client may not be trusted: every rule is re-checked here.
 */

export type ValidatedBids =
  | { ok: true; bids: number[]; total: number }
  | { ok: false; error: string };

export function validateBids(
  input: unknown,
  count: number,
  budget: number,
  cap: number
): ValidatedBids {
  if (!Array.isArray(input)) return { ok: false, error: 'bids must be an array' };
  if (input.length !== count) {
    return { ok: false, error: `expected ${count} bids, got ${input.length}` };
  }

  const bids: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const raw = input[i];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return { ok: false, error: `bid ${i + 1} is not a number` };
    }
    if (!Number.isInteger(raw)) {
      return { ok: false, error: `bid ${i + 1} must be a whole coin` };
    }
    if (raw < 0) return { ok: false, error: `bid ${i + 1} cannot be negative` };
    if (raw > cap) return { ok: false, error: `bid ${i + 1} exceeds the ${cap}-coin cap` };
    bids.push(raw);
  }

  const total = bids.reduce((a, b) => a + b, 0);
  if (total > budget) {
    return { ok: false, error: `total bid ${total} exceeds the ${budget}-coin budget` };
  }
  if (total === 0) {
    return { ok: false, error: 'bid on at least one crate' };
  }

  return { ok: true, bids, total };
}
