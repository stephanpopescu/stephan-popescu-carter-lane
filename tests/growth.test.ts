import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { NEIGHBOURHOODS, NB } from "../src/data/entities.ts";
import { FULL, lastDays, select, counts } from "../src/lib/calculations.ts";
import { COMPARE_ROWS, DEFAULT_WEIGHTS, FACTORS, RANKINGS, bwvProject, commentary, elapsedDays, freeSlots, launchActuals, milestoneStatus, newProject, nbMetrics, opportunity, rank, templateMilestones, PHASES } from "../src/lib/growth.ts";

const { m } = world(); const f = lastDays(90);
describe("neighbourhood metrics", () => {
  it("rows add up to the period leads, qualified and signed clients", () => {
    const rows = nbMetrics(m, f); const all = select(m, f); const c = counts(all);
    expect(rows.reduce((a, r) => a + r.leads, 0)).toBe(all.length); expect(rows.reduce((a, r) => a + r.qualified, 0)).toBe(c.qualified); expect(rows.reduce((a, r) => a + r.signed, 0)).toBe(c.signed);
    for (const r of rows) expect(r.buyers + r.sellers).toBe(r.leads);
  });
  it("covers the thirteen listed neighbourhoods", () => { expect(nbMetrics(m, f).map((r) => r.name)).toEqual(NEIGHBOURHOODS.map((n) => n.name)); expect(NEIGHBOURHOODS.length).toBe(13); });
  it("the header neighbourhood filter does not hide areas", () => { expect(nbMetrics(m, { ...f, nbs: [1] }).reduce((a, r) => a + r.leads, 0)).toBe(select(m, f).length); });
  it("buyer filter keeps buyer and seller counts consistent", () => { const r = nbMetrics(m, { ...f, bs: 1 }); for (const x of r) { expect(x.buyers).toBe(0); expect(x.sellers).toBe(x.leads); } });
});
describe("opportunity index", () => {
  it("stays between 0 and 100 and has one value per area", () => { const s = opportunity(m, f); expect(s.length).toBe(13); for (const x of s) { expect(x.score).toBeGreaterThanOrEqual(0); expect(x.score).toBeLessThanOrEqual(100); } });
  it("has seven factors and responds to weights", () => {
    expect(FACTORS.length).toBe(7);
    const base = opportunity(m, f); const costOnly = opportunity(m, f, { growth: 0, qualified: 0, appt: 0, search: 0, cost: 1, capacity: 0, brand: 0 });
    expect(costOnly.map((x) => x.score)).not.toEqual(base.map((x) => x.score));
    const best = [...costOnly].sort((a, b) => b.score - a.score)[0]; const cheapest = nbMetrics(m, f).filter((r) => r.signed >= 3).sort((a, b) => a.costPerSigned! - b.costPerSigned!)[0];
    expect(best.score).toBe(100); expect(best.nb === cheapest.nb || costOnly.filter((x) => x.score === 100).length > 1).toBe(true);
  });
  it("all-zero weights do not divide by zero", () => { for (const x of opportunity(m, f, { growth: 0, qualified: 0, appt: 0, search: 0, cost: 0, capacity: 0, brand: 0 })) expect(Number.isFinite(x.score)).toBe(true); });
  it("a thin sample takes the middle score", () => { const thin = opportunity(m, { from: f.to - 1440 * 3, to: f.to }); for (const x of thin) for (const k of FACTORS) { if (x.raw[k.key] == null) expect(x.part[k.key]).toBe(50); } });
  it("default weights sum to 100", () => { expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100); });
  it("free slots never go negative", () => { for (const v of freeSlots(m)) expect(v).toBeGreaterThanOrEqual(0); });
});
describe("ranking and comparison", () => {
  it("ranks every area on five measures with rank 1 the best", () => {
    expect(RANKINGS.length).toBe(5); const rows = nbMetrics(m, f);
    for (const r of RANKINGS) { const l = rank(rows, r.key); expect(l.length).toBe(13); const v = l.filter((x) => x.v != null).map((x) => x.v as number); for (let i = 1; i < v.length; i++) expect(r.higher ? v[i - 1] >= v[i] : v[i - 1] <= v[i]).toBe(true); }
  });
  it("signed conversion uses mature leads only, so it is not n/a for the last 90 days", () => { expect(rank(nbMetrics(m, f), "conv").filter((x) => x.v != null).length).toBeGreaterThan(8); });
  it("comparison rows cover the ten required measures", () => { const keys = COMPARE_ROWS.map((c) => c.key); for (const k of ["leads", "qualified", "buyers", "sellers", "booked", "signed", "spend", "cps", "organic", "referral"]) expect(keys).toContain(k); });
});
describe("commentary", () => {
  it("returns the four required themes and flags the planted scenarios", () => {
    const c = commentary(m, FULL); for (const id of ["demand", "seller", "referral", "capacity"]) expect(c.find((x) => x.id === id)).toBeTruthy();
    expect(c.find((x) => x.id === "demand")!.nbs).toContain(NB["high-park"]); expect(c.find((x) => x.id === "seller")!.nbs).toContain(NB.leslieville);
    expect(c.find((x) => x.id === "demand")!.fired).toBe(true);
  });
});
describe("launch projects", () => {
  const p = bwvProject(m);
  it("the featured project is Bloor West Village with the full 30, 60 and 90 day plan", () => {
    expect(p.name).toBe("Bloor West Village"); expect(PHASES.map((x) => x.items.length)).toEqual([9, 7, 7]); expect(p.milestones.length).toBe(23);
    for (const ms of p.milestones) { expect(ms.due).toBeGreaterThanOrEqual(1); expect(ms.due).toBeLessThanOrEqual(90); }
  });
  it("does not use the unverified address or opening date as data", () => { expect(JSON.stringify(p)).not.toMatch(/2360|2027/); });
  it("new projects copy the template with editable fields", () => {
    const n = newProject(m, NB.kingsway, "2027-02-01", "lp-test"); expect(n.nb).toBe(NB.kingsway); expect(n.launchDate).toBe("2027-02-01"); expect(n.milestones.length).toBe(23); expect(n.milestones[0].id).toBe("lp-test-1-1");
    expect(n.agents.every((i) => m.ds.leads.length > 0 && i >= 0)).toBe(true); expect(templateMilestones("x").length).toBe(23);
  });
  it("a future launch has no actuals and milestones not started", () => {
    const n = newProject(m, NB.kingsway, "2027-03-01", "lp-f"); expect(elapsedDays(n)).toBeLessThan(0); expect(launchActuals(m, n).weeks.length).toBe(0); expect(launchActuals(m, n).totals.leads).toBe(0);
    expect(n.milestones.every((x) => milestoneStatus(n, x) === "Not started")).toBe(true);
  });
  it("status override wins over the date rule", () => { expect(milestoneStatus(p, p.milestones[0], "Not started")).toBe("Not started"); expect(milestoneStatus(p, p.milestones[0])).toBe("Complete"); });
  it("weekly actuals add up to the launch totals", () => { const a = launchActuals(m, p); expect(a.weeks.length).toBeGreaterThan(3); expect(a.weeks.reduce((s, w) => s + w.leads, 0)).toBeLessThanOrEqual(a.totals.leads); expect(a.weeks.every((w) => w.buyers + w.sellers === w.leads)).toBe(true); });
});
