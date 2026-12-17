// Entity views over the lead columns: contact, appointment, handoff, feedback, signed client, closed transaction, timeline.
import type { Lead } from "./types.ts";
import { AGENTS, CHANNELS, FEEDBACK_OUTCOMES, FEEDBACK_REASONS, LOST_REASONS, REJECT_REASONS, REPS } from "./entities.ts";
import { isoDate, isoTime } from "../lib/time.ts";
import type { Model } from "../lib/calculations.ts";

export interface Appointment { id: string; lead: number; agent: number; bookedAt: number; scheduledAt: number; held: boolean | null }
export interface Handoff { id: string; lead: number; rep: number; agent: number; assignedAt: number; acceptedAt: number; rejectedAt: number; rejectReason: string | null }
export interface Feedback { id: string; lead: number; agent: number; quality: number; outcome: string; reason: string }
export interface SignedClient { id: string; lead: number; agent: number; signedAt: number; bs: 0 | 1; expectedCommission: number }
export interface ClosedTransaction { id: string; signedClient: string; lead: number; closedAt: number; commission: number }
const pad = (n: number, w = 5) => String(n + 1).padStart(w, "0");

export function appointments(leads: Lead[]): Appointment[] { return leads.filter((l) => l.tBook >= 0).map((l) => ({ id: `ap-${pad(l.i)}`, lead: l.i, agent: l.agent, bookedAt: l.tBook, scheduledAt: l.apptAt, held: l.held === -1 ? null : l.held === 1 })); }
export function handoffs(leads: Lead[]): Handoff[] { return leads.filter((l) => l.tAssign >= 0).map((l) => ({ id: `ho-${pad(l.i)}`, lead: l.i, rep: l.rep, agent: l.agent, assignedAt: l.tAssign, acceptedAt: l.tAccept, rejectedAt: l.tReject, rejectReason: l.rejectReason >= 0 ? REJECT_REASONS[l.rejectReason] : null })); }
export function feedbackRows(leads: Lead[]): Feedback[] { return leads.filter((l) => l.fbQ >= 0).map((l) => ({ id: `fb-${pad(l.i)}`, lead: l.i, agent: l.agent, quality: l.fbQ, outcome: l.fbOutcome >= 0 ? FEEDBACK_OUTCOMES[l.fbOutcome] : "Pending", reason: l.fbReason >= 0 ? FEEDBACK_REASONS[l.fbReason] : "Pending" })); }
export function signedClients(leads: Lead[]): SignedClient[] { return leads.filter((l) => l.tSign >= 0).map((l) => ({ id: `sc-${pad(l.i)}`, lead: l.i, agent: l.agent, signedAt: l.tSign, bs: l.bs, expectedCommission: l.value })); }
export function closedTransactions(leads: Lead[]): ClosedTransaction[] { return leads.filter((l) => l.tClose >= 0).map((l) => ({ id: `tx-${pad(l.i)}`, signedClient: `sc-${pad(l.i)}`, lead: l.i, closedAt: l.tClose, commission: l.commission })); }

export interface TimelineItem { t: number; label: string; kind: "touch" | "contact" | "stage" | "outcome" | "due" }
/** Full activity timeline for one lead. Contact attempts are expanded deterministically from the lead's attempt count. */
export function timeline(m: Model, l: Lead): TimelineItem[] {
  const out: TimelineItem[] = [];
  for (const t of m.touchesByLead[l.i]) out.push({ t: t.t, label: `${CHANNELS[t.ch].name}: ${["impression", "visit", "form submitted", "QR scan", "event", "mailer", "email", "SMS", "call", "magazine touchpoint", "referral", "walk-in"][t.kind]}`, kind: "touch" });
  out.push({ t: l.created, label: "Lead created", kind: "stage" });
  if (l.tFirst >= 0) { for (let k = 1; k < l.attempts; k++) out.push({ t: Math.max(l.created, l.tFirst - 20 * k), label: `Contact attempt, no answer (${REPS[l.rep].name})`, kind: "contact" }); out.push({ t: l.tFirst, label: `First contact (${REPS[l.rep].name})`, kind: "contact" }); }
  else for (let k = 1; k <= l.attempts; k++) out.push({ t: l.created + k * 1440, label: `Contact attempt, no answer (${REPS[l.rep].name})`, kind: "contact" });
  if (l.tQual >= 0) out.push({ t: l.tQual, label: "Qualified", kind: "stage" });
  if (l.tAssign >= 0) out.push({ t: l.tAssign, label: `Assigned to ${AGENTS[l.agent].name}`, kind: "stage" });
  if (l.tBook >= 0) out.push({ t: l.tBook, label: "Appointment booked", kind: "stage" });
  if (l.apptAt >= 0) out.push({ t: l.apptAt, label: l.held === 1 ? "Appointment held" : l.held === 0 ? "Appointment not held" : "Appointment scheduled", kind: l.held === -1 ? "due" : "stage" });
  if (l.tAccept >= 0) out.push({ t: l.tAccept, label: `${AGENTS[l.agent].name} accepted the opportunity`, kind: "stage" });
  if (l.tReject >= 0) out.push({ t: l.tReject, label: `${AGENTS[l.agent].name} declined: ${REJECT_REASONS[l.rejectReason]}`, kind: "outcome" });
  if (l.tSign >= 0) out.push({ t: l.tSign, label: "Signed client", kind: "outcome" });
  if (l.tClose >= 0) out.push({ t: l.tClose, label: "Transaction closed", kind: "outcome" });
  if (l.tNurture >= 0) out.push({ t: l.tNurture, label: "Moved to nurture", kind: "outcome" });
  if (l.tLost >= 0) out.push({ t: l.tLost, label: `Lost: ${LOST_REASONS[l.lostReason]}`, kind: "outcome" });
  return out.sort((a, b) => a.t - b.t);
}
export const fmtStamp = (t: number) => `${isoDate(t)} ${isoTime(t)}`;
