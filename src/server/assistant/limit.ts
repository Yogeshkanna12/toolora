const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** A recording is sent in pieces of a minute, a document page by page. */
const PER_MINUTE = { text: 10, image: 20, audio: 30 };
/** Of the 10,000 "neurons" a day that all visitors share, so that nobody uses up everything. See `costOf`. */
const PER_DAY = 2500;

const visitors = new Map<string, { time: number; cost: number; kind: keyof typeof PER_MINUTE }[]>();

/**
 * Seconds to wait, or 0 when the request may go ahead.
 *
 * Addresses are held in memory only, never stored or logged. Each server
 * instance counts for itself, so this stops a runaway page, not a determined
 * attacker. The real ceiling is the free plan of the provider, which then refuses.
 * People in one school or office often share an address, and then this limit too.
 */
export function waitFor(visitor: string, cost: number, now = Date.now(), kind: keyof typeof PER_MINUTE = "text"): number {
  if (visitors.size > 5000) for (const [key, uses] of visitors) if (now - uses[uses.length - 1].time > DAY) visitors.delete(key);
  if (visitors.size > 20_000) visitors.clear();
  const uses = (visitors.get(visitor) ?? []).filter(({ time }) => now - time < DAY);
  const recent = uses.filter((use) => use.kind === kind && now - use.time < MINUTE);
  if (uses.length && uses.reduce((sum, use) => sum + use.cost, cost) > PER_DAY) return Math.max(3601, Math.ceil((uses[0].time + DAY - now) / 1000));
  if (recent.length >= PER_MINUTE[kind]) return Math.ceil((recent[0].time + MINUTE - now) / 1000);
  visitors.set(visitor, [...uses, { time: now, cost, kind }]);
  return 0;
}
