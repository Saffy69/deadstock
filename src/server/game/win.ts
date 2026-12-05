/**
 * The uid of a lot won from a day's hall.
 *
 * One function, because two schemes once existed: the lock response minted
 * `w-<day>-<index>` and the midnight reconcile minted `w-<day>-<index>-<user>`.
 * Both were granted, so every reconciled win left two copies of the same lot in
 * the cabinet. Derived from (day, index, user) and nothing else, so a retried
 * grant is a no-op rather than a second lot.
 */
export function winUid(day: string, index: number, userId: string): string {
  return `w-${day}-${index}-${userId}`;
}

/** Prefix shared by every lot won on one day, for reconciling a cabinet. */
export function winPrefix(day: string): string {
  return `w-${day}-`;
}
