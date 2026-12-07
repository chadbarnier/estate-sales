/** ISO date helpers that never touch the local timezone (dates are calendar days). */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeek(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
}

export const MIN_DAYS_BEFORE_MOVE_IN = 5;

/**
 * Care move: suggest the latest weekend (Sat + Sun) that finishes at least 5 days before
 * the move-in date and is after today. Falls back to a single Saturday if only that fits.
 */
export function suggestCareMoveDates(moveInDate: string, today: string): string[] | null {
  const lastAllowed = addDays(moveInDate, -MIN_DAYS_BEFORE_MOVE_IN);
  // Walk back from the last allowed day to the nearest Sunday.
  let sunday = lastAllowed;
  while (dayOfWeek(sunday) !== 0) sunday = addDays(sunday, -1);
  const saturday = addDays(sunday, -1);

  if (saturday > today) return [saturday, sunday];
  if (sunday > today) return [sunday];
  return null;
}
