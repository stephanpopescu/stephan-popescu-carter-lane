import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import * as S from "../src/engine/scenarios.ts";
import { SCENARIO } from "../src/config/scenarios.ts";
import { CHANNELS, CH } from "../src/data/entities.ts";
import { channelTable, FULL, select } from "../src/lib/calculations.ts";

const fired = (fs: S.Finding[], entity: string) => fs.find((f) => f.entity === entity)?.fired === true;
describe("twelve planted scenarios are detectable, and controls stay quiet", () => {
  const { m } = world();
  it("1 paid social: high volume, weak appointment conversion", () => {
    expect(S.s1PaidSocial(m).fired).toBe(true);
    const rows = channelTable(m, FULL); const search = rows[CH.paid_search], social = rows[CH.paid_social];
    expect(social.bookRate! / search.bookRate!).toBeLessThan(0.65); expect(social.leads / rows.reduce((a, r) => a + r.leads, 0)).toBeGreaterThan(0.25);
  });
  it("2 Leaside qualified-to-appointment gap, other neighbourhoods clear", () => {
    const f = S.s2NeighbourhoodGap(m); expect(fired(f, SCENARIO.s2_leasideGap.neighbourhood)).toBe(true); expect(f.filter((x) => x.fired).length).toBe(1);
  });
  it("3 response time worsens and contact rate falls", () => {
    expect(S.s3Response(m).fired).toBe(true);
    const wk = S.weeklyOps(m); expect(wk[20].median!).toBeLessThan(15); expect(wk.slice(-3).every((w) => w.median! >= 25)).toBe(true);
  });
  it("4 referral signs more at a lower fully loaded cost with allocated cost shown", () => {
    const f = S.s4Referral(m); expect(f.fired).toBe(true); const r = channelTable(m, FULL)[CH.referral]; expect(r.allocated).toBeGreaterThan(0);
  });
  it("5 Yorkville page: high traffic, weak conversion, others clear", () => {
    const f = S.s5LandingPage(m); expect(fired(f, "yorkville")).toBe(true); expect(f.filter((x) => x.fired).length).toBe(1);
  });
  it("6 High Park: rising demand, low capture, others clear", () => {
    const f = S.s6Demand(m); expect(fired(f, "high-park")).toBe(true); expect(f.filter((x) => x.fired).length).toBe(1);
  });
  it("7 Leslieville: strong seller interest, thin paid, others clear", () => {
    const f = S.s7Seller(m); expect(fired(f, "leslieville")).toBe(true); expect(f.filter((x) => x.fired).length).toBe(1);
  });
  it("8 Agent 07 thin pipeline and Agent 19 weak conversion, nobody else", () => {
    const f = S.s8Agents(m); expect(fired(f, "ag-07")).toBe(true); expect(fired(f, "ag-19")).toBe(true); expect(f.filter((x) => x.fired).length).toBe(2);
  });
  it("9 events: strong attendance, low follow-up", () => { expect(S.s9Events(m).fired).toBe(true); });
  it("10 mail drop 4 outperforms on QR response, Quarter Lines assists only", () => {
    const f = S.s10Mail(m); expect(fired(f, `drop-${SCENARIO.s10_mailQlines.dropNumber}`)).toBe(true); expect(f.filter((x) => x.entity.startsWith("drop") && x.fired).length).toBe(1); expect(fired(f, "qlines")).toBe(true);
  });
  it("11 Bloor West Village launch: organic ahead, sellers behind, capacity short", () => {
    const f = S.s11Launch(m); expect(f.fired).toBe(true); const s = S.launchStats(m); expect(s.organic / s.planOrganic).toBeGreaterThan(1.15); expect(s.sellers / s.planSeller).toBeLessThan(0.8);
  });
  it("12 dormant segment is large and ranked by modelled value", () => {
    expect(S.s12Dormant(m).fired).toBe(true); const r = S.dormantRank(m); for (let i = 1; i < r.length; i++) expect(r[i].value).toBeLessThanOrEqual(r[i - 1].value);
  });
  it("channel list and lead counts stay as configured", () => { expect(CHANNELS.length).toBe(13); expect(select(m, FULL).length).toBeGreaterThan(10000); });
});
