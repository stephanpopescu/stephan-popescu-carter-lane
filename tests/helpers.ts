import { simulate } from "../generator/simulate.ts";
import { buildModel, type Model } from "../src/lib/calculations.ts";
import type { Dataset } from "../src/data/types.ts";
let cache: { ds: Dataset; m: Model } | null = null;
export function world(): { ds: Dataset; m: Model } {
  if (!cache) { const { all } = simulate(); cache = { ds: all, m: buildModel(all) }; }
  return cache;
}
