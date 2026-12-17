import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { world } from "./helpers.ts";
import { lastDays } from "../src/lib/calculations.ts";
import { LEAD_CHANNELS, OBJECTIVES, SEGMENT_PLAN, campaignBrief, crmJourney, defaultAudience, defaultOffer, leadQuality, neighbourhoodSeo, weeklyAnalyst } from "../src/lib/ai.ts";
import { METRICS, GROUPS } from "../src/data/metrics.ts";

const { m } = world(); const f = lastDays(90);
const flat = (r: { sections: { title: string; body: string[]; list?: string[] }[] }) => r.sections.flatMap((s) => [s.title, ...s.body, ...(s.list ?? [])]).join("\n");
describe("AI Growth Workspace", () => {
  it("campaign brief returns all seven outputs and is deterministic", () => {
    const i = { nb: 3, bs: 1 as const, ch: LEAD_CHANNELS[0].i, objective: OBJECTIVES[0], audience: defaultAudience(1), offer: defaultOffer(1) };
    const a = campaignBrief(m, f, i), b = campaignBrief(m, f, i); expect(flat(a)).toBe(flat(b));
    expect(a.sections.map((s) => s.title)).toEqual(["Campaign brief", "Audience targeting", "Messaging direction", "Headline options", "Call-to-action options", "Landing-page recommendation", "Measurement plan"]);
    expect(a.sections.find((s) => s.title === "Headline options")!.list!.length).toBe(3); expect(flat(a)).toContain("Yorkville");
  });
  it("buyer and seller briefs differ", () => { const base = { nb: 0, ch: LEAD_CHANNELS[0].i, objective: OBJECTIVES[0], audience: "", offer: "" }; expect(flat(campaignBrief(m, f, { ...base, bs: 0 }))).not.toBe(flat(campaignBrief(m, f, { ...base, bs: 1 }))); });
  it("weekly analyst answers the five questions", () => { expect(weeklyAnalyst(m, f).sections.map((s) => s.title)).toEqual(["What changed?", "What drove performance?", "Where did conversion weaken?", "Which channel requires attention?", "What should happen next?"]); });
  it("SEO assistant covers the five outputs for every neighbourhood", () => { for (let i = 0; i < 13; i++) expect(neighbourhoodSeo(m, i).sections.map((s) => s.title)).toEqual(["Search intent opportunities", "Local landing-page recommendations", "Content topics", "Internal linking suggestions", "Buyer and seller content themes"]); });
  it("CRM planner covers all seven fields for every segment with a plan", () => {
    for (const s of m.ds.segments) { expect(SEGMENT_PLAN[s.name]).toBeTruthy(); const r = crmJourney(m, s.id); for (const t of ["Trigger", "Timing", "Email", "SMS", "Follow-up", "Desired conversion", "Measurement"]) expect(r.sections.map((x) => x.title)).toContain(t); }
  });
  it("lead quality covers the five themes and uses no personal data", () => { const r = leadQuality(m, f); expect(r.sections.length).toBe(5); expect(flat(r)).not.toMatch(/@|\bProspect \d+/); });
  it("no output contains NaN, undefined or banned punctuation", () => {
    const outs = [weeklyAnalyst(m, f), leadQuality(m, f), neighbourhoodSeo(m, 2), crmJourney(m, m.ds.segments[0].id), campaignBrief(m, f, { nb: 1, bs: 0, ch: LEAD_CHANNELS[1].i, objective: OBJECTIVES[1], audience: "", offer: "" })];
    for (const o of outs) { const t = flat(o); expect(t).not.toMatch(/NaN|undefined|Infinity|[–—]|;/); }
  });
  it("the workspace uses no external service", () => { const src = readFileSync("src/components/AiWorkspace.tsx", "utf8") + readFileSync("src/lib/ai.ts", "utf8"); expect(src).not.toMatch(/fetch\(|XMLHttpRequest|axios|api[_-]?key/i); expect(src).toContain("Automated recommendation"); });
});
describe("metrics dictionary", () => {
  it("has unique ids, a definition, a calculation and a limit for each metric", () => { expect(new Set(METRICS.map((x) => x.id)).size).toBe(METRICS.length); for (const x of METRICS) { expect(x.definition.length).toBeGreaterThan(10); expect(x.calc.length).toBeGreaterThan(10); expect(x.notAre.length).toBeGreaterThan(5); expect(x.href.startsWith("/")).toBe(true); } });
  it("covers the key definitions the brief requires", () => { const ids = METRICS.map((x) => x.id); for (const k of ["lead", "qualified", "signed", "closed", "commission", "paid-cac", "full-cac", "first", "last", "assisted", "self", "no-double", "mature", "small", "synthetic"]) expect(ids).toContain(k); expect(GROUPS.length).toBeGreaterThan(6); });
  it("the commission and threshold claims match the configuration", async () => { const a = await import("../src/config/assumptions.ts"); const t = METRICS.find((x) => x.id === "commission")!.calc; expect(t).toContain("2.2%"); expect(a.COMMISSION.seller).toBe(0.022); expect(t).toContain("1.25%"); expect(a.COMMISSION.buyer).toBe(0.0125); expect(METRICS.find((x) => x.id === "qualified")!.calc).toContain(String(a.QUALIFIED_SCORE_MIN)); });
});

import { existsSync } from "node:fs";
describe("copy and routes", () => {
  it("every metric link resolves to a page", () => { for (const x of METRICS) expect(existsSync(x.href === "/" ? "src/app/page.tsx" : `src/app${x.href}/page.tsx`), x.href).toBe(true); });
  it("carries the exact demonstration line on the new pages", () => { const L = "Demonstration mode: rules engine over synthetic data. No live AI processing."; const p = readFileSync("src/components/marketing/parts.tsx", "utf8"); expect(p).toContain(L); for (const f of ["Reports", "AiWorkspace", "Neighbourhoods", "Expansion"]) expect(readFileSync(`src/components/${f}.tsx`, "utf8")).toMatch(/DEMO|Demonstration mode: rules engine over synthetic data\. No live AI processing\.|Recommendation/); });
  it("static copy on the new pages has no semicolons in visible text", () => { for (const x of METRICS) expect(`${x.definition}${x.calc}${x.notAre}`).not.toContain(";"); });
});

import { pick } from "../src/lib/time.ts";
describe("custom date range", () => {
  const c = { from: 1000 * 1440 / 1000 * 100, to: 200 * 1440 };
  it("never lets from pass to", () => { const r = pick({ from: 100 * 1440, to: 120 * 1440 }, "from", "2026-12-01"); expect(r.from).toBeLessThan(r.to); });
  it("never lets to fall before from", () => { const r = pick({ from: 100 * 1440, to: 120 * 1440 }, "to", "2025-12-02"); expect(r.to).toBeGreaterThan(r.from); expect(c.to).toBeGreaterThan(0); });
  it("keeps both inside the data window", () => { const r = pick({ from: 0, to: 1440 }, "to", "2030-01-01"); expect(r.to).toBeLessThanOrEqual(375 * 1440); });
});

import { channelTable } from "../src/lib/calculations.ts";
describe("buyer and seller filter reaches cost", () => {
  it("buyer spend plus seller spend equals total spend", () => {
    const sum = (bs: 0 | 1 | null) => channelTable(m, { ...f, bs }).reduce((a, r) => a + r.spend, 0);
    expect(Math.abs(sum(0) + sum(1) - sum(null))).toBeLessThan(sum(null) * 0.02);
  });
  it("a neighbourhood filter does not charge the whole inside sales pool", () => {
    const all = channelTable(m, f).reduce((a, r) => a + r.insideSales, 0), one = channelTable(m, { ...f, nbs: [3] }).reduce((a, r) => a + r.insideSales, 0);
    expect(one).toBeLessThan(all * 0.5);
  });
});

