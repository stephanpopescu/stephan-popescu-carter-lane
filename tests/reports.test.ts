import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { CUTOFF, DAY } from "../src/lib/time.ts";
import { cohort, monthOptions, monthlyReport, reportCsv, weekOptions, weeklyReport, fmtKind } from "../src/lib/reports.ts";

const { m } = world();
describe("weekly leadership report", () => {
  const r = weeklyReport(m, CUTOFF);
  it("has the eleven required sections in order", () => { expect(r.sections.map((s) => s.id)).toEqual(["leads", "quality", "appointments", "signed", "cac", "spend", "channels", "neighbourhoods", "inside", "risks", "actions"]); });
  it("covers seven days ending at the cutoff", () => { expect(r.to - r.from).toBe(7 * DAY); expect(r.periodLabel).toBe("2026-12-03 to 2026-12-09"); });
  it("channel and neighbourhood tables add up to the headline lead and signed counts", () => {
    const leads = r.sections[0].metrics[0].value!; const signed = r.sections[3].metrics[0].value!;
    for (const id of ["channels", "neighbourhoods"]) { const t = r.sections.find((s) => s.id === id)!.table!; const li = t.head.indexOf("Leads"), si = t.head.indexOf("Signed"); expect(t.rows.reduce((a, x) => a + (x[li] as number), 0)).toBe(leads); expect(t.rows.reduce((a, x) => a + (x[si] as number), 0)).toBe(signed); }
  });
  it("shows marketing and fully loaded cost separately", () => { const c = r.sections.find((s) => s.id === "cac")!.metrics; expect(c.some((x) => x.label.startsWith("Marketing cost"))).toBe(true); expect(c.some((x) => x.label.startsWith("Fully loaded"))).toBe(true); const a = c[0].value!, b = c[1].value!; expect(b).toBeGreaterThan(a); });
  it("risks and actions are lists that carry the demonstration line", () => { for (const id of ["risks", "actions"]) { const s = r.sections.find((x) => x.id === id)!; expect(s.list!.length).toBeGreaterThan(0); expect(s.demo).toBe(true); } });
  it("offers twelve weeks and every week builds", () => { const w = weekOptions(12); expect(w.length).toBe(12); for (const x of w) expect(weeklyReport(m, x.to).sections.length).toBe(11); });
});
describe("monthly partners report", () => {
  const r = monthlyReport(m, "2026-11");
  it("has the ten required sections", () => { expect(r.sections.map((s) => s.id)).toEqual(["growth", "budget", "cac", "attribution", "conversion", "forecast", "relationship", "expansion", "agencies", "decisions"]); });
  it("every attribution view credits each signed client once", () => {
    const t = r.sections.find((s) => s.id === "attribution")!.table!; const signed = Number(/adds up to (\d+)/.exec(r.sections.find((s) => s.id === "attribution")!.commentary)![1]);
    for (let k = 1; k <= 3; k++) expect(Math.abs(t.rows.reduce((a, x) => a + (typeof x[k] === "number" ? (x[k] as number) : 0), 0) - signed)).toBeLessThan(1.5);
  });
  it("flags the latest month as partial and the complete months as complete", () => { expect(monthlyReport(m, "2026-12").partial).toBe(true); expect(r.partial).toBe(false); expect(monthOptions(m)[0].label).toContain("partial"); });
  it("keeps the board summary and decisions", () => { expect(r.summary.length).toBeGreaterThanOrEqual(3); expect(r.sections.find((s) => s.id === "decisions")!.table!.rows.length).toBe(4); expect(r.sections.find((s) => s.id === "decisions")!.demo).toBe(true); });
  it("never prints NaN or undefined", () => { const text = JSON.stringify(r); expect(text).not.toMatch(/NaN|undefined|Infinity/); });
});
describe("small-sample guard", () => {
  it("shows no cost per signed client under 3 signed clients", () => { const c = cohort(m, { from: CUTOFF - DAY / 4, to: CUTOFF }); expect(c.signed).toBeLessThan(3); expect(c.paidCac).toBeNull(); expect(c.fullCac).toBeNull(); expect(cohort(m, { from: CUTOFF - 28 * DAY, to: CUTOFF }).fullCac).not.toBeNull(); });
  it("decision rows record one queue entry per decision", () => { const d = monthlyReport(m, "2026-11").sections.find((s) => s.id === "decisions")!.table!.rows; expect(new Set(d.map((r) => r[0])).size).toBe(4); });
});
describe("CSV export", () => {
  it("includes every section title and the synthetic label with no NaN", () => {
    for (const r of [weeklyReport(m, CUTOFF), monthlyReport(m, "2026-10")]) {
      const flat = reportCsv(r).map((row) => row.join("|")).join("\n"); for (const s of r.sections) expect(flat).toContain(s.title); expect(flat).toContain("Synthetic demonstration data"); expect(flat).not.toMatch(/NaN|undefined/);
    }
  });
  it("formats values by kind", () => { expect(fmtKind(1234.5, "money")).toBe("$1,235"); expect(fmtKind(0.1234, "pct")).toBe("12.3%"); expect(fmtKind(null, "n")).toBe("n/a"); expect(fmtKind(30, "min")).toBe("30 min"); });
});
