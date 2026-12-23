const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** All visitors share one free allowance at the provider, so nobody gets a large part of it. */
const PER_MINUTE = 8;
const PER_DAY = 40;

const visitors = new Map<string, number[]>();

/**
 * Seconds to wait, or 0 when the request may go ahead.
 *
 * Addresses are held in memory only, never stored or logged. Each server
 * instance counts for itself, so this stops a runaway page, not a determined
 * attacker. The real ceiling is the free plan of the provider, which then refuses.
 */
export function waitFor(visitor: string, now = Date.now()): number {
  if (visitors.size > 5000) for (const [key, times] of visitors) if (now - times[times.length - 1] > DAY) visitors.delete(key);
  if (visitors.size > 20_000) visitors.clear();
  const times = (visitors.get(visitor) ?? []).filter((time) => now - time < DAY);
  const recent = times.filter((time) => now - time < MINUTE);
  if (times.length >= PER_DAY) return Math.ceil((times[0] + DAY - now) / 1000);
  if (recent.length >= PER_MINUTE) return Math.ceil((recent[0] + MINUTE - now) / 1000);
  visitors.set(visitor, [...times, now]);
  return 0;
}
