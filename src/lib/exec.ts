// Executive Command Centre calculations. KPI volumes count each event by the date it happened.
// The funnel is cohort-dated: leads created in the period, followed to date. Both are labelled on the page.
import { CUTOFF, DAY, monthKey, monthLabel, monthsBetween } from "./time.ts";
import { budgetIn, channelTable, counts, insideSalesCost, reached, sharedAllocation, spendIn, stageTime, totals, previousPeriod, type Filter, type Model, type Stage } from "./calculations.ts";
import type { Lead } from "../data/types.ts";
import { CHANNELS } from "../data/entities.ts";
import { MONTHLY_TARGETS } from "../config/targets.ts";

export const scopeLeads = (m: Model, f: Filter): Lead[] => {
  const nbs = f.nbs && f.nbs.length ? new Set(f.nbs) : null;
  return m.ds.leads.filter((l) => (f.bs == null || l.bs === f.bs) && (!nbs || nbs.has(l.nb)));
};
export const inRange = (t: number, f: Filter) => t >= f.from && t < f.to;
/** Count leads whose stage event happened in the period. */
export function eventCount(scope: Lead[], s: Stage, f: Filter): number {
  let n = 0; for (const l of scope) if (reached(l, s) && inRange(stageTime(l, s), f)) n++; return n;
}
/** Open opportunities at time t: appointment booked within the last 120 days, no signing, loss, nurture or decline yet. Value is expected commission. */
export function openAt(scope: Lead[], t: number) {
  let n = 0, value = 0;
  for (const l of scope) {
    if (l.tBook < 0 || l.tBook >= t || t - l.tBook > 120 * DAY) continue;
    if ((l.tSign >= 0 && l.tSign < t) || (l.tLost >= 0 && l.tLost < t) || (l.tNurture >= 0 && l.tNurture < t) || (l.tReject >= 0 && l.tReject < t)) continue;
    n++; value += l.value;
  }
  return { n, value };
}
export function costFor(m: Model, f: Filter) {
  const scope = scopeLeads(m, f); const inPeriod = scope.filter((l) => inRange(l.created, f));
  const nbShare = f.nbs && f.nbs.length ? scope.length / m.ds.leads.length : f.bs != null ? scope.length / m.ds.leads.length : 1;
  const noBs = f.bs != null ? scopeLeads(m, { ...f, bs: null }).filter((l) => inRange(l.created, f)).length : inPeriod.length; const bsFrac = f.bs != null ? (noBs ? inPeriod.length / noBs : 0) : 1;
  const spend = spendIn(m, f.from, f.to, { nbs: f.nbs }) * bsFrac;
  const shared = CHANNELS.reduce((a, c) => a + sharedAllocation(c.id, f.from, f.to), 0) * (f.nbs && f.nbs.length ? nbShare : 1) * bsFrac;
  const inside = insideSalesCost(f.from, f.to) * (inPeriod.length ? nbShare : 0);
  return { spend, full: spend + shared + inside, leadsInPeriod: inPeriod.length };
}
export interface Kpi { id: string; label: string; value: number; display: string; target: number; pct: number; prev: number; delta: number | null; good: boolean | null; note?: string; spark: number[]; sub?: string }
const months = (f: Filter) => (f.to - f.from) / (30.4 * DAY);
const delta = (a: number, b: number) => (b > 0 ? a / b - 1 : null);
export function buckets(f: Filter, n = 8): Filter[] {
  const len = (f.to - f.from) / n; return Array.from({ length: n }, (_, i) => ({ ...f, from: Math.round(f.from + i * len), to: Math.round(f.from + (i + 1) * len) }));
}
export function kpis(m: Model, f: Filter): Kpi[] {
  const scope = scopeLeads(m, f); const prevF = previousPeriod(f); const k = months(f);
  const ev = (s: Stage, g: Filter) => eventCount(scope, s, g);
  const spark = (fn: (g: Filter) => number) => buckets(f).map(fn);
  const prevOk = prevF.from >= 0;
  const mk = (id: string, label: string, value: number, prev: number, target: number, sp: number[], higherBetter = true, display?: string, sub?: string): Kpi => {
    const d = prevOk ? delta(value, prev) : null; return { id, label, value, display: display ?? Math.round(value).toLocaleString("en-CA"), target, pct: target > 0 ? value / target : 0, prev, delta: d, good: d == null ? null : higherBetter ? d >= 0 : d <= 0, spark: sp, sub };
  };
  const T = MONTHLY_TARGETS;
  const cur = costFor(m, f), prv = costFor(m, prevF);
  const signed = ev("signed", f), signedPrev = ev("signed", prevF);
  const cps = signed ? cur.full / signed : 0, cpsPrev = signedPrev ? prv.full / signedPrev : 0;
  const paidCps = signed ? cur.spend / signed : 0;
  const op = openAt(scope, f.to), opPrev = openAt(scope, prevF.to);
  const money = (x: number) => "$" + Math.round(x).toLocaleString("en-CA");
  return [
    mk("leads", "Total leads", ev("new", f), ev("new", prevF), T.leads * k, spark((g) => ev("new", g))),
    mk("qualified", "Qualified leads", ev("qualified", f), ev("qualified", prevF), T.qualified * k, spark((g) => ev("qualified", g))),
    mk("booked", "Appointments booked", ev("booked", f), ev("booked", prevF), T.booked * k, spark((g) => ev("booked", g))),
    mk("held", "Appointments held", ev("held", f), ev("held", prevF), T.held * k, spark((g) => ev("held", g))),
    mk("signed", "Signed clients", signed, signedPrev, T.signed * k, spark((g) => ev("signed", g))),
    mk("cps", "Cost per signed client", cps, cpsPrev, T.fullCac, spark((g) => { const s = ev("signed", g); return s ? costFor(m, g).full / s : 0; }), false, signed ? money(cps) : "n/a", signed ? `Fully loaded. Marketing spend only: ${money(paidCps)}` : "No signed clients in this period"),
    mk("spend", "Total marketing investment", cur.spend, prv.spend, budgetFor(m, f), spark((g) => costFor(m, g).spend), true, money(cur.spend), "Paid media and event spend, against budget"),
    mk("pipeline", "Acquisition pipeline", op.value, opPrev.value, T.pipelineValue, spark((g) => openAt(scope, g.to).value), true, money(op.value), `${op.n.toLocaleString("en-CA")} open opportunities after a booked appointment, expected commission`),
  ];
}
/** Budget for the period. With a neighbourhood or buyer/seller filter it is scaled by that scope's share of leads. */
export function budgetFor(m: Model, f: Filter): number {
  const total = CHANNELS.reduce((a, c) => a + budgetIn(c.id, f.from, f.to), 0);
  const all = m.ds.leads.filter((l) => inRange(l.created, f)).length;
  const part = scopeLeads(m, f).filter((l) => inRange(l.created, f)).length;
  return all ? total * (part / all) : total;
}
export function funnelCohort(m: Model, f: Filter) {
  const ls = scopeLeads(m, f).filter((l) => inRange(l.created, f)); return { leads: ls, c: counts(ls) };
}
export function monthlySeries(m: Model, f: Filter) {
  const scope = scopeLeads(m, { from: 0, to: CUTOFF, bs: f.bs, nbs: f.nbs });
  const keys = m.ds.meta.months.filter((k) => k >= "2026-01"); // Dec 2025 is dropped: leads from before the data window are not shipped, so its signed counts run low
  return keys.map((k) => {
    const from = monthStart(k), to = Math.min(monthStart(nextKey(k)), CUTOFF);
    const g: Filter = { from, to, bs: f.bs, nbs: f.nbs };
    const c = costFor(m, g); const signed = eventCount(scope, "signed", g);
    const budget = CHANNELS.reduce((a, ch) => a + budgetIn(ch.id, from, to), 0);
    return { key: k, label: monthLabel(k), leads: eventCount(scope, "new", g), signed, spend: c.spend, full: c.full, paidCac: signed ? c.spend / signed : null, fullCac: signed ? c.full / signed : null, partial: to < monthStart(nextKey(k)), budget };
  });
}
import { fromIso } from "./time.ts";
export const monthStart = (k: string) => fromIso(k + "-01");
export const nextKey = (k: string) => { const y = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7)); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
export { monthKey, monthsBetween, channelTable, totals };

/** Pipeline forecast from the data's own history. For each open opportunity, the chance of signing within h more days
 *  is the share of older opportunities at the same age (30 day bands) that were unresolved then and signed within h days. */
export function forecast(m: Model, scope: Lead[], asOf = CUTOFF) {
  const hist = m.ds.leads.filter((l) => l.tBook >= 0 && l.tBook <= asOf - 240 * DAY);
  const band = (a: number) => Math.min(3, Math.floor(a / (30 * DAY)));
  const H = [14, 30, 60];
  const rate: number[][] = [0, 1, 2, 3].map(() => H.map(() => 0));
  for (let b = 0; b < 4; b++) {
    const a0 = b * 30 * DAY + 15 * DAY; // evaluate at the middle of the band
    const alive = hist.filter((l) => { const t = l.tBook + a0; const end = [l.tSign, l.tLost, l.tNurture, l.tReject].filter((x) => x >= 0); return !end.some((x) => x < t); });
    H.forEach((h, k) => { const hit = alive.filter((l) => l.tSign >= 0 && l.tSign >= l.tBook + a0 && l.tSign < l.tBook + a0 + h * DAY).length; rate[b][k] = alive.length ? hit / alive.length : 0; });
  }
  const out = H.map(() => ({ signings: 0, value: 0 }));
  let open = 0;
  for (const l of scope) {
    if (l.tBook < 0 || l.tBook >= asOf || asOf - l.tBook > 120 * DAY) continue;
    if ([l.tSign, l.tLost, l.tNurture, l.tReject].some((x) => x >= 0 && x < asOf)) continue;
    open++; const b = band(asOf - l.tBook);
    H.forEach((_, k) => { out[k].signings += rate[b][k]; out[k].value += rate[b][k] * l.value; });
  }
  return { open, horizons: H.map((h, k) => ({ days: h, ...out[k] })) };
}
