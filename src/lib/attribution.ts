// Attribution. One signed client belongs to one lead. In every view the credits for a lead sum to exactly 1.
import type { Lead, Touch } from "../data/types.ts";
import { SELF_REPORTED } from "../data/entities.ts";

export type View = "first" | "last" | "assisted" | "self";
export const VIEW_LABELS: Record<View, string> = { first: "First touch", last: "Last touch", assisted: "Assisted (linear)", self: "Self-reported" };

/** Credits for one lead as [bucket, weight] pairs. Buckets are channel indexes, or self-reported source indexes for the self view. */
export function credit(lead: Lead, touches: Touch[], view: View): [number, number][] {
  if (view === "self") return [[lead.self, 1]];
  if (!touches.length) return [[lead.src, 1]];
  if (view === "first") { let f = touches[0]; for (const t of touches) if (t.t < f.t) f = t; return [[f.ch, 1]]; }
  if (view === "last") { let l = touches[0]; for (const t of touches) if (t.t >= l.t) l = t; return [[l.ch, 1]]; }
  const w = 1 / touches.length; const m = new Map<number, number>();
  for (const t of touches) m.set(t.ch, (m.get(t.ch) ?? 0) + w);
  return [...m.entries()];
}
export const SELF_LABELS = SELF_REPORTED as readonly string[];
