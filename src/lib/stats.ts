// Small-sample guard and rate comparison. No page may claim a difference when a cell is below MIN_SAMPLE.
export const MIN_SAMPLE = 30;
export function wilson(k: number, n: number, z = 1.96): { p: number; lo: number; hi: number } {
  if (n <= 0) return { p: 0, lo: 0, hi: 0 };
  const p = k / n; const d = 1 + (z * z) / n; const c = p + (z * z) / (2 * n); const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { p, lo: (c - h) / d, hi: (c + h) / d };
}
export interface RateCompare { diff: number; lo: number; hi: number; verdict: "small sample" | "higher" | "lower" | "no clear difference" }
/** Compare two rates. Below MIN_SAMPLE in either cell the verdict is "small sample" and nothing is claimed. */
export function compareRates(k1: number, n1: number, k2: number, n2: number): RateCompare {
  const a = wilson(k1, n1), b = wilson(k2, n2); const diff = a.p - b.p;
  const se = Math.sqrt((a.p * (1 - a.p)) / Math.max(n1, 1) + (b.p * (1 - b.p)) / Math.max(n2, 1));
  const lo = diff - 1.96 * se, hi = diff + 1.96 * se;
  if (n1 < MIN_SAMPLE || n2 < MIN_SAMPLE) return { diff, lo, hi, verdict: "small sample" };
  return { diff, lo, hi, verdict: lo > 0 ? "higher" : hi < 0 ? "lower" : "no clear difference" };
}
