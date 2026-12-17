// Scenario detectors. Each returns the entities where the planted pattern is detectable, with the numbers behind the call.
// Framed on screen as "simulated scenario, here is what I would check first". Never a verdict on Halden & Rowe.
import { AGENTS, CH, CHANNELS, NB, NEIGHBOURHOODS } from "../data/entities.ts";
import { SCENARIO } from "../config/scenarios.ts";
import { DAY, CUTOFF, fromIso, monthKey } from "../lib/time.ts";
import { MIN_SAMPLE, agentScorecard, channelTable, counts, median, opsStats, responseMinutes, select, totals, FULL, type Model } from "../lib/calculations.ts";

export interface Finding { id: number; entity: string; fired: boolean; detail: string }
const div = (a: number, b: number) => (b > 0 ? a / b : 0);

export function s1PaidSocial(m: Model): Finding {
  const rows = channelTable(m, FULL); const t = totals(rows); const r = rows[CH.paid_social];
  const share = div(r.leads, t.leads); const port = div(t.booked, t.qualified); const rate = div(r.booked, r.qualified);
  const fired = share >= 0.2 && rate < 0.65 * port && r.qualified >= MIN_SAMPLE;
  return { id: 1, entity: "paid_social", fired, detail: `${(share * 100).toFixed(0)}% of leads, qualified-to-booked ${(rate * 100).toFixed(0)}% against ${(port * 100).toFixed(0)}% overall` };
}
export function s2NeighbourhoodGap(m: Model): Finding[] {
  const leads = select(m, FULL); const c = counts(leads); const port = div(c.booked, c.qualified);
  return NEIGHBOURHOODS.map((n, i) => { const cc = counts(leads.filter((l) => l.nb === i)); const rate = div(cc.booked, cc.qualified); return { id: 2, entity: n.id, fired: cc.qualified >= 60 && port - rate >= 0.1, detail: `${(rate * 100).toFixed(0)}% against ${(port * 100).toFixed(0)}%` }; });
}
export function weeklyOps(m: Model) {
  const out: { week: number; median: number | null; contact: number | null }[] = [];
  for (let w = 0; w < Math.floor(CUTOFF / (7 * DAY)); w++) { const o = opsStats(select(m, { from: w * 7 * DAY, to: (w + 1) * 7 * DAY })); out.push({ week: w, median: o.medianResponse, contact: o.contactRate }); }
  return out;
}
export function s3Response(m: Model): Finding {
  const wk = weeklyOps(m).filter((w) => w.median != null && w.contact != null);
  const last = wk.slice(-4); const base = wk.slice(8, 36);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const medNow = avg(last.map((w) => w.median!)); const medBase = avg(base.map((w) => w.median!));
  const cNow = avg(last.map((w) => w.contact!)); const cBase = avg(base.map((w) => w.contact!));
  return { id: 3, entity: "response", fired: medNow >= 2 * medBase && cBase - cNow >= 0.06, detail: `median ${medBase.toFixed(0)} to ${medNow.toFixed(0)} min, contact rate ${(cBase * 100).toFixed(0)}% to ${(cNow * 100).toFixed(0)}%` };
}
export function s4Referral(m: Model): Finding {
  const rows = channelTable(m, FULL); const paid = rows.filter((r) => ["paid_search", "paid_social", "retargeting"].includes(r.id));
  const pl = paid.reduce((a, r) => a + r.leads, 0), ps = paid.reduce((a, r) => a + r.signed, 0), pc = paid.reduce((a, r) => a + r.spend + r.allocated + r.insideSales, 0);
  if (!ps || !pl) return { id: 4, entity: "referral", fired: false, detail: "no paid signed clients in the period to compare against" };
  const ref = rows[CH.referral]; const ratio = div(ref.signed, ref.leads) / div(ps, pl); const costRatio = (ref.fullCac ?? 0) / (pc / ps);
  return { id: 4, entity: "referral", fired: ratio >= 1.5 && costRatio < 1 && ref.allocated > 0, detail: `lead-to-signed ${ratio.toFixed(2)}x paid, fully loaded cost ${costRatio.toFixed(2)}x paid, allocated cost shown` };
}
export function pageStats(m: Model) {
  return m.ds.pages.map((p, i) => { const sessions = m.ds.pageMonths.filter((x) => x.page === i).reduce((a, b) => a + b.sessions, 0); const leads = m.ds.leads.filter((l) => l.page === i).length; return { page: i, id: p.id, kind: p.kind, nb: p.nb, sessions, leads, conv: div(leads, sessions) }; });
}
export function s5LandingPage(m: Model): Finding[] {
  const ps = pageStats(m).filter((p) => p.kind === "neighbourhood"); const medS = median(ps.map((p) => p.sessions))!; const medC = median(ps.map((p) => p.conv))!;
  return ps.map((p) => ({ id: 5, entity: NEIGHBOURHOODS[p.nb].id, fired: p.sessions >= 1.8 * medS && p.conv <= 0.6 * medC, detail: `sessions ${(p.sessions / medS).toFixed(1)}x page median, conversion ${(p.conv / medC).toFixed(2)}x` }));
}
export function s6Demand(m: Model): Finding[] {
  const months = m.ds.meta.months.filter((k) => k < "2026-12"); const recent = months.slice(-6), prior = months.slice(-12, -6); // last full month against the month six earlier
  return NEIGHBOURHOODS.map((n, i) => {
    const sum = (ks: string[], f: "demand" | "visits") => m.ds.searchMonths.filter((s) => s.nb === i && ks.includes(s.month)).reduce((a, s) => a + s[f], 0);
    const dg = div(sum(months.slice(-1), "demand"), sum(months.slice(-7, -6), "demand")) - 1; const lead = (ks: string[]) => m.ds.leads.filter((l) => l.nb === i && l.src === CH.organic && ks.includes(monthKey(l.created))).length;
    const lg = div(lead(recent), lead(prior)) - 1;
    return { id: 6, entity: n.id, fired: dg >= 0.25 && lg < dg - 0.1, detail: `search demand ${(dg * 100).toFixed(0)}% over six months, organic enquiries ${(lg * 100).toFixed(0)}%` };
  });
}
export function s7Seller(m: Model): Finding[] {
  const leads = select(m, FULL); const sellerNonPaid = NEIGHBOURHOODS.map((_, i) => leads.filter((l) => l.nb === i && l.bs === 1 && ![CH.paid_search, CH.paid_social, CH.retargeting].includes(l.src)).length);
  const idx = NEIGHBOURHOODS.map((n, i) => div(sellerNonPaid[i], n.share)); const med = median(idx)!;
  const paidTotal = NEIGHBOURHOODS.map((_, i) => m.ds.spend.filter((r) => [CH.paid_search, CH.paid_social].includes(m.ds.campaigns[r.camp].ch) && m.ds.campaigns[r.camp].nb === i).reduce((a, r) => a + r.spend, 0));
  const pt = paidTotal.reduce((a, b) => a + b, 0);
  return NEIGHBOURHOODS.map((n, i) => ({ id: 7, entity: n.id, fired: idx[i] >= 1.3 * med && div(paidTotal[i] / pt, n.share) <= 0.6, detail: `seller interest ${(idx[i] / med).toFixed(2)}x median, paid spend share ${(div(paidTotal[i] / pt, n.share)).toFixed(2)}x of expected` }));
}
export function s8Agents(m: Model): Finding[] {
  const sc = agentScorecard(m, FULL); const medConv = median(sc.map((a) => a.convRate ?? 0))!; const medVol = median(sc.map((a) => a.received))!; const covs = sc.map((a) => div(a.openPipeline, a.slots)); const medCov = median(covs)!;
  return sc.map((a, i) => { const conv = a.convRate ?? 0; const thin = conv >= 1.4 * medConv && covs[i] <= 0.7 * medCov; const over = a.received >= 1.8 * medVol && conv <= 0.7 * medConv; return { id: 8, entity: AGENTS[i].id, fired: thin || over, detail: thin ? `conversion ${(conv / medConv).toFixed(2)}x median, pipeline ${(covs[i] / medCov).toFixed(2)}x median` : over ? `lead volume ${(a.received / medVol).toFixed(2)}x median, conversion ${(conv / medConv).toFixed(2)}x median` : "" }; });
}
export function eventStats(m: Model) {
  const ev = m.ds.events.filter((e) => e.type !== "open_house"); const reg = ev.reduce((a, e) => a + e.registrations, 0), att = ev.reduce((a, e) => a + e.attendance, 0);
  const el = m.ds.leads.filter((l) => l.evt >= 0 && m.ds.events[l.evt].type !== "open_house"); const done = el.filter((l) => l.tFirst >= 0 && l.tFirst - l.created <= 3 * DAY).length;
  return { attendanceRate: div(att, reg), followUp: div(done, el.length), leads: el.length };
}
export function s9Events(m: Model): Finding {
  const s = eventStats(m); return { id: 9, entity: "events", fired: s.attendanceRate >= 0.7 && s.followUp <= 0.4, detail: `attendance ${(s.attendanceRate * 100).toFixed(0)}% of registered, follow-up completion ${(s.followUp * 100).toFixed(0)}%` };
}
export function s10Mail(m: Model): Finding[] {
  const rates = m.ds.drops.map((d, i) => div(m.ds.leads.filter((l) => l.drop === i).length, d.pieces)); const med = median(rates)!;
  const out: Finding[] = m.ds.drops.map((d, i) => ({ id: 10, entity: `drop-${d.n}`, fired: rates[i] >= 2 * med, detail: `response ${(rates[i] * 100).toFixed(1)}% against ${(med * 100).toFixed(1)}% median` }));
  const signed = m.ds.leads.filter((l) => l.tSign >= 0); let first = 0, assisted = 0;
  for (const l of signed) { const ts = m.touchesByLead[l.i]; if (!ts.length) continue; const f = ts.reduce((a, b) => (b.t < a.t ? b : a)); if (f.ch === CH.qlines) first++; if (ts.some((t) => t.ch === CH.qlines)) assisted++; }
  out.push({ id: 10, entity: "qlines", fired: first === 0 && div(assisted, signed.length) > 0.1, detail: `Quarter Lines first-touch signed ${first}, assisted share ${(div(assisted, signed.length) * 100).toFixed(0)}%` });
  return out;
}
export function launchStats(m: Model) {
  const S = SCENARIO.s11_launch; const bwv = NB[S.neighbourhood]; const t0 = fromIso(S.launchDate); const weeks = Math.floor((CUTOFF - t0) / (7 * DAY));
  const plan = m.ds.launchPlan.slice(0, weeks);
  const ls = m.ds.leads.filter((l) => l.nb === bwv && l.created >= t0 && l.created < t0 + weeks * 7 * DAY);
  const organic = ls.filter((l) => l.src === CH.organic).length; const sellers = ls.filter((l) => l.bs === 1).length;
  const planOrganic = plan.reduce((a, w) => a + w.planOrganic, 0); const planSeller = plan.reduce((a, w) => a + w.planSeller, 0);
  const qualPerWeek = div(ls.filter((l) => l.tQual >= 0).length, weeks); const slots = NEIGHBOURHOODS[bwv].capacity;
  return { weeks, organic, planOrganic, sellers, planSeller, qualPerWeek, slots, total: ls.length, planTotal: plan.reduce((a, w) => a + w.planTotal, 0) };
}
export function s11Launch(m: Model): Finding {
  const s = launchStats(m); const o = div(s.organic, s.planOrganic), se = div(s.sellers, s.planSeller);
  return { id: 11, entity: "bloor-west-village", fired: o >= 1.15 && se <= 0.8 && s.qualPerWeek > s.slots, detail: `organic ${o.toFixed(2)}x plan, seller leads ${se.toFixed(2)}x plan, ${s.qualPerWeek.toFixed(1)} qualified a week against ${s.slots} agent slots` };
}
export interface DormantRank { nb: number; prior: string; size: number; value: number }
export function dormantRank(m: Model): DormantRank[] {
  return m.ds.dormant.map((d) => ({ nb: d.nb, prior: d.prior, size: d.size, value: Math.round(d.size * d.reactivationRate * d.avgCommission) })).sort((a, b) => b.value - a.value);
}
export function s12Dormant(m: Model): Finding {
  const total = m.ds.dormant.reduce((a, d) => a + d.size, 0); const db = m.ds.crmMonths[m.ds.crmMonths.length - 1].database; const rank = dormantRank(m);
  return { id: 12, entity: "dormant", fired: div(total, db) >= 0.25 && rank.length > 0, detail: `${total} dormant contacts of ${db} (${(div(total, db) * 100).toFixed(0)}%), top group modelled at $${rank[0].value.toLocaleString("en-CA")}` };
}
export function allFindings(m: Model): Finding[] {
  return [s1PaidSocial(m), ...s2NeighbourhoodGap(m), s3Response(m), s4Referral(m), ...s5LandingPage(m), ...s6Demand(m), ...s7Seller(m), ...s8Agents(m), s9Events(m), ...s10Mail(m), s11Launch(m), s12Dormant(m)].filter((f) => f.fired);
}
export { responseMinutes };
