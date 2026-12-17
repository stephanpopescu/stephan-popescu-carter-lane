"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, LabelList } from "recharts";
import { useApp } from "../Providers";
import { COLORS, Section, fmt, money, pct } from "../ui";
import { Gate, PageHead, Pill, SortTable, type Col } from "../leads/common";
import { Sankey } from "../art/Signatures";
import { BudgetPlanner } from "./BudgetPlanner";
import { CampaignSection, ChannelTabs, Recommendation, Stat, axis, tip } from "./parts";
import { CHANNELS } from "@/data/entities";
import { attributionBy, channelTable, select, totals, type ChannelRow, type Model } from "@/lib/calculations";
import { SELF_LABELS, VIEW_LABELS, type View } from "@/lib/attribution";
import { combos, monthlyByChannel } from "@/lib/marketing";
import { MIN_SAMPLE } from "@/lib/stats";
import { monthLabel } from "@/lib/time";

export function ChannelOverview() { return <Gate>{(m) => <Page m={m} />}</Gate>; }
const FAMILIES = [["all", "All channels"], ["paid", "Paid"], ["owned", "Owned"], ["earned", "Earned"], ["relationship", "Relationship"]] as const;

function HBar({ data, color = COLORS.olive, fmtv, label }: { data: { name: string; v: number | null }[]; color?: string; fmtv: (v: number) => string; label: string }) {
  const rows = data.filter((d) => d.v != null) as { name: string; v: number }[]; rows.sort((a, b) => b.v - a.v);
  return <div style={{ height: 30 * rows.length + 30 }} role="img" aria-label={label}><ResponsiveContainer><BarChart data={rows} layout="vertical" margin={{ left: 0, right: 48 }}><CartesianGrid stroke={COLORS.grid} horizontal={false} /><XAxis type="number" domain={[0, "dataMax"]} {...axis} tick={false} height={4} /><YAxis type="category" dataKey="name" {...axis} width={142} /><Tooltip {...tip} formatter={(v) => [fmtv(Number(v)), label]} /><Bar dataKey="v" fill={color} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}><LabelList dataKey="v" position="right" formatter={(v) => fmtv(Number(v))} fontSize={11} fill={COLORS.muted} /></Bar></BarChart></ResponsiveContainer></div>;
}

function Page({ m }: { m: Model }) {
  const { filter, label } = useApp(); const rows = useMemo(() => channelTable(m, filter), [m, filter]); const tot = useMemo(() => totals(rows), [rows]);
  const [selCh, setSelCh] = useState(0); const [fam, setFam] = useState<(typeof FAMILIES)[number][0]>("all"); const [q, setQ] = useState(""); const [measure, setMeasure] = useState<"leads" | "qualified" | "signed">("signed");
  const shown = rows.filter((r) => (fam === "all" || CHANNELS[r.ch].family === fam) && r.name.toLowerCase().includes(q.toLowerCase()));
  const cohort = useMemo(() => select(m, filter), [m, filter]);
  const att = useMemo(() => (Object.keys(VIEW_LABELS) as View[]).map((v) => attributionBy(m, cohort, v, measure)), [m, cohort, measure]);
  const trend = useMemo(() => monthlyByChannel(m, null, filter.bs, filter.nbs).map((x) => ({ ...x, label: monthLabel(x.month) })), [m, filter.bs, filter.nbs]);
  const pairs = useMemo(() => combos(m).filter((c) => !c.small).slice(0, 8), [m]);
  const lead = rows.filter((r) => CHANNELS[r.ch].leadChannel);
  const cols: Col<ChannelRow>[] = [
    { key: "name", label: "Channel", get: (r) => r.name, render: (r) => <strong>{r.name}</strong> },
    { key: "spend", label: "Spend", num: true, get: (r) => r.spend, render: (r) => money(r.spend) },
    { key: "imp", label: "Impressions", num: true, get: (r) => r.impressions, render: (r) => (r.impressions ? fmt(r.impressions) : "n/a") },
    { key: "clk", label: "Clicks", num: true, get: (r) => r.clicks, render: (r) => (r.clicks ? fmt(r.clicks) : "n/a") },
    { key: "leads", label: "Leads", num: true, get: (r) => r.leads },
    { key: "qual", label: "Qualified", num: true, get: (r) => r.qualified },
    { key: "appt", label: "Appointments", num: true, get: (r) => r.booked },
    { key: "signed", label: "Signed clients", num: true, get: (r) => r.signed },
    { key: "cpl", label: "Cost per lead", num: true, get: (r) => r.cpl, render: (r) => money(r.cpl) },
    { key: "cpql", label: "Cost per qualified lead", num: true, get: (r) => r.cpql, render: (r) => money(r.cpql) },
    { key: "cpa", label: "Cost per appointment", num: true, get: (r) => r.costPerAppt, render: (r) => money(r.costPerAppt) },
    { key: "cac", label: "Cost per signed client", num: true, get: (r) => r.paidCac, render: (r) => (r.signed < 3 && r.signed > 0 ? <Pill>Small sample</Pill> : money(r.paidCac)) },
    { key: "full", label: "Fully loaded", num: true, get: (r) => r.fullCac, render: (r) => money(r.fullCac) },
    { key: "conv", label: "Lead to signed", num: true, get: (r) => r.convRate, render: (r) => (r.leads < MIN_SAMPLE ? (r.leads ? <Pill>Small sample</Pill> : "n/a") : pct(r.convRate, 1)) },
    { key: "pace", label: "Budget pacing", num: true, get: (r) => r.pacing, render: (r) => (r.pacing == null ? "n/a" : <Pill tone={r.pacing > 1.1 ? "amber" : r.pacing < 0.85 ? "amber" : "ok"}>{pct(r.pacing)}</Pill>) },
  ];
  const GROUPS: { name: string; color: string; ids: string[] }[] = [
    { name: "Paid search", color: "#1F78A8", ids: ["paid_search", "retargeting"] }, { name: "Paid social", color: "#7B5496", ids: ["paid_social"] },
    { name: "Organic search", color: "#2E8F74", ids: ["organic"] }, { name: "Email and CRM", color: "#B8892A", ids: ["crm_email"] },
    { name: "Referrals", color: "#B5573B", ids: ["referral", "repeat"] }, { name: "Events and mail", color: "#8C7650", ids: ["direct_mail", "events", "open_houses", "partnership", "community"] },
  ];
  const groups = GROUPS.map((g) => { const rs = rows.filter((r) => g.ids.includes(r.id)); const sum = (f: (r: ChannelRow) => number) => rs.reduce((a, r) => a + f(r), 0); const signed = sum((r) => r.signed); const cost = sum((r) => r.spend + r.allocated + r.insideSales); return { ...g, leads: sum((r) => r.leads), qualified: sum((r) => r.qualified), booked: sum((r) => r.booked), signed, cps: signed >= 10 ? cost / signed : null }; });
  const ranked = groups.filter((g) => g.cps != null).sort((a, b) => a.cps! - b.cps!); const best = ranked[0], worst = ranked[ranked.length - 1];
  const headline = best && worst && best !== worst ? `Clients from ${best.name.toLowerCase()} cost ${money(best.cps)} each to sign, ${(worst.cps! / best.cps!).toFixed(1)} times less than ${worst.name.toLowerCase()}. *Move budget in small steps.*` : "Channels carry leads to signed clients. *Compare cost per signed client before moving budget.*";
  const sums = att.map((a) => a.reduce((x, y) => x + y, 0));
  const scatter = lead.filter((r) => r.spend > 0).map((r) => ({ name: r.name, spend: Math.round(r.spend), signed: r.signed }));
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead title="Acquisition Performance" headline={headline} visual={<Sankey channels={groups.map((g) => ({ name: g.name, color: g.color, value: g.leads, stages: [g.leads, g.qualified, g.booked, g.signed] }))} stageNames={["Leads", "Qualified", "Booked", "Signed"]} summary="Leads by channel group carried through qualified, appointment booked and signed. The channel table below has the exact figures." />} sub={`Showing ${label.toLowerCase()}. Cost per signed client is fully loaded: marketing spend, shared team cost and inside sales.`} />
      <div className="grid-kpi">
        <Stat label="Marketing spend" value={money(tot.spend)} sub="Paid media, events, mail, content and community" />
        <Stat label="Leads and qualified" value={`${fmt(tot.leads)} and ${fmt(tot.qualified)}`} sub={`${pct(tot.leads ? tot.qualified / tot.leads : null)} qualified. Leads created in the period.`} />
        <Stat label="Signed clients" value={fmt(tot.signed)} sub={`Lead-cohort basis: ${fmt(tot.booked)} appointments booked from the same leads. The Executive cards count signing events by date, so totals differ.`} />
        <Stat label="Cost per signed client" value={money(tot.paidCac)} sub={`Fully loaded ${money(tot.fullCac)}. Open leads can still sign, so recent periods read high.`} />
      </div>
      <Section title="How the channels work together" sub="Paid media creates demand, owned channels capture it, earned and relationship channels build trust. Most leads touch more than one before they enquire.">
        <div className="grid-kpi">{(["paid", "owned", "earned", "relationship"] as const).map((f) => { const rs = rows.filter((r) => CHANNELS[r.ch].family === f); const sp = rs.reduce((a, r) => a + r.spend, 0), ls = rs.reduce((a, r) => a + r.leads, 0), sg = rs.reduce((a, r) => a + r.signed, 0);
          return <div key={f} className="card"><div className="eyebrow">{f[0].toUpperCase() + f.slice(1)} channels</div><div className="figure" style={{ fontSize: 28 }}>{pct(tot.signed ? sg / tot.signed : null)}</div><div className="muted" style={{ fontSize: 12.5 }}>of signed clients by first source. {pct(tot.spend ? sp / tot.spend : null)} of spend, {pct(tot.leads ? ls / tot.leads : null)} of leads.</div></div>; })}</div>
        <h3>Channel pairs that convert best together</h3>
        <div style={{ overflowX: "auto" }}><table aria-label="Cross-channel combinations"><thead><tr><th>Touchpoint pair</th><th className="num">Leads (older than 90 days)</th><th className="num">Signed</th><th className="num">Lead to signed</th><th className="num">Against the two channels alone</th></tr></thead>
          <tbody>{pairs.map((c) => <tr key={c.a + "-" + c.b}><td>{CHANNELS[c.a].name} and {CHANNELS[c.b].name}</td><td className="num">{fmt(c.n)}</td><td className="num">{fmt(c.signed)}</td><td className="num">{pct(c.rate, 1)}</td><td className="num">{c.lift ? `${c.lift.toFixed(2)}x` : "n/a"}</td></tr>)}</tbody></table></div>
        <div className="muted" style={{ fontSize: 12.5 }}>Pairs with fewer than {MIN_SAMPLE} leads are left out. The comparison is the average of the two channels&apos; own rates, so a high figure shows association, not proof that combining them causes the lift.</div>
      </Section>
      <Section title="Channel performance" sub="Sort any column. Select a channel for its own overview, budget tracking and optimization opportunities. Campaigns are listed with the same fields further down." right={
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{FAMILIES.map(([k, l]) => <button key={k} className="chip" aria-pressed={fam === k} onClick={() => setFam(k)}>{l}</button>)}<label><span className="sr-only">Filter channels</span><input className="chip" placeholder="Filter by name" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 150 }} /></label></div>}>
        <SortTable rows={shown} cols={cols} rowKey={(r) => r.id} pageSize={14} init={{ key: "signed", dir: -1 }} caption="Channel performance" onRow={(r) => { setSelCh(r.ch); document.getElementById("channel-detail")?.scrollIntoView({ behavior: "smooth" }); }} />
      </Section>
      <div className="grid-2">
        <Section title="Lead volume by channel" sub="Leads created in the period, by lead source."><HBar data={lead.map((r) => ({ name: r.name, v: r.leads }))} fmtv={(v) => fmt(v)} label="Leads" /></Section>
        <Section title="Qualified lead rate by channel" sub="Qualified leads divided by all leads. Channels under 30 leads are left out."><HBar data={lead.map((r) => ({ name: r.name, v: r.leads >= MIN_SAMPLE ? r.qualRate : null }))} color={COLORS.deep} fmtv={(v) => pct(v)} label="Qualified rate" /></Section>
        <Section title="Cost per qualified lead" sub="Marketing spend divided by qualified leads."><HBar data={lead.map((r) => ({ name: r.name, v: r.qualified >= 10 ? r.cpql : null }))} color={COLORS.bronze} fmtv={(v) => money(v)} label="Cost per qualified lead" /></Section>
        <Section title="Cost per signed client" sub="Marketing spend divided by signed clients, with at least 3 signed. Recent leads can still sign."><HBar data={lead.map((r) => ({ name: r.name, v: r.signed >= 3 ? r.paidCac : null }))} color={COLORS.bronze} fmtv={(v) => money(v)} label="Cost per signed client" /></Section>
      </div>
      <div className="grid-2">
        <Section title="Spend against signed clients" sub="Each dot is one channel. Further right is more spend, higher is more signed clients.">
          <div style={{ height: 300 }} role="img" aria-label="Spend against signed clients by channel"><ResponsiveContainer><ScatterChart margin={{ left: 0, right: 16, top: 8 }}><CartesianGrid stroke={COLORS.grid} /><XAxis type="number" dataKey="spend" name="Spend" {...axis} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} /><YAxis type="number" dataKey="signed" name="Signed" {...axis} width={34} /><ZAxis range={[70, 70]} /><Tooltip {...tip} cursor={{ strokeDasharray: "3 3" }} formatter={(v, n) => [n === "Spend" ? money(Number(v)) : fmt(Number(v)), n]} labelFormatter={() => ""} content={({ payload }) => payload && payload[0] ? <div style={{ background: "#fff", border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, padding: "6px 10px", fontSize: 13 }}><strong>{payload[0].payload.name}</strong><br />Spend {money(payload[0].payload.spend)}<br />Signed {payload[0].payload.signed}</div> : null} /><Scatter data={scatter} fill={COLORS.olive}>{scatter.map((s) => <Cell key={s.name} fill={COLORS.olive} stroke="#fff" strokeWidth={2} />)}</Scatter></ScatterChart></ResponsiveContainer></div>
        </Section>
        <Section title="Monthly acquisition trends" sub="Leads and qualified leads by month, all channels. Dec 2025 is left out because earlier leads are not in the data.">
          <div style={{ height: 300 }} role="img" aria-label="Leads and qualified leads by month"><ResponsiveContainer><LineChart data={trend}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={40} /><Tooltip {...tip} /><Line dataKey="leads" name="Leads" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} /><Line dataKey="qualified" name="Qualified" stroke={COLORS.bronze} strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
          <div className="muted" style={{ fontSize: 12.5 }}>Dashed ink is leads. Bronze is qualified leads.</div>
        </Section>
      </div>
      <Section title="Attribution" sub="Four views of the same signed clients. Each lead is credited exactly once in total, so no view double counts."
        right={<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><div role="group" aria-label="Measure" style={{ display: "flex", gap: 4 }}>{(["leads", "qualified", "signed"] as const).map((k) => <button key={k} className="chip" aria-pressed={measure === k} onClick={() => setMeasure(k)}>{k === "signed" ? "Signed clients" : k === "qualified" ? "Qualified leads" : "Leads"}</button>)}</div></div>}>
        <div style={{ overflowX: "auto" }}><table aria-label="Attribution by view"><thead><tr><th>Channel</th>{(Object.keys(VIEW_LABELS) as View[]).map((v) => <th key={v} className="num">{VIEW_LABELS[v]}</th>)}</tr></thead>
          <tbody>{CHANNELS.filter((c) => c.leadChannel).map((c) => { const i = CHANNELS.indexOf(c); return <tr key={c.id}><td>{c.name}</td>{att.map((a, k) => <td key={k} className="num">{k === 3 ? "see below" : fmt(a[i], 1)}</td>)}</tr>; })}
            <tr><td><strong>Total credited</strong></td>{sums.map((s, k) => <td key={k} className="num"><strong>{fmt(s, 1)}</strong></td>)}</tr></tbody></table></div>
        <div className="muted" style={{ fontSize: 12.5 }}>First touch, last touch and assisted views use the touch table. Touches stop when the lead is created. The self-reported source is a separate field with its own list, shown here:</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{SELF_LABELS.map((l, i) => <span key={l} className="chip">{l}: {fmt(att[3][i], 0)}</span>)}</div>
        <div className="muted" style={{ fontSize: 12.5 }}>Totals match the number of {measure === "signed" ? "signed clients" : measure === "qualified" ? "qualified leads" : "leads"} in the selected lead cohort.</div>
      </Section>
      <BudgetPlanner m={m} />
      <CampaignSection m={m} f={filter} />
      <div id="channel-detail"><ChannelTabs m={m} chs={CHANNELS.map((_, i) => i)} value={selCh} onChange={setSelCh} /></div>
      <Recommendation><div style={{ fontSize: 14 }}>Use the planner above before moving budget, and read channel quality with agent feedback on the Inside Sales page.</div></Recommendation>
    </div>
  );
}
