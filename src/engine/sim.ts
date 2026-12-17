// Simulated operating clock. Deterministic and seeded: the same seed gives the same event stream.
// Fixed 5-minute slots. One reducer. Approvals go through one write path. Nothing sends anything.
import { Rng } from "../../generator/rng.ts";
import { AGENTS, CHANNELS, NEIGHBOURHOODS, REPS } from "../data/entities.ts";
import { CUTOFF, hourOf, isoDate, isoTime } from "../lib/time.ts";
import { select, lastDays, responseMinutes, type Model } from "../lib/calculations.ts";
import { insights, type Insight } from "./insights.ts";

export const SLOT = 5;
export const SPEEDS = [1, 4, 16] as const; // five-minute slots advanced per second of real time
export const EVENT_TYPES = ["lead_created", "lead_contacted", "sla_breach", "lead_qualified", "appointment_booked", "appointment_held", "agent_accepted", "client_signed", "mail_response", "event_registration", "referral_received", "budget_alert"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_LABEL: Record<EventType, string> = { lead_created: "New lead", lead_contacted: "Lead contacted", sla_breach: "Response target missed", lead_qualified: "Lead qualified", appointment_booked: "Appointment booked", appointment_held: "Appointment held", agent_accepted: "Agent accepted", client_signed: "Client signed", mail_response: "Mail QR response", event_registration: "Event registration", referral_received: "Referral received", budget_alert: "Budget pacing alert" };

export interface SimEvent { id: number; t: number; type: EventType; nb: number; ch: number; text: string }
export interface Decision { id: string; agent: string; title: string; why: string; rule: string; dataRead: string[]; confidence: number; href: string; status: "pending" | "approved" | "dismissed"; at?: number; createdAt: number }
export interface SimState { seed: number; t: number; n: number; nd: number; events: SimEvent[]; queue: Decision[]; counts: Record<EventType, number>; log: string[] }

const HOURS = [0, 0, 0, 0, 0, 0.1, 0.3, 0.8, 1.6, 2, 2, 1.8, 1.6, 1.6, 1.7, 1.8, 1.7, 1.5, 1.4, 1.2, 0.9, 0.6, 0.3, 0.1];
const HW = HOURS.reduce((a, b) => a + b, 0);
export interface Rates { perDay: Record<EventType, number>; nb: number[]; ch: number[] }
export function ratesFrom(m: Model): Rates {
  const ls = select(m, lastDays(90)); const days = 90; const per = (n: number) => n / days;
  const sum = (f: (l: (typeof ls)[0]) => boolean) => ls.filter(f).length;
  const slow = sum((l) => { const r = responseMinutes(l); return r != null && r > 15; });
  const nb = NEIGHBOURHOODS.map((_, i) => sum((l) => l.nb === i)); const ch = CHANNELS.map((_, i) => sum((l) => l.src === i));
  return { nb, ch, perDay: {
    lead_created: per(ls.length), lead_contacted: per(sum((l) => l.tFirst >= 0)), sla_breach: per(slow * 0.35), lead_qualified: per(sum((l) => l.tQual >= 0)), appointment_booked: per(sum((l) => l.tBook >= 0)),
    appointment_held: per(sum((l) => l.held === 1)), agent_accepted: per(sum((l) => l.tAccept >= 0)), client_signed: per(sum((l) => l.tSign >= 0)),
    mail_response: per(sum((l) => l.drop >= 0)), event_registration: per(sum((l) => l.evt >= 0)), referral_received: per(sum((l) => l.src === 8)), budget_alert: 0.35,
  } };
}
export const START_T = CUTOFF + 8 * 60; // 2026-12-10 08:00 Toronto, the first opening after the data cutoff
export function initialState(m: Model, seed = 20261210): SimState {
  const queue: Decision[] = []; let k = 0;
  const map: Record<number, Omit<Decision, "id" | "status" | "createdAt" | "href">> = {
    1: { agent: "Budget agent", title: "Move 10% of paid social budget to paid search for 4 weeks", why: "Paid social brings volume but books far fewer appointments than paid search.", rule: "Appointment rate gap above 35% between two paid channels, over 12 months", dataRead: ["channel table", "appointment rate by channel"], confidence: 0.78 },
    3: { agent: "SLA rescue agent", title: "Rebalance the after-hours queue across reps", why: "Median response time and contact rate have worsened over recent weeks.", rule: "Median response above twice the baseline and contact rate down 6 points or more", dataRead: ["weekly response times", "rep queues"], confidence: 0.74 },
    8: { agent: "Agent pipeline agent", title: "Route more qualified leads to the agent with the thin pipeline", why: "One agent converts well but holds a small open pipeline.", rule: "Conversion 1.4x median and open pipeline under 0.7x median", dataRead: ["agent scorecard"], confidence: 0.7 },
    9: { agent: "Nurture agent", title: "Start 48 hour follow-up for all event leads", why: "Event attendance is strong but follow-up completion is low.", rule: "Attendance above 70% and follow-up under 40%", dataRead: ["event table", "lead contact times"], confidence: 0.82 },
    11: { agent: "Expansion readiness agent", title: "Add agent capacity or pace spend in Bloor West Village", why: "Qualified leads a week exceed the agent slots for the area.", rule: "Qualified per week above available accept slots", dataRead: ["launch plan", "agent slots"], confidence: 0.76 },
    12: { agent: "Dormant reactivation agent", title: "Draft a reactivation test for the top dormant group", why: "Dormant contacts are a large share of the database.", rule: "Dormant share of database above 25%", dataRead: ["dormant groups", "CRM months"], confidence: 0.66 },
  };
  for (const i of insights(m)) { const d = map[i.scenario]; if (d && !queue.some((q) => q.agent === d.agent)) queue.push({ ...d, id: `d${++k}`, href: i.href, status: "pending", createdAt: START_T }); }
  return { seed, t: START_T, n: 0, nd: queue.length, events: [], queue, counts: Object.fromEntries(EVENT_TYPES.map((e) => [e, 0])) as Record<EventType, number>, log: [] };
}
const poissonStep = (rng: Rng, perDay: number, t: number) => rng.poisson((perDay * HOURS[hourOf(t)] / HW) * (SLOT / 60));
function describe(type: EventType, nb: number, ch: number, rng: Rng): string {
  const n = NEIGHBOURHOODS[nb].name, c = CHANNELS[ch].name;
  switch (type) {
    case "lead_created": return `${c} lead in ${n}`;
    case "lead_contacted": return `${REPS[rng.int(0, REPS.length - 1)].name} reached a lead in ${n}`;
    case "sla_breach": return `A ${n} lead waited past the 15 minute target`;
    case "lead_qualified": return `Lead from ${c} qualified in ${n}`;
    case "appointment_booked": return `Appointment booked in ${n}`;
    case "appointment_held": return `Appointment held in ${n}`;
    case "agent_accepted": return `${AGENTS[rng.int(0, AGENTS.length - 1)].name} accepted an opportunity in ${n}`;
    case "client_signed": return `Client signed in ${n}`;
    case "mail_response": return `QR response from a mail drop in ${n}`;
    case "event_registration": return `Event registration in ${n}`;
    case "referral_received": return `Past client referral in ${n}`;
    case "budget_alert": return `${c} is pacing above budget`;
  }
}
/** Advance the clock by whole 5-minute slots. Pure: returns a new state. */
export function advance(s: SimState, rates: Rates, slots: number): SimState {
  let { t, n, nd } = s; const events = [...s.events]; const queue = [...s.queue]; const counts = { ...s.counts };
  for (let i = 0; i < slots; i++) {
    const rng = new Rng(s.seed ^ (t * 2654435761)); // each slot has its own stream, so replays match regardless of speed
    for (const type of EVENT_TYPES) {
      const k = poissonStep(rng, rates.perDay[type], t);
      for (let j = 0; j < k; j++) {
        const nb = rng.weighted(rates.nb), ch = rng.weighted(rates.ch);
        const ev: SimEvent = { id: ++n, t, type, nb, ch, text: describe(type, nb, ch, rng) };
        events.unshift(ev); counts[type]++;
        if (type === "sla_breach" && queue.filter((q) => q.agent === "SLA rescue agent" && q.status === "pending").length < 3) queue.push({ id: `d${++nd}`, agent: "SLA rescue agent", title: `Reassign the waiting ${NEIGHBOURHOODS[nb].name} lead to the rep with the shortest queue`, why: "The lead has waited past the response target.", rule: "Wait above the 15 minute response target", dataRead: ["lead record", "rep queues"], confidence: 0.84, href: "/leads/follow-up", status: "pending", createdAt: t });
        if (type === "client_signed" && queue.filter((q) => q.agent === "Referral outreach agent" && q.status === "pending").length < 3) queue.push({ id: `d${++nd}`, agent: "Referral outreach agent", title: `Draft a thank-you and referral request for the new ${NEIGHBOURHOODS[nb].name} client`, why: "Referrals sign more clients at a lower cost.", rule: "New signed client with no referral request on file", dataRead: ["signed client", "referral history"], confidence: 0.72, href: "/marketing/referrals", status: "pending", createdAt: t });
      }
    }
    t += SLOT;
  }
  // keep every pending decision, trim only the oldest resolved ones
  const pend = queue.filter((q) => q.status === "pending"), done = queue.filter((q) => q.status !== "pending").slice(-20);
  return { ...s, t, n, nd, events: events.slice(0, 80), queue: [...done, ...pend].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id, "en", { numeric: true })), counts };
}
/** The single write path for approvals. Records the decision. Nothing is sent. */
export function decide(s: SimState, id: string, status: "approved" | "dismissed"): SimState {
  const d = s.queue.find((q) => q.id === id); if (!d || d.status !== "pending") return s;
  const verb = status === "approved" ? "Approved" : "Dismissed";
  return { ...s, queue: s.queue.map((q) => (q.id === id ? { ...q, status, at: s.t } : q)), log: [`${isoTime(s.t)} ${verb}: ${d.title}. Nothing was sent.`, ...s.log].slice(0, 30) };
}
export const clockLabel = (t: number) => `${isoDate(t)} ${isoTime(t)}`;
export type { Insight };
