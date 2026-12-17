import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { CH } from "../src/data/entities.ts";
import { FULL, attributionBy, channelTable, lastDays, select } from "../src/lib/calculations.ts";
import { combos, campaignAdvice, campaignTable, auditBacklog, journey, keywordTable, monthlyByChannel, planBase, planOutcome, relationshipEconomics, scaleTo, visibility, websiteStats, DEFAULT_DISCOUNT, VISIBILITY_METHOD, LIFECYCLES } from "../src/lib/marketing.ts";
import type { View } from "../src/lib/attribution.ts";

const { m } = world();
describe("campaign and channel reconciliation", () => {
  it("campaign spend and leads add up to the channel table", () => {
    const f = lastDays(90); const camps = campaignTable(m, f); const ch = channelTable(m, f);
    expect(camps.reduce((a, c) => a + c.leads, 0)).toBe(ch.reduce((a, c) => a + c.leads, 0));
    expect(camps.reduce((a, c) => a + c.spend, 0)).toBeCloseTo(ch.reduce((a, c) => a + c.spend, 0), 0);
    expect(camps.reduce((a, c) => a + c.signed, 0)).toBe(ch.reduce((a, c) => a + c.signed, 0));
  });
  it("monthly channel series sums to the whole-year lead count for 2026 months", () => {
    const all = monthlyByChannel(m, null).reduce((a, x) => a + x.leads, 0);
    expect(all).toBe(m.ds.leads.filter((l) => l.created >= 31 * 1440).length);
  });
  it("small campaigns get no performance claim", () => {
    const rows = campaignTable(m, lastDays(30)); const small = rows.find((r) => r.leads > 0 && r.leads < 30)!;
    expect(campaignAdvice(small, rows).comment).toContain("below the 30-lead minimum");
  });
});
describe("filters and planner rounding", () => {
  it("campaign spend follows the neighbourhood filter like the channel table", () => {
    const f = { ...lastDays(90), nbs: [1] }; const camps = campaignTable(m, f); const ch = channelTable(m, f);
    expect(camps.reduce((a, c) => a + c.spend, 0)).toBeCloseTo(ch.reduce((a, c) => a + c.spend, 0), 0);
  });
  it("whole-dollar scaling hits the total exactly", () => { const b = planBase(m); for (const tot of [250000, 301337, 99999]) expect(scaleTo(b.spend, tot, true).reduce((a, x) => a + x, 0)).toBe(tot); });
});
describe("attribution views", () => {
  it("every view credits each signed client exactly once", () => {
    const ls = select(m, FULL); const signed = ls.filter((l) => l.tSign >= 0).length;
    for (const v of ["first", "last", "assisted", "self"] as View[]) expect(attributionBy(m, ls, v, "signed").reduce((a, b) => a + b, 0)).toBeCloseTo(signed, 6);
  });
});
describe("budget allocation planner", () => {
  const base = planBase(m);
  it("the current allocation reproduces current leads", () => {
    const r = planOutcome(base, base.spend); expect(r.leads).toBeCloseTo(base.leads.reduce((a, b) => a + b, 0), 6);
    expect(r.signedLo).toBeCloseTo(r.signed, 6); expect(r.signedHi).toBeCloseTo(r.signed, 6);
  });
  it("more spend gives more leads with diminishing returns", () => {
    const a = (k: number) => base.spend.map((x, i) => (i === CH.paid_social ? x * k : x));
    const l = (k: number) => planOutcome(base, a(k)).rows[CH.paid_social].leads;
    expect(l(1.5)).toBeGreaterThan(l(1)); expect(l(1.5) - l(1)).toBeGreaterThan(l(2) - l(1.5));
    expect(l(2) / l(1)).toBeLessThan(2);
  });
  it("the incrementality discount shrinks the gain from retargeting spend", () => {
    const up = base.spend.map((x, i) => (i === CH.retargeting ? x * 2 : x));
    const gain = (d: number) => planOutcome(base, up, { ...DEFAULT_DISCOUNT, retargeting: d }).rows[CH.retargeting].leads - base.leads[CH.retargeting];
    expect(gain(0.45)).toBeLessThan(gain(0)); expect(gain(0.45)).toBeCloseTo(gain(0) * 0.55, 6);
  });
  it("cutting spend lowers signed clients, and the range brackets the point estimate", () => {
    const cut = base.spend.map((x) => x * 0.8); const r = planOutcome(base, cut); const now = planOutcome(base, base.spend);
    expect(r.signed).toBeLessThan(now.signed); expect(r.signedLo).toBeLessThanOrEqual(r.signed + 1e-9); expect(r.signedHi).toBeGreaterThanOrEqual(r.signed - 1e-9);
  });
  it("fully loaded cost exceeds marketing-only cost and scaleTo keeps the total", () => {
    const r = planOutcome(base, base.spend); expect(r.fullCac!).toBeGreaterThan(r.paidCac!);
    expect(scaleTo(base.spend, 100000).reduce((a, b) => a + b, 0)).toBeCloseTo(100000, 6);
  });
  it("zero spend on a lead channel gives zero leads, not an error", () => {
    const z = base.spend.map((x, i) => (i === CH.events ? 0 : x)); expect(planOutcome(base, z).rows[CH.events].leads).toBe(0);
  });
});
describe("cross-channel combinations", () => {
  it("pairs are sorted with reliable samples first and report a lift against the single channels", () => {
    const c = combos(m); expect(c.length).toBeGreaterThan(5); const firstSmall = c.findIndex((x) => x.small);
    if (firstSmall >= 0) expect(c.slice(firstSmall).every((x) => x.small)).toBe(true);
    expect(c.filter((x) => !x.small).every((x) => x.n >= 30 && x.lift != null)).toBe(true);
  });
});
describe("website, search and relationship pages", () => {
  const keys = m.ds.meta.months.filter((k) => k >= "2026-09" && k < "2026-12");
  it("website conversion rates are between 0 and 1 and mobile converts below desktop", () => {
    const w = websiteStats(m, keys); for (const v of [w.buyerConv, w.sellerConv, w.nbConv, w.formCompletion, w.mobileConv, w.desktopConv]) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
    expect(w.mobileConv!).toBeLessThan(w.desktopConv!); expect(w.abandonment!).toBeCloseTo(1 - w.formCompletion!, 9);
  });
  it("the audit backlog is ordered by priority and names a partner and a measure", () => {
    const a = auditBacklog(m, keys); expect(a.length).toBeGreaterThan(2); const rank = { High: 0, Medium: 1, Low: 2 };
    for (let i = 1; i < a.length; i++) expect(rank[a[i].priority]).toBeGreaterThanOrEqual(rank[a[i - 1].priority]);
    expect(a.every((x) => x.partner && x.measure && x.opportunity)).toBe(true);
  });
  it("keyword leads do not exceed organic leads on the page", () => {
    const k = keywordTable(m); const byPage = new Map<string, number>(); for (const r of k) byPage.set(r.url, (byPage.get(r.url) ?? 0) + r.leads);
    for (const [url, n] of byPage) { const p = m.ds.pages.findIndex((x) => x.url === url); expect(n).toBeLessThanOrEqual(m.ds.leads.filter((l) => l.page === p && l.src === CH.organic).length + 2); }
  });
  it("visibility score is within 0 to 100 and its method is stated", () => {
    for (const s of visibility(m).series) if (s.score != null) { expect(s.score).toBeGreaterThanOrEqual(0); expect(s.score).toBeLessThanOrEqual(100); }
    expect(VISIBILITY_METHOD).toContain("demonstration dataset");
  });
  it("referral and organic are not shown as free", () => {
    const e = relationshipEconomics(m, FULL); for (const n of ["Organic search", "Referral", "Repeat clients"]) expect(e.find((x) => x.name === n)!.allocated).toBeGreaterThan(0);
  });
  it("eight lifecycle journeys carry all seven fields", () => {
    expect(LIFECYCLES.length).toBe(8); for (const j of LIFECYCLES) for (const k of ["trigger", "audience", "message", "timing", "channel", "behaviour", "measure"] as const) expect(j[k].length).toBeGreaterThan(3);
  });
});
describe("customer journeys", () => {
  it("each journey has ten stages and funnel stages never grow after qualification", () => {
    for (const bs of [0, 1] as const) { const j = journey(m, bs, FULL); expect(j.length).toBe(10); const idx = ["qualified", "assigned", "consult", "signed"].map((k) => j.find((s) => s.key === k)!.count); for (let i = 1; i < idx.length; i++) expect(idx[i]).toBeLessThanOrEqual(idx[i - 1]); }
  });
  it("the channels in a stage add up to its count", () => { const s = journey(m, 1, FULL)[5]; expect(s.byChannel.reduce((a, c) => a + c.n, 0)).toBe(s.count); });
});
