/**
 * Day keys, shared by both sides.
 *
 * A day is a UTC date string (`2026-12-04`). The server keys Redis by it and the
 * client prints it, so the label lives here rather than in either side's UI
 * helpers — one formatting rule, two consumers.
 */

/** `2026-12-04` → `Dec 4`. Returns the input unchanged if it is not a day key. */
export function dayLabel(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return day;
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
