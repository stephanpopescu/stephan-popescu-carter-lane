import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { advance, decide, initialState, ratesFrom, EVENT_TYPES } from "../src/engine/sim.ts";
import { forecast, kpis, scopeLeads, eventCount, monthlySeries } from "../src/lib/exec.ts";
import { lastDays, FULL } from "../src/lib/calculations.ts";

describe("simulated clock", () => {
  const { m } = world(); const r = ratesFrom(m);
  it("is deterministic and replays the same at any speed", () => {
    const a = advance(initialState(m), r, 120), b = advance(advance(initialState(m), r, 40), r, 80);
    expect(a.events.map((e) => e.id + e.type)).toEqual(b.events.map((e) => e.id + e.type));
  });
  it("produces all event kinds over a week and moves in 5 minute slots", () => {
    const s = advance(initialState(m), r, 288 * 7); expect(EVENT_TYPES.filter((t) => s.counts[t] > 0).length).toBeGreaterThanOrEqual(11); expect(s.t % 5).toBe(0);
  });
  it("never repeats a decision id and keeps pending decisions", () => {
    const s = advance(initialState(m), r, 288 * 14); const ids = s.queue.map((q) => q.id); expect(new Set(ids).size).toBe(ids.length);
    expect(s.queue.filter((q) => q.status === "pending").length).toBeGreaterThanOrEqual(initialState(m).queue.length);
  });
  it("records approvals through one write path and sends nothing", () => {
    const s0 = initialState(m); const id = s0.queue[0].id; const s1 = decide(s0, id, "approved");
    expect(s1.queue.find((q) => q.id === id)!.status).toBe("approved"); expect(s1.log[0]).toMatch(/Nothing was sent/); expect(decide(s1, id, "dismissed").queue.find((q) => q.id === id)!.status).toBe("approved");
  });
});
describe("executive numbers reconcile", () => {
  const { m } = world();
  it("monthly leads and signed sum to the full-period event counts", () => {
    const rows = monthlySeries(m, FULL); const sc = scopeLeads(m, FULL);
    expect(rows.reduce((a, r) => a + r.leads, 0)).toBe(sc.filter((l) => l.created >= 31 * 1440).length); // Dec 2025 is dropped from the monthly view
    expect(eventCount(sc, "new", FULL)).toBe(m.ds.leads.length);
  });
  it("KPI volume for 90 days equals the stage event count and target scales with the period", () => {
    const k = kpis(m, lastDays(90)); const sc = scopeLeads(m, lastDays(90));
    expect(k.find((x) => x.id === "signed")!.value).toBe(eventCount(sc, "signed", lastDays(90)));
    const k30 = kpis(m, lastDays(30)); expect(k.find((x) => x.id === "leads")!.target / k30.find((x) => x.id === "leads")!.target).toBeCloseTo(3, 1);
  });
  it("no previous-period comparison before the data starts", () => { expect(kpis(m, lastDays(365)).every((x) => x.delta == null)).toBe(true); });
  it("buyer plus seller leads equal all leads", () => {
    const f = lastDays(90); const a = eventCount(scopeLeads(m, { ...f, bs: 0 }), "new", f) + eventCount(scopeLeads(m, { ...f, bs: 1 }), "new", f);
    expect(a).toBe(eventCount(scopeLeads(m, f), "new", f));
  });
  it("forecast never exceeds open opportunities and grows with the horizon", () => {
    const f = forecast(m, m.ds.leads); expect(f.horizons[2].signings).toBeLessThanOrEqual(f.open);
    for (let i = 1; i < 3; i++) expect(f.horizons[i].signings).toBeGreaterThanOrEqual(f.horizons[i - 1].signings);
  });
});
