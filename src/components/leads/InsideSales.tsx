"use client";
import { useMemo, useState } from "react";
import { useApp } from "../Providers";
import { useOps } from "../OpsProvider";
import { DecisionQueue } from "../SimProvider";
import { Section, fmt, money, pct } from "../ui";
import { Gate, PageHead, Pill, mins } from "./common";
import { AGENTS, CH, CHANNELS, FEEDBACK_REASONS, NEIGHBOURHOODS } from "@/data/entities";
import { opsStats, select, type Model } from "@/lib/calculations";
import { MIN_SAMPLE } from "@/lib/stats";
import { DEFAULT_OPS, agentPlan, agentTable, channelQuality, followUpCompletion, handoffStats, sellerHotspots, type OpsConfig } from "@/lib/leadops";
import { repScorecardOps } from "./repcard";
import { CUTOFF, DAY } from "@/lib/time";
import { insights } from "@/engine/insights";
import { isoDate } from "@/lib/time";

export function InsideSales() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

interface Metric { key: keyof OpsConfig["targets"] | "contacted"; label: string; display: string; actual: number | null; target: number; better: "up" | "down"; unit: "min" | "pct"; sub: string }
function Page({ m }: { m: Model }) {
  const { filter, label } = useApp(); const ops = useOps(); const t = ops.config.targets;
  const leads = useMemo(() => select(m, filter), [m, filter]);
  const o = useMemo(() => opsStats(leads, ops.config.slaStandardMin), [leads, ops.config.slaStandardMin]);
  const fu = followUpCompletion(leads); const h = useMemo(() => handoffStats(leads, ops.feedback.filter((f) => leads.some((l) => l.i === f.lead))), [leads, ops.feedback]);
  const metrics: Metric[] = [
    { key: "medianResponse", label: "Median response time", display: mins(o.medianResponse), actual: o.medianResponse, target: t.medianResponse, better: "down", unit: "min", sub: "Business clock, from lead received to first contact" },
    { key: "contacted", label: "Leads contacted", display: fmt(o.contacted), actual: o.contacted, target: Math.round(t.contactRate * o.leads), better: "up", unit: "pct", sub: `of ${fmt(o.leads)} leads. Target follows the contact rate target` },
    { key: "contactRate", label: "Contact rate", display: pct(o.contactRate, 1), actual: o.contactRate, target: t.contactRate, better: "up", unit: "pct", sub: "Leads reached at least once" },
    { key: "qualRate", label: "Qualification rate", display: pct(o.qualRate, 1), actual: o.qualRate, target: t.qualRate, better: "up", unit: "pct", sub: "Qualified share of leads received" },
    { key: "followUp", label: "Follow-up completion", display: pct(fu, 1), actual: fu, target: t.followUp, better: "up", unit: "pct", sub: "Leads reached within one day, of leads older than a day" },
    { key: "booked", label: "Appointments booked", display: fmt(o.booked), actual: o.qualified ? o.booked / o.qualified : null, target: t.booked, better: "up", unit: "pct", sub: `${pct(o.qualified ? o.booked / o.qualified : null, 1)} of qualified leads. Target is a rate` },
    { key: "attendance", label: "Appointment attendance", display: pct(o.attendance, 1), actual: o.attendance, target: t.attendance, better: "up", unit: "pct", sub: "Appointments held of appointments due" },
    { key: "acceptance", label: "Agent acceptance", display: pct(h.acceptRate, 1), actual: h.acceptRate, target: t.acceptance, better: "up", unit: "pct", sub: "Accepted of accepted plus declined" },
    { key: "signed", label: "Signed clients", display: fmt(o.signed), actual: o.leads ? o.signed / o.leads : null, target: t.signed, better: "up", unit: "pct", sub: `${pct(o.leads ? o.signed / o.leads : null, 1)} of leads. Recent leads are still maturing` },
  ];
  const reps = useMemo(() => repScorecardOps(m, filter, ops.config), [m, filter, ops.config]);
  const quality = useMemo(() => channelQuality(m, select(m, { from: 0, to: CUTOFF, bs: filter.bs, nbs: filter.nbs }), ops.feedback.filter((f) => (filter.bs == null || m.ds.leads[f.lead].bs === filter.bs) && (!filter.nbs || !filter.nbs.length || filter.nbs.includes(m.ds.leads[f.lead].nb)))), [m, filter, ops.feedback]);
  const hot = useMemo(() => sellerHotspots(m.ds.leads), [m]);
  const thin = useMemo(() => { const rows = agentTable(m, m.ds.leads, ops); return AGENTS.map((_, i) => agentPlan(m, rows, i)).filter((p) => p.gaps[0].startsWith("Strong conversion")); }, [m, ops]);
  const relation = useMemo(() => { const sg = m.ds.leads.filter((l) => l.tSign >= 0 && CUTOFF - l.tSign > 90 * DAY); const ref = sg.filter((l) => l.src === CH.referral || l.src === CH.repeat).length; return { n: sg.length, ref, share: sg.length ? ref / sg.length : 0 }; }, [m]);
  const loop = useMemo(() => insights(m).filter((i) => [1, 4, 8, 11].includes(i.scenario)), [m]);
  const maxReason = Math.max(1, ...Object.values(h.reasons));
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="shaw" headline={o.medianResponse == null ? "No first responses fall in this period. *Widen the date range to see response times.*" : `Median first response is ${mins(o.medianResponse)} against a ${mins(t.medianResponse)} target. *${o.medianResponse > t.medianResponse ? "Close the gap on the slowest lead sources first." : "Hold the pace and watch the weekend queue."}*`} figures={[{ n: mins(o.medianResponse), l: "Median response", tag: "synthetic" }, { n: pct(h.acceptRate, 1), l: "Agent acceptance" }, { n: fmt(o.signed), l: "Signed clients" }]} title="Lead Conversion Operations" sub={`Every enquiry receives timely, professional attention and a clear next action. Showing ${label.toLowerCase()} to ${isoDate(m.asOf - 1440)}, by the date the lead was received.`} />
      <div className="muted" style={{ fontSize: 12.5 }}>Targets are illustrative defaults for this demonstration, not Halden & Rowe targets. Edit any of them and every card, scorecard and queue updates.</div>
      <div className="grid-kpi">
        {metrics.map((k) => {
          const ok = k.actual == null ? null : k.better === "down" ? k.actual <= k.target : k.actual >= k.target;
          return (
            <article key={k.key} className="card" style={{ display: "grid", gap: 6 }} aria-label={k.label}>
              <div className="eyebrow">{k.label}</div><div className="figure" style={{ fontSize: 34 }}>{k.display}</div>
              <div>{ok == null ? <Pill>No data</Pill> : <Pill tone={ok ? "ok" : "amber"}>{ok ? "On target" : "Off target"}</Pill>}</div>
              {k.key !== "contacted" ? <label style={{ fontSize: 13 }}>Target {k.unit === "min" ? "(minutes)" : "(percent)"}<br /><input className="chip" type="number" style={{ width: 90 }} min={0} step={k.unit === "min" ? 1 : 0.5} value={k.unit === "min" ? t[k.key as keyof OpsConfig["targets"]] : Math.round(t[k.key as keyof OpsConfig["targets"]] * 1000) / 10} onChange={(e) => { const v = Number(e.target.value); if (isFinite(v) && v >= 0) ops.setTarget(k.key as keyof OpsConfig["targets"], k.unit === "min" ? v : Math.min(100, v) / 100); }} /></label> : <div style={{ fontSize: 13 }}>Target {fmt(k.target)}</div>}
              <div className="muted" style={{ fontSize: 12.5 }}>{k.sub}</div>
            </article>
          );
        })}
      </div>
      <div className="muted" style={{ fontSize: 12.5 }}>Targets are synthetic and editable. They are saved in this browser and drive the on target markers on this page. <button className="chip" onClick={() => ops.setConfig({ targets: DEFAULT_OPS.targets })}>Reset targets</button></div>
      <Section title="Representative scorecard" sub="Eight fictional inside sales representatives. Cells that miss the target are marked. Rates use leads received in the period. Mean response is pulled up by a few slow leads, so read it beside the median.">
        <div style={{ overflowX: "auto" }}><table aria-label="Representative scorecard"><thead><tr><th>Representative</th><th className="num">Assigned leads</th><th className="num">Contact attempts</th><th className="num">Contact rate</th><th className="num">Qualified</th><th className="num">Booked</th><th className="num">Held</th><th className="num">Signed</th><th className="num">Mean response</th><th className="num">Median response</th><th className="num">Follow-up completion</th></tr></thead>
          <tbody>{reps.map((r) => <tr key={r.rep}><td>{r.name}</td><td className="num">{fmt(r.leads)}</td><td className="num">{fmt(r.attempts)}</td><td className="num">{r.contactRate != null && r.contactRate < t.contactRate ? <Pill tone="amber">{pct(r.contactRate, 1)}</Pill> : pct(r.contactRate, 1)}</td><td className="num">{fmt(r.qualified)}</td><td className="num">{fmt(r.booked)}</td><td className="num">{fmt(r.held)}</td><td className="num">{fmt(r.signed)}</td><td className="num">{mins(r.avgResponse)}</td><td className="num">{r.medianResponse != null && r.medianResponse > t.medianResponse ? <Pill tone="amber">{mins(r.medianResponse)}</Pill> : mins(r.medianResponse)}</td><td className="num">{r.followUp != null && r.followUp < t.followUp ? <Pill tone="amber">{pct(r.followUp, 1)}</Pill> : pct(r.followUp, 1)}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="Agent handoff" sub="What happens after inside sales hands a qualified lead to an agent. Feedback from agents feeds the channel quality table below.">
        <div className="grid-kpi">
          {[["Agent acceptance rate", pct(h.acceptRate, 1)], ["Median time to agent assignment", mins(h.medianAssignMin)], ["Lead quality score", h.quality == null ? "n/a" : `${h.quality.toFixed(2)} of 5`], ["Signed-client conversion", `${pct(h.signedOfHeld, 1)} of held appointments`]].map(([a, b]) => <div key={a} className="card"><div className="eyebrow">{a}</div><div className="figure" style={{ fontSize: 30 }}>{b}</div></div>)}
        </div>
        <div className="grid-2">
          <div><h3>Rejection reasons</h3><table><thead className="sr-only"><tr><th>Reason</th><th>Bar</th><th>Count</th></tr></thead><tbody>{Object.entries(h.reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k}><td style={{ width: "40%" }}>{k}</td><td><div style={{ background: "var(--color-stone)", height: 12, borderRadius: 4 }}><div style={{ width: `${(v / maxReason) * 100}%`, height: 12, background: "#8C7650", borderRadius: 4 }} /></div></td><td className="num">{v}</td></tr>)}{Object.keys(h.reasons).length === 0 && <tr><td className="muted">No declines in this period.</td></tr>}</tbody></table></div>
          <div><h3>Follow-up outcomes after appointments</h3><table><thead className="sr-only"><tr><th>Outcome</th><th>Count</th><th>Share</th></tr></thead><tbody>{["Signed", "Nurture", "Lost"].map((k, i) => <tr key={k}><td>{k}</td><td className="num">{fmt(h.outcomes[i])}</td><td className="num muted">{pct(h.outcomes.reduce((a, b) => a + b, 0) ? h.outcomes[i] / h.outcomes.reduce((a, b) => a + b, 0) : null)}</td></tr>)}</tbody></table><div className="muted" style={{ fontSize: 12.5 }}>Outcomes appear only once the decision has happened. {fmt(h.qualityN)} quality ratings in this view.</div></div>
        </div>
        <FeedbackForm m={m} />
      </Section>
      <Section title="Channel quality from agent feedback" sub="Closed loop: marketing source to signed client, with the agents' quality ratings and decline rates. All twelve months, with your header Buyer or Seller and neighbourhood filters.">
        <div style={{ overflowX: "auto" }}><table aria-label="Channel quality"><thead><tr><th>Channel</th><th className="num">Leads</th><th className="num">Held</th><th className="num">Quality (1 to 5)</th><th className="num">Ratings</th><th className="num">Decline rate</th><th className="num">Lead to signed</th><th>Reading</th></tr></thead>
          <tbody>{quality.map((r) => <tr key={r.ch}><td>{r.name}</td><td className="num">{fmt(r.leads)}</td><td className="num">{fmt(r.held)}</td><td className="num">{r.quality == null ? "n/a" : r.quality.toFixed(2)}</td><td className="num">{fmt(r.qualityN)}</td><td className="num">{pct(r.rejectRate, 1)}</td><td className="num">{pct(r.leadToSigned, 1)}</td><td style={{ whiteSpace: "normal", minWidth: 200 }}>{r.flag ? <Pill tone={r.flag.startsWith("Strong") ? "ok" : r.flag === "Small sample" ? "muted" : "amber"}>{r.flag}</Pill> : <span className="muted">No clear difference</span>}</td></tr>)}</tbody></table></div>
        <div className="muted" style={{ fontSize: 12.5 }}>Lead to signed uses leads older than 90 days only. Channels with fewer than {MIN_SAMPLE} leads show a small sample label and no reading. Ratings count held appointments plus submitted feedback.</div>
      </Section>
      <Section title="Closed-loop findings" sub="What the sales outcomes say about marketing. Recommendations only, from the synthetic dataset. Demonstration mode: rules engine over synthetic data. No live AI processing.">
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14 }}>
          {loop.map((i) => <li key={i.id}><strong>{i.headline}.</strong> {i.detail} {i.action}</li>)}
          {thin.map((p) => <li key={p.agent}><strong>{AGENTS[p.agent].name} converts well with a thin pipeline.</strong> {p.gaps[0]} Marketing can create more qualified demand in {p.focus}. See the Agent Opportunity Planner.</li>)}
          <li><strong>Existing clients drive {pct(relation.share)} of signed clients.</strong> {fmt(relation.ref)} of {fmt(relation.n)} signed clients older than 90 days came from past-client referrals or repeat business. Relationship marketing to past clients is a recommended investment area.</li>
          {hot.slice(0, 3).map((r) => <li key={r.name}><strong>{r.name} seller appointments are strong.</strong> {pct(r.rate)} of {fmt(r.n)} qualified seller leads book an appointment, against {pct(r.net)} across the network. Consider more seller-focused investment there.</li>)}
        </ul>
      </Section>
      <DecisionQueue agents={["SLA rescue agent", "Budget agent", "Agent pipeline agent"]} title="Operations decisions waiting for approval" />
    </div>
  );
}

function FeedbackForm({ m }: { m: Model }) {
  const ops = useOps();
  const options = useMemo(() => m.ds.leads.filter((l) => l.held === 1 && CUTOFF - l.apptAt < 45 * DAY && l.agent >= 0).slice(-120).reverse(), [m]);
  const [lead, setLead] = useState(options[0]?.i ?? 0); const [q, setQ] = useState(4); const [o, setO] = useState<0 | 1 | 2>(0); const [r, setR] = useState(0); const [done, setDone] = useState(false);
  const l = m.ds.leads[lead];
  return (
    <div className="card" style={{ background: "#FBFAF7", display: "grid", gap: 8 }}>
      <h3>Submit agent feedback</h3>
      <div style={{ fontSize: 13 }}>Structured feedback from an agent after an appointment. It lowers or raises the channel&apos;s quality rating in the table below.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ fontSize: 13 }}>Appointment<br /><select className="chip" value={lead} onChange={(e) => { setLead(Number(e.target.value)); setDone(false); }}>{options.map((x) => <option key={x.i} value={x.i}>{x.id}, {AGENTS[x.agent].name}, {NEIGHBOURHOODS[x.nb].name}</option>)}</select></label>
        <label style={{ fontSize: 13 }}>Lead quality<br /><select className="chip" value={q} onChange={(e) => setQ(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label style={{ fontSize: 13 }}>Outcome<br /><select className="chip" value={o} onChange={(e) => setO(Number(e.target.value) as 0 | 1 | 2)}><option value={0}>Signed</option><option value={1}>Nurture</option><option value={2}>Lost</option></select></label>
        <label style={{ fontSize: 13 }}>Reason<br /><select className="chip" value={r} onChange={(e) => setR(Number(e.target.value))}>{FEEDBACK_REASONS.map((x, i) => <option key={x} value={i}>{x}</option>)}</select></label>
        <button className="btn" onClick={() => { ops.submitFeedback({ lead, quality: q, outcome: o, reason: r }); setDone(true); }} disabled={!l}>Submit feedback</button>
      </div>
      {done && l && <div role="status" style={{ fontSize: 13 }}>Recorded for {l.id} ({CHANNELS[l.src].name}). Channel quality now includes it. {ops.feedback.length} submitted in this browser.</div>}
    </div>
  );
}
