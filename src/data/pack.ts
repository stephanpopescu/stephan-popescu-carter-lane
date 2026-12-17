// Column packing. Leads and touches are the big tables. Times sit on the 5 minute slot and are stored relative to the lead's creation in slots.
import type { Dataset, Lead, Touch } from "./types.ts";

const LEAD_REL = ["tFirst", "tQual", "tBook", "apptAt", "tAssign", "tAccept", "tReject", "tSign", "tClose", "tNurture", "tLost"] as const;
const LEAD_PLAIN = ["bs", "nb", "src", "camp", "page", "self", "score", "value", "rep", "agent", "attempts", "held", "rejectReason", "fbQ", "fbOutcome", "fbReason", "commission", "lostReason", "evt", "drop", "existing"] as const;
export interface PackedLeads { n: number; created: number[]; cols: Record<string, number[]> }
export interface PackedTouches { n: number; lead: number[]; ch: number[]; camp: number[]; back: number[]; kind: number[] }

export function packLeads(leads: Lead[]): PackedLeads {
  const cols: Record<string, number[]> = {};
  for (const k of LEAD_PLAIN) cols[k] = leads.map((l) => l[k] as number);
  for (const k of LEAD_REL) cols[k] = leads.map((l) => (l[k] < 0 ? -1 : (l[k] - l.created) / 5));
  const created: number[] = []; let prev = 0;
  for (const l of leads) { created.push((l.created - prev) / 5); prev = l.created; }
  return { n: leads.length, created, cols };
}
export function unpackLeads(p: PackedLeads): Lead[] {
  const out: Lead[] = []; let t = 0;
  for (let i = 0; i < p.n; i++) {
    t += p.created[i] * 5;
    const l: Record<string, number | string> = { i, id: `ld-${String(i + 1).padStart(5, "0")}`, created: t };
    for (const k of LEAD_PLAIN) l[k] = p.cols[k][i];
    for (const k of LEAD_REL) { const v = p.cols[k][i]; l[k] = v < 0 ? -1 : v * 5 + t; }
    out.push(l as unknown as Lead);
  }
  return out;
}
export function packTouches(touches: Touch[], leads: Lead[]): PackedTouches {
  const sorted = [...touches].sort((a, b) => a.lead - b.lead || a.t - b.t);
  return { n: sorted.length, lead: sorted.map((t) => t.lead), ch: sorted.map((t) => t.ch), camp: sorted.map((t) => t.camp), back: sorted.map((t) => (leads[t.lead].created - t.t) / 5), kind: sorted.map((t) => t.kind) };
}
export function unpackTouches(p: PackedTouches, leads: Lead[]): Touch[] {
  const out: Touch[] = [];
  for (let i = 0; i < p.n; i++) out.push({ lead: p.lead[i], ch: p.ch[i], camp: p.camp[i], t: leads[p.lead[i]].created - p.back[i] * 5, kind: p.kind[i] });
  return out;
}
export type Core = Omit<Dataset, "leads" | "touches">;
export function splitDataset(ds: Dataset): { core: Core; leads: PackedLeads; touches: PackedTouches } {
  const { leads, touches, ...core } = ds;
  return { core, leads: packLeads(leads), touches: packTouches(touches, leads) };
}
export function joinDataset(core: Core, pl: PackedLeads, pt: PackedTouches): Dataset {
  const leads = unpackLeads(pl);
  return { ...core, leads, touches: unpackTouches(pt, leads) };
}
