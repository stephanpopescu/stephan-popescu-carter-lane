import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { FULL, STAGES, channelTable, counts, funnel, lastDays, neighbourhoodTable, opsStats, repScorecard, agentScorecard, select, spendIn, statusOf, totals, responseMinutes, attributionBy } from "../src/lib/calculations.ts";
import { CUTOFF, DAY } from "../src/lib/time.ts";
import { appointments, closedTransactions, feedbackRows, handoffs, signedClients } from "../src/data/views.ts";
import { compareRates } from "../src/lib/stats.ts";
import type { View } from "../src/lib/attribution.ts";
import { CHANNELS, NEIGHBOURHOODS } from "../src/data/entities.ts";

describe("reconciliation: every KPI equals the sum of its detail rows", () => {
  const { ds, m } = world();
  const rows = channelTable(m, FULL); const t = totals(rows); const c = counts(ds.leads);
  it("channel table sums to the funnel", () => {
    expect(t.leads).toBe(c.new); expect(t.qualified).toBe(c.qualified); expect(t.booked).toBe(c.booked); expect(t.held).toBe(c.held); expect(t.signed).toBe(c.signed);
  });
  it("neighbourhood table sums to the funnel", () => {
    const nb = neighbourhoodTable(m, FULL);
    expect(nb.reduce((a, r) => a + r.leads, 0)).toBe(c.new); expect(nb.reduce((a, r) => a + r.signed, 0)).toBe(c.signed);
    expect(nb.reduce((a, r) => a + r.buyers + r.sellers, 0)).toBe(c.new);
  });
  it("rep and agent scorecards sum to their totals", () => {
    expect(repScorecard(m, FULL).reduce((a, r) => a + r.leads, 0)).toBe(c.new);
    expect(repScorecard(m, FULL).reduce((a, r) => a + r.signed, 0)).toBe(c.signed);
    expect(agentScorecard(m, FULL).reduce((a, r) => a + r.signed, 0)).toBe(c.signed);
  });
  it("spend rows equal channel spend", () => {
    expect(Math.round(t.spend)).toBe(Math.round(ds.spend.reduce((a, r) => a + r.spend, 0)));
    expect(Math.round(spendIn(m, 0, CUTOFF))).toBe(Math.round(t.spend));
  });
  it("periods add up", () => {
    const a = select(m, { from: 0, to: 120 * DAY }).length, b = select(m, { from: 120 * DAY, to: CUTOFF }).length;
    expect(a + b).toBe(ds.leads.length);
  });
  it("entity views reconcile with the funnel", () => {
    expect(appointments(ds.leads).length).toBe(c.booked); expect(signedClients(ds.leads).length).toBe(c.signed); expect(closedTransactions(ds.leads).length).toBe(c.closed);
    expect(handoffs(ds.leads).length).toBe(ds.leads.filter((l) => l.agent >= 0).length); expect(feedbackRows(ds.leads).length).toBe(c.held);
  });
  it("event and mail leads match their entity tables", () => {
    expect(ds.leads.filter((l) => l.evt >= 0).length).toBe(ds.leads.filter((l) => l.src === CHANNELS.findIndex((x) => x.id === "events") || l.src === CHANNELS.findIndex((x) => x.id === "open_houses")).length);
    expect(ds.leads.filter((l) => l.drop >= 0).length).toBe(rows[CHANNELS.findIndex((x) => x.id === "direct_mail")].leads);
  });
});

describe("stage logic: distinct stages, no shortcuts", () => {
  const { ds } = world();
  it("a stage requires the stage before it", () => {
    for (const l of ds.leads) {
      if (l.tSign >= 0) expect(l.tAccept).toBeGreaterThanOrEqual(0);
      if (l.tAccept >= 0) expect(l.held).toBe(1);
      if (l.held === 1) expect(l.tBook).toBeGreaterThanOrEqual(0);
      if (l.tBook >= 0) expect(l.tQual).toBeGreaterThanOrEqual(0);
      if (l.tQual >= 0) expect(l.tFirst).toBeGreaterThanOrEqual(0);
      if (l.tClose >= 0) expect(l.tSign).toBeGreaterThanOrEqual(0);
    }
  });
  it("counts shrink at each stage, so an appointment is not a client", () => {
    const c = counts(ds.leads); const v = STAGES.map((s) => c[s]);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeLessThanOrEqual(v[i - 1]);
    expect(c.signed).toBeLessThan(c.held); expect(c.closed).toBeLessThan(c.signed);
  });
  it("commission only exists on closed transactions and is not property value", () => {
    for (const l of ds.leads) { if (l.commission > 0) expect(l.tClose).toBeGreaterThanOrEqual(0); if (l.tClose >= 0) expect(l.commission).toBeGreaterThan(0); }
    const max = Math.max(...ds.leads.map((l) => l.commission)); expect(max).toBeLessThan(500000);
  });
  it("one signed client per lead", () => {
    const sc = signedClients(ds.leads); expect(new Set(sc.map((s) => s.lead)).size).toBe(sc.length);
  });
});

describe("cohort-dated conversion: open leads are never lost", () => {
  const { ds, m } = world();
  it("status is lost only when a lost date exists", () => {
    for (const l of ds.leads) { const s = statusOf(l); if (s === "lost") expect(l.tLost).toBeGreaterThanOrEqual(0); if (l.tLost < 0 && l.tNurture < 0 && l.tSign < 0) expect(s).not.toBe("lost"); }
  });
  it("recent cohorts have fewer mature leads than old cohorts at late stages", () => {
    const recent = funnel(m, lastDays(30)); const old = funnel(m, { from: 0, to: 120 * DAY });
    const idx = STAGES.indexOf("closed");
    expect(recent[idx].matureN).toBeLessThan(recent[idx - 1].count * 0.2);
    expect(old[idx].matureN).toBeGreaterThan(old[idx - 1].count * 0.9);
  });
  it("mature closed rate is high even when raw closed share of a recent cohort is low", () => {
    const recent = funnel(m, lastDays(60)); const row = recent[STAGES.indexOf("closed")];
    const old = funnel(m, { from: 0, to: 150 * DAY })[STAGES.indexOf("closed")];
    expect(old.matureRate).toBeGreaterThan(0.8);
    expect(row.fromPrev!).toBeLessThan(0.3);
  });
});

describe("attribution without double counting", () => {
  const { ds, m } = world();
  const signed = ds.leads.filter((l) => l.tSign >= 0);
  for (const view of ["first", "last", "assisted", "self"] as View[]) {
    it(`${view} credits sum to the signed client count`, () => {
      const out = attributionBy(m, signed, view, "signed"); expect(out.reduce((a, b) => a + b, 0)).toBeCloseTo(signed.length, 6);
    });
  }
  it("all four views agree on the total for leads and qualified", () => {
    for (const view of ["first", "last", "assisted", "self"] as View[]) expect(attributionBy(m, ds.leads, view, "leads").reduce((a, b) => a + b, 0)).toBeCloseTo(ds.leads.length, 6);
  });
  it("Quarter Lines never takes first or last touch", () => {
    const first = attributionBy(m, signed, "first", "signed"), last = attributionBy(m, signed, "last", "signed"), assisted = attributionBy(m, signed, "assisted", "signed");
    const b = CHANNELS.findIndex((x) => x.id === "qlines"); expect(first[b]).toBe(0); expect(last[b]).toBe(0); expect(assisted[b]).toBeGreaterThan(0);
  });
});

describe("cost honesty", () => {
  const { m } = world();
  it("paid and fully loaded CAC are both defined and fully loaded is higher", () => {
    const rows = channelTable(m, FULL); const t = totals(rows);
    expect(t.paidCac).not.toBeNull(); expect(t.fullCac!).toBeGreaterThan(t.paidCac!);
    for (const r of rows) if (r.signed > 0) expect(r.fullCac!).toBeGreaterThanOrEqual(r.paidCac!);
  });
  it("referral and repeat carry allocated cost, so they are not free", () => {
    const rows = channelTable(m, FULL); for (const id of ["referral", "repeat"]) { const r = rows.find((x) => x.id === id)!; expect(r.spend + r.allocated).toBeGreaterThan(0); expect(r.allocated).toBeGreaterThan(0); }
  });
});

describe("response time and status", () => {
  const { ds, m } = world();
  it("response time runs on the business clock from the next opening", () => {
    const l = ds.leads.find((x) => x.tFirst >= 0)!; expect(responseMinutes(l)).toBeGreaterThanOrEqual(0);
    const night = ds.leads.filter((x) => x.tFirst >= 0 && ((x.created % DAY) + DAY) % DAY < 6 * 60);
    expect(night.length).toBeGreaterThan(0); expect(Math.max(...night.map((x) => responseMinutes(x)!))).toBeLessThan(2 * DAY);
  });
  it("operating stats are internally consistent", () => {
    const o = opsStats(select(m, FULL)); expect(o.contacted).toBeLessThanOrEqual(o.leads); expect(o.contactRate!).toBeGreaterThan(0.6); expect(o.medianResponse!).toBeGreaterThan(0);
  });
  it("neighbourhood list covers 13 areas", () => { expect(NEIGHBOURHOODS.length).toBe(13); });
});

describe("small samples never support a claim", () => {
  it("returns small sample under the minimum cell size", () => {
    expect(compareRates(9, 10, 1, 40).verdict).toBe("small sample"); expect(compareRates(40, 40, 10, 40).verdict).toBe("higher");
    expect(compareRates(20, 100, 21, 100).verdict).toBe("no clear difference");
  });
});
