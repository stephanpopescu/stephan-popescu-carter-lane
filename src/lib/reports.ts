// Weekly leadership report and monthly partners report. Pure functions over the synthetic dataset. Commentary is rule-built from the same numbers shown beside it.
import { AGENTS, CHANNELS, NEIGHBOURHOODS } from "../data/entities.ts";
import type { Lead } from "../data/types.ts";
import { MONTHLY_TARGETS } from "../config/targets.ts";
import { attributionBy, channelTable, counts, funnel, opsStats, previousPeriod, select, spendIn, STAGE_LABELS, type Filter, type Model } from "./calculations.ts";
import { VIEW_LABELS, type View } from "./attribution.ts";
import { budgetFor, costFor, eventCount, forecast, monthStart, nextKey, scopeLeads } from "./exec.ts";
import { insights } from "../engine/insights.ts";
import { bwvProject, freeSlots, launchActuals, nbMetrics } from "./growth.ts";
import { relationshipEconomics } from "./marketing.ts";
import { launchStats } from "../engine/scenarios.ts";
import { CUTOFF, DAY, isoDate, monthKey, monthLabel } from "./time.ts";

export type Kind = "n" | "money" | "pct" | "min";
export interface Metric { label: string; value: number | null; prev: number | null; kind: Kind; goodUp: boolean | null; note?: string }
export interface Table { head: string[]; rows: (string | number | null)[][]; caption: string }
export interface Section { id: string; title: string; metrics: Metric[]; commentary: string; table?: Table; list?: string[]; demo?: boolean }
export interface Report { kind: "weekly" | "monthly"; title: string; periodLabel: string; from: number; to: number; partial: boolean; summary: string[]; sections: Section[]; actions: string[] }

export const fmtKind = (v: number | null, k: Kind): string => (v == null || !isFinite(v) ? "n/a" : k === "money" ? "$" + Math.round(v).toLocaleString("en-CA") : k === "pct" ? (v * 100).toFixed(1) + "%" : k === "min" ? (v < 120 ? `${Math.round(v)} min` : `${(v / 60).toFixed(1)} h`) : Math.round(v).toLocaleString("en-CA"));
const div = (a: number, b: number) => (b > 0 ? a / b : null);
const chg = (cur: number | null, prev: number | null): string => { if (cur == null || prev == null || prev === 0) return "no comparison"; const d = cur / prev - 1; return `${d >= 0 ? "up" : "down"} ${Math.abs(d * 100).toFixed(0)}%`; };
const M = (label: string, value: number | null, prev: number | null, kind: Kind, goodUp: boolean | null, note?: string): Metric => ({ label, value, prev, kind, goodUp, note });

// ------------------------------------------------------------------ periods
export function weekOptions(n = 12): { label: string; to: number }[] {
  return Array.from({ length: n }, (_, k) => { const to = CUTOFF - k * 7 * DAY; return { label: `${isoDate(to - 7 * DAY)} to ${isoDate(to - DAY)}`, to }; });
}
export function monthOptions(m: Model): { key: string; label: string }[] {
  return m.ds.meta.months.filter((k) => k >= "2026-01").map((k) => ({ key: k, label: monthLabel(k) + (monthStart(nextKey(k)) > CUTOFF ? " (partial)" : "") })).reverse();
}

// ------------------------------------------------------------------ shared pieces
export function cohort(m: Model, f: Filter) {
  const scope = scopeLeads(m, { from: 0, to: CUTOFF }); const leads = eventCount(scope, "new", f); const qualified = eventCount(scope, "qualified", f); const booked = eventCount(scope, "booked", f); const signed = eventCount(scope, "signed", f);
  const c = costFor(m, f); return { leads, qualified, booked, signed, spend: c.spend, full: c.full, paidCac: signed >= 3 ? div(c.spend, signed) : null, fullCac: signed >= 3 ? div(c.full, signed) : null };
}
/** Event counts in the period, so the tables use the same basis as the headline figures: leads created, qualified, booked and signed in the period. */
function eventsBy(m: Model, f: Filter, key: (l: Lead) => number, n: number) {
  const inP = (t: number) => t >= f.from && t < f.to; const out = Array.from({ length: n }, () => ({ leads: 0, qualified: 0, booked: 0, signed: 0 }));
  for (const l of m.ds.leads) { const k = key(l); if (k < 0) continue; if (inP(l.created)) out[k].leads++; if (inP(l.tQual)) out[k].qualified++; if (inP(l.tBook)) out[k].booked++; if (inP(l.tSign)) out[k].signed++; }
  return out;
}
const costCell = (spend: number, signed: number) => (signed < 3 ? "fewer than 3 signed" : "$" + Math.round(spend / signed).toLocaleString("en-CA"));
function channelTableRows(m: Model, f: Filter): Table {
  const ev = eventsBy(m, f, (l) => l.src, CHANNELS.length);
  const rows = CHANNELS.map((c, i) => ({ c, i, spend: spendIn(m, f.from, f.to, { chs: [i] }), e: ev[i] })).filter((r) => r.spend > 0 || r.e.leads > 0 || r.e.qualified > 0 || r.e.signed > 0).map((r) => [r.c.name, Math.round(r.spend), r.e.leads, r.e.qualified, r.e.signed, costCell(r.spend, r.e.signed)]);
  return { caption: "Channel results for the period, counted as events in the period", head: ["Channel", "Spend ($)", "Leads", "Qualified", "Signed", "Marketing cost per signed client"], rows };
}
function risksAndActions(m: Model, f: Filter, ops: ReturnType<typeof opsStats>) {
  const risks: string[] = []; const actions: string[] = [];
  if (ops.medianResponse != null && ops.medianResponse > 15) { risks.push(`Median response time is ${fmtKind(ops.medianResponse, "min")}, above the 15 minute operating target.`); actions.push("Review inside sales coverage for the hours with the slowest response."); }
  if (ops.contactRate != null && ops.contactRate < 0.75) { risks.push(`Only ${(ops.contactRate * 100).toFixed(0)}% of new leads were reached.`); actions.push("Check the after-hours queue and the number of call attempts per lead."); }
  const free = freeSlots(m).reduce((a, b) => a + b, 0); const weeks = Math.max(1, (f.to - f.from) / (7 * DAY)); const q = counts(select(m, f)).qualified / weeks;
  if (q > free * 1.2) { risks.push(`Qualified leads arrive at ${q.toFixed(0)} a week against ${free.toFixed(0)} open agent accept slots.`); actions.push("Confirm agent coverage before adding paid spend."); }
  for (const i of insights(m).filter((x) => x.severity === "high").slice(0, 3)) { risks.push(`${i.headline}. ${i.detail}`); actions.push(i.action); }
  if (!risks.length) risks.push("No risk crossed its threshold in this period.");
  if (!actions.length) actions.push("Keep the current plan and review again next week.");
  return { risks, actions: [...new Set(actions)].slice(0, 5) };
}

// ------------------------------------------------------------------ weekly leadership report
export function weeklyReport(m: Model, to: number): Report {
  const f: Filter = { from: to - 7 * DAY, to }; const p = previousPeriod(f); const a = cohort(m, f), b = cohort(m, p);
  const ls = select(m, f); const pl = select(m, p); const ops = opsStats(ls), pops = opsStats(pl); const budget = budgetFor(m, f);
  const four = cohort(m, { from: to - 28 * DAY, to }); const nbs = nbMetrics(m, f);
  const nev = eventsBy(m, f, (l) => l.nb, NEIGHBOURHOODS.length); const sorted = [...nbs].map((r, i) => ({ ...r, ...nev[i] })).sort((x, y) => y.leads - x.leads); const { risks, actions } = risksAndActions(m, f, ops);
  const buyers = ls.filter((l) => l.bs === 0).length, sellers = ls.filter((l) => l.bs === 1).length;
  const sections: Section[] = [
    { id: "leads", title: "Leads generated", metrics: [M("Leads", a.leads, b.leads, "n", true), M("Buyer leads", buyers, pl.filter((l) => l.bs === 0).length, "n", null), M("Seller leads", sellers, pl.filter((l) => l.bs === 1).length, "n", null)], commentary: `${a.leads} new leads, ${chg(a.leads, b.leads)} on the week before. Sellers were ${a.leads ? Math.round((sellers / a.leads) * 100) : 0}% of leads.` },
    { id: "quality", title: "Lead quality", metrics: [M("Qualified leads", a.qualified, b.qualified, "n", true), M("Qualification rate", div(a.qualified, a.leads), div(b.qualified, b.leads), "pct", true, "Qualified events in the week over new leads in the week")], commentary: `${a.qualified} leads qualified. The rate compares events in the week, so recent leads still in the queue are not counted as unqualified.` },
    { id: "appointments", title: "Appointments", metrics: [M("Appointments booked", a.booked, b.booked, "n", true), M("Booked per qualified lead", div(a.booked, a.qualified), div(b.booked, b.qualified), "pct", true)], commentary: `${a.booked} appointments booked, ${chg(a.booked, b.booked)}.` },
    { id: "signed", title: "Signed clients", metrics: [M("Signed clients", a.signed, b.signed, "n", true), M("Signed, last 4 weeks", four.signed, null, "n", true)], commentary: `${a.signed} clients signed in the week and ${four.signed} in the last four. A signed client is not a closed transaction.` },
    { id: "cac", title: "Cost per signed client", metrics: [M("Marketing cost per signed client", a.paidCac, b.paidCac, "money", false), M("Fully loaded cost per signed client", a.fullCac, b.fullCac, "money", false, "Includes inside sales and shared team cost"), M("Fully loaded, last 4 weeks", four.fullCac, null, "money", false)], commentary: `Weekly cost per signed client is noisy because few clients sign in a week. The four-week fully loaded figure is ${fmtKind(four.fullCac, "money")} against a synthetic target of ${fmtKind(MONTHLY_TARGETS.fullCac, "money")}.` },
    { id: "spend", title: "Spend", metrics: [M("Marketing spend", a.spend, b.spend, "money", null), M("Approved budget for the week", budget, null, "money", null), M("Spend against budget", div(a.spend, budget), null, "pct", null)], commentary: `Spend was ${fmtKind(a.spend, "money")}, ${fmtKind(div(a.spend, budget), "pct")} of the synthetic budget.` },
    { id: "channels", title: "Channel performance", metrics: [], commentary: "Cost per signed client shows only for channels with at least 3 signed clients in the period. Counts are events in the period.", table: channelTableRows(m, f) },
    { id: "neighbourhoods", title: "Neighbourhood performance", metrics: [], commentary: `${sorted[0].name} led on leads with ${sorted[0].leads}. ${sorted[sorted.length - 1].name} had the fewest with ${sorted[sorted.length - 1].leads}.`, table: { caption: "Neighbourhood results for the week, counted as events in the week", head: ["Neighbourhood", "Leads", "Qualified", "Appointments", "Signed"], rows: sorted.map((r) => [r.name, r.leads, r.qualified, r.booked, r.signed]) } },
    { id: "inside", title: "Inside sales performance", metrics: [M("Leads reached", ops.contactRate, pops.contactRate, "pct", true), M("Median response", ops.medianResponse, pops.medianResponse, "min", false), M("Contacted within 15 minutes", ops.withinSla, pops.withinSla, "pct", true)], commentary: `Median first response was ${fmtKind(ops.medianResponse, "min")}. ${fmtKind(ops.withinSla, "pct")} of leads were contacted within the 15 minute operating target.` },
    { id: "risks", title: "Key risks", metrics: [], commentary: "Each risk crossed a rule threshold or matches a high-priority finding.", list: risks, demo: true },
    { id: "actions", title: "Recommended actions", metrics: [], commentary: "Actions follow from the risks above. Nothing sends or changes spend until a person approves it.", list: actions, demo: true },
  ];
  const summary = [`${a.leads} leads, ${a.qualified} qualified, ${a.booked} appointments and ${a.signed} signed clients.`, `Fully loaded cost per signed client over four weeks: ${fmtKind(four.fullCac, "money")}.`, risks[0]];
  return { kind: "weekly", title: "Weekly leadership report", periodLabel: `${isoDate(f.from)} to ${isoDate(f.to - DAY)}`, from: f.from, to: f.to, partial: false, summary, sections, actions };
}

// ------------------------------------------------------------------ monthly CEO and board report
export function monthlyReport(m: Model, key: string): Report {
  const from = monthStart(key); const full = monthStart(nextKey(key)); const to = Math.min(full, CUTOFF); const partial = full > CUTOFF;
  const cmpx = (x: number | null, y: number | null) => (partial ? "not compared because the month is partial" : chg(x, y));
  const f: Filter = { from, to }; const pf: Filter = { from: monthStart(prevKey(key)), to: from }; const a = cohort(m, f), b = cohort(m, pf);
  const series = m.ds.meta.months.filter((k) => k >= "2026-01" && monthStart(k) <= from).map((k) => { const g: Filter = { from: monthStart(k), to: Math.min(monthStart(nextKey(k)), CUTOFF) }; const c = cohort(m, g); return { k, label: monthLabel(k), ...c }; });
  const ch = channelTable(m, f); const totalBudget = ch.reduce((x, r) => x + r.budget, 0); const pace = div(a.spend, totalBudget);
  const all = select(m, { from: 0, to: CUTOFF }); const signedIn = all.filter((l) => l.tSign >= from && l.tSign < to);
  const views: View[] = ["first", "last", "assisted", "self"]; const credit = views.map((v) => attributionBy(m, signedIn, v, "signed"));
  const attrRows = CHANNELS.map((c, i) => [c.name, ...credit.map((cr) => (Number.isFinite(cr[i]) ? Math.round(cr[i] * 10) / 10 : "n/a"))] as (string | number)[]).filter((r) => (r.slice(1) as (number | string)[]).some((x) => typeof x === "number" && x > 0));
  const fn = funnel(m, f).filter((r) => r.matureRate != null), pfn = funnel(m, pf);
  const fc = forecast(m, all); const rel = relationshipEconomics(m, f);
  const bwv = bwvProject(m); const act = launchActuals(m, bwv); const ls = launchStats(m);
  const found = insights(m);
  const first = series[0]; const last = series[series.length - 1];
  const refRows = rel.filter((r) => r.name === "Referral" || r.name === "Repeat clients");
  const refSigned = refRows.reduce((x, r) => x + Math.round((r.toSigned ?? 0) * r.leads), 0);
  const decisions: [string, string, string][] = [
    ["Approve a capped seller campaign test in the areas with thin paid coverage", found.find((x) => x.scenario === 7) ? strip(found.find((x) => x.scenario === 7)!.detail) + "." : "No seller coverage gap was detected in the data, so treat this as optional.", "Growth lead"],
    ["Fund a referral program test from shared team time", found.find((x) => x.scenario === 4) ? strip(found.find((x) => x.scenario === 4)!.detail) + "." : "No referral advantage was detected in the data, so treat this as optional.", "COO"],
    ["Confirm agent coverage for the Bloor West Village launch before the next paid push", `${ls.qualPerWeek.toFixed(1)} qualified leads a week against ${ls.slots} accept slots. Simulated launch.`, "Operations lead and Growth lead"],
    ["Queue a reactivation test for the largest dormant client group", (found.find((x) => x.scenario === 12) ? strip(found.find((x) => x.scenario === 12)!.detail) + "." : "No large dormant group was detected, so treat this as optional.") + " Nothing sends without approval.", "Growth lead"],
  ];
  const sections: Section[] = [
    { id: "growth", title: "Acquisition growth", metrics: [M("New leads", a.leads, b.leads, "n", true), M("Qualified leads", a.qualified, b.qualified, "n", true), M("Signed clients", a.signed, b.signed, "n", true)], commentary: `${a.leads} new leads, ${cmpx(a.leads, b.leads)} on the month before and ${cmpx(a.leads, first.leads)} on ${first.label}. Signed clients were ${a.signed}, ${cmpx(a.signed, b.signed)} on the month before.${partial ? " The month is not complete, so totals run low." : ""}`,
      table: { caption: "Leads and signed clients by month", head: ["Month", "Leads", "Qualified", "Signed"], rows: series.map((s) => [s.label, s.leads, s.qualified, s.signed]) } },
    { id: "budget", title: "Budget performance", metrics: [M("Marketing spend", a.spend, b.spend, "money", null), M("Approved budget", totalBudget, null, "money", null), M("Spend against budget", pace, null, "pct", null)], commentary: `Spend was ${fmtKind(a.spend, "money")} against a synthetic approved budget of ${fmtKind(totalBudget, "money")}, ${fmtKind(pace, "pct")} paced. Quarter Lines is a print issue published twice a year, so its cost lands in the month it prints and its pacing swings.`,
      table: { caption: "Spend against budget by channel", head: ["Channel", "Budget ($)", "Spend ($)", "Pacing"], rows: ch.filter((r) => r.budget > 0 || r.spend > 0).map((r) => [r.name, Math.round(r.budget), Math.round(r.spend), r.pacing == null ? "n/a" : (r.pacing * 100).toFixed(0) + "%"]) } },
    { id: "cac", title: "Cost per signed client", metrics: [M("Marketing cost per signed client", a.paidCac, b.paidCac, "money", false), M("Fully loaded cost per signed client", a.fullCac, b.fullCac, "money", false, "Includes inside sales and shared team cost")], commentary: `Fully loaded cost per signed client was ${fmtKind(a.fullCac, "money")}, ${cmpx(a.fullCac, b.fullCac)} on the month before. The synthetic target is ${fmtKind(MONTHLY_TARGETS.fullCac, "money")}. Both figures are shown so referral and organic work is never presented as free.` },
    { id: "attribution", title: "Channel attribution", metrics: [], commentary: `Signed clients in the month, credited four ways. Each view adds up to ${signedIn.length}, so no client is counted twice. ${views.map((v) => VIEW_LABELS[v]).join(", ")}.`, table: { caption: "Signed clients credited by attribution view", head: ["Channel", ...views.map((v) => VIEW_LABELS[v])], rows: attrRows } },
    { id: "conversion", title: "Conversion trends", metrics: fn.slice(0, 5).map((r) => M(`${STAGE_LABELS[fn.find((x) => x.stage === r.stage)!.stage]} from the stage before`, r.matureRate, pfn.find((x) => x.stage === r.stage)?.matureRate ?? null, "pct", true, r.small ? "Small sample" : undefined)), commentary: "Rates use leads old enough to have reached each stage, so open leads are never counted as lost. A small sample carries no claim." },
    { id: "forecast", title: "Client acquisition forecast", metrics: fc.horizons.map((h) => M(`Expected signings, next ${h.days} days`, h.signings, null, "n", true, "Modelled from open appointments and history")), commentary: `Modelled from ${fc.open} open opportunities using the data's own history. It is a range-free estimate over synthetic data, so treat it as direction and not a promise.` },
    { id: "relationship", title: "Referral and repeat-client contribution", metrics: [M("Referral and repeat signed clients", refSigned, null, "n", true), ...refRows.map((r) => M(`${r.name}, cost per signed client`, r.cac, null, "money", false, "Includes allocated team cost"))], commentary: `Referral and repeat clients are acquisition sources with allocated cost. Their cost per signed client is shown beside paid media in the table.`,
      table: { caption: "Source economics for the month", head: ["Source", "Leads", "Signed per lead", "Cost per signed client"], rows: rel.map((r) => [r.name, r.leads, r.toSigned == null ? "n/a" : (r.toSigned * 100).toFixed(1) + "%", r.cac == null ? "n/a" : "$" + Math.round(r.cac).toLocaleString("en-CA")]) } },
    { id: "expansion", title: "Geographic expansion", metrics: [M("Bloor West Village leads since launch", act.totals.leads, null, "n", true), M("Qualified", act.totals.qualified, null, "n", true), M("Signed", act.totals.signed, null, "n", true)], commentary: `Simulated launch scenario, not a Halden & Rowe plan. Organic leads are ${ls.organic} against ${ls.planOrganic} planned and seller leads ${ls.sellers} against ${ls.planSeller}. Qualified leads run at ${ls.qualPerWeek.toFixed(1)} a week against ${ls.slots} accept slots.` },
    { id: "agencies", title: "Agency accountability", metrics: [], commentary: "Synthetic agencies and figures. Each has an owner, an outstanding action and a next review date.", table: { caption: "Agency scorecard", head: ["Agency", "Budget ($)", "Actual ($)", "Targets met", "Outstanding", "Owner", "Next review"], rows: m.ds.agencies.map((g) => [g.name, g.budget, g.actual, (g.targetMet * 100).toFixed(0) + "%", g.outstanding, g.owner, g.nextReview]) } },
    { id: "decisions", title: "Strategic decisions", metrics: [], commentary: "Four decisions the data supports. Approving a decision here records it only. Nothing sends or changes spend.", demo: true, table: { caption: "Decisions for the board", head: ["Decision", "Evidence", "Owner"], rows: decisions } },
  ];
  const summary = [
    `${a.leads} new leads and ${a.signed} signed clients in ${monthLabel(key)}${partial ? " so far" : ""}, with fully loaded cost per signed client at ${fmtKind(a.fullCac, "money")}.`,
    `Spend paced at ${fmtKind(pace, "pct")} of the synthetic budget.`,
    `${last.label} signed clients ${cmpx(last.signed, first.signed)} on ${first.label}.`,
    `${found.filter((x) => x.severity === "high").length} high-priority findings need a decision. See Strategic decisions.`,
  ];
  void AGENTS; void NEIGHBOURHOODS; void spendIn; void monthKey;
  return { kind: "monthly", title: "Monthly partners report", periodLabel: monthLabel(key) + (partial ? " (partial month)" : ""), from, to, partial, summary, sections, actions: decisions.map((d) => d[0]) };
}
const strip = (s: string) => s.replace(/\.+$/, "");
const prevKey = (k: string) => { const y = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7)); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };

// ------------------------------------------------------------------ CSV
export function reportCsv(r: Report): (string | number | null)[][] {
  const out: (string | number | null)[][] = [[r.title], ["Period", r.periodLabel], ["Synthetic demonstration data"], [], ["Section", "Measure", "Value", "Previous period", "Change"]];
  for (const s of r.sections) {
    for (const x of s.metrics) out.push([s.title, x.label, x.value == null ? "n/a" : fmtKind(x.value, x.kind), x.prev == null ? "" : fmtKind(x.prev, x.kind), x.value != null && x.prev ? chg(x.value, x.prev) : ""]);
    if (s.table) { out.push([]); out.push([s.title, s.table.caption]); out.push(s.table.head); for (const row of s.table.rows) out.push(row); out.push([]); }
    out.push([s.title, "Commentary", s.commentary]);
  }
  out.push([], ["Summary", ...r.summary]); return out;
}
