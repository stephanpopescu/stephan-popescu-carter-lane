import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { PLAN, PRINCIPLES } from "../src/data/approach.ts";

const all = () => JSON.stringify([PLAN, PRINCIPLES]) + readFileSync("src/components/Approach.tsx", "utf8").replace(/width: "?\d+%"?/g, "");
describe("How this operates", () => {
  it("has the three phases and no career statistics", () => {
    expect(PLAN.map((p) => p.id)).toEqual(["d30", "d60", "d90"]);
    expect(all()).not.toMatch(/\d+\s?%|\+\d+|Open Concept|Chefdrop|Expedia|FAB\b|year-over-year|CAC by|CLTV/i);
  });
  it("links every responsibility to a real page", () => {
    for (const r of [...PLAN.flatMap((p) => p.items)]) expect(existsSync(r.href === "/" ? "src/app/page.tsx" : `src/app${r.href}/page.tsx`), r.href).toBe(true);
  });
  it("has no phone number", () => { expect(all()).not.toMatch(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/); });
  it("does not imply Stephan ran an inside sales team", () => { expect(all()).not.toMatch(/I (managed|ran|led) (the |an )?inside sales/i); });
  it("the old route and data file are gone", () => { expect(existsSync("src/app/track-record")).toBe(false); expect(existsSync("src/data/career-results.ts")).toBe(false); });
});
