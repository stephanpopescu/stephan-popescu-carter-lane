"use client";
import { useMemo, useState } from "react";
import { useOps } from "../OpsProvider";
import { DecisionQueue } from "../SimProvider";
import { Section, fmt, pct } from "../ui";
import { PipelineLanes } from "../art/Signatures";
import { Gate, LeadDrawer, PageHead, Pill, SortTable, mins, rel, type Col } from "./common";
import { AGENTS, NEIGHBOURHOODS } from "@/data/entities";
import { counts, type Model } from "@/lib/calculations";
import { agentLoads, agentOf, repeatShare, routeScores, routingAgreement, DEFAULT_OPS, type OpsConfig } from "@/lib/leadops";
import { CUTOFF, DAY } from "@/lib/time";
import type { Lead } from "@/data/types";

export function Routing() { return <Gate>{(m) => <Page m={m} />}</Gate>; }
const RULES: { k: keyof OpsConfig["rules"]; label: string; hint: string; max: number; step: number }[] = [
  { k: "neighbourhood", label: "Neighbourhood expertise", hint: "Agent covers the lead's neighbourhood", max: 10, step: 1 },
  { k: "specialty", label: "Buyer or seller specialty", hint: "Agent focus matches the lead type", max: 10, step: 1 },
  { k: "availability", label: "Availability", hint: "Share of accept slots still free", max: 10, step: 1 },
  { k: "relationship", label: "Existing client relationship", hint: "Repeat-client record, for past clients", max: 10, step: 1 },
  { k: "intent", label: "Lead intent", hint: "High-intent leads favour agents with a stronger conversion record", max: 10, step: 1 },
  { k: "capacityCap", label: "Capacity cap", hint: "Hard stop when open opportunities reach this multiple of slots", max: 2, step: 0.1 },
];
interface Row { l: Lead; agent: number; rec: number; waitMin: number | null; state: string }

function Page({ m }: { m: Model }) {
  const ops = useOps(); const [open, setOpen] = useState<Lead | null>(null);
  const loads = useMemo(() => agentLoads(m, ops), [m, ops]); const rep = useMemo(() => repeatShare(m), [m]);
  const recent = useMemo(() => m.ds.leads.filter((l) => l.tQual >= 0 && CUTOFF - l.tQual < 30 * DAY), [m]);
  const agree = useMemo(() => routingAgreement(m, ops.config, recent), [m, ops.config, recent]);
  const rows: Row[] = useMemo(() => [...recent].reverse().map((l) => {
    const a = agentOf(l, ops); const r = routeScores(l, ops.config, loads, rep)[0];
    const state = a < 0 ? "Awaiting assignment" : l.tReject >= 0 ? "Declined by agent" : l.tAccept >= 0 ? "Accepted" : l.tBook >= 0 && l.held !== 1 ? "Appointment pending" : l.held === 1 ? "Appointment held, awaiting decision" : "Assigned, awaiting contact";
    return { l, agent: a, rec: r.agent, waitMin: l.tAssign >= 0 ? l.tAssign - l.tQual : null, state };
  }), [recent, ops, loads, rep]);
  const cols: Col<Row>[] = [
    { key: "id", label: "Lead", get: (r) => r.l.id }, { key: "nb", label: "Neighbourhood", get: (r) => NEIGHBOURHOODS[r.l.nb].name }, { key: "bs", label: "Type", get: (r) => r.l.bs, render: (r) => (r.l.bs ? "Seller" : "Buyer") },
    { key: "q", label: "Qualified", get: (r) => r.l.tQual, render: (r) => rel(r.l.tQual) },
    { key: "agent", label: "Assigned agent", get: (r) => (r.agent >= 0 ? AGENTS[r.agent].name : null), render: (r) => (r.agent >= 0 ? AGENTS[r.agent].name : "Unassigned") },
    { key: "wait", label: "Time to assign", num: true, get: (r) => r.waitMin, render: (r) => mins(r.waitMin) },
    { key: "state", label: "Assignment status", get: (r) => r.state, render: (r) => <Pill tone={r.state === "Declined by agent" ? "alert" : r.state === "Awaiting assignment" ? "amber" : r.state === "Accepted" ? "ok" : "muted"}>{r.state}</Pill> },
    { key: "rec", label: "Rules recommend", get: (r) => AGENTS[r.rec].name, render: (r) => <span>{AGENTS[r.rec].name}{r.rec === r.agent && <span className="muted"> (match)</span>}</span> },
  ];
  const c30 = useMemo(() => counts(m.ds.leads.filter((l) => CUTOFF - l.created < 30 * DAY)), [m]);
  const assigned30 = m.ds.leads.filter((l) => CUTOFF - l.created < 30 * DAY && l.tAssign >= 0).length;
  const flow: [string, number][] = [["Marketing captured", c30.new], ["Inside sales contacted", c30.contacted], ["Qualified", c30.qualified], ["Assigned to an agent", assigned30], ["Appointment held", c30.held], ["Agent accepted", c30.accepted]];
  const loadRows = AGENTS.map((a, i) => ({ a, i, open: loads[i] })).sort((x, y) => y.open / y.a.slots - x.open / x.a.slots);
  const declined = rows.filter((r) => r.state === "Declined by agent").length;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead art="streets" streets={["row", "tower", "detached"]} headline={`${fmt(declined)} recent assignments were declined and ${fmt(rows.filter((r) => r.state === "Awaiting assignment").length)} still wait for an agent. *Check agent capacity before changing weights.*`} wide={<PipelineLanes lanes={flow.map(([label, count]) => ({ label, count }))} summary="Last 30 days, from marketing capture to signed client" />} title="Lead Routing and Agent Assignment" sub="Rules that decide which agent receives each qualified lead. Change a weight to see how recommendations move. Reassign from any lead profile." />
      <Section title="From marketing to inside sales to the agent" sub="The last 30 days of leads by created date. Later stages are still maturing for the newest leads.">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "stretch" }}>
          {flow.map(([l, n], i) => <div key={l} className="card" style={{ flex: "1 1 130px", padding: "10px 12px" }}><div className="eyebrow">{l}</div><div className="figure" style={{ fontSize: 28 }}>{fmt(n)}</div>{i > 0 && <div className="muted" style={{ fontSize: 12 }}>{pct(flow[i][1] / (flow[i - 1][1] || 1))} of the step before</div>}</div>)}
        </div>
      </Section>
      <div className="grid-2">
        <Section title="Routing rules" sub="Weights are points per factor. Settings are saved in this browser." right={<button className="chip" onClick={() => ops.setConfig({ rules: DEFAULT_OPS.rules })}>Reset rules</button>}>
          <div style={{ display: "grid", gap: 10 }}>{RULES.map((r) => (
            <label key={r.k} style={{ fontSize: 13.5, display: "grid", gap: 2 }}><span><strong>{r.label}</strong>: {ops.config.rules[r.k]}</span><input type="range" min={0} max={r.max} step={r.step} value={ops.config.rules[r.k]} onChange={(e) => ops.setRule(r.k, Number(e.target.value))} /><span className="muted" style={{ fontSize: 12 }}>{r.hint}</span></label>))}</div>
          <div className="card" style={{ background: "#FBFAF7" }}>
            <div className="eyebrow">Rules against recorded assignments, last 30 days of qualified leads</div>
            <div style={{ fontSize: 14 }}>Assigned agent covers the lead&apos;s neighbourhood in <strong>{pct(agree.coverage)}</strong> of {fmt(agree.n)} leads. Run on today&apos;s loads, the rules put the recorded agent in the top three for <strong>{pct(agree.top3)}</strong> and first for <strong>{pct(agree.top1)}</strong>. Choosing at random would give 13% and 4%. Prospect requirements such as price range are not collected in this dataset, so they are not a rule.</div>
          </div>
        </Section>
        <Section title="Agent capacity" sub="Open opportunities (booked appointment, not yet signed or resolved) against accept slots.">
          <div style={{ maxHeight: 360, overflowY: "auto" }} tabIndex={0} aria-label="Agent capacity list"><table><thead><tr><th>Agent</th><th>Focus</th><th>Load</th><th className="num">Open</th></tr></thead><tbody>{loadRows.map(({ a, i, open }) => (
            <tr key={a.id}><td>{a.name}</td><td style={{ whiteSpace: "normal" }}>{a.specialty === "both" ? "Buyer and seller" : a.specialty === "seller" ? "Seller" : "Buyer"}, {a.nbs.map((n) => NEIGHBOURHOODS[n].name).join(", ")}</td><td style={{ width: 90 }}><div style={{ background: "var(--color-stone)", height: 10, borderRadius: 4 }}><div style={{ width: `${Math.min(100, (open / a.slots) * 100)}%`, height: 10, borderRadius: 4, background: open >= a.slots ? "#9B3B2E" : "#5B6B60" }} /></div></td><td className="num">{open} of {a.slots}</td></tr>))}</tbody></table></div>
        </Section>
      </div>
      <Section title="Assignment status and routing history" sub={`${fmt(recent.length)} leads qualified in the last 30 days. ${fmt(declined)} were declined by an agent and need a new owner. Select a lead to reassign it.`}>
        <SortTable rows={rows} cols={cols} rowKey={(r) => r.l.i} onRow={(r) => setOpen(r.l)} init={{ key: "q", dir: -1 }} caption="Assignment status" />
      </Section>
      <div className="grid-2">
        <Section title="Reassignment log" sub="Manual reassignments you made in this browser.">
          {ops.routingLog.length === 0 ? <div className="muted">No reassignments yet. Open a lead and choose Reassign lead.</div> : <table><thead><tr><th>Lead</th><th>From</th><th>To</th><th>Reason</th></tr></thead><tbody>{ops.routingLog.slice(0, 12).map((x, i) => <tr key={i}><td>{m.ds.leads[x.lead].id}</td><td>{x.from >= 0 ? AGENTS[x.from].name : "Unassigned"}</td><td>{AGENTS[x.to].name}</td><td style={{ whiteSpace: "normal" }}>{x.why}</td></tr>)}</tbody></table>}
        </Section>
        <DecisionQueue agents={["Agent pipeline agent", "Expansion readiness agent", "SLA rescue agent"]} title="Routing decisions waiting for approval" />
      </div>
      {open && <LeadDrawer m={m} lead={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
