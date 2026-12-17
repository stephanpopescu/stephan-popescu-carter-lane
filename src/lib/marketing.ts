// Pure logic for the Marketing Hub pages. Every number is a sum or ratio over the synthetic dataset. No page recomputes these.
import type { Lead } from "../data/types.ts";
import { CHANNELS, CH, NEIGHBOURHOODS } from "../data/entities.ts";
import { counts, median, select, spendIn, channelTable, insideSalesCost, sharedAllocation, type Filter, type Model } from "./calculations.ts";
import { INSIDE_SALES_MONTHLY, SHARED_ALLOCATION_MONTHLY } from "../config/assumptions.ts";
import { MIN_SAMPLE } from "./stats.ts";
import { CUTOFF, DAY, monthKey } from "./time.ts";

const div = (a: number, b: number) => (b > 0 ? a / b : null);

// ------------------------------------------------------------------ campaigns
export interface CampaignRow {
  camp: number; name: string; ch: number; channel: string; nb: number; focus: 0 | 1 | 2; spend: number; leads: number; qualified: number; booked: number; held: number; signed: number;
  cpl: number | null; cpql: number | null; costPerAppt: number | null; cac: number | null; conv: number | null;
}
export function campaignTable(m: Model, f: Filter): CampaignRow[] {
  const leads = select(m, { ...f, chs: null }); const by = new Map<number, Lead[]>();
  for (const l of leads) { const a = by.get(l.camp); if (a) a.push(l); else by.set(l.camp, [l]); }
  return m.ds.campaigns.map((c, i) => {
    const ls = by.get(i) ?? []; const k = counts(ls); const spend = spendIn(m, f.from, f.to, { camps: [i], nbs: f.nbs });
    return { camp: i, name: c.name, ch: c.ch, channel: CHANNELS[c.ch].name, nb: c.nb, focus: c.focus, spend, leads: ls.length, qualified: k.qualified, booked: k.booked, held: k.held, signed: k.signed,
      cpl: div(spend, ls.length), cpql: div(spend, k.qualified), costPerAppt: div(spend, k.booked), cac: div(spend, k.signed), conv: div(k.signed, ls.length) };
  });
}
export const FOCUS_LABELS = ["Buyer", "Seller", "Buyer and seller"] as const;

/** Rule-based commentary and next action for one campaign against its channel peers. */
export function campaignAdvice(row: CampaignRow, peers: CampaignRow[]): { comment: string; action: string } {
  const same = peers.filter((p) => p.ch === row.ch && p.leads >= MIN_SAMPLE);
  const rate = (r: CampaignRow) => (r.leads ? r.signed / r.leads : 0);
  if (row.leads < MIN_SAMPLE) return { comment: `Only ${row.leads} leads in this period, below the ${MIN_SAMPLE}-lead minimum for a reading.`, action: "Keep running and review when the campaign has at least " + MIN_SAMPLE + " leads." };
  const med = median(same.map(rate)) ?? 0; const mine = rate(row);
  if (row.spend > 0 && same.length >= 3 && mine < med * 0.7) return { comment: `Signs ${(mine * 100).toFixed(1)}% of leads against a ${(med * 100).toFixed(1)}% median for ${row.channel} campaigns.`, action: "Review the audience and landing page. Move budget only after a test confirms the gap." };
  if (row.spend > 0 && same.length >= 3 && mine > med * 1.3) return { comment: `Signs ${(mine * 100).toFixed(1)}% of leads against a ${(med * 100).toFixed(1)}% median for ${row.channel} campaigns.`, action: "Test a modest budget increase and watch cost per qualified lead." };
  return { comment: `Close to the ${row.channel} median on lead to signed client.`, action: "Hold the budget and keep testing creative." };
}

// ------------------------------------------------------------------ monthly channel trends (event-dated)
export function monthlyByChannel(m: Model, ch: number | null, bs?: 0 | 1 | null, nbs?: number[] | null) {
  const keys = m.ds.meta.months.filter((k) => k >= "2026-01"); const nb = nbs && nbs.length ? new Set(nbs) : null;
  const ls = m.ds.leads.filter((l) => (ch == null || l.src === ch) && (bs == null || l.bs === bs) && (!nb || nb.has(l.nb)));
  return keys.map((k) => {
    let leads = 0, qualified = 0, signed = 0;
    for (const l of ls) { if (monthKey(l.created) === k) leads++; if (l.tQual >= 0 && monthKey(l.tQual) === k) qualified++; if (l.tSign >= 0 && monthKey(l.tSign) === k) signed++; }
    let spend = 0; for (const r of m.ds.spend) if ((ch == null || m.campCh[r.camp] === ch) && r.month === k && (!nb || nb.has(m.campNb[r.camp]) || m.campNb[r.camp] < 0)) spend += r.spend;
    return { month: k, leads, qualified, signed, spend };
  });
}

// ------------------------------------------------------------------ mature channel rates
export interface ChannelRates { ch: number; n: number; qual: number; book: number; held: number; sign: number }
/** Lead-to-stage rates from leads older than 90 days, so open leads are not counted as lost. */
export function channelRates(m: Model, asOf = CUTOFF): ChannelRates[] {
  return CHANNELS.map((_, ch) => {
    const ls = m.ds.leads.filter((l) => l.src === ch && asOf - l.created > 90 * DAY); const n = ls.length;
    return { ch, n, qual: n ? ls.filter((l) => l.tQual >= 0).length / n : 0, book: n ? ls.filter((l) => l.tBook >= 0).length / n : 0, held: n ? ls.filter((l) => l.held === 1).length / n : 0, sign: n ? ls.filter((l) => l.tSign >= 0).length / n : 0 };
  });
}

// ------------------------------------------------------------------ Budget Allocation Planner
export interface PlanBase { spend: number[]; leads: number[]; rates: ChannelRates[]; fixedMonthly: number }
export const DEFAULT_DISCOUNT = { retargeting: 0.45, paid_search: 0.35 } as const;
export type Discount = { retargeting: number; paid_search: number };
/** Baseline: the average month over the last 90 days. */
export function planBase(m: Model, asOf = CUTOFF): PlanBase {
  const from = asOf - 90 * DAY; const leads = select(m, { from, to: asOf });
  const spend = CHANNELS.map((_, ch) => spendIn(m, from, asOf, { chs: [ch] }) / 3);
  const l = CHANNELS.map((_, ch) => leads.filter((x) => x.src === ch).length / 3);
  const fixedMonthly = INSIDE_SALES_MONTHLY + Object.values(SHARED_ALLOCATION_MONTHLY).reduce((a, b) => a + b, 0);
  return { spend, leads: l, rates: channelRates(m, asOf), fixedMonthly };
}
export interface PlanRow { ch: number; name: string; spend: number; leads: number; qualified: number; booked: number; signed: number; lo: number; hi: number }
export interface PlanResult { rows: PlanRow[]; spend: number; leads: number; qualified: number; booked: number; signed: number; signedLo: number; signedHi: number; paidCac: number | null; fullCac: number | null; fullCacLo: number | null; fullCacHi: number | null }
function leadsAt(base: PlanBase, ch: number, spend: number, disc: Discount, bShift = 0): number {
  const c = CHANNELS[ch]; const cur = base.leads[ch]; const s0 = base.spend[ch];
  if (!c.leadChannel || s0 <= 0) return 0;
  if (spend <= 0) return 0;
  const b = Math.min(1, Math.max(0.3, c.curveB + bShift));
  const raw = cur * Math.pow(spend / s0, b);
  const d = c.id === "retargeting" ? disc.retargeting : c.id === "paid_search" ? disc.paid_search : 0;
  return raw > cur ? cur + (raw - cur) * (1 - d) : raw; // the discount trims extra leads from added spend. Cuts take the full curve.
}
/** Scenario outcome per month for a proposed allocation. Range comes from the response exponent plus or minus 0.1. Not a forecast. */
export function planOutcome(base: PlanBase, alloc: number[], disc: Discount = DEFAULT_DISCOUNT): PlanResult {
  const rows = CHANNELS.map((c, ch) => {
    const leads = leadsAt(base, ch, alloc[ch], disc); const r = base.rates[ch];
    const lo = leadsAt(base, ch, alloc[ch], disc, alloc[ch] >= base.spend[ch] ? -0.1 : 0.1) * r.sign, hi = leadsAt(base, ch, alloc[ch], disc, alloc[ch] >= base.spend[ch] ? 0.1 : -0.1) * r.sign;
    return { ch, name: c.name, spend: alloc[ch], leads, qualified: leads * r.qual, booked: leads * r.book, signed: leads * r.sign, lo, hi };
  });
  const sum = (k: keyof PlanRow) => rows.reduce((a, r) => a + (r[k] as number), 0);
  const spend = sum("spend"), signed = sum("signed"), lo = sum("lo"), hi = sum("hi");
  return { rows, spend, leads: sum("leads"), qualified: sum("qualified"), booked: sum("booked"), signed, signedLo: lo, signedHi: hi,
    paidCac: div(spend, signed), fullCac: div(spend + base.fixedMonthly, signed), fullCacLo: div(spend + base.fixedMonthly, hi), fullCacHi: div(spend + base.fixedMonthly, lo) };
}
/** Scale an allocation so it sums to the total, keeping proportions. */
export function scaleTo(alloc: number[], total: number, whole = false): number[] {
  const s = alloc.reduce((a, b) => a + b, 0); if (s <= 0) return alloc;
  const out = alloc.map((x) => (x * total) / s); if (!whole) return out;
  const r = out.map(Math.round); const k = r.indexOf(Math.max(...r)); r[k] += Math.round(total) - r.reduce((a, b) => a + b, 0); return r;
}

// ------------------------------------------------------------------ attribution reconciliation helper
export function sumCredits(xs: number[]): number { return xs.reduce((a, b) => a + b, 0); }

// ------------------------------------------------------------------ cross-channel combinations
export interface Combo { a: number; b: number; n: number; signed: number; rate: number; lift: number | null; small: boolean }
/** Pairs of channels that both touched a lead before it was created. Compared with the average of the two channels' own lead-to-signed rates. */
export function combos(m: Model, asOf = CUTOFF): Combo[] {
  const single = new Map<number, { n: number; s: number }>();
  const pair = new Map<string, { n: number; s: number }>();
  for (const l of m.ds.leads) {
    if (asOf - l.created <= 90 * DAY) continue;
    const chs = [...new Set(m.touchesByLead[l.i].map((t) => t.ch))].sort((x, y) => x - y); const signed = l.tSign >= 0 ? 1 : 0;
    for (const c of chs) { const o = single.get(c) ?? { n: 0, s: 0 }; o.n++; o.s += signed; single.set(c, o); }
    for (let i = 0; i < chs.length; i++) for (let j = i + 1; j < chs.length; j++) { const k = chs[i] + "-" + chs[j]; const o = pair.get(k) ?? { n: 0, s: 0 }; o.n++; o.s += signed; pair.set(k, o); }
  }
  return [...pair.entries()].map(([k, v]) => {
    const [a, b] = k.split("-").map(Number); const ra = single.get(a), rb = single.get(b); const base = ra && rb ? (ra.s / ra.n + rb.s / rb.n) / 2 : null;
    const rate = v.s / v.n; return { a, b, n: v.n, signed: v.s, rate, lift: base ? rate / base : null, small: v.n < MIN_SAMPLE };
  }).sort((x, y) => Number(x.small) - Number(y.small) || y.rate - x.rate);
}

// ------------------------------------------------------------------ channel optimisation rules
export interface Opportunity { headline: string; action: string }
export function channelOpportunities(m: Model, f: Filter, ch: number): Opportunity[] {
  const rows = channelTable(m, f); const r = rows[ch]; const out: Opportunity[] = [];
  const peers = rows.filter((x) => x.leads >= MIN_SAMPLE && CHANNELS[x.ch].leadChannel);
  if (r.leads < MIN_SAMPLE) return [{ headline: `Only ${r.leads} leads in this period.`, action: "Widen the period before judging this channel." }];
  const medQual = median(peers.map((x) => x.qualRate ?? 0)) ?? 0; const medConv = median(peers.map((x) => x.convRate ?? 0)) ?? 0;
  if (r.pacing != null && r.pacing > 1.1) out.push({ headline: `Spending ${(r.pacing * 100).toFixed(0)}% of budget.`, action: "Check pacing and decide whether to hold or trim the remainder of the month." });
  if (r.pacing != null && r.pacing < 0.85) out.push({ headline: `Spending only ${(r.pacing * 100).toFixed(0)}% of budget.`, action: "Find out whether delivery is limited or the budget can move to a stronger channel." });
  if (r.qualRate != null && r.qualRate < medQual * 0.85) out.push({ headline: `Qualification rate ${(r.qualRate * 100).toFixed(0)}% against a ${(medQual * 100).toFixed(0)}% channel median.`, action: "Tighten audience and form questions so fewer unqualified leads reach inside sales." });
  if (r.convRate != null && r.convRate > medConv * 1.2 && CHANNELS[ch].curveB < 1) out.push({ headline: `Lead to signed ${(r.convRate * 100).toFixed(1)}% against a ${(medConv * 100).toFixed(1)}% median.`, action: "Test a modest budget increase. Returns diminish, so raise it in steps." });
  if (r.convRate != null && r.convRate < medConv * 0.8) out.push({ headline: `Lead to signed ${(r.convRate * 100).toFixed(1)}% against a ${(medConv * 100).toFixed(1)}% median.`, action: "Review lead quality with agent feedback before adding spend." });
  if (!out.length) out.push({ headline: "No clear gap against the other channels.", action: "Hold the budget and keep testing creative." });
  return out;
}

// ------------------------------------------------------------------ website
export interface WebStats {
  sessions: number; organic: number; paid: number; returning: number; mobile: number; formStarts: number; leads: number;
  buyerConv: number | null; sellerConv: number | null; nbConv: number | null; consultations: number; formCompletion: number | null; abandonment: number | null; mobileConv: number | null; desktopConv: number | null;
}
export function websiteStats(m: Model, keys: string[]): WebStats {
  const set = new Set(keys); const rows = m.ds.pageMonths.filter((r) => set.has(r.month)); const kind = (p: number) => m.ds.pages[p].kind;
  const sum = (fn: (r: (typeof rows)[number]) => number, pred: (r: (typeof rows)[number]) => boolean = () => true) => rows.filter(pred).reduce((a, r) => a + fn(r), 0);
  const leadsBy = (pred: (l: Lead) => boolean) => m.ds.leads.filter((l) => l.page >= 0 && set.has(monthKey(l.created)) && pred(l)).length;
  const sessions = sum((r) => r.sessions); const mobile = sum((r) => r.mobile); const formStarts = sum((r) => r.formStarts); const leads = leadsBy(() => true);
  const mobileLeads = sum((r) => r.mobileLeads);
  const conv = (k: string) => div(leadsBy((l) => kind(l.page) === k), sum((r) => r.sessions, (r) => kind(r.page) === k));
  return { sessions, organic: sum((r) => r.organic), paid: sum((r) => r.paid), returning: sum((r) => r.returning), mobile, formStarts, leads,
    buyerConv: conv("buyer"), sellerConv: conv("seller"), nbConv: conv("neighbourhood"), consultations: leadsBy((l) => kind(l.page) === "consultation"),
    formCompletion: div(leads, formStarts), abandonment: formStarts ? 1 - leads / formStarts : null, mobileConv: div(mobileLeads, mobile), desktopConv: div(leads - mobileLeads, sessions - mobile) };
}
export interface AuditItem { page: string; issue: string; opportunity: string; impact: string; priority: "High" | "Medium" | "Low"; partner: string; status: "Open" | "In test" | "Planned" | "Done"; measure: string; evidence: string }
/** Conversion audit backlog. Items are generated from the page data, so the priorities move when the data does. */
export function auditBacklog(m: Model, keys: string[]): AuditItem[] {
  const set = new Set(keys); const out: AuditItem[] = []; const w = websiteStats(m, keys);
  const pageConv = m.ds.pages.map((pg, p) => { const s = m.ds.pageMonths.filter((r) => r.page === p && set.has(r.month)).reduce((a, r) => a + r.sessions, 0); const l = m.ds.leads.filter((x) => x.page === p && set.has(monthKey(x.created))).length; return { pg, s, l, conv: s ? l / s : 0 }; });
  const med = median(pageConv.filter((x) => x.s >= 500).map((x) => x.conv)) ?? 0;
  if (w.mobileConv != null && w.desktopConv != null && w.mobileConv < w.desktopConv * 0.85) out.push({ page: "All lead forms", issue: `Mobile converts ${(w.mobileConv * 100).toFixed(1)}% against ${(w.desktopConv * 100).toFixed(1)}% on desktop.`, opportunity: "Improve mobile form completion with fewer fields and a sticky call to action.", impact: `About ${Math.round(w.mobile * (w.desktopConv - w.mobileConv))} more leads over the period at desktop conversion (illustrative).`, priority: "High", partner: "Website partner", status: "Planned", measure: "Mobile conversion rate", evidence: "Page-month sessions and leads" });
  if (w.abandonment != null && w.abandonment > 0.3) out.push({ page: "Buyer enquiry form", issue: `${(w.abandonment * 100).toFixed(0)}% of started forms are not completed.`, opportunity: "Reduce friction in the buyer enquiry process.", impact: `Each 5 points of completion is about ${Math.round(w.formStarts * 0.05)} leads (illustrative).`, priority: "High", partner: "Conversion optimization partner", status: "In test", measure: "Form completion rate", evidence: "Form starts against leads" });
  for (const x of pageConv.filter((p) => p.s >= 500).sort((a, b) => a.conv - b.conv).slice(0, 3)) if (x.conv < med * 0.9) out.push({ page: x.pg.name, issue: `Converts ${(x.conv * 100).toFixed(1)}% against a ${(med * 100).toFixed(1)}% page median.`, opportunity: x.pg.kind === "seller" || x.pg.kind === "consultation" ? "Improve the seller consultation call to action." : x.pg.kind === "off_market" ? "Improve off-market property registration conversion." : x.pg.kind === "snapshot" ? "Increase neighbourhood snapshot registrations." : "Rework the page headline, proof and form placement.", impact: `${Math.round(x.s * (med - x.conv))} more leads at the median rate (illustrative).`, priority: x.conv < med * 0.75 ? "High" : "Medium", partner: "Website partner", status: "Open", measure: "Page conversion rate", evidence: `${x.s.toLocaleString("en-CA")} sessions` });
  out.push({ page: "Retargeting audiences", issue: "Audiences are built on all visitors and ignore which pages show high intent.", opportunity: "Improve retargeting audiences based on high-intent pages (seller, consultation, off-market).", impact: "Lower wasted impressions and a better lead to signed rate on retargeting (assumption to test).", priority: "Medium", partner: "Paid social agency", status: "Planned", measure: "Retargeting cost per qualified lead", evidence: "Channel table" });
  out.push({ page: "Neighbourhood pages", issue: "Pages rank for buyer terms but offer no seller valuation step.", opportunity: "Add a valuation call to action and a market snapshot registration to each neighbourhood page.", impact: "More seller leads from existing organic traffic (assumption to test).", priority: "Low", partner: "SEO partner", status: "Open", measure: "Seller leads from neighbourhood pages", evidence: "Keyword and page tables" });
  const order = { High: 0, Medium: 1, Low: 2 } as const; return out.sort((a, b) => order[a.priority] - order[b.priority]);
}

// ------------------------------------------------------------------ SEO and AI search
export interface KeywordRow { id: string; text: string; nb: number; intent: string; position: number; volume: number; visits: number; leads: number; qualified: number; appts: number; url: string }
export function keywordTable(m: Model): KeywordRow[] {
  return m.ds.keywords.map((k) => {
    const ls = m.ds.leads.filter((l) => l.page === k.page && l.src === CH.organic);
    const share = m.ds.keywords.filter((x) => x.page === k.page).reduce((a, x) => a + x.visits, 0) || 1; const w = k.visits / share;
    const c = counts(ls);
    return { id: k.id, text: k.text, nb: k.nb, intent: k.intent, position: k.position, volume: k.volume, visits: k.visits, leads: Math.round(ls.length * w), qualified: Math.round(c.qualified * w), appts: Math.round(c.booked * w), url: k.url };
  });
}
/** Visibility score: share of the eight sample prompts, in the latest month, where the brand is mentioned (50 percent) and cited (30 percent), plus neighbourhood named (20 percent). Demonstration dataset. */
export const VISIBILITY_METHOD = "Score = 100 x (0.5 x mention + 0.3 x citation + 0.2 x neighbourhood named), averaged over the sample prompts for the month. It uses the labelled demonstration dataset only. No AI platform was queried.";
export function visibility(m: Model) {
  const months = [...new Set(m.ds.aiPrompts.flatMap((p) => p.snapshots.map((s) => s.month)))].sort();
  const score = (k: string) => { const ss = m.ds.aiPrompts.map((p) => p.snapshots.find((s) => s.month === k)).filter((s): s is NonNullable<typeof s> => !!s); return ss.length ? (100 * ss.reduce((a, s) => a + 0.5 * +s.mention + 0.3 * +s.cited + 0.2 * +s.neighbourhood, 0)) / ss.length : null; };
  return { months, series: months.map((k) => ({ month: k, score: score(k) })) };
}

// ------------------------------------------------------------------ CRM and relationship economics
export interface SourceEconomics { name: string; leads: number; toAppt: number | null; toSigned: number | null; cac: number | null; allocated: number; repeat: number | null }
/** Paid versus organic versus referral versus repeat. Allocated cost is included so referral and organic are not shown as free. */
export function relationshipEconomics(m: Model, f: Filter): SourceEconomics[] {
  const groups: [string, number[]][] = [["Paid media", [CH.paid_search, CH.paid_social, CH.retargeting]], ["Organic search", [CH.organic]], ["Referral", [CH.referral]], ["Repeat clients", [CH.repeat]]];
  const all = select(m, f);
  return groups.map(([name, chs]) => {
    const ls = all.filter((l) => chs.includes(l.src)); const c = counts(ls);
    const spend = chs.reduce((a, ch) => a + spendIn(m, f.from, f.to, { chs: [ch] }), 0); const allocated = chs.reduce((a, ch) => a + sharedAllocation(CHANNELS[ch].id, f.from, f.to), 0);
    const clients = m.ds.leads.filter((l) => chs.includes(l.src) && l.tSign >= 0); const returning = clients.filter((l) => l.existing === 1 || l.src === CH.repeat).length;
    return { name, leads: ls.length, toAppt: div(c.booked, ls.length), toSigned: div(c.signed, ls.length), cac: div(spend + allocated, c.signed), allocated, repeat: clients.length ? returning / clients.length : null };
  });
}
/** Illustrative lifetime value: average commission per signed client times expected transactions per client over ten years. Not property value. */
export const LTV_ASSUMPTION = { transactionsPerClient: 1.6, years: 10 };
export function lifetimeValue(m: Model): number | null {
  const signed = m.ds.leads.filter((l) => l.tSign >= 0 && l.commission > 0); if (!signed.length) return null;
  return (signed.reduce((a, l) => a + l.commission, 0) / signed.length) * LTV_ASSUMPTION.transactionsPerClient;
}
export function crmCac(m: Model, f: Filter): number | null {
  const chs = [CH.crm_email, CH.referral, CH.repeat]; const ls = select(m, f).filter((l) => chs.includes(l.src)); const k = counts(ls).signed;
  const cost = chs.reduce((a, ch) => a + spendIn(m, f.from, f.to, { chs: [ch] }) + sharedAllocation(CHANNELS[ch].id, f.from, f.to), 0); return div(cost, k);
}

// ------------------------------------------------------------------ events and direct mail
export interface EventStat { ev: number; leads: number; qualified: number; appts: number; signed: number; followUp: number | null; costPerAttendee: number | null; costPerSigned: number | null }
export function eventStats(m: Model): EventStat[] {
  const by = new Map<number, Lead[]>(); for (const l of m.ds.leads) if (l.evt >= 0) { const a = by.get(l.evt); if (a) a.push(l); else by.set(l.evt, [l]); }
  return m.ds.events.map((e, i) => {
    const ls = by.get(i) ?? []; const c = counts(ls);
    return { ev: i, leads: ls.length, qualified: c.qualified, appts: c.booked, signed: c.signed, followUp: ls.length ? ls.filter((l) => l.tFirst >= 0).length / ls.length : null, costPerAttendee: div(e.cost, e.attendance), costPerSigned: div(e.cost, c.signed) };
  });
}
export interface DropStat { drop: number; leads: number; qualified: number; appts: number; signed: number; cpl: number | null; cac: number | null }
export function dropStats(m: Model): DropStat[] {
  const by = new Map<number, Lead[]>(); for (const l of m.ds.leads) if (l.drop >= 0) { const a = by.get(l.drop); if (a) a.push(l); else by.set(l.drop, [l]); }
  return m.ds.drops.map((d, i) => { const ls = by.get(i) ?? []; const c = counts(ls); return { drop: i, leads: ls.length, qualified: c.qualified, appts: c.booked, signed: c.signed, cpl: div(d.cost, ls.length), cac: div(d.cost, c.signed) }; });
}
/** Brand and community touchpoints kept apart: exposure, engagement, capture, direct response, assisted. */
export function brandCommunity(m: Model) {
  const qlines = CH.qlines, hall = CH.community; const touched = (ch: number) => m.ds.leads.filter((l) => m.touchesByLead[l.i].some((t) => t.ch === ch));
  const imp = (ch: number) => m.ds.spend.filter((r) => m.campCh[r.camp] === ch).reduce((a, r) => a + r.impressions, 0);
  const spend = (ch: number) => m.ds.spend.filter((r) => m.campCh[r.camp] === ch).reduce((a, r) => a + r.spend, 0);
  const direct = (ch: number) => m.ds.leads.filter((l) => l.src === ch);
  const hallEvents = m.ds.events.filter((e) => e.type === "hall" || e.type === "community");
  return [qlines, hall].map((ch) => ({
    ch, name: CHANNELS[ch].name, spend: spend(ch), exposure: imp(ch) || (ch === hall ? hallEvents.reduce((a, e) => a + e.registrations, 0) : 0), engagement: ch === hall ? hallEvents.reduce((a, e) => a + e.attendance, 0) : 0,
    captured: direct(ch).length, directSigned: direct(ch).filter((l) => l.tSign >= 0).length, assisted: touched(ch).filter((l) => l.src !== ch).length, assistedSigned: touched(ch).filter((l) => l.src !== ch && l.tSign >= 0).length,
  }));
}

// ------------------------------------------------------------------ journeys
export interface JourneyStage { key: string; label: string; count: number; byChannel: { ch: number; n: number }[]; note: string }
const byCh = (ls: Lead[]) => CHANNELS.map((_, ch) => ({ ch, n: ls.filter((l) => l.src === ch).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
export function journey(m: Model, bs: 0 | 1, f: Filter): JourneyStage[] {
  const ls = select(m, { ...f, bs, chs: null }); const st = (key: string, label: string, set: Lead[], note: string): JourneyStage => ({ key, label, count: set.length, byChannel: byCh(set), note });
  const web = ls.filter((l) => l.page >= 0);
  return [
    st("sources", bs ? "Neighbourhood campaigns, paid search, social, SEO, mail and events" : "Paid search, paid social, organic search and referrals", ls, "Lead count by acquisition source. The first and last touches can differ, see Channel Overview."),
    st("web", bs ? "Seller landing page" : "Website property discovery", web, "Leads that came through a tracked website page."),
    st("enquiry", bs ? "Market report or home valuation enquiry" : "Buyer enquiry or registration", ls, "A lead is one unique record across all channels."),
    st("crm", "CRM capture and segmentation", ls.filter((l) => l.tFirst >= 0), "Leads reached at least once, so they can be segmented in the CRM."),
    st("nurture", bs ? "Personalized nurture" : "Email and SMS nurture", ls.filter((l) => l.tNurture >= 0 || l.tQual < 0), "Leads in nurture or not yet qualified. Nurture touches after creation are not in the shipped touch table."),
    st("qualified", "Inside sales qualification", ls.filter((l) => l.tQual >= 0), "Qualified by the score and a conversation."),
    st("assigned", "Agent assignment", ls.filter((l) => l.tAssign >= 0), "Handed to an agent after a booked appointment."),
    st("consult", bs ? "Seller consultation" : "Buyer consultation", ls.filter((l) => l.held === 1), "Appointments held."),
    st("signed", bs ? "Signed listing client" : "Signed client", ls.filter((l) => l.tSign >= 0), "Signed clients. An accepted opportunity is not yet a client."),
    st("relationship", "Ongoing relationship and referrals", ls.filter((l) => l.tSign >= 0 && l.tClose >= 0), "Closed transactions that enter the relationship program."),
  ];
}

export { NEIGHBOURHOODS };

// ------------------------------------------------------------------ lifecycle journeys (CRM page, Email and SMS page)
export interface Lifecycle { id: string; name: string; trigger: string; audience: string; message: string; timing: string; channel: string; behaviour: string; measure: string; steps: string[] }
export const LIFECYCLES: Lifecycle[] = [
  { id: "lc1", name: "New buyer nurture", trigger: "Buyer enquiry or registration", audience: "New enquiries, buyer", message: "Welcome, how the process works, neighbourhood guide matched to the enquiry", timing: "Day 0, 2, 5, 9, 14", channel: "Email, then SMS reply prompt", behaviour: "Books a buyer consultation", measure: "Consultation booking rate within 21 days", steps: ["Enquiry", "Welcome email", "Neighbourhood guide", "SMS check-in", "Consultation offer"] },
  { id: "lc2", name: "New seller nurture", trigger: "Valuation or market report request", audience: "New enquiries, seller", message: "Report delivery, what drives price locally, an offer to talk", timing: "Day 0, 1, 4, 8, 15", channel: "Email, call from inside sales", behaviour: "Accepts a seller consultation", measure: "Seller appointments per 100 requests", steps: ["Request", "Report sent", "Local price drivers", "Call attempt", "Consultation offer"] },
  { id: "lc3", name: "Long-term buyer engagement", trigger: "Qualified but not ready, 90 days or more", audience: "Long-term prospects", message: "Monthly market snapshot and new listings in the chosen neighbourhoods", timing: "Monthly", channel: "Email", behaviour: "Re-engages and asks to restart the search", measure: "Re-engagement rate per quarter", steps: ["Not ready", "Monthly snapshot", "Listing alert", "Reply or click", "Back to inside sales"] },
  { id: "lc4", name: "Seller education and valuation nurture", trigger: "Homeowner, thinking about selling in 6 to 18 months", audience: "Active sellers and previous sellers", message: "Preparation guide, neighbourhood sale results, valuation update", timing: "Every 3 weeks, then at 6 months", channel: "Email, direct mail drop", behaviour: "Requests an updated valuation", measure: "Valuation requests per 1,000 contacts", steps: ["Education start", "Preparation guide", "Local sale results", "Valuation update", "Consultation"] },
  { id: "lc5", name: "Past-client relationship program", trigger: "Closing date plus 30 days", audience: "Past clients", message: "Anniversary note, annual home value update, invitations to community events", timing: "30 days, then every quarter", channel: "Email, mail, events", behaviour: "Stays engaged and refers or returns", measure: "Repeat and referral leads per 100 past clients", steps: ["Closing", "Thank you", "Anniversary", "Home value update", "Event invitation"] },
  { id: "lc6", name: "Referral and advocacy program", trigger: "Positive feedback or a referral received", audience: "Past clients and referral partners", message: "Thank you, how to refer, a simple way to introduce someone", timing: "Within 2 days, then at 30 days", channel: "Email, personal call from the agent", behaviour: "Introduces a friend or colleague", measure: "Referral enquiries per 100 advocates", steps: ["Trigger", "Thank you", "Referral ask", "Introduction", "Feedback to referrer"] },
  { id: "lc7", name: "Event follow-up", trigger: "Registration or attendance at an event", audience: "Event attendees, consented contacts only", message: "Thanks, event notes, one relevant next step", timing: "Within 24 hours, then day 7", channel: "Email, SMS where consented", behaviour: "Starts an enquiry", measure: "Enquiries per 100 attendees", steps: ["Event", "Thank you", "Event notes", "Relevant offer", "Enquiry or stop"] },
  { id: "lc8", name: "Dormant contact reactivation", trigger: "No engagement in 12 months", audience: "Dormant contacts", message: "A single useful update, then a preference check", timing: "Three sends over 6 weeks", channel: "Email", behaviour: "Opens, clicks or replies, or unsubscribes cleanly", measure: "Reactivation rate", steps: ["Dormant", "Useful update", "Preference check", "Reply or click", "Active or removed"] },
];
