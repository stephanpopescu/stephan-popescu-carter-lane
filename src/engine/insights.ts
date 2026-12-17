// Rule-based insights. Every sentence is built from numbers computed on the demonstration dataset.
import { AGENTS, CHANNELS, NEIGHBOURHOODS } from "../data/entities.ts";
import type { Model } from "../lib/calculations.ts";
import * as S from "./scenarios.ts";

export interface Insight { id: string; scenario: number; headline: string; detail: string; action: string; href: string; severity: "high" | "medium" | "watch" }
const nbName = (id: string) => NEIGHBOURHOODS.find((n) => n.id === id)?.name ?? id;
const agentName = (id: string) => AGENTS.find((a) => a.id === id)?.name ?? id;

export function insights(m: Model): Insight[] {
  const out: Insight[] = [];
  for (const f of S.allFindings(m)) {
    switch (f.id) {
      case 1: out.push({ id: "s1", scenario: 1, headline: "Paid social brings volume but few appointments", detail: `Paid social is ${f.detail}.`, action: "Review audience and offer on paid social before adding budget. Check what a booked lead from paid search has that these leads lack.", href: "/marketing/paid", severity: "high" }); break;
      case 2: out.push({ id: `s2-${f.entity}`, scenario: 2, headline: `${nbName(f.entity)} qualified leads book less often`, detail: `Qualified-to-appointment is ${f.detail}.`, action: `Audit ${nbName(f.entity)} follow-up and appointment offers. Check routing and agent availability first.`, href: "/neighbourhoods", severity: "high" }); break;
      case 3: out.push({ id: "s3", scenario: 3, headline: "Lead response times are rising and fewer leads are reached", detail: `Response time: median ${f.detail.replace(/^median /, "")}.`, action: "Review inside sales coverage and the after-hours queue. Rebalance the lead load across reps.", href: "/leads/inside-sales", severity: "high" }); break;
      case 4: out.push({ id: "s4", scenario: 4, headline: "Past-client referrals sign more clients at lower cost", detail: `Referrals convert at ${f.detail}.`, action: "Plan a referral program test before scaling paid. Fund it from the same shared team time that referrals already use.", href: "/marketing/referrals", severity: "medium" }); break;
      case 5: out.push({ id: `s5-${f.entity}`, scenario: 5, headline: `${nbName(f.entity)} page draws traffic but few enquiries`, detail: `${f.detail}.`, action: "Run a conversion audit on the page. Check the form position, mobile layout and the offer.", href: "/marketing/website", severity: "medium" }); break;
      case 6: out.push({ id: `s6-${f.entity}`, scenario: 6, headline: `${nbName(f.entity)} search demand is rising faster than enquiries`, detail: `${f.detail}.`, action: "Publish a neighbourhood guide and a seller page. Track organic enquiries monthly.", href: "/marketing/search", severity: "medium" }); break;
      case 7: out.push({ id: `s7-${f.entity}`, scenario: 7, headline: `${nbName(f.entity)} shows seller interest with thin paid coverage`, detail: `${f.detail}.`, action: "Test a seller-focused campaign in the area with a capped budget.", href: "/neighbourhoods", severity: "medium" }); break;
      case 8: out.push({ id: `s8-${f.entity}`, scenario: 8, headline: `${agentName(f.entity)} needs a pipeline or coaching review`, detail: `${f.detail}.`, action: "Review lead routing and the agent pipeline. Offer targeted coaching where conversion lags. Read the metric as a capacity signal.", href: "/leads/agents", severity: "watch" }); break;
      case 9: out.push({ id: "s9", scenario: 9, headline: "Events fill rooms but follow-up is thin", detail: `${f.detail}.`, action: "Set a 48 hour follow-up rule for every event lead and report completion weekly.", href: "/marketing/events-mail", severity: "medium" }); break;
      case 10: out.push(f.entity === "qlines"
        ? { id: "s10b", scenario: 10, headline: "Quarter Lines shows up in journeys, never as the first or last touch", detail: `${f.detail}.`, action: "Report Quarter Lines as assisted influence. Do not judge it on first or last touch.", href: "/marketing/events-mail", severity: "watch" }
        : { id: `s10-${f.entity}`, scenario: 10, headline: "One mail drop drew far more QR responses than the rest", detail: `${f.entity.replace("drop-", "Drop ")}: ${f.detail}.`, action: "Reuse the audience and creative of this drop. Compare it with the weakest drop before the next order.", href: "/marketing/events-mail", severity: "watch" }); break;
      case 11: out.push({ id: "s11", scenario: 11, headline: "Bloor West Village scenario: organic ahead of plan, seller leads behind, capacity short", detail: `${f.detail}.`, action: "Add seller content and one agent for the area, or pace paid spend to the available slots.", href: "/expansion", severity: "high" }); break;
      case 12: out.push({ id: "s12", scenario: 12, headline: "A large dormant group is sitting in the CRM", detail: `${f.detail}.`, action: "Queue a reactivation test for the top group. Nothing sends without approval.", href: "/marketing/crm", severity: "medium" }); break;
    }
  }
  const order = { high: 0, medium: 1, watch: 2 } as const;
  for (const i of out) i.detail = i.detail.charAt(0).toUpperCase() + i.detail.slice(1);
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
export { CHANNELS };
