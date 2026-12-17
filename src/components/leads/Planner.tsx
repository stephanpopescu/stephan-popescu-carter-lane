"use client";
import { useMemo, useState } from "react";
import { useApp } from "../Providers";
import { useOps } from "../OpsProvider";
import { DecisionQueue, useSim } from "../SimProvider";
import { Section, fmt } from "../ui";
import { Gate, PageHead, Pill, SortTable, type Col } from "./common";
import { AGENTS, NEIGHBOURHOODS } from "@/data/entities";
import { select, type Model } from "@/lib/calculations";
import { agentPlan, agentTable, type AgentPlan } from "@/lib/leadops";
import { CUTOFF, DAY } from "@/lib/time";

export function Planner() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

function Page({ m }: { m: Model }) {
  const { filter } = useApp(); const ops = useOps(); const sim = useSim();
  const [sel, setSel] = useState(6); const [sent, setSent] = useState<number[]>([]);
  const leads = useMemo(() => select(m, { from: 0, to: CUTOFF, bs: filter.bs }), [m, filter.bs]);
  const recent = useMemo(() => leads.filter((l) => l.created >= CUTOFF - 90 * DAY), [leads]);
  const rows = useMemo(() => agentTable(m, leads, ops), [m, leads, ops]);
  const plans = useMemo(() => AGENTS.map((_, i) => agentPlan(m, rows, i)), [m, rows]);
  const p = plans[sel];
  const cols: Col<AgentPlan>[] = [
    { key: "a", label: "Agent", get: (x) => x.agent, render: (x) => <strong>{AGENTS[x.agent].name}</strong> },
    { key: "f", label: "Geographic focus", get: (x) => x.focus, render: (x) => <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 190 }}>{x.focus}</span> },
    { key: "b", label: "Focus", get: (x) => x.bsFocus },
    { key: "o", label: "Pipeline", num: true, get: (x) => x.open / x.slots, render: (x) => `${x.open} of ${x.slots}` },
    { key: "v", label: "Leads (12 months)", num: true, get: (x) => x.volume90 },
    { key: "i", label: "Index", num: true, get: (x) => x.index, render: (x) => (x.index == null ? "n/a" : `${x.index.toFixed(2)}x`) },
    { key: "g", label: "Main gap", get: (x) => x.gaps[0], render: (x) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 260 }}>{x.gaps[0]}</span> },
  ];
  const propose = () => {
    sim.propose({ agent: "Agent pipeline agent", title: `Approve the growth plan for ${AGENTS[sel].name}: ${p.priorities[0]}`, why: p.gaps[0], rule: "Planner rules over agent conversion index, pipeline coverage, seller share and past-client share", dataRead: ["agent table", "dormant groups", "territory channel results"], confidence: 0.7, href: "/leads/planner" });
    setSent((s) => [...s, sel]);
  };
  const withGap = plans.filter((x) => !x.gaps[0].startsWith("No clear")).length;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="distillery" headline={`${fmt(withGap)} of ${fmt(plans.length)} agents show a clear gap marketing can help close. *Agree one priority with each before sending anything.*`} figures={[{ n: fmt(plans.length), l: "Agent plans", tag: "fictional agents" }, { n: fmt(withGap), l: "With a clear gap" }, { n: fmt(sent.length), l: "Plans proposed this session" }]} title="Agent Opportunity Planner" sub="How marketing supports each agent's growth. Every plan below is a recommendation built from the synthetic dataset, for the agent and marketing to agree. Nothing is sent." />
      <Section title="Agents and their main gap" sub={`${withGap} of ${AGENTS.length} agents show a clear gap on the current rules. Based on twelve months of leads. Select an agent to see the plan.`}>
        <div className="muted" style={{ fontSize: 12.5 }}>Recommendation. Demonstration mode: rules engine over synthetic data. No live AI processing.</div>
        <SortTable rows={plans} cols={cols} rowKey={(x) => x.agent} onRow={(x) => setSel(x.agent)} pageSize={24} init={{ key: "i", dir: -1 }} caption="Agent growth gaps" />
      </Section>
      <Section title={`Growth plan: ${AGENTS[sel].name}`} sub="Recommendation. Review with the agent before any campaign or spend." right={<label style={{ fontSize: 13 }}><span className="sr-only">Agent</span><select className="chip" value={sel} onChange={(e) => setSel(Number(e.target.value))}>{AGENTS.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}</select></label>}>
        <div className="grid-3">
          <div className="card"><div className="eyebrow">Geographic focus</div><div>{p.focus}</div><div className="muted" style={{ fontSize: 13 }}>{p.bsFocus} specialty</div></div>
          <div className="card"><div className="eyebrow">Current pipeline</div><div className="figure" style={{ fontSize: 30 }}>{p.open} of {p.slots}</div><div className="muted" style={{ fontSize: 13 }}>accept slots in use by booked opportunities. {p.free ? `${p.free} free.` : "None free."} {p.qualOpen} active qualified opportunities.</div></div>
          <div className="card"><div className="eyebrow">Lead volume and conversion</div><div className="figure" style={{ fontSize: 30 }}>{fmt(p.volume90)}</div><div className="muted" style={{ fontSize: 13 }}>leads in 12 months. Index {p.index == null ? "n/a" : p.index.toFixed(2) + "x expected"}.</div></div>
        </div>
        <div className="grid-2">
          <div><h3>Pipeline gaps</h3><ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 14 }}>{p.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
            <h3 style={{ marginTop: 14 }}>Priority acquisition opportunities</h3><ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 14 }}>{p.priorities.map((g) => <li key={g}>{g}</li>)}</ul></div>
          <div><h3>Campaign recommendations</h3><ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 14 }}>{p.campaigns.length ? p.campaigns.map((g) => <li key={g}>{g}</li>) : <li className="muted">Territory too small for a campaign reading.</li>}</ul>
            <h3 style={{ marginTop: 14 }}>Marketing support requirements</h3><ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 14 }}>{p.support.length ? p.support.map((g) => <li key={g}>{g}</li>) : <li className="muted">None needed now.</li>}</ul></div>
        </div>
        <div className="card" style={{ background: "#FBFAF7" }}>
          <div className="eyebrow">Target opportunities</div>
          <div style={{ fontSize: 14 }}>{p.free > 0 && p.leadsNeeded == null ? <>No territory booking rate is available, so no lead target is set.</> : p.leadsNeeded ? <>About <strong>{fmt(p.leadsNeeded)}</strong> more leads in {p.focus} would fill the {p.free} free slots at the territory&apos;s lead-to-appointment rate.</> : "No free slots, so the target is to hold the current flow and lift conversion."}{p.dormantValue > 0 && <> Dormant client groups in the territory are modelled at about ${p.dormantValue.toLocaleString("en-CA")} in expected commission.</>}</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" onClick={propose} disabled={sent.includes(sel)}>{sent.includes(sel) ? "Sent to the decision queue" : "Send plan to the decision queue"}</button>
          <button className="btn ghost" onClick={() => window.print()}>Print plan</button>
          <Pill>Recommendation</Pill>
          <span className="muted" style={{ fontSize: 12.5 }}>Demonstration mode: rules engine over synthetic data. No live AI processing.</span>
        </div>
      </Section>
      <Section title="Neighbourhoods and capacity at a glance" sub="Where agent capacity exists against recent lead flow. Free slots are accept slots not in use.">
        <table><thead><tr><th>Neighbourhood</th><th className="num">Agents covering</th><th className="num">Free slots</th><th className="num">Leads, 90 days</th></tr></thead><tbody>{NEIGHBOURHOODS.map((n, i) => { const cov = AGENTS.map((a, k) => ({ a, k })).filter((x) => x.a.nbs.includes(i)); return <tr key={n.id}><td>{n.name}</td><td className="num">{cov.length}</td><td className="num">{cov.reduce((s, x) => s + Math.max(0, x.a.slots - rows[x.k].open), 0)}</td><td className="num">{recent.filter((l) => l.nb === i).length}</td></tr>; })}</tbody></table>
      </Section>
      <DecisionQueue agents={["Agent pipeline agent"]} title="Agent growth decisions waiting for approval" />
    </div>
  );
}
