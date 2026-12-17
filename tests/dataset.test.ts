import { describe, expect, it } from "vitest";
import { brotliCompressSync } from "node:zlib";
import { simulate } from "../generator/simulate.ts";
import { world } from "./helpers.ts";
import { CUTOFF, WINDOW_START } from "../src/lib/time.ts";
import { joinDataset, splitDataset } from "../src/data/pack.ts";

describe("dataset integrity", () => {
  const { ds } = world();
  it("is deterministic for a seed", () => {
    const again = simulate().all;
    expect(again.leads.length).toBe(ds.leads.length);
    expect(JSON.stringify(again.leads.slice(0, 300))).toBe(JSON.stringify(ds.leads.slice(0, 300)));
    expect(again.touches.length).toBe(ds.touches.length);
  });
  it("never ships the warm-up period", () => {
    expect(ds.leads.every((l) => l.created >= WINDOW_START && l.created < CUTOFF)).toBe(true);
    expect(ds.touches.every((t) => t.t >= WINDOW_START && t.t < CUTOFF)).toBe(true);
    expect(ds.events.every((e) => e.t >= WINDOW_START)).toBe(true);
    expect(ds.drops.every((d) => d.t >= WINDOW_START)).toBe(true);
    expect(ds.meta.months[0]).toBe("2025-12");
    expect(ds.spend.every((r) => r.month >= "2025-12")).toBe(true);
    const times = ds.leads.flatMap((l) => [l.tFirst, l.tQual, l.tBook, l.tAssign, l.tAccept, l.tReject, l.tSign, l.tClose, l.tNurture, l.tLost]).filter((x) => x >= 0);
    expect(times.every((x) => x >= WINDOW_START && x < CUTOFF)).toBe(true);
    expect(ds.leads.every((l) => !("warm" in l))).toBe(true);
  });
  it("ships no warm-up campaign names and no feedback outcomes before the decision", () => {
    expect(ds.campaigns.every((c) => !/\bW\d\b/.test(c.name))).toBe(true);
    for (const l of ds.leads) { if (l.fbOutcome === 0) expect(l.tSign).toBeGreaterThanOrEqual(0); if (l.fbOutcome > 0) expect(l.tReject >= 0 || l.tNurture >= 0 || l.tLost >= 0).toBe(true); }
  });
  it("assigns an agent no later than the appointment and uses only touches at or before creation", () => {
    for (const l of ds.leads) if (l.tBook >= 0 && l.tAssign >= 0) expect(l.tAssign).toBeLessThanOrEqual(l.tBook);
    for (const t of ds.touches) expect(t.t).toBeLessThanOrEqual(ds.leads[t.lead].created);
  });
  it("uses stable sequential IDs and unique records", () => {
    expect(ds.leads[0].id).toBe("ld-00001");
    expect(new Set(ds.leads.map((l) => l.id)).size).toBe(ds.leads.length);
    expect(ds.leads.every((l, i) => l.i === i)).toBe(true);
  });
  it("has the volume and structure the brief needs", () => {
    expect(ds.leads.length).toBeGreaterThan(10000);
    expect(new Set(ds.leads.map((l) => l.nb)).size).toBe(13);
    expect(ds.campaigns.length).toBeGreaterThan(50);
  });
  it("keeps stage timestamps in order", () => {
    for (const l of ds.leads) {
      const seq = [l.created, l.tFirst, l.tQual, l.tBook, l.apptAt, l.tAccept, l.tSign, l.tClose].filter((x) => x >= 0);
      for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThanOrEqual(seq[i - 1]);
    }
  });
  it("round-trips the packed format and stays under 400 KB brotli", () => {
    const parts = splitDataset(ds);
    const back = joinDataset(JSON.parse(JSON.stringify(parts.core)), JSON.parse(JSON.stringify(parts.leads)), JSON.parse(JSON.stringify(parts.touches)));
    expect(back.leads.length).toBe(ds.leads.length);
    let bad = 0; for (let i = 0; i < ds.leads.length; i++) for (const k of Object.keys(ds.leads[i]) as (keyof (typeof ds.leads)[0])[]) if (back.leads[i][k] !== ds.leads[i][k]) bad++;
    expect(bad).toBe(0);
    expect(JSON.stringify(back.touches)).toBe(JSON.stringify([...ds.touches].sort((a, b) => a.lead - b.lead || a.t - b.t)));
    const size = Object.values(parts).reduce((a, p) => a + brotliCompressSync(Buffer.from(JSON.stringify(p))).length, 0);
    expect(size).toBeLessThan(400 * 1024);
  });
});
