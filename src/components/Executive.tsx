"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Pause, Play, X } from "lucide-react";
import { useApp } from "./Providers";
import { Hero } from "./Hero";
import { RibbonFunnel } from "./art/Signatures";
import { COLORS, Delta, Section, Spark, Synthetic, fmt, money, pct } from "./ui";
import { agentScorecard, attributionBy, counts, funnel, STAGE_LABELS, type Stage, type Model, type Filter } from "@/lib/calculations";
import { eventCount, forecast, funnelCohort, kpis, monthlySeries, scopeLeads } from "@/lib/exec";
import { insights } from "@/engine/insights";
import { CHANNELS, NEIGHBOURHOODS } from "@/data/entities";
import { clockLabel, EVENT_LABEL, SPEEDS } from "@/engine/sim";
import { DecisionQueue, useSim } from "./SimProvider";
import { isoDate, isoTime } from "@/lib/time";
import { MIN_SAMPLE } from "@/lib/stats";
import type { View } from "@/lib/attribution";
import { VIEW_LABELS } from "@/lib/attribution";

const axis = { stroke: COLORS.muted, fontSize: 12, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, fontSize: 13, boxShadow: "none" }, cursor: { fill: "rgba(38,40,36,.05)" } };

export function Executive() {
  const { model, error, filter, label } = useApp();
  if (error) return <div className="card" role="alert">{error}. Refresh the page to try again.</div>;
  if (!model) return <div className="card" aria-busy="true" style={{ minHeight: "120vh" }}>Loading the demonstration dataset.</div>;
  return <Dashboard m={model} f={filter} label={label} />;
}

function Dashboard({ m, f, label }: { m: Model; f: Filter; label: string }) {
  const cards = useMemo(() => kpis(m, f), [m, f]);
  const found = useMemo(() => insights(m), [m]);
  const [stage, setStage] = useState<Stage | null>(null);
  const ribbon = useMemo(() => funnel(m, f).map((r) => ({ label: r.label, count: r.count })), [m, f]);
  const lead = found[0]; const firstSentence = (t: string) => t.split(/(?<=\.)\s/)[0].replace(/\.$/, "");
  const headline = lead ? `${lead.headline}. *${firstSentence(lead.action)}.*` : "Client acquisition, from first enquiry to signed client";
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <Hero eyebrow="Overview / Executive Command Centre" title={headline} lede={<>Marketing investment, qualified demand and signed-client growth in one view. Showing {label.toLowerCase()} to {isoDate(m.asOf - 1440)}. <span style={{ fontSize: 13, opacity: 0.8 }}>All figures are synthetic and illustrative.</span></>} action={{ href: found[0]?.href ?? "/leads/follow-up", label: "Open the page" }} photo="skyline" wide={<RibbonFunnel stages={ribbon} summary="Acquisition funnel, stage counts and stage-to-stage rates. The funnel table below has the same numbers." />} />
      <div className="grid-kpi">
        {cards.map((k, i) => (
          <article key={k.id} className="card rise" style={{ ["--i" as string]: i, display: "grid", gap: 8 }} aria-label={k.label}>
            <div className="eyebrow">{k.label}</div>
            <div className="figure">{k.display}</div>
            <div style={{ fontSize: 13 }}><span className="muted">Target {k.id === "cps" ? money(k.target) : k.id === "spend" || k.id === "pipeline" ? money(k.target) : fmt(k.target)}</span> · <strong>{k.id === "cps" ? (k.pct <= 1 ? "within target" : pct(k.pct - 1) + " above target") : pct(k.pct) + " of target"}</strong></div>
            <Delta delta={k.delta} good={k.good} />
            <Spark data={k.spark} color={k.good === false ? COLORS.bronze : COLORS.olive} />
            {k.sub && <div className="muted" style={{ fontSize: 12.5 }}>{k.sub}</div>}
          </article>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 13, margin: 0, maxWidth: 900 }}><strong>Reporting basis.</strong> The cards above count each event on the date it happened. Signed clients here are signing events in the period, whenever the lead first arrived. The channel credits below attribute those same signing events, so they add up to the same number. The funnel, the Marketing Hub pages and the Lead Management page follow leads created in the period instead, so their lead, appointment, signed client and cost figures can differ. Both bases are intentional.</p>
      <FunnelCard m={m} f={f} onPick={setStage} />
      {stage && <StageDrawer m={m} f={f} stage={stage} onClose={() => setStage(null)} />}
      <div className="split-wide"><Attention items={found} /><DecisionQueue /></div>
      <div className="grid-2">
        <MonthlyCard m={m} f={f} />
        <SpendCard m={m} f={f} />
        <CacCard m={m} f={f} />
        <ChannelCard m={m} f={f} />
        <SegmentCard m={m} f={f} />
        <NeighbourhoodCard m={m} f={f} />
        <ForecastCard m={m} f={f} />
        <CoverageCard m={m} f={f} />
      </div>
      <Live />
    </div>
  );
}

function FunnelCard({ m, f, onPick }: { m: Model; f: Filter; onPick: (s: Stage) => void }) {
  const rows = useMemo(() => funnel(m, { ...f, nbs: f.nbs, bs: f.bs }), [m, f]);
  const top = rows[0].count || 1;
  return (
    <Section title="Acquisition funnel" sub="Leads created in the period, followed to date. Select a stage to see its breakdown and records. The right-hand figure is the share of mature leads that reached that stage from the stage above. Conversion uses only leads old enough to have reached the next stage.">
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {rows.map((r, i) => (
          <li key={r.stage}>
            <button onClick={() => onPick(r.stage)} style={{ width: "100%", display: "grid", gridTemplateColumns: "minmax(110px, 190px) 1fr minmax(120px, 190px)", gap: 12, alignItems: "center", background: "transparent", border: "1px solid transparent", borderRadius: 8, padding: "6px 8px", textAlign: "left" }} className="frow">
              <span style={{ fontSize: 13.5 }}>{r.label}<span className="sr-only">, open breakdown</span></span>
              <span style={{ background: "var(--color-stone)", borderRadius: 4, height: 22, position: "relative", overflow: "hidden" }}><span style={{ position: "absolute", inset: 0, width: `${Math.max(2, (r.count / top) * 100)}%`, background: i < 4 ? COLORS.olive : COLORS.deep, borderRadius: 4 }} /></span>
              <span style={{ fontSize: 13.5, textAlign: "right", fontVariantNumeric: "tabular-nums" }}><strong>{fmt(r.count)}</strong>{i > 0 && <span className="muted"> · {r.small ? "small sample" : pct(r.matureRate, 0) + " of mature"}</span>}</span>
            </button>
          </li>
        ))}
      </ol>
      <style>{`.frow:hover{border-color:var(--line);background:#FBFAF7}@media(max-width:620px){.frow{grid-template-columns:1fr !important}}`}</style>
      <div className="muted" style={{ fontSize: 12.5 }}>Recent leads are still maturing, so the right-hand rate can differ from the simple ratio of the counts. A minimum of {MIN_SAMPLE} leads is needed before a rate is shown.</div>
    </Section>
  );
}

function StageDrawer({ m, f, stage, onClose }: { m: Model; f: Filter; stage: Stage; onClose: () => void }) {
  const { leads } = funnelCohort(m, f);
  const reachedLeads = leads.filter((l) => counts([l])[stage] > 0);
  const byCh = CHANNELS.map((c, i) => ({ name: c.name, n: reachedLeads.filter((l) => l.src === i).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8);
  const recent = [...reachedLeads].sort((a, b) => b.created - a.created).slice(0, 8);
  const ref = useRef<HTMLButtonElement>(null); useEffect(() => ref.current?.focus(), []);
  return (
    <section className="card" role="region" aria-label={`${STAGE_LABELS[stage]} breakdown`} style={{ borderColor: COLORS.olive }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2>{STAGE_LABELS[stage]}: {fmt(reachedLeads.length)} leads</h2><button ref={ref} className="chip" aria-label="Close breakdown" onClick={onClose}><X size={14} /></button></div>
      <div className="grid-2" style={{ marginTop: 12 }}>
        <div><div className="eyebrow">By channel</div><table><tbody>{byCh.map((x) => <tr key={x.name}><td>{x.name}</td><td className="num">{fmt(x.n)}</td></tr>)}</tbody></table></div>
        <div><div className="eyebrow">Most recent records</div><table><tbody>{recent.map((l) => <tr key={l.id}><td>{l.id}</td><td>{NEIGHBOURHOODS[l.nb].name}</td><td>{CHANNELS[l.src].name}</td><td className="num">{isoDate(l.created)}</td></tr>)}</tbody></table><div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>Full records open in Lead Management in a later phase.</div></div>
      </div>
    </section>
  );
}

function Attention({ items }: { items: ReturnType<typeof insights> }) {
  const [all, setAll] = useState(false); const shown = all ? items : items.slice(0, 5);
  const tone = { high: ["#9B3B2E", "Act first"], medium: ["#8A5A00", "Review"], watch: ["#5E5F58", "Watch"] } as const;
  return (
    <Section title="What Needs Attention" sub="Rules over all 12 months of the demonstration dataset. The header filters do not apply here. Each line shows the numbers it used. These are simulated scenario findings, not statements about the real team." right={<span className="muted" style={{ fontSize: 12.5 }}>Demonstration mode: rules engine over synthetic data. No live AI processing.</span>}>
      <ol className="notes">
        {shown.map((i) => (
          <li key={i.id}>
            <b>{i.headline}</b>
            <span style={{ fontSize: 11.5, color: tone[i.severity][0], fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>{tone[i.severity][1]}</span>
            <div style={{ fontSize: 14, marginTop: 4 }}>{i.detail}</div>
            <div style={{ fontSize: 14 }}><span className="muted">Check first: </span>{i.action} <Link href={i.href}>Open the page</Link></div>
          </li>
        ))}
      </ol>
      {items.length > 5 && <button className="btn ghost" style={{ justifySelf: "start" }} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </Section>
  );
}

function MonthlyCard({ m, f }: { m: Model; f: Filter }) {
  const data = useMemo(() => monthlySeries(m, f), [m, f]);
  return (
    <Section title="Monthly leads and signed clients" sub="Two scales, so two charts. The last month, Dec 26, is month to date. Dec 2025 is left out because leads from before the data window are not in the data.">
      <div style={{ height: 150 }} role="img" aria-label="Bar chart of leads by month"><ResponsiveContainer><BarChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={40} /><Tooltip {...tip} formatter={(v) => [fmt(Number(v)), "Leads"]} /><Bar dataKey="leads" fill={COLORS.olive} radius={[4, 4, 0, 0]} maxBarSize={22} /></BarChart></ResponsiveContainer></div>
      <div style={{ height: 130 }} role="img" aria-label="Bar chart of signed clients by month"><ResponsiveContainer><BarChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={40} /><Tooltip {...tip} formatter={(v) => [fmt(Number(v)), "Signed clients"]} /><Bar dataKey="signed" fill={COLORS.bronze} radius={[4, 4, 0, 0]} maxBarSize={22} /></BarChart></ResponsiveContainer></div>
      <details><summary className="muted" style={{ fontSize: 13 }}>Table view</summary><table><thead><tr><th>Month</th><th className="num">Leads</th><th className="num">Signed</th></tr></thead><tbody>{data.map((r) => <tr key={r.key}><td>{r.label}</td><td className="num">{fmt(r.leads)}</td><td className="num">{fmt(r.signed)}</td></tr>)}</tbody></table></details>
    </Section>
  );
}
function SpendCard({ m, f }: { m: Model; f: Filter }) {
  const data = useMemo(() => monthlySeries(m, f), [m, f]);
  return (
    <Section title="Marketing spend versus budget" sub="Paid media and event spend by month against the monthly budget. Dec 26 is month to date.">
      <div style={{ height: 290 }} role="img" aria-label="Spend and budget by month"><ResponsiveContainer><ComposedChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={48} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} /><Tooltip {...tip} formatter={(v, n) => [money(Number(v)), String(n)]} /><Legend wrapperStyle={{ fontSize: 12.5 }} /><Bar name="Spend" dataKey="spend" fill={COLORS.olive} radius={[4, 4, 0, 0]} maxBarSize={22} /><Line name="Budget" dataKey="budget" stroke={COLORS.ink} strokeWidth={2} dot={false} strokeDasharray="5 4" /></ComposedChart></ResponsiveContainer></div>
      <details><summary className="muted" style={{ fontSize: 13 }}>Table view</summary><table><thead><tr><th>Month</th><th className="num">Spend</th><th className="num">Budget</th></tr></thead><tbody>{data.map((r) => <tr key={r.key}><td>{r.label}</td><td className="num">{money(r.spend)}</td><td className="num">{money(r.budget)}</td></tr>)}</tbody></table></details>
    </Section>
  );
}
function CacCard({ m, f }: { m: Model; f: Filter }) {
  const data = useMemo(() => monthlySeries(m, f).slice(0, -1), [m, f]);
  return (
    <Section title="Cost per signed client trend" sub="Marketing spend only and fully loaded, shown side by side. Fully loaded adds shared team cost and inside sales. The partial month is left out.">
      <div style={{ height: 250 }} role="img" aria-label="Paid and fully loaded cost per signed client by month"><ResponsiveContainer><LineChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={48} domain={[0, "auto"]} tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} /><Tooltip {...tip} formatter={(v, n) => [money(Number(v)), String(n)]} /><Legend wrapperStyle={{ fontSize: 12.5 }} /><Line name="Marketing spend only" dataKey="paidCac" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3.5 }} /><Line name="Fully loaded" dataKey="fullCac" stroke={COLORS.bronze} strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
      <details><summary className="muted" style={{ fontSize: 13 }}>Table view</summary><table><thead><tr><th>Month</th><th className="num">Spend only</th><th className="num">Fully loaded</th></tr></thead><tbody>{data.map((r) => <tr key={r.key}><td>{r.label}</td><td className="num">{money(r.paidCac)}</td><td className="num">{money(r.fullCac)}</td></tr>)}</tbody></table></details>
    </Section>
  );
}
function ChannelCard({ m, f }: { m: Model; f: Filter }) {
  const [view, setView] = useState<View>("assisted");
  const rows = useMemo(() => {
    const signedInPeriod = scopeLeads(m, f).filter((l) => l.tSign >= f.from && l.tSign < f.to);
    const v = attributionBy(m, signedInPeriod, view, "signed"); const names = view === "self" ? ["Referral", "Online search", "Social media", "Past client", "Open house", "Event", "Mailer", "Friend or family", "Real estate website", "Other"] : CHANNELS.map((c) => c.name);
    return names.map((name, i) => ({ name, n: v[i] ?? 0 })).filter((r) => r.n > 0.05).sort((a, b) => b.n - a.n).slice(0, 10);
  }, [m, f, view]);
  const max = rows[0]?.n || 1;
  return (
    <Section title="Channel contribution to signed clients" sub="Attributed signed clients. Credits sum to the signing events in the period in every view, so nothing is counted twice." right={<div role="group" aria-label="Attribution view" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{(Object.keys(VIEW_LABELS) as View[]).map((v) => <button key={v} className="chip" aria-pressed={view === v} onClick={() => setView(v)}>{VIEW_LABELS[v]}</button>)}</div>}>
      <table><thead className="sr-only"><tr><th>Name</th><th>Bar</th><th>Value</th></tr></thead><tbody>{rows.map((r) => <tr key={r.name}><td style={{ width: "34%" }}>{r.name}</td><td><div style={{ background: "var(--color-stone)", height: 14, borderRadius: 4 }}><div style={{ width: `${(r.n / max) * 100}%`, height: 14, background: COLORS.olive, borderRadius: 4 }} /></div></td><td className="num" style={{ width: 64 }}>{fmt(r.n, 1)}</td></tr>)}</tbody></table>
    </Section>
  );
}
function SegmentCard({ m, f }: { m: Model; f: Filter }) {
  const rows = useMemo(() => [0, 1].map((bs) => {
    const g: Filter = { ...f, bs: bs as 0 | 1 }; const sc = scopeLeads(m, g); const cohort = sc.filter((l) => l.created >= f.from && l.created < f.to); const c = counts(cohort);
    const signed = eventCount(sc, "signed", f);
    return { name: bs ? "Seller" : "Buyer", leads: cohort.length, qualRate: cohort.length ? c.qualified / cohort.length : null, bookRate: c.qualified ? c.booked / c.qualified : null, signed, comm: sc.filter((l) => l.tSign >= f.from && l.tSign < f.to).reduce((a, l) => a + l.value, 0) };
  }), [m, f]);
  return (
    <Section title="Buyer versus seller" sub="Seller leads are fewer but each carries a larger expected commission.">
      <table><thead><tr><th>Segment</th><th className="num">Leads</th><th className="num">Qualified rate</th><th className="num">Qualified to booked</th><th className="num">Signed</th><th className="num">Commission on signed</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{fmt(r.leads)}</td><td className="num">{pct(r.qualRate)}</td><td className="num">{pct(r.bookRate)}</td><td className="num">{fmt(r.signed)}</td><td className="num">{money(r.comm)}</td></tr>)}</tbody></table>
      <div className="muted" style={{ fontSize: 12.5 }}>The Buyer or Seller toggle in the header filters the whole page. This card always shows both.</div>
    </Section>
  );
}
function NeighbourhoodCard({ m, f }: { m: Model; f: Filter }) {
  const rows = useMemo(() => {
    const all = scopeLeads(m, { ...f, nbs: null });
    return NEIGHBOURHOODS.map((n, i) => ({ name: n.name, signed: all.filter((l) => l.nb === i && l.tSign >= f.from && l.tSign < f.to).length, leads: all.filter((l) => l.nb === i && l.created >= f.from && l.created < f.to).length })).sort((a, b) => b.signed - a.signed).slice(0, 6);
  }, [m, f]);
  const max = rows[0]?.signed || 1;
  return (
    <Section title="Top neighbourhoods" sub="Signed clients in the period. Neighbourhoods are the 13 in the demonstration dataset.">
      <table><thead><tr><th>Neighbourhood</th><th /><th className="num">Signed</th><th className="num">Leads</th></tr></thead><tbody>{rows.map((r) => <tr key={r.name}><td style={{ width: "30%" }}>{r.name}</td><td><div style={{ background: "var(--color-stone)", height: 14, borderRadius: 4 }}><div style={{ width: `${(r.signed / max) * 100}%`, height: 14, background: COLORS.bronze, borderRadius: 4 }} /></div></td><td className="num">{fmt(r.signed)}</td><td className="num">{fmt(r.leads)}</td></tr>)}</tbody></table>
      <Link href="/neighbourhoods">Neighbourhood Intelligence</Link>
    </Section>
  );
}
function ForecastCard({ m, f }: { m: Model; f: Filter }) {
  const fc = useMemo(() => forecast(m, scopeLeads(m, f)), [m, f]);
  return (
    <Section title="Pipeline forecast" sub={`${fmt(fc.open)} open opportunities after a booked appointment. Expected signings use how older opportunities of the same age actually resolved in this data.`}>
      <table><thead><tr><th>Next</th><th className="num">Expected signed clients</th><th className="num">Expected commission</th></tr></thead><tbody>{fc.horizons.map((h) => <tr key={h.days}><td>{h.days} days</td><td className="num">{fmt(h.signings, 0)}</td><td className="num">{money(h.value)}</td></tr>)}</tbody></table>
      <div className="muted" style={{ fontSize: 12.5 }}>Estimates from synthetic history. Few older opportunities resolve after 30 days, so the 60 day figure barely moves. Expected commission is not property value and is not revenue until a transaction closes.</div>
    </Section>
  );
}
function CoverageCard({ m, f }: { m: Model; f: Filter }) {
  const rows = useMemo(() => agentScorecard(m, { ...f, from: f.to - 90 * 1440, to: f.to }).map((a) => ({ ...a, cov: a.slots ? a.openPipeline / a.slots : 0 })), [m, f]);
  const open = rows.reduce((a, r) => a + r.openPipeline, 0), slots = rows.reduce((a, r) => a + r.slots, 0);
  const spare = [...rows].filter((r) => r.received >= MIN_SAMPLE).sort((a, b) => a.cov - b.cov).slice(0, 5);
  return (
    <Section title="Pipeline coverage and agent growth" sub="Active qualified opportunities held by each agent against their accept slots. This is wider than the booked-appointment pipeline above. Agents with room are where extra qualified leads can go.">
      <div><span className="figure" style={{ fontSize: 30 }}>{fmt(open)}</span> <span className="muted">active qualified opportunities across {fmt(slots)} slots ({fmt(open / (slots || 1), 1)} per slot)</span></div>
      <table><thead><tr><th>Agent</th><th className="num">Open</th><th className="num">Slots</th><th className="num">Conversion</th></tr></thead><tbody>{spare.map((r) => <tr key={r.agent}><td>{r.name}</td><td className="num">{fmt(r.openPipeline)}</td><td className="num">{fmt(r.slots)}</td><td className="num">{pct(r.convRate)}</td></tr>)}</tbody></table>
      <Link href="/leads/planner">Agent Opportunity Planner</Link>
    </Section>
  );
}

const SPEED_LABEL = { 1: "1x", 4: "4x", 16: "16x" } as const;
function Live() {
  const { s, playing, speed, setPlaying, setSpeed, step } = useSim();
  if (!s) return null;
  return (
    <div className="grid-2">
      <Section title="Operating clock and event stream" sub="A simulated Toronto day. Demo pace: one second advances 1, 4 or 16 five-minute slots. The same seed gives the same stream. The clock is shared by every page." right={
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause clock" : "Play clock"}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
          {SPEEDS.map((v) => <button key={v} className="chip" aria-pressed={speed === v} onClick={() => setSpeed(v)}>{SPEED_LABEL[v]}</button>)}
          <button className="chip" onClick={() => step(12)}>Advance 1 hour</button>
        </div>}>
        <div style={{ fontFamily: "var(--font-figure)", fontSize: 28 }} aria-live="off">{clockLabel(s.t)} <span className="muted" style={{ fontSize: 14, fontFamily: "var(--font-sans)" }}>Toronto time, simulated</span></div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 260, overflowY: "auto", display: "grid", gap: 4 }} aria-label="Event stream" tabIndex={0}>
          {s.events.length === 0 && <li className="muted" style={{ fontSize: 13.5 }}>Press play or advance one hour to start the stream. Events follow the rates seen in the last 90 days.</li>}
          {s.events.slice(0, 30).map((e) => <li key={e.id} style={{ fontSize: 13.5, display: "flex", gap: 10, borderBottom: "1px solid var(--line)", padding: "3px 0" }}><span className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>{isoTime(e.t)}</span><strong style={{ fontWeight: 600, minWidth: 150 }}>{EVENT_LABEL[e.type]}</strong><span>{e.text}</span></li>)}
        </ul>
      </Section>
      <section className="card" aria-label="Fictional team profile" style={{ display: "grid", gap: 6 }}>
        <div className="eyebrow">Fictional team profile</div>
        <p style={{ margin: 0, fontSize: 14 }}>Halden &amp; Rowe Residential is a fictional Toronto residential real estate team. Every number on this dashboard is synthetic and illustrative.</p>
      </section>
    </div>
  );
}
