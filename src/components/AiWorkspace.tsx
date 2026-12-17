"use client";
import { useState } from "react";
import { useApp } from "./Providers";
import { DecisionQueue, useSim } from "./SimProvider";
import { COLORS } from "./ui";
import { Gate, PageHead, Pill } from "./leads/common";
import { DEMO } from "./marketing/parts";
import { NEIGHBOURHOODS } from "@/data/entities";
import { LEAD_CHANNELS, OBJECTIVES, SEGMENT_PLAN, campaignBrief, crmJourney, defaultAudience, defaultOffer, leadQuality, neighbourhoodSeo, weeklyAnalyst, type BriefInput, type Result } from "@/lib/ai";
import type { Model } from "@/lib/calculations";

const TOOLS = [
  ["brief", "Campaign Brief Generator", "Turns six inputs into a campaign brief with targeting, messaging, headlines, calls to action, landing-page advice and a measurement plan."],
  ["weekly", "Weekly Performance Analyst", "Writes a five-part narrative from the period in the header: what changed, what drove it, where conversion weakened, which channel needs attention and what to do next."],
  ["seo", "Neighbourhood SEO Assistant", "Reads the keywords, search demand and page results for one neighbourhood and suggests search, page, content and linking work."],
  ["crm", "CRM Journey Planner", "Suggests a nurture journey for a customer segment with trigger, timing, email, SMS, follow-up, desired conversion and measurement."],
  ["quality", "Lead Quality Insights", "Reads anonymized lead records for strong sources, qualification issues, lost-lead patterns, response-time problems and agent feedback themes."],
] as const;
type Tool = (typeof TOOLS)[number][0];

export function AiWorkspace() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

function Page({ m }: { m: Model }) {
  const { filter, label } = useApp(); const sim = useSim();
  const [tool, setTool] = useState<Tool>("brief"); const [res, setRes] = useState<Record<Tool, Result | null>>({ brief: null, weekly: null, seo: null, crm: null, quality: null }); const [sent, setSent] = useState<Record<string, boolean>>({});
  const [brief, setBrief] = useState<BriefInput>({ nb: 3, bs: 1, ch: 1, objective: OBJECTIVES[0], audience: defaultAudience(1), offer: defaultOffer(1) });
  const [nb, setNb] = useState(0); const [seg, setSeg] = useState(m.ds.segments[0].id);
  const f = { from: filter.from, to: filter.to };
  const run = () => {
    const out = tool === "brief" ? campaignBrief(m, f, brief) : tool === "weekly" ? weeklyAnalyst(m, f) : tool === "seo" ? neighbourhoodSeo(m, nb) : tool === "crm" ? crmJourney(m, seg) : leadQuality(m, f);
    setRes((r) => ({ ...r, [tool]: out }));
  };
  const r = res[tool]; const info = TOOLS.find((t) => t[0] === tool)!;
  const send = () => { if (!r) return; sim.propose({ agent: r.tool, title: r.queueTitle, why: r.queueWhy, rule: `${r.tool}: deterministic rules over the synthetic dataset`, dataRead: r.read, confidence: 0.65, href: "/ai" }); setSent((s) => ({ ...s, [r.queueTitle]: true })); };
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="condo" headline="Five rules-based assistants read the same data as every other page. *Nothing is sent without approval.*" title="AI Growth Workspace" sub="Five practical demonstrations of AI-enabled marketing work. Each reads the same data as the rest of the dashboard." />
      <section className="card" aria-label="How this workspace works" style={{ display: "grid", gap: 6, background: "#FBFAF7" }}>
        <div className="eyebrow">How this works</div>
        <p style={{ margin: 0, fontSize: 14.5 }}>These tools run locally with fixed rules over synthetic data. They use no API key, no external AI service, no personal data and no chatbot. Every output is an <strong>automated recommendation</strong>. It becomes an approved action only when a person approves it in the decision queue, and approving records the decision only. Nothing sends.</p>
      </section>
      <div role="group" aria-label="Choose a tool" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {TOOLS.map(([k, n]) => <button key={k} className="chip" aria-pressed={tool === k} onClick={() => setTool(k)} style={tool === k ? { background: COLORS.deep, color: "#fff", borderColor: COLORS.deep } : undefined}>{n}</button>)}
      </div>
      <section className="card" aria-labelledby="tool-h" style={{ display: "grid", gap: 12 }}>
        <div><h2 id="tool-h">{info[1]}</h2><div className="muted" style={{ fontSize: 14, maxWidth: 800 }}>{info[2]}</div></div>
        {tool === "brief" && (
          <div className="grid-kpi" style={{ alignItems: "end" }}>
            <Field label="Neighbourhood"><select value={brief.nb} onChange={(e) => setBrief({ ...brief, nb: Number(e.target.value) })}>{NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}</select></Field>
            <Field label="Buyer or seller"><select value={brief.bs} onChange={(e) => { const bs = Number(e.target.value) as 0 | 1; setBrief({ ...brief, bs, audience: defaultAudience(bs), offer: defaultOffer(bs) }); }}><option value={0}>Buyer</option><option value={1}>Seller</option></select></Field>
            <Field label="Channel"><select value={brief.ch} onChange={(e) => setBrief({ ...brief, ch: Number(e.target.value) })}>{LEAD_CHANNELS.map((x) => <option key={x.c.id} value={x.i}>{x.c.name}</option>)}</select></Field>
            <Field label="Objective"><select value={brief.objective} onChange={(e) => setBrief({ ...brief, objective: e.target.value as BriefInput["objective"] })}>{OBJECTIVES.map((o) => <option key={o}>{o}</option>)}</select></Field>
            <Field label="Audience"><textarea rows={2} value={brief.audience} onChange={(e) => setBrief({ ...brief, audience: e.target.value })} /></Field>
            <Field label="Offer or value proposition"><input value={brief.offer} onChange={(e) => setBrief({ ...brief, offer: e.target.value })} /></Field>
          </div>
        )}
        {(tool === "weekly" || tool === "quality") && <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Reads {label.toLowerCase()} from the header period control. Change the period there and generate again.</p>}
        {tool === "seo" && <Field label="Neighbourhood"><select value={nb} onChange={(e) => setNb(Number(e.target.value))}>{NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}</select></Field>}
        {tool === "crm" && <Field label="Customer segment"><select value={seg} onChange={(e) => setSeg(e.target.value)}>{m.ds.segments.filter((s) => SEGMENT_PLAN[s.name]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
        <div><button className="btn" onClick={run}>Generate</button></div>
      </section>
      {r ? (
        <section className="card" aria-label={`${r.tool} output`} aria-live="polite" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><Pill tone="amber">Automated recommendation</Pill><Pill>Not an approved action</Pill><strong>{r.summary}</strong></div>
          <div style={{ display: "grid", gap: 14 }}>
            {r.sections.map((s) => (
              <div key={s.title} style={{ display: "grid", gap: 4, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <h3 style={{ margin: 0 }}>{s.title}</h3>
                {s.body.map((b, i) => <p key={i} style={{ margin: 0, fontSize: 14.5, maxWidth: 900 }}>{b}</p>)}
                {s.list && <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 3, fontSize: 14.5, maxWidth: 900 }}>{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 12.5 }}>Data read: {r.read.join(", ")}. {DEMO}</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button className="chip" onClick={send} disabled={sent[r.queueTitle]}>{sent[r.queueTitle] ? "Sent to the decision queue" : "Send to the decision queue for approval"}</button>
            {sent[r.queueTitle] && <span role="status" className="muted" style={{ fontSize: 13 }}>Waiting for approval on the Executive Command Centre. Approving records the decision only.</span>}
          </div>
        </section>
      ) : <section className="card muted" style={{ fontSize: 14 }}>Choose inputs and select Generate. The output appears here.</section>}
      <DecisionQueue agents={TOOLS.map((t) => t[1])} title="Workspace recommendations waiting for approval" />
    </div>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label style={{ display: "grid", gap: 3, fontSize: 13 }}>{label}{children}</label>;
