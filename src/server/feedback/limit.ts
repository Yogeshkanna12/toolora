const MINUTE = 60_000;
/** Enough for somebody who corrects a mistake or a few people who share one address. */
const WINDOWS = [{ span: 10 * MINUTE, most: 5 }, { span: 24 * 60 * MINUTE, most: 20 }];

const visitors = new Map<string, number[]>();

/**
 * Seconds to wait, or 0 when the message may be sent. Addresses are held in
 * memory only. Each server instance counts for itself, so the final ceiling is
 * the daily amount of the email service.
 */
export function waitForFeedback(visitor: string, now = Date.now()): number {
  const day = WINDOWS[1].span;
  if (visitors.size > 5000) for (const [key, times] of visitors) if (now - times[times.length - 1] > day) visitors.delete(key);
  if (visitors.size > 20_000) visitors.clear();
  const times = (visitors.get(visitor) ?? []).filter((time) => now - time < day);
  for (const { span, most } of WINDOWS) {
    const recent = times.filter((time) => now - time < span);
    if (recent.length >= most) return Math.ceil((recent[0] + span - now) / 1000);
  }
  visitors.set(visitor, [...times, now]);
  return 0;
}
