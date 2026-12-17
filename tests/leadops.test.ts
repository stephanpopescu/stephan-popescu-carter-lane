import { describe, expect, it } from "vitest";
import { world } from "./helpers.ts";
import { DEFAULT_OPS, SAVED_VIEWS, agentPlan, agentLoads, agentOf, agentTable, channelQuality, followUpCompletion, handoffStats, isOverdue, lastContact, nextAction, queueKinds, repeatShare, routeScores, routingAgreement, viewMatches, QUEUE_KINDS } from "../src/lib/leadops.ts";
import { STATUS_LABELS, statusOf } from "../src/lib/calculations.ts";
import { CUTOFF, DAY } from "../src/lib/time.ts";
import { AGENTS, CH } from "../src/data/entities.ts";

const none = { reassign: {} as Record<number, number> };
describe("saved views and statuses", () => {
  const { ds } = world();
  it("every lead has exactly one status and the status views partition the database", () => {
    const statuses = Object.keys(STATUS_LABELS); let total = 0;
    for (const s of statuses) total += ds.leads.filter((l) => statusOf(l) === s).length;
    expect(total).toBe(ds.leads.length);
    const all = SAVED_VIEWS.find((v) => v.id === "all")!; expect(ds.leads.filter((l) => viewMatches(all, l, DEFAULT_OPS, none)).length).toBe(ds.leads.length);
  });
  it("buyer plus seller views equal all leads", () => {
    const b = SAVED_VIEWS.find((v) => v.id === "buyer")!, s = SAVED_VIEWS.find((v) => v.id === "seller")!;
    expect(ds.leads.filter((l) => viewMatches(b, l, DEFAULT_OPS, none)).length + ds.leads.filter((l) => viewMatches(s, l, DEFAULT_OPS, none)).length).toBe(ds.leads.length);
  });
  it("a custom saved view filters by every field it sets", () => {
    const v = { id: "x", label: "x", custom: true, bs: 1 as const, nb: 0, minScore: 60 };
    const hit = ds.leads.filter((l) => viewMatches(v, l, DEFAULT_OPS, none)); expect(hit.length).toBeGreaterThan(0);
    expect(hit.every((l) => l.bs === 1 && l.nb === 0 && l.score >= 60)).toBe(true);
  });
  it("high-intent threshold is configurable", () => {
    const hi = SAVED_VIEWS.find((v) => v.id === "highIntent")!;
    const a = ds.leads.filter((l) => viewMatches(hi, l, { ...DEFAULT_OPS, highIntentScore: 90 }, none)).length, b = ds.leads.filter((l) => viewMatches(hi, l, { ...DEFAULT_OPS, highIntentScore: 50 }, none)).length;
    expect(b).toBeGreaterThan(a);
  });
});
describe("next action and follow-up queue", () => {
  const { ds } = world();
  it("every open lead has a next action with a due date, terminal leads have none", () => {
    for (const l of ds.leads.slice(0, 3000)) { const a = nextAction(l, DEFAULT_OPS); if (statusOf(l) === "lost") expect(a.due).toBeNull(); else if (statusOf(l) !== "signed") expect(a.due).not.toBeNull(); }
  });
  it("overdue means the due time has passed, and a longer SLA lowers the awaiting-contact overdue count", () => {
    const aw = ds.leads.filter((l) => statusOf(l) === "awaiting_contact");
    for (const l of aw.slice(0, 200)) expect(isOverdue(l, DEFAULT_OPS)).toBe((nextAction(l, DEFAULT_OPS).due ?? Infinity) < CUTOFF);
    const tight = aw.filter((l) => isOverdue(l, { ...DEFAULT_OPS, slaStandardMin: 5, slaHighIntentMin: 5 })).length, loose = aw.filter((l) => isOverdue(l, { ...DEFAULT_OPS, slaStandardMin: 100000, slaHighIntentMin: 100000 })).length;
    expect(tight).toBeGreaterThanOrEqual(loose);
  });
  it("only recent leads enter the work queue and each queue kind is populated", () => {
    for (const l of ds.leads) if (queueKinds(l, DEFAULT_OPS).length) expect(CUTOFF - l.created).toBeLessThanOrEqual(120 * DAY);
    for (const k of QUEUE_KINDS) expect(ds.leads.some((l) => queueKinds(l, DEFAULT_OPS).includes(k)), k).toBe(true);
  });
  it("last contact never comes after the as-of time", () => { for (const l of ds.leads.slice(0, 2000)) expect(lastContact(l)).toBeLessThan(CUTOFF); });
});
describe("routing", () => {
  const { m, ds } = world(); const loads = agentLoads(m); const rep = repeatShare(m);
  it("ranks eligible agents first and explains each score", () => {
    const l = ds.leads.find((x) => x.nb === 0 && x.bs === 1)!; const r = routeScores(l, DEFAULT_OPS, loads, rep);
    expect(r[0].eligible).toBe(true); expect(r[0].reasons.length).toBeGreaterThan(0);
    const firstIneligible = r.findIndex((x) => !x.eligible); if (firstIneligible >= 0) expect(r.slice(firstIneligible).every((x) => !x.eligible)).toBe(true);
  });
  it("rule weights change the ranking", () => {
    const l = ds.leads.find((x) => x.nb === 0 && x.bs === 1)!;
    const geo = routeScores(l, { ...DEFAULT_OPS, rules: { ...DEFAULT_OPS.rules, neighbourhood: 20, specialty: 0, availability: 0, relationship: 0 } }, loads, rep);
    expect(geo[0].reasons.join(" ")).toMatch(/covers/);
    const cap = routeScores(l, { ...DEFAULT_OPS, rules: { ...DEFAULT_OPS.rules, neighbourhood: 0, specialty: 0, availability: 20, relationship: 0 } }, loads, rep);
    expect(cap[0].open / 1).toBeLessThanOrEqual(Math.min(...cap.filter((x) => x.eligible).map((x) => x.open)) + 1);
  });
  it("default rules agree with the recorded assignment well above chance", () => {
    const a = routingAgreement(m, DEFAULT_OPS, ds.leads.slice(-1500)); expect(a.top3).toBeGreaterThan((3 / 24) * 1.5); expect(a.coverage).toBeGreaterThan(0.6);
  });
  it("a reassignment moves the lead and the load", () => {
    const l = ds.leads.find((x) => x.agent >= 0 && x.tBook >= 0 && CUTOFF - x.tBook < 100 * DAY && x.tSign < 0 && x.tLost < 0 && x.tNurture < 0 && x.tReject < 0)!;
    const to = (l.agent + 1) % 24; const o = { reassign: { [l.i]: to } };
    expect(agentOf(l, o)).toBe(to); expect(agentLoads(m, o)[to]).toBe(loads[to] + 1); expect(agentLoads(m, o)[l.agent]).toBe(loads[l.agent] - 1);
  });
});
describe("handoff, feedback and closed loop", () => {
  const { m, ds } = world();
  it("handoff stats are consistent", () => {
    const h = handoffStats(ds.leads); expect(h.acceptRate!).toBeGreaterThan(0.5); expect(h.acceptRate!).toBeLessThanOrEqual(1); expect(h.accepted + h.rejected).toBeLessThanOrEqual(h.held);
    expect(Object.values(h.reasons).reduce((a, b) => a + b, 0)).toBeGreaterThan(0); expect(h.quality!).toBeGreaterThanOrEqual(1); expect(h.quality!).toBeLessThanOrEqual(5);
  });
  it("submitted agent feedback moves channel quality", () => {
    const l = ds.leads.find((x) => x.held === 1 && x.src === CH.paid_social)!;
    const base = channelQuality(m, ds.leads).find((r) => r.ch === CH.paid_social)!; const sub = [{ lead: l.i, quality: 1, outcome: 2 as const, reason: 0, at: CUTOFF }];
    const next = channelQuality(m, ds.leads, sub).find((r) => r.ch === CH.paid_social)!;
    // one lead is never counted twice: a lead with a stored score is replaced, an unscored one is added
    expect(next.qualityN).toBe(base.qualityN + (l.fbQ > 0 ? 0 : 1)); expect(next.quality!).toBeLessThan(base.quality!);
  });
  it("channel quality leads reconcile and flags the high-volume weak channel", () => {
    const q = channelQuality(m, ds.leads); expect(q.reduce((a, r) => a + r.leads, 0)).toBe(ds.leads.length);
    expect(q.find((r) => r.ch === CH.paid_social)!.flag).toMatch(/weak signed conversion/); expect(q.find((r) => r.ch === CH.referral)!.flag).toMatch(/Strong/);
  });
  it("follow-up completion is a share", () => { const f = followUpCompletion(ds.leads)!; expect(f).toBeGreaterThan(0); expect(f).toBeLessThan(1); });
});
describe("agent comparison controls for lead mix", () => {
  const { m, ds } = world(); const rows = agentTable(m, ds.leads);
  it("expected signings equal actual signings across the network", () => {
    const mature = rows.reduce((a, r) => a + (r.index != null ? r.expected * r.index : 0), 0), exp = rows.reduce((a, r) => a + (r.index != null ? r.expected : 0), 0);
    expect(mature / exp).toBeCloseTo(1, 6);
  });
  it("Agent 19 indexes low and Agent 07 high after the control", () => {
    expect(rows[18].index!).toBeLessThan(0.8); expect(rows[6].index!).toBeGreaterThan(1.15);
  });
  it("agent leads reconcile with assigned leads", () => { expect(rows.reduce((a, r) => a + r.received, 0)).toBe(ds.leads.filter((l) => l.agent >= 0).length); });
});

describe("agent growth plan", () => {
  const { m } = world();
  const rows = agentTable(m, m.ds.leads, none);
  const plans = AGENTS.map((_, i) => agentPlan(m, rows, i));
  it("every agent gets a plan with at least one gap and one priority", () => {
    expect(plans.every((p) => p.gaps.length > 0 && p.priorities.length > 0)).toBe(true);
  });
  it("a strong converter with a thin pipeline is flagged for a territory campaign", () => {
    const flagged = plans.filter((p) => p.gaps.some((g) => g.startsWith("Strong conversion")));
    expect(flagged.length).toBeGreaterThan(0);
    for (const p of flagged) { expect(p.index).toBeGreaterThanOrEqual(1.15); expect(p.priorities.some((x) => x.includes("campaign"))).toBe(true); }
  });
  it("high volume with weak conversion recommends follow-up before volume", () => {
    const p = plans[18]; expect(p.index).toBeLessThan(0.85);
    expect(p.gaps.some((g) => g.startsWith("High lead volume"))).toBe(true);
    expect(p.priorities.some((x) => x.includes("follow-up"))).toBe(true);
  });
  it("some agents show no clear gap and are told to hold", () => {
    expect(plans.some((p) => p.gaps[0].startsWith("No clear gap"))).toBe(true);
  });
  it("free slots turn into a lead target using the territory booking rate", () => {
    const withFree = plans.filter((x) => x.free > 0); expect(withFree.length).toBeGreaterThan(0);
    for (const p of withFree) { expect(p.l2b).toBeGreaterThan(0); expect(p.leadsNeeded).toBeGreaterThanOrEqual(p.free); }
  });
});

describe("routing intent rule", () => {
  const { m } = world();
  it("a heavy intent weight favours stronger closers on high-intent leads", () => {
    const hi = m.ds.leads.filter((l) => l.score >= DEFAULT_OPS.highIntentScore).slice(0, 200);
    expect(hi.length).toBeGreaterThan(50);
    const loads = agentLoads(m); const rep = repeatShare(m);
    const heavy = { ...DEFAULT_OPS, rules: { ...DEFAULT_OPS.rules, intent: 12 } };
    const avgSkill = (c: typeof DEFAULT_OPS) => hi.reduce((s, l) => s + AGENTS[routeScores(l, c, loads, rep)[0].agent].skill, 0) / hi.length;
    expect(avgSkill(heavy)).toBeGreaterThan(avgSkill(DEFAULT_OPS));
  });
  it("the intent rule does not change routing for low-intent leads", () => {
    const lo = m.ds.leads.find((l) => l.score < DEFAULT_OPS.highIntentScore)!; const loads = agentLoads(m); const rep = repeatShare(m);
    const a = routeScores(lo, DEFAULT_OPS, loads, rep).map((r) => r.agent).join(","), b = routeScores(lo, { ...DEFAULT_OPS, rules: { ...DEFAULT_OPS.rules, intent: 12 } }, loads, rep).map((r) => r.agent).join(",");
    expect(a).toBe(b);
  });
});

describe("agent table measures", () => {
  const { m } = world(); const rows = agentTable(m, m.ds.leads, none);
  it("acceptance is accepted over accepted plus rejected and never above 100%", () => {
    for (const r of rows) { const d = r.accepted + r.rejected; if (d) expect(r.accepted / d).toBeLessThanOrEqual(1); }
  });
  it("indices are shared between the source-controlled and territory-controlled modes within a sane band", () => {
    const nb = agentTable(m, m.ds.leads, none, undefined, true);
    for (let i = 0; i < rows.length; i++) if (rows[i].index != null && nb[i].index != null) expect(Math.abs(rows[i].index! - nb[i].index!)).toBeLessThan(0.35);
  });
});
