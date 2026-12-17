// Lead operations: status, next action, follow-up buckets, routing, normalized agent comparison, closed-loop channel quality.
// Pure functions over the dataset plus an OpsConfig of user-editable settings. Nothing here is persisted or sent.
import type { Lead } from "../data/types.ts";
import { AGENTS, CH, CHANNELS, NEIGHBOURHOODS, FEEDBACK_OUTCOMES } from "../data/entities.ts";
import { CUTOFF, DAY, queueTime } from "./time.ts";
import { median, responseMinutes, statusOf, type Model, type Status } from "./calculations.ts";
import { MIN_SAMPLE } from "./stats.ts";

export interface OpsConfig {
  slaStandardMin: number; slaHighIntentMin: number; highIntentScore: number;
  targets: { medianResponse: number; contactRate: number; qualRate: number; followUp: number; attendance: number; acceptance: number; booked: number; signed: number };
  rules: { neighbourhood: number; specialty: number; availability: number; relationship: number; intent: number; capacityCap: number };
}
export const DEFAULT_OPS: OpsConfig = {
  slaStandardMin: 15, slaHighIntentMin: 5, highIntentScore: 70,
  targets: { medianResponse: 15, contactRate: 0.7, qualRate: 0.5, followUp: 0.7, attendance: 0.75, acceptance: 0.9, booked: 0.5, signed: 0.095 },
  rules: { neighbourhood: 4, specialty: 3, availability: 2, relationship: 1, intent: 1, capacityCap: 1.2 },
};
export interface FeedbackSubmission { lead: number; quality: number; outcome: 0 | 1 | 2; reason: number; at: number }
export interface Reassignment { lead: number; from: number; to: number; at: number; why: string }
export interface OpsState { config: OpsConfig; reassign: Record<number, number>; routingLog: Reassignment[]; feedback: FeedbackSubmission[]; done: Record<number, number>; savedViews: SavedView[]; assetRequests: { agent: number; kind: string; note: string; at: number }[]; plans: SavedPlan[]; launches: LaunchProject[]; msStatus: Record<string, string>; martech: Record<string, string> }
import type { LaunchProject } from "./growth.ts";
export interface SavedPlan { id: string; name: string; at: number; total: number; alloc: number[]; signedBase: number; signedProposed: number }
export interface SavedView { id: string; label: string; custom?: boolean; q?: string; status?: Status | ""; bs?: 0 | 1 | null; nb?: number | null; src?: number | null; minScore?: number }

export const agentOf = (l: Lead, ops?: { reassign: Record<number, number> }) => (ops && ops.reassign[l.i] != null ? ops.reassign[l.i] : l.agent);
export const slaFor = (l: Lead, c: OpsConfig) => (l.score >= c.highIntentScore ? c.slaHighIntentMin : c.slaStandardMin);
export const isTerminal = (l: Lead) => l.tSign >= 0 || l.tLost >= 0;
export const isHighIntent = (l: Lead, c: OpsConfig) => l.score >= c.highIntentScore && !isTerminal(l);
export const prospectName = (l: Lead) => `Prospect ${l.id.slice(3)}`;

/** Last recorded contact or stage event at or before the as-of time. */
export function lastContact(l: Lead, asOf = CUTOFF): number {
  const ts = [l.tFirst, l.tQual, l.tBook, l.held === 1 ? l.apptAt : -1, l.tAccept, l.tNurture].filter((x) => x >= 0 && x < asOf);
  return ts.length ? Math.max(...ts) : -1;
}
export interface NextAction { label: string; due: number | null }
export function nextAction(l: Lead, c: OpsConfig, asOf = CUTOFF): NextAction {
  const s = statusOf(l, asOf); const lc = lastContact(l, asOf);
  switch (s) {
    case "new": case "awaiting_contact": return { label: "Call and email the prospect", due: queueTime(l.created) + slaFor(l, c) };
    case "contacted": return { label: "Qualify: confirm timeline and goals", due: lc + 3 * DAY };
    case "qualified": return { label: "Offer an appointment", due: lc + 2 * DAY };
    case "appointment_booked": return l.apptAt > asOf ? { label: "Confirm the appointment", due: l.apptAt - DAY } : { label: "Record the appointment outcome", due: l.apptAt + DAY };
    case "appointment_held": return { label: "Agent to accept or decline", due: lc + 2 * DAY };
    case "handed_to_agent": return { label: "Agent follow-up and signing conversation", due: lc + 5 * DAY };
    case "nurture": return { label: "Nurture check-in", due: lc + 21 * DAY };
    case "signed": return { label: l.tClose >= 0 ? "Request a referral" : "Support the transaction", due: l.tClose >= 0 ? l.tClose + 30 * DAY : null };
    case "lost": return { label: "No action", due: null };
  }
}
export const isOverdue = (l: Lead, c: OpsConfig, asOf = CUTOFF) => { const a = nextAction(l, c, asOf); return a.due != null && a.due < asOf && !isTerminal(l); };

export const QUEUE_KINDS = ["awaiting", "overdue", "highIntent", "unresponsive", "nurture", "appointments", "reengage", "reassign"] as const;
export type QueueKind = (typeof QUEUE_KINDS)[number];
export const QUEUE_LABELS: Record<QueueKind, string> = { awaiting: "New leads awaiting contact", overdue: "Follow-ups due", highIntent: "High-intent prospects", unresponsive: "Unresponsive prospects", nurture: "Long-term nurture", appointments: "Upcoming appointments", reengage: "Re-engagement opportunities", reassign: "Needs reassignment" };
export const WORK_WINDOW_DAYS = 120;
/** Which work-queue lists a lead belongs to. Only leads created in the last WORK_WINDOW_DAYS are worked. */
export function queueKinds(l: Lead, c: OpsConfig, asOf = CUTOFF): QueueKind[] {
  if (asOf - l.created > WORK_WINDOW_DAYS * DAY || l.created >= asOf) return [];
  const s = statusOf(l, asOf); const k: QueueKind[] = []; const lc = lastContact(l, asOf);
  if (s === "awaiting_contact" || s === "new") k.push("awaiting");
  if (isOverdue(l, c, asOf)) k.push("overdue");
  if (isHighIntent(l, c) && s !== "handed_to_agent") k.push("highIntent");
  if (s === "contacted" && l.attempts >= 2 && asOf - lc > 14 * DAY) k.push("unresponsive");
  if (s === "nurture") k.push("nurture");
  if (l.apptAt >= asOf && l.apptAt < asOf + 7 * DAY && l.held === -1) k.push("appointments");
  if ((s === "lost" && (l.lostReason === 0 || l.lostReason === 1)) || (s === "nurture" && asOf - lc > 60 * DAY)) k.push("reengage");
  if (l.tReject >= 0 && l.tSign < 0 && l.tLost < 0) k.push("reassign");
  return k;
}

export const SAVED_VIEWS: SavedView[] = [
  { id: "all", label: "All leads" }, { id: "new", label: "New leads", status: "new" }, { id: "highIntent", label: "High-intent leads" }, { id: "buyer", label: "Buyer leads", bs: 0 }, { id: "seller", label: "Seller leads", bs: 1 },
  { id: "unassigned", label: "Unassigned leads" }, { id: "awaiting", label: "Awaiting contact", status: "awaiting_contact" }, { id: "overdue", label: "Follow-up overdue" }, { id: "agent", label: "Agent assigned" },
  { id: "booked", label: "Appointment booked", status: "appointment_booked" }, { id: "nurture", label: "Nurture", status: "nurture" }, { id: "signed", label: "Signed clients", status: "signed" }, { id: "lost", label: "Lost opportunities", status: "lost" },
];
export function viewMatches(v: SavedView, l: Lead, c: OpsConfig, ops: { reassign: Record<number, number> }, asOf = CUTOFF): boolean {
  if (v.status && statusOf(l, asOf) !== v.status) return false;
  if (v.bs != null && l.bs !== v.bs) return false;
  if (v.nb != null && l.nb !== v.nb) return false;
  if (v.src != null && l.src !== v.src) return false;
  if (v.minScore != null && l.score < v.minScore) return false;
  if (v.q) { const q = v.q.toLowerCase(); if (!(`${l.id} ${prospectName(l)} ${NEIGHBOURHOODS[l.nb].name} ${CHANNELS[l.src].name}`.toLowerCase().includes(q))) return false; }
  if (v.custom) return true;
  switch (v.id) {
    case "highIntent": return isHighIntent(l, c);
    case "unassigned": return agentOf(l, ops) < 0 && l.tQual >= 0 && !isTerminal(l);
    case "overdue": return isOverdue(l, c, asOf);
    case "agent": return agentOf(l, ops) >= 0;
  }
  return true;
}

// ------------------------------------------------------------------ routing
export interface RouteScore { agent: number; score: number; eligible: boolean; reasons: string[]; open: number }
export function agentLoads(m: Model, ops?: { reassign: Record<number, number> }, asOf = CUTOFF): number[] {
  const out = AGENTS.map(() => 0);
  for (const l of m.ds.leads) {
    const a = agentOf(l, ops); if (a < 0 || l.tBook < 0 || asOf - l.tBook > 120 * DAY || asOf - l.tBook < 0) continue;
    if (l.tSign >= 0 || l.tLost >= 0 || l.tNurture >= 0 || l.tReject >= 0) continue; out[a]++;
  }
  return out;
}
export function repeatShare(m: Model): number[] {
  const rec = AGENTS.map(() => 0), tot = AGENTS.map(() => 0);
  for (const l of m.ds.leads) if (l.agent >= 0) { tot[l.agent]++; if (l.existing === 1) rec[l.agent]++; }
  return tot.map((t, i) => (t ? rec[i] / t : 0));
}
export function routeScores(l: Lead, c: OpsConfig, loads: number[], rep: number[]): RouteScore[] {
  const maxRep = Math.max(...rep, 0.0001);
  return AGENTS.map((a, i) => {
    const reasons: string[] = []; let score = 0;
    const nbMatch = a.nbs.includes(l.nb); if (nbMatch) { score += c.rules.neighbourhood; reasons.push("covers " + NEIGHBOURHOODS[l.nb].name); }
    const spec = a.specialty === "both" ? 0.6 : (a.specialty === "seller") === (l.bs === 1) ? 1 : 0; score += c.rules.specialty * spec;
    if (spec === 1) reasons.push(l.bs ? "seller specialist" : "buyer specialist"); else if (spec === 0) reasons.push("outside specialty");
    const avail = Math.max(0, 1 - loads[i] / a.slots); score += c.rules.availability * avail; reasons.push(`${loads[i]} of ${a.slots} slots used`);
    if (l.existing === 1) { const r = rep[i] / maxRep; score += c.rules.relationship * r; if (r > 0.6) reasons.push("strong repeat-client record"); }
    if (l.score >= c.highIntentScore) { const sk = Math.min(1, a.skill / 1.4); score += c.rules.intent * sk; if (sk > 0.8) reasons.push("strong closer for a high-intent lead"); }
    const eligible = loads[i] < a.slots * c.rules.capacityCap; if (!eligible) reasons.push("over capacity");
    return { agent: i, score, eligible, reasons, open: loads[i] };
  }).sort((x, y) => Number(y.eligible) - Number(x.eligible) || y.score - x.score);
}
/** Share of assigned leads where the actual agent is in the top three recommended agents. */
export function routingAgreement(m: Model, c: OpsConfig, leads: Lead[]): { n: number; top1: number; top3: number; coverage: number } {
  const loads = agentLoads(m); const rep = repeatShare(m); let top1 = 0, top3 = 0, n = 0, cov = 0;
  for (const l of leads) { if (l.agent < 0) continue; n++; if (AGENTS[l.agent].nbs.includes(l.nb)) cov++; const r = routeScores(l, c, loads, rep); if (r[0].agent === l.agent) top1++; if (r.slice(0, 3).some((x) => x.agent === l.agent)) top3++; }
  return { n, top1: n ? top1 / n : 0, top3: n ? top3 / n : 0, coverage: n ? cov / n : 0 };
}

// ------------------------------------------------------------------ rep and handoff metrics
export function followUpCompletion(leads: Lead[], asOf = CUTOFF): number | null {
  const due = leads.filter((l) => asOf - l.created > DAY); if (!due.length) return null;
  return due.filter((l) => l.tFirst >= 0 && l.tFirst - l.created <= DAY).length / due.length;
}
export function handoffStats(leads: Lead[], extra: FeedbackSubmission[] = []) {
  const assigned = leads.filter((l) => l.tAssign >= 0); const held = leads.filter((l) => l.held === 1);
  const accepted = held.filter((l) => l.tAccept >= 0).length; const rejected = held.filter((l) => l.tReject >= 0).length;
  const decided = accepted + rejected;
  const reasons: Record<string, number> = {}; for (const l of leads) if (l.rejectReason >= 0) { const k = ["Not ready to proceed", "Price expectations", "Outside agent specialty", "Capacity", "Chose another agent"][l.rejectReason]; reasons[k] = (reasons[k] ?? 0) + 1; }
  // A submitted score or outcome replaces the stored one for that lead, so one lead is never counted twice.
  const over = new Set(extra.map((f) => f.lead));
  const q = [...held.filter((l) => l.fbQ > 0 && !over.has(l.i)).map((l) => l.fbQ), ...extra.map((f) => f.quality)];
  const outcomes = [0, 0, 0]; for (const l of held) if (l.fbOutcome >= 0 && !over.has(l.i)) outcomes[l.fbOutcome]++; for (const f of extra) outcomes[f.outcome]++;
  return { assigned: assigned.length, medianAssignMin: median(assigned.filter((l) => l.tQual >= 0).map((l) => l.tAssign - l.tQual)), accepted, rejected, acceptRate: decided ? accepted / decided : null, quality: q.length ? q.reduce((a, b) => a + b, 0) / q.length : null, qualityN: q.length, reasons, outcomes, held: held.length, signedOfHeld: held.length ? held.filter((l) => l.tSign >= 0).length / held.length : null };
}
export const OUTCOME_LABELS = FEEDBACK_OUTCOMES;

/** Closed-loop channel quality: volume, handoff quality and signed outcome per channel, including submitted feedback. */
export interface ChannelQuality { ch: number; name: string; leads: number; held: number; accepted: number; signed: number; quality: number | null; qualityN: number; rejectRate: number | null; signedPerHeld: number | null; leadToSigned: number | null; flag: string }
export function channelQuality(m: Model, leads: Lead[], extra: FeedbackSubmission[] = [], asOf = CUTOFF): ChannelQuality[] {
  const mature = leads.filter((l) => asOf - l.created > 90 * DAY);
  const portSigned = mature.length ? mature.filter((l) => l.tSign >= 0).length / mature.length : 0;
  return CHANNELS.map((c, i) => {
    const ls = leads.filter((l) => l.src === i); const ms = mature.filter((l) => l.src === i); const held = ls.filter((l) => l.held === 1);
    const acc = held.filter((l) => l.tAccept >= 0).length; const rej = held.filter((l) => l.tReject >= 0).length;
    const mine = extra.filter((f) => m.ds.leads[f.lead]?.src === i); const over = new Set(mine.map((f) => f.lead));
    const q = [...held.filter((l) => l.fbQ > 0 && !over.has(l.i)).map((l) => l.fbQ), ...mine.map((f) => f.quality)];
    const l2s = ms.length >= MIN_SAMPLE ? ms.filter((l) => l.tSign >= 0).length / ms.length : null;
    const share = leads.length ? ls.length / leads.length : 0;
    const flag = ls.length < MIN_SAMPLE ? "Small sample" : l2s != null && share > 0.05 && l2s < 0.6 * portSigned ? "High volume, weak signed conversion: check lead quality and follow-up" : l2s != null && l2s > 1.3 * portSigned ? "Strong signed conversion: consider more investment" : "";
    return { ch: i, name: c.name, leads: ls.length, held: held.length, accepted: acc, signed: ls.filter((l) => l.tSign >= 0).length, quality: q.length ? q.reduce((a, b) => a + b, 0) / q.length : null, qualityN: q.length, rejectRate: acc + rej ? rej / (acc + rej) : null, signedPerHeld: held.length >= MIN_SAMPLE ? held.filter((l) => l.tSign >= 0).length / held.length : null, leadToSigned: l2s, flag };
  }).filter((r) => r.leads > 0);
}

// ------------------------------------------------------------------ normalized agent comparison
/** Expected signed clients for an agent's leads, given portfolio signing rates by channel and buyer/seller (lead mix control). */
export function expectedRates(m: Model, asOf = CUTOFF, byNb = false) {
  const k1 = (l: Lead) => `${l.src}|${l.bs}`, k2 = (l: Lead) => `${l.src}|${l.bs}|${l.nb}`;
  const n1 = new Map<string, number>(), d1 = new Map<string, number>(), n2 = new Map<string, number>(), d2 = new Map<string, number>();
  const bump = (mp: Map<string, number>, k: string) => mp.set(k, (mp.get(k) ?? 0) + 1);
  for (const l of m.ds.leads) { if (l.agent < 0 || asOf - l.created < 90 * DAY) continue; bump(d1, k1(l)); bump(d2, k2(l)); if (l.tSign >= 0) { bump(n1, k1(l)); bump(n2, k2(l)); } }
  return (l: Lead) => {
    if (byNb && (d2.get(k2(l)) ?? 0) >= 20) return (n2.get(k2(l)) ?? 0) / d2.get(k2(l))!;
    return d1.get(k1(l)) ? (n1.get(k1(l)) ?? 0) / d1.get(k1(l))! : 0;
  };
}
export interface AgentRow { agent: number; name: string; received: number; accepted: number; rejected: number; signed: number; closed: number; held: number; conv: number | null; expected: number; index: number | null; open: number; qualOpen: number; slots: number; speedMin: number | null; referral: number; repeat: number; sellerShare: number; topNb: string; matureN: number }
export function agentTable(m: Model, leads: Lead[], ops?: { reassign: Record<number, number> }, asOf = CUTOFF, byNb = false): AgentRow[] {
  const exp = expectedRates(m, asOf, byNb); const loads = agentLoads(m, ops, asOf);
  return AGENTS.map((a, i) => {
    const ls = leads.filter((l) => agentOf(l, ops) === i); const mature = ls.filter((l) => asOf - l.created > 90 * DAY);
    const signedM = mature.filter((l) => l.tSign >= 0).length; const expected = mature.reduce((s, l) => s + exp(l), 0);
    const nbc = new Map<number, number>(); for (const l of ls) nbc.set(l.nb, (nbc.get(l.nb) ?? 0) + 1); const top = [...nbc.entries()].sort((x, y) => y[1] - x[1])[0];
    return { agent: i, name: a.name, received: ls.length, accepted: ls.filter((l) => l.tAccept >= 0).length, signed: ls.filter((l) => l.tSign >= 0).length, closed: ls.filter((l) => l.tClose >= 0).length, rejected: ls.filter((l) => l.tReject >= 0).length, held: ls.filter((l) => l.held === 1).length,
      conv: mature.length >= MIN_SAMPLE ? signedM / mature.length : null, expected, index: mature.length >= MIN_SAMPLE && expected > 0 ? signedM / expected : null, open: loads[i], qualOpen: ls.filter((l) => l.tQual >= 0 && l.tSign < 0 && l.tLost < 0 && l.tNurture < 0 && l.tReject < 0).length, slots: a.slots,
      speedMin: median(ls.filter((l) => l.tAccept >= 0 && l.tAssign >= 0).map((l) => l.tAccept - l.tAssign)), referral: ls.filter((l) => l.src === CH.referral).length, repeat: ls.filter((l) => l.src === CH.repeat || l.existing === 1).length,
      sellerShare: ls.length ? ls.filter((l) => l.bs === 1).length / ls.length : 0, topNb: top ? NEIGHBOURHOODS[top[0]].name : "n/a", matureN: mature.length };
  });
}
export { responseMinutes };

/** Neighbourhoods where seller leads book appointments well above the network rate. Needs MIN_SAMPLE qualified seller leads. */
export function sellerHotspots(leads: Lead[]) {
  const sellers = leads.filter((l) => l.bs === 1 && l.tQual >= 0); const net = sellers.length ? sellers.filter((l) => l.tBook >= 0).length / sellers.length : 0;
  return NEIGHBOURHOODS.map((n, i) => { const ls = sellers.filter((l) => l.nb === i); const rate = ls.length >= MIN_SAMPLE ? ls.filter((l) => l.tBook >= 0).length / ls.length : null; return { nb: i, name: n.name, n: ls.length, rate, net }; })
    .filter((r) => r.rate != null && r.rate >= r.net * 1.1).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
}

// ------------------------------------------------------------------ agent growth plan (recommendations only)
export interface AgentPlan { agent: number; qualOpen: number; focus: string; bsFocus: string; open: number; slots: number; free: number; volume90: number; index: number | null; gaps: string[]; priorities: string[]; campaigns: string[]; support: string[]; leadsNeeded: number | null; l2b: number | null; dormantValue: number }
const pct0 = (x: number) => `${Math.round(x * 100)}%`;
export function agentPlan(m: Model, rows: AgentRow[], i: number): AgentPlan {
  const a = AGENTS[i]; const r = rows[i]; const terr = new Set(a.nbs);
  const medOpen = median(rows.map((x) => x.qualOpen / x.slots)) ?? 0; const medSeller = median(rows.map((x) => x.sellerShare)) ?? 0;
  const medRepeat = median(rows.map((x) => (x.received ? x.repeat / x.received : 0))) ?? 0; const medVol = median(rows.map((x) => x.received)) ?? 0;
  const inTerr = m.ds.leads.filter((l) => terr.has(l.nb) && l.created < CUTOFF - 90 * DAY);
  const byCh = CHANNELS.map((c, ci) => { const ls = inTerr.filter((l) => l.src === ci); return { name: c.name, n: ls.length, rate: ls.length >= MIN_SAMPLE ? ls.filter((l) => l.tSign >= 0).length / ls.length : null }; }).filter((x) => x.rate != null).sort((x, y) => (y.rate ?? 0) - (x.rate ?? 0));
  const byCamp = new Map<number, { n: number; s: number }>();
  for (const l of inTerr) { const c = byCamp.get(l.camp) ?? { n: 0, s: 0 }; c.n++; if (l.tSign >= 0) c.s++; byCamp.set(l.camp, c); }
  const bestCamp = [...byCamp.entries()].filter(([, v]) => v.n >= MIN_SAMPLE).sort((x, y) => y[1].s / y[1].n - x[1].s / x[1].n)[0];
  const l2b = inTerr.length ? inTerr.filter((l) => l.tBook >= 0).length / inTerr.length : null;
  const free = Math.max(0, a.slots - r.open); const gaps: string[] = [], priorities: string[] = [], campaigns: string[] = [], support: string[] = [];
  const nbNames = a.nbs.map((n) => NEIGHBOURHOODS[n].name).join(" and ");
  if (r.index != null && r.index >= 1.15 && r.qualOpen / a.slots <= 0.7 * medOpen) {
    gaps.push(`Strong conversion (${r.index.toFixed(2)}x expected) with a thin pipeline (${r.qualOpen} active qualified opportunities for ${a.slots} slots, against ${(medOpen * a.slots).toFixed(1)} for an agent with the same slots at the network median ratio).`);
    priorities.push(`Develop a ${nbNames} campaign for this agent. They convert well, so extra qualified leads are likely to pay back.`);
    support.push("Route a larger share of qualified leads in the agent's neighbourhoods.");
  }
  if ((a.specialty === "seller" || a.specialty === "both") && r.sellerShare < medSeller * 0.85) {
    gaps.push(`Seller leads are ${pct0(r.sellerShare)} of the agent's flow against ${pct0(medSeller)} for the network.`);
    priorities.push(`Increase qualified seller leads within ${nbNames}.`); support.push("Seller valuation landing page and a seller-focused mail drop.");
  }
  if (r.index != null && r.index <= 0.85 && r.received >= 1.5 * medVol) {
    gaps.push(`High lead volume (${r.received}) with conversion at ${r.index.toFixed(2)}x of expected.`);
    priorities.push("Improve follow-up before adding volume. Review the agent's response time and appointment follow-up, and rebalance the lead load.");
    support.push("Follow-up coaching and a lead-load cap until conversion recovers.");
  }
  const repShare = r.received ? r.repeat / r.received : 0; const dormant = m.ds.dormant.filter((d) => terr.has(d.nb));
  const dormantValue = dormant.reduce((s, d) => s + Math.round(d.size * d.reactivationRate * d.avgCommission), 0);
  if (repShare < medRepeat * 0.8 && dormant.length) {
    gaps.push(`Past-client business is ${pct0(repShare)} of flow against ${pct0(medRepeat)} for the network.`);
    priorities.push(`Reactivate previous client relationships. Dormant groups in ${nbNames} are modelled at about $${dormantValue.toLocaleString("en-CA")} in expected commission.`);
    support.push("Relationship email sequence and a past-client event invitation, approved by the agent.");
  }
  if (free >= 2 && r.index != null && r.index >= 0.9) { gaps.push(`${free} accept slots are open.`); priorities.push("Introduce targeted campaigns where agent capacity is available."); }
  if (gaps.length === 0) { gaps.push("No clear gap on the current rules."); priorities.push("Keep current lead flow and review again next month."); }
  if (byCh[0]) campaigns.push(`Best channel in ${nbNames}: ${byCh[0].name}, ${pct0(byCh[0].rate ?? 0)} of leads signed (${byCh[0].n} mature leads).`);
  if (bestCamp) campaigns.push(`Best campaign in the territory: ${m.ds.campaigns[bestCamp[0]]?.name ?? "n/a"}, ${pct0(bestCamp[1].s / bestCamp[1].n)} signed (${bestCamp[1].n} leads).`);
  return { agent: i, qualOpen: r.qualOpen, focus: nbNames, bsFocus: a.specialty === "both" ? "Buyer and seller" : a.specialty === "seller" ? "Seller" : "Buyer", open: r.open, slots: a.slots, free, volume90: r.received, index: r.index, gaps, priorities, campaigns, support, leadsNeeded: free && l2b ? Math.ceil(free / l2b) : null, l2b, dormantValue };
}
