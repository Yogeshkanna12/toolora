import { SOUND_RATE, type Range } from "./media";

const STEP = 0.02;

/** Loudness in decibels, fifty times a second. 0 is the loudest a file can hold. */
export function measureLoudness(sound: Float32Array): Float32Array {
  const size = SOUND_RATE * STEP;
  const levels = new Float32Array(Math.ceil(sound.length / size));
  for (let i = 0; i < levels.length; i++) {
    const end = Math.min(sound.length, (i + 1) * size);
    let sum = 0;
    for (let at = i * size; at < end; at++) sum += sound[at] ** 2;
    levels[i] = 10 * Math.log10(sum / Math.max(1, end - i * size) + 1e-10);
  }
  return levels;
}

/** Between the quiet floor and normal speech of this particular recording. */
export function suggestThreshold(levels: Float32Array): number {
  const sorted = [...levels].sort((a, b) => a - b);
  const quiet = Math.max(-75, sorted[Math.floor(sorted.length * 0.05)] ?? -60);
  const loud = sorted[Math.floor(sorted.length * 0.9)] ?? -20;
  return Math.round(Math.min(-25, Math.max(-60, quiet + (loud - quiet) * 0.4)));
}

/**
 * Stretches where `active` stays false for at least `shortest` seconds. A
 * little is left at both ends, so that words are not clipped.
 */
export function findSilences(active: ArrayLike<boolean | number>, step: number, duration: number, shortest: number, margin: number): Range[] {
  const result: Range[] = [];
  let from: number | null = null;
  for (let i = 0; i <= active.length; i++) {
    const quiet = i < active.length && !active[i];
    if (quiet) from ??= i * step;
    else if (from !== null) {
      const to = Math.min(duration, i * step);
      const start = from <= 0.05 ? 0 : from + margin;
      const end = to >= duration - 0.05 ? duration : to - margin;
      if (to - from >= shortest && end - start >= 0.1) result.push({ start, end });
      from = null;
    }
  }
  return result;
}

/** What is left of 0 to `duration` once `removed` is gone. */
export function keepOutside(removed: Range[], duration: number): Range[] {
  const parts: Range[] = [];
  let at = 0;
  for (const { start, end } of [...removed].sort((a, b) => a.start - b.start)) {
    if (start - at > 0.05) parts.push({ start: at, end: start });
    at = Math.max(at, end);
  }
  if (duration - at > 0.05) parts.push({ start: at, end: duration });
  return parts;
}
