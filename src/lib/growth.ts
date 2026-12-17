// Pure logic for Neighbourhood Intelligence and Geographic Expansion. Every number is a sum or ratio over the synthetic dataset.
import { AGENTS, CH, NB, NEIGHBOURHOODS } from "../data/entities.ts";
import { counts, previousPeriod, select, spendIn, type Filter, type Model } from "./calculations.ts";
import { agentLoads } from "./leadops.ts";
import { s2NeighbourhoodGap, s5LandingPage, s6Demand, s7Seller, s11Launch, launchStats } from "../engine/scenarios.ts";
import { MIN_SAMPLE } from "./stats.ts";
import { relationshipEconomics } from "./marketing.ts";
import { CUTOFF, DAY, fromIso, isoDate, monthKey } from "./time.ts";

const div = (a: number, b: number) => (b > 0 ? a / b : null);
const money = (n: number | null) => (n == null ? "n/a" : "$" + Math.round(n).toLocaleString("en-CA"));
const PAID = [CH.paid_search, CH.paid_social, CH.retargeting];

// ------------------------------------------------------------------ per-neighbourhood metrics
export interface NbRow {
  nb: number; name: string; group: "established" | "expansion"; leads: number; qualified: number; buyers: number; sellers: number; booked: number; signed: number; spend: number;
  costPerSigned: number | null; organicLeads: number; organicShare: number | null; organicSigned: number; referralLeads: number; referralShare: number | null; referralSigned: number; paidSigned: number;
  matureLeads: number; matureSigned: number; signedConv: number | null; qualToAppt: number | null;
}
export function nbMetrics(m: Model, f: Filter): NbRow[] {
  const all = select(m, { ...f, nbs: null });
  return NEIGHBOURHOODS.map((n, i) => {
    const ls = all.filter((l) => l.nb === i); const c = counts(ls); const spend = spendIn(m, f.from, f.to, { nbs: [i] });
    const org = ls.filter((l) => l.src === CH.organic); const ref = ls.filter((l) => l.src === CH.referral || l.src === CH.repeat);
    const mature = m.ds.leads.filter((l) => l.nb === i && CUTOFF - l.created >= 90 * DAY && (f.bs == null || l.bs === f.bs));
    return {
      nb: i, name: n.name, group: n.group, leads: ls.length, qualified: c.qualified, buyers: ls.filter((l) => l.bs === 0).length, sellers: ls.filter((l) => l.bs === 1).length, booked: c.booked, signed: c.signed, spend,
      costPerSigned: div(spend, c.signed), organicLeads: org.length, organicShare: div(org.length, ls.length), organicSigned: org.filter((l) => l.tSign >= 0).length,
      referralLeads: ref.length, referralShare: div(ref.length, ls.length), referralSigned: ref.filter((l) => l.tSign >= 0).length, paidSigned: ls.filter((l) => PAID.includes(l.src) && l.tSign >= 0).length,
      matureLeads: mature.length, matureSigned: mature.filter((l) => l.tSign >= 0).length, signedConv: mature.length >= MIN_SAMPLE ? div(mature.filter((l) => l.tSign >= 0).length, mature.length) : null, qualToAppt: div(c.booked, c.qualified),
    };
  });
}

// ------------------------------------------------------------------ opportunity score
export const FACTORS = [
  { key: "growth", label: "Lead growth", how: "Leads in the period against the previous period of the same length." },
  { key: "qualified", label: "Qualified demand", how: "Qualified leads in the period." },
  { key: "appt", label: "Appointment conversion", how: "Appointments booked per qualified lead. Neutral when fewer than 30 qualified leads." },
  { key: "search", label: "Local search performance", how: "Organic site visits as a share of local search demand, last three full months." },
  { key: "cost", label: "Cost per signed client", how: "Marketing spend on neighbourhood campaigns per signed client. Lower scores higher. Neutral when fewer than 3 signed clients." },
  { key: "capacity", label: "Agent capacity", how: "Open accept slots across the agents who cover the neighbourhood." },
  { key: "brand", label: "Existing brand presence", how: "Share of leads that come from referrals and repeat clients." },
] as const;
export type FactorKey = (typeof FACTORS)[number]["key"];
export const DEFAULT_WEIGHTS: Record<FactorKey, number> = { growth: 20, qualified: 15, appt: 15, search: 15, cost: 15, capacity: 10, brand: 10 };

export function freeSlots(m: Model): number[] {
  const loads = agentLoads(m); const out = NEIGHBOURHOODS.map(() => 0);
  AGENTS.forEach((a, i) => { const free = Math.max(0, a.slots - loads[i]); a.nbs.forEach((n) => { out[n] += free / a.nbs.length; }); });
  return out;
}
export function searchCapture(m: Model, nb: number): number | null {
  const months = m.ds.meta.months.filter((k) => k < "2026-12").slice(-3); const rows = m.ds.searchMonths.filter((s) => s.nb === nb && months.includes(s.month));
  return div(rows.reduce((a, s) => a + s.visits, 0), rows.reduce((a, s) => a + s.demand, 0));
}
export function searchGrowth(m: Model, nb: number): number | null {
  const months = m.ds.meta.months.filter((k) => k < "2026-12"); const at = (k: string) => m.ds.searchMonths.find((s) => s.nb === nb && s.month === k)?.demand ?? 0;
  const last = months[months.length - 1], base = months[months.length - 7]; const d = div(at(last), at(base)); return d == null ? null : d - 1;
}
export interface ScoreRow { nb: number; name: string; raw: Record<FactorKey, number | null>; part: Record<FactorKey, number>; score: number }
export function opportunity(m: Model, f: Filter, weights: Record<FactorKey, number> = DEFAULT_WEIGHTS): ScoreRow[] {
  const rows = nbMetrics(m, f); const prev = nbMetrics(m, previousPeriod(f)); const free = freeSlots(m);
  const raw = rows.map((r, i): Record<FactorKey, number | null> => ({
    growth: prev[i].leads >= MIN_SAMPLE ? r.leads / prev[i].leads - 1 : null, qualified: r.qualified, appt: r.qualified >= MIN_SAMPLE ? r.qualToAppt : null,
    search: searchCapture(m, i), cost: r.signed >= 3 ? r.costPerSigned : null, capacity: free[i], brand: r.referralShare,
  }));
  // Min-max across the neighbourhoods to 0 to 100. A missing value takes the middle score so a thin sample cannot win or lose the ranking.
  const part = {} as Record<FactorKey, number[]>;
  for (const fc of FACTORS) {
    const vals = raw.map((x) => x[fc.key]).filter((v): v is number => v != null); const lo = Math.min(...vals), hi = Math.max(...vals);
    part[fc.key] = raw.map((x) => { const v = x[fc.key]; if (v == null || hi === lo) return 50; const s = ((v - lo) / (hi - lo)) * 100; return fc.key === "cost" ? 100 - s : s; });
  }
  const wsum = FACTORS.reduce((a, fc) => a + Math.max(0, weights[fc.key]), 0) || 1;
  return rows.map((r, i) => {
    const p = {} as Record<FactorKey, number>; for (const fc of FACTORS) p[fc.key] = part[fc.key][i];
    return { nb: i, name: r.name, raw: raw[i], part: p, score: FACTORS.reduce((a, fc) => a + Math.max(0, weights[fc.key]) * p[fc.key], 0) / wsum };
  });
}

// ------------------------------------------------------------------ ranking and comparison
export const RANKINGS = [
  { key: "leads", label: "Lead generation", unit: "leads", higher: true, get: (r: NbRow) => r.leads },
  { key: "conv", label: "Signed-client conversion", unit: "of leads older than 90 days", higher: true, get: (r: NbRow) => r.signedConv },
  { key: "cost", label: "Acquisition cost", unit: "marketing spend per signed client", higher: false, get: (r: NbRow) => (r.signed >= 3 ? r.costPerSigned : null) },
  { key: "organic", label: "Organic performance", unit: "organic leads", higher: true, get: (r: NbRow) => r.organicLeads },
  { key: "referral", label: "Referral contribution", unit: "referral and repeat leads", higher: true, get: (r: NbRow) => r.referralLeads },
] as const;
export function rank(rows: NbRow[], key: (typeof RANKINGS)[number]["key"]) {
  const d = RANKINGS.find((x) => x.key === key)!; const vals = rows.map((r) => ({ nb: r.nb, name: r.name, v: d.get(r) }));
  const ok = vals.filter((x) => x.v != null).sort((a, b) => (d.higher ? (b.v as number) - (a.v as number) : (a.v as number) - (b.v as number)));
  return [...ok.map((x, i) => ({ ...x, rank: i + 1 })), ...vals.filter((x) => x.v == null).map((x) => ({ ...x, rank: null as number | null }))];
}
export const COMPARE_ROWS: { key: string; label: string; get: (r: NbRow, s: ScoreRow) => number | null; kind: "n" | "pct" | "money" | "score"; higher: boolean | null }[] = [
  { key: "score", label: "Opportunity index", get: (_r, s) => s.score, kind: "score", higher: true },
  { key: "leads", label: "Total leads", get: (r) => r.leads, kind: "n", higher: true },
  { key: "qualified", label: "Qualified leads", get: (r) => r.qualified, kind: "n", higher: true },
  { key: "buyers", label: "Buyer leads", get: (r) => r.buyers, kind: "n", higher: null },
  { key: "sellers", label: "Seller leads", get: (r) => r.sellers, kind: "n", higher: null },
  { key: "booked", label: "Appointments", get: (r) => r.booked, kind: "n", higher: true },
  { key: "signed", label: "Signed clients", get: (r) => r.signed, kind: "n", higher: true },
  { key: "spend", label: "Marketing spend", get: (r) => r.spend, kind: "money", higher: null },
  { key: "cps", label: "Cost per signed client", get: (r) => (r.signed >= 3 ? r.costPerSigned : null), kind: "money", higher: false },
  { key: "conv", label: "Signed conversion, leads older than 90 days", get: (r) => r.signedConv, kind: "pct", higher: true },
  { key: "organic", label: "Organic search share of leads", get: (r) => r.organicShare, kind: "pct", higher: true },
  { key: "referral", label: "Referral and repeat share of leads", get: (r) => r.referralShare, kind: "pct", higher: true },
];

// ------------------------------------------------------------------ commentary
export interface Comment { id: string; theme: string; headline: string; detail: string; check: string; nbs: number[]; fired: boolean }
export function commentary(m: Model, f: Filter): Comment[] {
  const rows = nbMetrics(m, f); const out: Comment[] = [];
  const s6 = s6Demand(m).filter((x) => x.fired); const growth = NEIGHBOURHOODS.map((_, i) => ({ nb: i, g: searchGrowth(m, i) ?? 0, cap: searchCapture(m, i) ?? 0 })).sort((a, b) => b.g - a.g);
  const d = s6.length ? s6.map((x) => NB[x.entity]) : [growth[0].nb];
  out.push({
    id: "demand", theme: "Rising search demand, low enquiry capture", fired: s6.length > 0,
    headline: s6.length ? `${d.map((i) => NEIGHBOURHOODS[i].name).join(" and ")}: local search demand is rising faster than organic enquiries` : `No area shows demand outrunning enquiries this period. ${NEIGHBOURHOODS[d[0]].name} has the fastest search growth`,
    detail: d.map((i) => { const x = s6.find((y) => NB[y.entity] === i); return x ? `${NEIGHBOURHOODS[i].name}: ${x.detail}.` : `${NEIGHBOURHOODS[i].name}: search demand ${((growth.find((g) => g.nb === i)!.g) * 100).toFixed(0)}% over six months.`; }).join(" "),
    check: "Check the neighbourhood landing page, the top local keywords and the enquiry form before adding paid spend.", nbs: d,
  });
  const s7 = s7Seller(m).filter((x) => x.fired); const sellerRank = rows.map((r) => ({ nb: r.nb, v: r.sellers })).sort((a, b) => b.v - a.v);
  const d7 = s7.length ? s7.map((x) => NB[x.entity]) : [sellerRank[0].nb];
  out.push({
    id: "seller", theme: "Strong seller interest, underdeveloped paid campaigns", fired: s7.length > 0,
    headline: s7.length ? `${d7.map((i) => NEIGHBOURHOODS[i].name).join(" and ")}: seller interest is high and paid campaigns are thin` : `No area shows a seller gap this period. ${NEIGHBOURHOODS[d7[0]].name} has the most seller leads`,
    detail: d7.map((i) => { const x = s7.find((y) => NB[y.entity] === i); return x ? `${NEIGHBOURHOODS[i].name}: ${x.detail}.` : `${NEIGHBOURHOODS[i].name}: ${rows[i].sellers} seller leads in the period.`; }).join(" "),
    check: "Check the seller campaign audience, the valuation offer and which agents cover the area before moving budget.", nbs: d7,
  });
  const eco = relationshipEconomics(m, f); const econ = { referral: eco.find((x) => x.name === "Referral")?.cac ?? null, paid: eco.find((x) => x.name === "Paid media")?.cac ?? null };
  const refWins = rows.filter((r) => r.referralSigned > r.paidSigned && r.referralSigned + r.paidSigned >= 5).sort((a, b) => b.referralSigned - b.paidSigned - (a.referralSigned - a.paidSigned));
  const d4 = refWins.length ? refWins.slice(0, 3).map((r) => r.nb) : [rows.slice().sort((a, b) => b.referralSigned - a.referralSigned)[0].nb];
  out.push({
    id: "referral", theme: "Referrals produce more clients than paid media", fired: refWins.length > 0,
    headline: refWins.length ? `${d4.map((i) => rows[i].name).join(", ")}: referrals and repeat clients signed more clients than paid media` : `No neighbourhood has referrals ahead of paid media in this period`,
    detail: d4.map((i) => `${rows[i].name}: ${rows[i].referralSigned} signed from referral and repeat, ${rows[i].paidSigned} from paid.`).join(" ") + ` Across all areas, a signed client from referral costs ${money(econ.referral)} and from paid media ${money(econ.paid)}, with allocated team cost included.`, check: "Check how many past clients live in the area and whether referral contacts have been reached this quarter.", nbs: d4,
  });
  const free = freeSlots(m); const weeks = Math.max(1, (f.to - f.from) / (7 * DAY));
  const load = rows.map((r) => ({ nb: r.nb, perWeek: r.qualified / weeks, free: free[r.nb] })).filter((x) => x.free > 0 || x.perWeek > 0).map((x) => ({ ...x, ratio: x.perWeek / Math.max(0.5, x.free) })).sort((a, b) => b.ratio - a.ratio);
  const tight = load.filter((x) => x.ratio >= 1.5).slice(0, 3); const d5 = tight.length ? tight.map((x) => x.nb) : [load[0].nb];
  out.push({
    id: "capacity", theme: "Agent capacity needs careful budget planning", fired: tight.length > 0,
    headline: tight.length ? `${d5.map((i) => rows[i].name).join(", ")}: qualified leads arrive faster than agents have open slots` : `No area has qualified leads running well ahead of open slots this period`,
    detail: d5.map((i) => { const x = load.find((y) => y.nb === i)!; return `${rows[i].name}: ${x.perWeek.toFixed(1)} qualified leads a week, ${x.free.toFixed(1)} open accept slots.`; }).join(" "), check: "Check agent coverage and routing before raising spend in these areas.", nbs: d5,
  });
  const s2 = s2NeighbourhoodGap(m).filter((x) => x.fired); const s5 = s5LandingPage(m).filter((x) => x.fired);
  if (s2.length) out.push({ id: "gap", theme: "Appointment conversion gap", fired: true, headline: `${NEIGHBOURHOODS[NB[s2[0].entity]].name}: qualified leads book appointments less often than the portfolio`, detail: s2[0].detail + ".", check: "Check agent availability, response time and routing for this area.", nbs: [NB[s2[0].entity]] });
  if (s5.length) out.push({ id: "page", theme: "Landing page converts below its traffic", fired: true, headline: `${NEIGHBOURHOODS[NB[s5[0].entity]].name}: the neighbourhood page draws traffic and converts it poorly`, detail: s5[0].detail + ".", check: "Check the page form, the offer and mobile layout before adding traffic.", nbs: [NB[s5[0].entity]] });
  return out;
}

// ------------------------------------------------------------------ launch projects
export interface Milestone { id: string; phase: 1 | 2 | 3; title: string; due: number; status?: "Complete" | "In progress" | "Not started" }
export interface LaunchProject {
  id: string; name: string; nb: number; launchDate: string; budget: number; buyerTarget: number; sellerTarget: number; campaigns: string[]; agents: number[]; milestones: Milestone[]; simulated: true; builtIn?: boolean;
}
export const PHASES = [
  { n: 1 as const, title: "Days 1 to 30: build the base", items: ["Market baseline", "Local audience segmentation", "Neighbourhood keyword research", "Landing-page preparation", "Tracking implementation", "Paid media preparation", "CRM segmentation", "Direct mail planning", "Agent capacity planning"] },
  { n: 2 as const, title: "Days 31 to 60: launch and nurture", items: ["Launch campaigns", "Local partnerships", "Neighbourhood events", "Open houses", "Lead nurture", "Retargeting", "Follow-up monitoring"] },
  { n: 3 as const, title: "Days 61 to 90: measure and adjust", items: ["Conversion analysis", "CAC assessment", "Campaign adjustment", "Lead-quality feedback", "Budget optimization", "Referral development", "Expansion forecast"] },
];
const DUE: Record<string, number> = {
  "Market baseline": 3, "Local audience segmentation": 7, "Neighbourhood keyword research": 10, "Landing-page preparation": 16, "Tracking implementation": 18, "Paid media preparation": 22, "CRM segmentation": 24, "Direct mail planning": 27, "Agent capacity planning": 30,
  "Launch campaigns": 33, "Local partnerships": 40, "Neighbourhood events": 46, "Open houses": 50, "Lead nurture": 54, "Retargeting": 57, "Follow-up monitoring": 60,
  "Conversion analysis": 65, "CAC assessment": 70, "Campaign adjustment": 75, "Lead-quality feedback": 80, "Budget optimization": 84, "Referral development": 88, "Expansion forecast": 90,
};
export function templateMilestones(prefix: string): Milestone[] {
  return PHASES.flatMap((p) => p.items.map((t, i) => ({ id: `${prefix}-${p.n}-${i + 1}`, phase: p.n, title: t, due: DUE[t] })));
}
export const LAUNCH_CAMPAIGN_TYPES = ["Neighbourhood search and social", "Direct mail drops", "Retargeting", "Neighbourhood events", "Open houses", "Local partnerships", "Referral outreach"];
export function bwvProject(m: Model): LaunchProject {
  const S = launchStats(m); const plan = m.ds.launchPlan; const avgTotal = plan.reduce((a, w) => a + w.planTotal, 0) / plan.length; const avgSeller = plan.reduce((a, w) => a + w.planSeller, 0) / plan.length;
  void S;
  return {
    id: "bwv", name: "Bloor West Village", nb: NB["bloor-west-village"], launchDate: "2026-10-26", budget: 90000, buyerTarget: Math.round(avgTotal - avgSeller), sellerTarget: Math.round(avgSeller),
    campaigns: LAUNCH_CAMPAIGN_TYPES.slice(0, 6), agents: AGENTS.map((a, i) => (a.nbs.includes(NB["bloor-west-village"]) ? i : -1)).filter((i) => i >= 0), milestones: templateMilestones("bwv"), simulated: true, builtIn: true,
  };
}
export function newProject(m: Model, nb: number, launchDate: string, id: string): LaunchProject {
  const b = bwvProject(m); const cover = AGENTS.map((a, i) => (a.nbs.includes(nb) ? i : -1)).filter((i) => i >= 0);
  return { ...b, id, name: NEIGHBOURHOODS[nb].name, nb, launchDate, agents: cover, milestones: templateMilestones(id), builtIn: false };
}
export function elapsedDays(p: LaunchProject, asOf = CUTOFF): number { return Math.floor((asOf - fromIso(p.launchDate)) / DAY); }
export function milestoneStatus(p: LaunchProject, ms: Milestone, override?: string, asOf = CUTOFF): "Complete" | "In progress" | "Not started" {
  if (override === "Complete" || override === "In progress" || override === "Not started") return override;
  const e = elapsedDays(p, asOf); if (ms.due <= e - 5) return "Complete"; if (ms.due <= e + 7) return "In progress"; return "Not started";
}
export function targetFor(m: Model, p: LaunchProject, week: number): { buyer: number; seller: number; total: number } {
  if (p.id === "bwv") { const w = m.ds.launchPlan[Math.min(week, m.ds.launchPlan.length) - 1]; return { total: w.planTotal, seller: w.planSeller, buyer: w.planTotal - w.planSeller }; }
  return { buyer: p.buyerTarget, seller: p.sellerTarget, total: p.buyerTarget + p.sellerTarget };
}
export interface LaunchWeekRow { week: number; start: string; leads: number; buyers: number; sellers: number; qualified: number; target: number; targetBuyer: number; targetSeller: number }
export function launchActuals(m: Model, p: LaunchProject, asOf = CUTOFF) {
  const t0 = fromIso(p.launchDate); const weeks = Math.max(0, Math.min(13, Math.floor((asOf - t0) / (7 * DAY)))); const out: LaunchWeekRow[] = [];
  for (let w = 1; w <= weeks; w++) {
    const a = t0 + (w - 1) * 7 * DAY, b = a + 7 * DAY; const ls = m.ds.leads.filter((l) => l.nb === p.nb && l.created >= a && l.created < b); const t = targetFor(m, p, w);
    out.push({ week: w, start: isoDate(a), leads: ls.length, buyers: ls.filter((l) => l.bs === 0).length, sellers: ls.filter((l) => l.bs === 1).length, qualified: ls.filter((l) => l.tQual >= 0).length, target: t.total, targetBuyer: t.buyer, targetSeller: t.seller });
  }
  const ls = m.ds.leads.filter((l) => l.nb === p.nb && l.created >= t0 && l.created < asOf); const c = counts(ls);
  const spend = spendIn(m, t0, asOf, { nbs: [p.nb] });
  return { weeks: out, totals: { leads: ls.length, qualified: c.qualified, booked: c.booked, signed: c.signed, spend, cps: div(spend, c.signed), organic: ls.filter((l) => l.src === CH.organic).length, sellers: ls.filter((l) => l.bs === 1).length, buyers: ls.filter((l) => l.bs === 0).length } };
}
export function launchCampaigns(m: Model, nb: number, asOf = CUTOFF) {
  return m.ds.campaigns.map((c, i) => ({ c, i })).filter((x) => x.c.nb === nb).map(({ c, i }) => {
    const ls = m.ds.leads.filter((l) => l.camp === i); const cc = counts(ls); const spend = m.ds.spend.filter((r) => r.camp === i).reduce((a, r) => a + r.spend, 0);
    const recent = m.ds.spend.filter((r) => r.camp === i && r.month >= monthKey(asOf - 45 * DAY)).reduce((a, r) => a + r.spend, 0);
    return { camp: i, name: c.name, channel: CH_NAME(c.ch), leads: ls.length, qualified: cc.qualified, signed: cc.signed, spend, status: recent > 0 ? "Live" : spend > 0 ? "Finished" : "Planned" };
  });
}
const CH_NAME = (ch: number) => ["Google paid search", "Meta paid social", "Retargeting", "Organic search", "Direct mail", "Events", "Open houses", "CRM and email", "Past-client referrals", "Repeat clients", "Strategic partnerships", "Lantern Hall and community", "Quarter Lines magazine"][ch] ?? "Other";
export function seoReadiness(m: Model, nb: number) {
  const pages = m.ds.pages.map((p, i) => ({ p, i })).filter((x) => x.p.nb === nb); const kws = m.ds.keywords.filter((k) => k.nb === nb);
  const months = m.ds.meta.months.filter((k) => k >= "2026-09" && k < "2026-12");
  const pm = m.ds.pageMonths.filter((x) => pages.some((q) => q.i === x.page) && months.includes(x.month)); const sessions = pm.reduce((a, x) => a + x.sessions, 0);
  const leads = m.ds.leads.filter((l) => pages.some((q) => q.i === l.page) && months.includes(monthKey(l.created))).length;
  const ai = m.ds.aiPrompts.filter((a) => a.nb === nb); const last = ai.map((a) => a.snapshots[a.snapshots.length - 1]);
  const mention = last.length ? last.filter((s) => s.mention).length / last.length : null;
  return { pages: pages.length, keywords: kws.length, top10: kws.filter((k) => k.position <= 10).length, avgPosition: kws.length ? kws.reduce((a, k) => a + k.position, 0) / kws.length : null, sessions, leads, conv: div(leads, sessions), prompts: ai.length, mention, capture: searchCapture(m, nb), growth: searchGrowth(m, nb) };
}
export function launchEvents(m: Model, nb: number) { return m.ds.events.filter((e) => e.nb === nb).sort((a, b) => a.t - b.t); }
export function launchAgents(m: Model, p: LaunchProject, asOf = CUTOFF) {
  const loads = agentLoads(m, undefined, asOf);
  return p.agents.map((i) => ({ agent: i, name: AGENTS[i].name, specialty: AGENTS[i].specialty, slots: AGENTS[i].slots, open: loads[i], free: Math.max(0, AGENTS[i].slots - loads[i]), areas: AGENTS[i].nbs.length }));
}
export function launchFinding(m: Model) { return { finding: s11Launch(m), stats: launchStats(m) }; }
