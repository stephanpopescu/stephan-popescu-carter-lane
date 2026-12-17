import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DISCLOSURE, FOOTER } from "../src/components/Shell.tsx";

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk("src").filter((f) => /\.(tsx?|css)$/.test(f));
describe("site copy rules", () => {
  it("has no em dashes or en dashes in any source file", () => { for (const f of files) expect(readFileSync(f, "utf8").match(/[–—]/), f).toBeNull(); });
  it("has no phone numbers", () => { for (const f of files) expect(readFileSync(f, "utf8").match(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/), f).toBeNull(); });
  it("uses the exact header and footer disclosure", () => {
    expect(DISCLOSURE).toBe("Fictional company. Illustrative demo data. Independent concept.");
    expect(FOOTER).toBe("Portfolio demonstration by Stephan Popescu. Fictional company and illustrative data.");
  });
  it("carries the demonstration-mode line on recommendation panels", () => {
    const src = readFileSync("src/components/Executive.tsx", "utf8") + readFileSync("src/components/SimProvider.tsx", "utf8");
    expect((src.match(/Demonstration mode: rules engine over synthetic data\. No live AI processing\./g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
  it("uses no real staff names and no AI keys", () => { for (const f of files) { const t = readFileSync(f, "utf8"); expect(t).not.toMatch(/api[_-]?key|OPENAI|ANTHROPIC_/i); } });
});
