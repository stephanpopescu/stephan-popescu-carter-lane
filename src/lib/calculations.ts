// The central calculation layer. Pages never recompute a metric. Every KPI is a sum of rows from the dataset.
import type { Dataset, Lead, Touch } from "../data/types.ts";
import { AGENTS, CHANNELS, CH, NEIGHBOURHOODS, REPS } from "../data/entities.ts";
import { DAY, daysInMonthKey, monthKey, fromIso, CUTOFF } from "./time.ts";
import { INSIDE_SALES_MONTHLY, SHARED_ALLOCATION_MONTHLY, budgetFor } from "../config/assumptions.ts";
import { credit, type View } from "./attribution.ts";

export interface Model {
  ds: Dataset; asOf: number; touchesByLead: Touch[][]; campCh: number[]; campNb: number[];
}
export function buildModel(ds: Dataset): Model {
  const touchesByLead: Touch[][] = ds.leads.map(() => []);
  for (const t of ds.touches) touchesByLead[t.lead].push(t);
  return { ds, asOf: ds.meta.cutoff, touchesByLead, campCh: ds.campaigns.map((c) => c.ch), campNb: ds.campaigns.map((c) => c.nb) };
}

export interface Filter { from: number; to: number; bs?: 0 | 1 | null; nbs?: number[] | null; chs?: number[] | null }
export const FULL: Filter = { from: 0, to: CUTOFF };
export function lastDays(days: number, asOf = CUTOFF): Filter { return { from: asOf - days * DAY, to: asOf }; }
export function previousPeriod(f: Filter): Filter { const len = f.to - f.from; return { ...f, from: f.from - len, to: f.from }; }

export function select(m: Model, f: Filter): Lead[] {
  const nbs = f.nbs && f.nbs.length ? new Set(f.nbs) : null; const chs = f.chs && f.chs.length ? new Set(f.chs) : null;
  return m.ds.leads.filter((l) => l.created >= f.from && l.created < f.to && (f.bs == null || l.bs === f.bs) && (!nbs || nbs.has(l.nb)) && (!chs || chs.has(l.src)));
}

export const STAGES = ["new", "contacted", "qualified", "booked", "held", "accepted", "signed", "closed"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABELS: Record<Stage, string> = { new: "New lead", contacted: "Contacted", qualified: "Qualified", booked: "Appointment booked", held: "Appointment held", accepted: "Agent accepted", signed: "Signed client", closed: "Closed transaction" };
/** Typical lag in days from the previous stage. A lead younger than this cannot yet be counted as lost at the next stage. */
export const STAGE_LAG_DAYS: Record<Stage, number> = { new: 0, contacted: 2, qualified: 5, booked: 6, held: 14, accepted: 18, signed: 60, closed: 150 };

export function reached(l: Lead, s: Stage): boolean {
  switch (s) {
    case "new": return true; case "contacted": return l.tFirst >= 0; case "qualified": return l.tQual >= 0; case "booked": return l.tBook >= 0;
    case "held": return l.held === 1; case "accepted": return l.tAccept >= 0; case "signed": return l.tSign >= 0; case "closed": return l.tClose >= 0;
  }
}
export function stageTime(l: Lead, s: Stage): number {
  switch (s) {
    case "new": return l.created; case "contacted": return l.tFirst; case "qualified": return l.tQual; case "booked": return l.tBook;
    case "held": return l.held === 1 ? l.apptAt : -1; case "accepted": return l.tAccept; case "signed": return l.tSign; case "closed": return l.tClose;
  }
}
export function counts(leads: Lead[]): Record<Stage, number> {
  const c = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const l of leads) for (const s of STAGES) if (reached(l, s)) c[s]++;
  return c;
}
export interface FunnelRow { stage: Stage; label: string; count: number; fromPrev: number | null; matureN: number; matureRate: number | null; small: boolean }
/** Funnel with cohort-dated conversion. matureRate uses only leads old enough to have reached the stage, so open leads are never counted as lost. */
export function funnel(m: Model, f: Filter): FunnelRow[] {
  const leads = select(m, f); const c = counts(leads);
  return STAGES.map((s, i) => {
    if (i === 0) return { stage: s, label: STAGE_LABELS[s], count: c[s], fromPrev: null, matureN: leads.length, matureRate: null, small: false };
    const prev = STAGES[i - 1];
    const base = leads.filter((l) => reached(l, prev) && stageTime(l, prev) + STAGE_LAG_DAYS[s] * DAY <= m.asOf);
    const num = base.filter((l) => reached(l, s)).length;
    return { stage: s, label: STAGE_LABELS[s], count: c[s], fromPrev: c[prev] ? c[s] / c[prev] : null, matureN: base.length, matureRate: base.length ? num / base.length : null, small: base.length < 30 };
  });
}

import { MIN_SAMPLE } from "./stats.ts";
export { MIN_SAMPLE };

// ---------------------------------------------------------------- spend
export interface SpendOpts { chs?: number[] | null; nbs?: number[] | null; camps?: number[] | null }
/** Spend in [from,to), prorating each monthly row by days. Monthly rows are spread evenly over the month. */
export function spendIn(m: Model, from: number, to: number, o: SpendOpts = {}): number {
  const chs = o.chs && o.chs.length ? new Set(o.chs) : null; const nbs = o.nbs && o.nbs.length ? new Set(o.nbs) : null; const camps = o.camps ? new Set(o.camps) : null;
  let sum = 0;
  for (const r of m.ds.spend) {
    if (chs && !chs.has(m.campCh[r.camp])) continue;
    if (nbs && !nbs.has(m.campNb[r.camp])) continue;
    if (camps && !camps.has(r.camp)) continue;
    const ms = fromIso(r.month + "-01"); const me = Math.min(ms + daysInMonthKey(r.month) * DAY, CUTOFF); // the last row is month to date
    const a = Math.max(from, ms), b = Math.min(to, me);
    if (b > a) sum += (r.spend * (b - a)) / (me - ms);
  }
  return sum;
}
export function insideSalesCost(from: number, to: number): number {
  const a = Math.max(0, from), b = Math.min(CUTOFF, to); if (b <= a) return 0;
  return (INSIDE_SALES_MONTHLY * 12 * (b - a)) / DAY / 365;
}
/** Shared allocated cost (team time, CRM platform) per channel in the period. */
export function sharedAllocation(chId: string, from: number, to: number): number {
  const a = Math.max(0, from), b = Math.min(CUTOFF, to); if (b <= a || !SHARED_ALLOCATION_MONTHLY[chId]) return 0;
  return (SHARED_ALLOCATION_MONTHLY[chId] * 12 * (b - a)) / DAY / 365;
}
export function budgetIn(chId: string, from: number, to: number): number {
  let sum = 0;
  for (let t = Math.floor(from / DAY) * DAY; t < to; t += DAY) { const k = monthKey(t); sum += budgetFor(chId, k) / daysInMonthKey(k); }
  return sum;
}

// ---------------------------------------------------------------- channel table
export interface ChannelRow {
  ch: number; id: string; name: string; spend: number; impressions: number; clicks: number; leads: number; qualified: number; booked: number; held: number; signed: number;
  allocated: number; insideSales: number; budget: number; pacing: number | null;
  cpl: number | null; cpql: number | null; costPerAppt: number | null; paidCac: number | null; fullCac: number | null; convRate: number | null; qualRate: number | null; bookRate: number | null;
}
const div = (a: number, b: number) => (b > 0 ? a / b : null);
export function channelTable(m: Model, f: Filter): ChannelRow[] {
  const leads = select(m, { ...f, chs: null });
  // Spend is booked by campaign, not by buyer or seller, so a Buyer or Seller filter takes the matching share of each channel's leads. A neighbourhood filter takes the matching share of the inside sales pool.
  const wide = f.bs != null ? select(m, { ...f, chs: null, bs: null }) : leads; const allInPeriod = select(m, { ...f, chs: null, nbs: null, bs: null }).length || 1;
  const insideTotal = insideSalesCost(f.from, f.to) * (wide.length / allInPeriod);
  return CHANNELS.map((c, ci) => {
    const ls = leads.filter((l) => l.src === ci);
    const chWide = wide.filter((l) => l.src === ci).length; const bsShare = f.bs == null ? 1 : chWide ? ls.length / chWide : leads.length / Math.max(1, wide.length);
    const spend = spendIn(m, f.from, f.to, { chs: [ci], nbs: f.nbs }) * bsShare;
    let imps = 0, clicks = 0;
    for (const r of m.ds.spend) if (m.campCh[r.camp] === ci && (!f.nbs || !f.nbs.length || f.nbs.includes(m.campNb[r.camp]))) { const ms = fromIso(r.month + "-01"); const me = Math.min(ms + daysInMonthKey(r.month) * DAY, CUTOFF); const a = Math.max(f.from, ms), b = Math.min(f.to, me); if (b > a) { imps += (r.impressions * (b - a)) / (me - ms); clicks += (r.clicks * (b - a)) / (me - ms); } }
    const cnt = counts(ls);
    const allocated = sharedAllocation(c.id, f.from, f.to) * bsShare;
    const insideSales = insideTotal * (ls.length / Math.max(1, wide.length));
    const budget = budgetIn(c.id, f.from, f.to);
    return { ch: ci, id: c.id, name: c.name, spend, impressions: imps, clicks, leads: ls.length, qualified: cnt.qualified, booked: cnt.booked, held: cnt.held, signed: cnt.signed, allocated, insideSales, budget, pacing: div(spend, budget),
      cpl: div(spend, ls.length), cpql: div(spend, cnt.qualified), costPerAppt: div(spend, cnt.booked), paidCac: div(spend, cnt.signed), fullCac: div(spend + allocated + insideSales, cnt.signed), convRate: div(cnt.signed, ls.length), qualRate: div(cnt.qualified, ls.length), bookRate: div(cnt.booked, cnt.qualified) };
  });
}
export function totals(rows: ChannelRow[]) {
  const t = rows.reduce((a, r) => ({ spend: a.spend + r.spend, leads: a.leads + r.leads, qualified: a.qualified + r.qualified, booked: a.booked + r.booked, held: a.held + r.held, signed: a.signed + r.signed, allocated: a.allocated + r.allocated, insideSales: a.insideSales + r.insideSales, budget: a.budget + r.budget }), { spend: 0, leads: 0, qualified: 0, booked: 0, held: 0, signed: 0, allocated: 0, insideSales: 0, budget: 0 });
  return { ...t, paidCac: div(t.spend, t.signed), fullCac: div(t.spend + t.allocated + t.insideSales, t.signed) };
}

// ---------------------------------------------------------------- attribution over a lead selection
export function attributionBy(m: Model, leads: Lead[], view: View, measure: "leads" | "qualified" | "signed"): number[] {
  const n = view === "self" ? 10 : CHANNELS.length; const out = new Array(n).fill(0);
  for (const l of leads) {
    if (measure === "qualified" && l.tQual < 0) continue;
    if (measure === "signed" && l.tSign < 0) continue;
    for (const [b, w] of credit(l, m.touchesByLead[l.i], view)) out[b] += w;
  }
  return out;
}

// ---------------------------------------------------------------- speed and operations
export function median(xs: number[]): number | null { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
/** Business-clock response time in minutes. Events and open-house follow-ups are included in the lead counts but reported by channel. */
export function responseMinutes(l: Lead): number | null {
  if (l.tFirst < 0) return null;
  const h = Math.floor(((l.created % DAY) + DAY) % DAY / 60); const base = l.created - (((l.created % DAY) + DAY) % DAY);
  const q = h >= 8 && h < 20 ? l.created : h < 8 ? base + 8 * 60 : base + DAY + 8 * 60;
  return Math.max(0, l.tFirst - q);
}
export interface OpsStats { leads: number; contacted: number; contactRate: number | null; medianResponse: number | null; withinSla: number | null; qualified: number; qualRate: number | null; booked: number; held: number; attendance: number | null; accepted: number; acceptRate: number | null; signed: number }
export function opsStats(leads: Lead[], slaMin = 15): OpsStats {
  const c = counts(leads); const rs = leads.map(responseMinutes).filter((x): x is number => x != null);
  return { leads: leads.length, contacted: c.contacted, contactRate: div(c.contacted, leads.length), medianResponse: median(rs), withinSla: rs.length ? rs.filter((x) => x <= slaMin).length / rs.length : null, qualified: c.qualified, qualRate: div(c.qualified, leads.length), booked: c.booked, held: c.held, attendance: div(c.held, c.booked), accepted: c.accepted, acceptRate: div(c.accepted, c.held), signed: c.signed };
}
export function repScorecard(m: Model, f: Filter, slaMin = 15) {
  const leads = select(m, f);
  return REPS.map((r, i) => ({ rep: i, name: r.name, ...opsStats(leads.filter((l) => l.rep === i), slaMin), attempts: leads.filter((l) => l.rep === i).reduce((a, l) => a + l.attempts, 0) }));
}
export function agentScorecard(m: Model, f: Filter) {
  const leads = select(m, f).filter((l) => l.agent >= 0);
  return AGENTS.map((a, i) => { const ls = leads.filter((l) => l.agent === i); const c = counts(ls); const open = ls.filter((l) => l.tQual >= 0 && l.tSign < 0 && l.tLost < 0 && l.tNurture < 0 && l.tReject < 0).length; return { agent: i, name: a.name, received: ls.length, booked: c.booked, held: c.held, accepted: c.accepted, signed: c.signed, closed: c.closed, convRate: div(c.signed, ls.length), openPipeline: open, slots: a.slots }; });
}
export function neighbourhoodTable(m: Model, f: Filter) {
  const leads = select(m, f);
  return NEIGHBOURHOODS.map((n, i) => { const ls = leads.filter((l) => l.nb === i); const c = counts(ls); const sp = spendIn(m, f.from, f.to, { nbs: [i] }); return { nb: i, name: n.name, leads: ls.length, qualified: c.qualified, buyers: ls.filter((l) => l.bs === 0).length, sellers: ls.filter((l) => l.bs === 1).length, booked: c.booked, signed: c.signed, spend: sp, qualToAppt: div(c.booked, c.qualified), paidCac: div(sp, c.signed) }; });
}

// ---------------------------------------------------------------- status
export type Status = "new" | "awaiting_contact" | "contacted" | "qualified" | "appointment_booked" | "appointment_held" | "handed_to_agent" | "signed" | "nurture" | "lost";
export const STATUS_LABELS: Record<Status, string> = { new: "New", awaiting_contact: "Awaiting contact", contacted: "Contacted", qualified: "Qualified", appointment_booked: "Appointment booked", appointment_held: "Appointment held", handed_to_agent: "Handed to agent", signed: "Signed client", nurture: "Nurture", lost: "Lost" };
export function statusOf(l: Lead, asOf = CUTOFF): Status {
  if (l.tSign >= 0) return "signed";
  if (l.tLost >= 0) return "lost";
  if (l.tNurture >= 0) return "nurture";
  if (l.tAccept >= 0) return "handed_to_agent";
  if (l.held === 1) return "appointment_held";
  if (l.tBook >= 0) return "appointment_booked";
  if (l.tQual >= 0) return "qualified";
  if (l.tFirst >= 0) return "contacted";
  return asOf - l.created < 2 * 60 ? "new" : "awaiting_contact";
}
