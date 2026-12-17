"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { X } from "lucide-react";
import { useApp } from "../Providers";
import { useOps } from "../OpsProvider";
import { COLORS, Section, fmt, pct } from "../ui";
import { Gate, PageHead, Pill, SortTable, mins, type Col } from "./common";
import { CHANNELS, NEIGHBOURHOODS } from "@/data/entities";
import { select, type Model } from "@/lib/calculations";
import { agentTable, agentOf, type AgentRow } from "@/lib/leadops";
import { MIN_SAMPLE } from "@/lib/stats";
import { CUTOFF, monthKey, monthLabel } from "@/lib/time";
import { AGENTS } from "@/data/entities";

export function AgentPerformance() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

const axis = { stroke: COLORS.muted, fontSize: 12, tickLine: false, axisLine: false } as const;
function Page({ m }: { m: Model }) {
  const { filter, label } = useApp(); const ops = useOps();
  const [byNb, setByNb] = useState(false); const [sel, setSel] = useState<number | null>(null);
  const leads = useMemo(() => select(m, { ...filter, nbs: null }), [m, filter]);
  const yearLeads = useMemo(() => select(m, { from: 0, to: CUTOFF, bs: filter.bs }), [m, filter.bs]);
  const yearRows = useMemo(() => agentTable(m, yearLeads, ops, CUTOFF, byNb), [m, yearLeads, ops, byNb]);
  const rows = useMemo(() => agentTable(m, leads, ops, CUTOFF, byNb).map((r, i) => ({ ...r, conv: yearRows[i].conv, index: yearRows[i].index })), [m, leads, ops, byNb, yearRows]);
  const chart = useMemo(() => rows.filter((r) => r.index != null).sort((a, b) => (b.index ?? 0) - (a.index ?? 0)).map((r) => ({ name: r.name.replace("Agent ", ""), index: Number((r.index ?? 0).toFixed(2)) })), [rows]);
  const cols: Col<AgentRow>[] = [
    { key: "name", label: "Agent", get: (r) => r.agent, render: (r) => <strong>{r.name}</strong> },
    { key: "recv", label: "Leads received", num: true, get: (r) => r.received },
    { key: "mix", label: "Top territory and seller share", get: (r) => r.topNb, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 170 }}>{r.topNb}, {pct(r.sellerShare)} sellers</span> },
    { key: "acc", label: "Lead acceptance", num: true, get: (r) => (r.accepted + r.rejected ? r.accepted / (r.accepted + r.rejected) : null), render: (r) => pct(r.accepted + r.rejected ? r.accepted / (r.accepted + r.rejected) : null) },
    { key: "spd", label: "Median time to accept a lead", num: true, get: (r) => r.speedMin, render: (r) => mins(r.speedMin) },
    { key: "held", label: "Appointments held", num: true, get: (r) => r.held },
    { key: "sg", label: "Clients signed", num: true, get: (r) => r.signed },
    { key: "conv", label: "Lead to client, mature leads", num: true, get: (r) => r.conv, render: (r) => (r.conv == null ? <Pill>Small sample</Pill> : pct(r.conv, 1)) },
    { key: "idx", label: "Index vs expected, mature leads", num: true, get: (r) => r.index, render: (r) => (r.index == null ? "n/a" : <Pill tone={r.index >= 1.1 ? "ok" : r.index <= 0.9 ? "amber" : "muted"}>{r.index.toFixed(2)}x</Pill>) },
    { key: "open", label: "Active opportunities", num: true, get: (r) => r.open, render: (r) => `${r.open} of ${r.slots}` },
    { key: "cl", label: "Closed", num: true, get: (r) => r.closed },
    { key: "ref", label: "Referral leads", num: true, get: (r) => r.referral },
    { key: "rep", label: "Repeat-client leads", num: true, get: (r) => r.repeat },
  ];
  const s = sel != null ? rows[sel] : null;
  const ranked = rows.filter((r) => r.index != null).sort((a, b) => (b.index ?? 0) - (a.index ?? 0));
  const agentHead = ranked.length > 1 ? `${ranked[0].name} converts mature leads at ${ranked[0].index!.toFixed(2)} times the expected rate, ${ranked.at(-1)!.name} at ${ranked.at(-1)!.index!.toFixed(2)}. *Compare agents on the index, not on volume.*` : "Agents compared fairly on mature leads. *Use the index, not volume.*";
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="leslieville" headline={agentHead} figures={[{ n: fmt(rows.reduce((a, r) => a + r.signed, 0)), l: "Clients signed in view", tag: "fictional agents" }, { n: fmt(rows.reduce((a, r) => a + r.open, 0)), l: "Active opportunities" }, { n: fmt(rows.length), l: "Agents compared" }]} title="Agent Performance and Business Growth" sub={`How each agent's leads turn into clients, compared fairly. Volume columns show ${label.toLowerCase()}. Conversion and index use leads older than 90 days from the last twelve months so each agent has enough leads. Select an agent for detail.`} />
      <Section title="Comparison that controls for the leads each agent receives" sub="Raw conversion rewards agents who get easy leads. The index, measured over twelve months of leads, divides actual signed clients by the signed clients expected from each agent's lead mix, using network signing rates by channel and buyer or seller." right={
        <div role="group" aria-label="Control" style={{ display: "flex", gap: 4 }}><button className="chip" aria-pressed={!byNb} onClick={() => setByNb(false)}>Control for lead source and type</button><button className="chip" aria-pressed={byNb} onClick={() => setByNb(true)}>Also control for territory</button></div>}>
        <div style={{ height: 280 }} role="img" aria-label="Performance index by agent, 1.0 is expected"><ResponsiveContainer><BarChart data={chart}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="name" {...axis} interval={0} /><YAxis {...axis} width={34} domain={[0, (mx: number) => Math.max(1.5, Math.ceil(mx * 2) / 2)]} /><Tooltip contentStyle={{ border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, fontSize: 13, boxShadow: "none" }} formatter={(v) => [`${v}x expected`, "Index"]} labelFormatter={(l) => `Agent ${l}`} />
          <ReferenceLine y={1} stroke={COLORS.ink} strokeDasharray="5 4" label={{ value: "Expected", fill: COLORS.muted, fontSize: 12, position: "insideTopRight" }} />
          <Bar dataKey="index" radius={[4, 4, 0, 0]} maxBarSize={22}>{chart.map((c) => <Cell key={c.name} fill={c.index >= 1.1 ? COLORS.olive : c.index <= 0.9 ? COLORS.bronze : "#7F7B70"} />)}<LabelList dataKey="index" position="top" fontSize={10} fill={COLORS.muted} /></Bar></BarChart></ResponsiveContainer></div>
        <div className="muted" style={{ fontSize: 12.5 }}>Olive is 10% or more above expected, bronze is 10% or more below. Only leads older than 90 days count, and an agent needs {MIN_SAMPLE} of them to be indexed. Small gaps can be chance. The index adjusts for lead source, buyer or seller and, if chosen, territory. It does not adjust for lead score or volume.</div>
      </Section>
      <Section title="All agents" sub="Select a row for lead source mix, trend and comparison.">
        <SortTable rows={rows} cols={cols} rowKey={(r) => r.agent} onRow={(r) => setSel(r.agent)} pageSize={24} init={{ key: "idx", dir: -1 }} caption="Agent performance" />
      </Section>
      {s && <Detail m={m} row={s} onClose={() => setSel(null)} />}
    </div>
  );
}

function Detail({ m, row, onClose }: { m: Model; row: AgentRow; onClose: () => void }) {
  const ops = useOps();
  const mine = useMemo(() => m.ds.leads.filter((l) => agentOf(l, ops) === row.agent), [m, ops, row.agent]);
  const mix = CHANNELS.map((c, i) => ({ name: c.name, n: mine.filter((l) => l.src === i).length, s: mine.filter((l) => l.src === i && l.tSign >= 0).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const months = m.ds.meta.months.filter((k) => k >= "2026-01" && k < "2026-12");
  const trend = months.map((k) => ({ label: monthLabel(k), leads: mine.filter((l) => monthKey(l.created) === k).length, signed: mine.filter((l) => l.tSign >= 0 && monthKey(l.tSign) === k).length }));
  const a = AGENTS[row.agent]; const max = mix[0]?.n || 1;
  return (
    <Section title={`${row.name}: lead mix and trend`} sub={`${a.specialty === "both" ? "Buyer and seller" : a.specialty === "seller" ? "Seller" : "Buyer"} focus in ${a.nbs.map((n) => NEIGHBOURHOODS[n].name).join(" and ")}. ${fmt(mine.length)} leads over twelve months.`} right={<button className="chip" aria-label="Close detail" onClick={onClose}><X size={14} /></button>}>
      <div className="grid-2">
        <div><h3>Lead source mix</h3><table><thead><tr><th>Source</th><th><span className="sr-only">Share</span></th><th className="num">Leads</th><th className="num">Signed</th></tr></thead><tbody>{mix.map((x) => <tr key={x.name}><td>{x.name}</td><td style={{ width: "30%" }}><div style={{ background: "var(--color-stone)", height: 10, borderRadius: 4 }}><div style={{ width: `${(x.n / max) * 100}%`, height: 10, background: COLORS.olive, borderRadius: 4 }} /></div></td><td className="num">{x.n}</td><td className="num">{x.s}</td></tr>)}</tbody></table></div>
        <div><h3>Leads by month</h3><div style={{ height: 160 }} role="img" aria-label="Leads received by month"><ResponsiveContainer><BarChart data={trend}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={30} /><Tooltip contentStyle={{ border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, fontSize: 13, boxShadow: "none" }} /><Bar dataKey="leads" name="Leads" fill={COLORS.olive} radius={[3, 3, 0, 0]} maxBarSize={18} /></BarChart></ResponsiveContainer></div>
          <h3>Signed clients by month</h3><div style={{ height: 130 }} role="img" aria-label="Signed clients by month"><ResponsiveContainer><BarChart data={trend}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={30} allowDecimals={false} /><Tooltip contentStyle={{ border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, fontSize: 13, boxShadow: "none" }} /><Bar dataKey="signed" name="Signed" fill={COLORS.bronze} radius={[3, 3, 0, 0]} maxBarSize={18} /></BarChart></ResponsiveContainer></div></div>
      </div>
      <div style={{ fontSize: 13.5 }}>Index {row.index == null ? "n/a (small sample)" : row.index.toFixed(2) + "x expected"}. Active opportunities {row.open} of {row.slots} slots. Referral leads {row.referral}, repeat-client leads {row.repeat}. See the Agent Opportunity Planner for the growth plan.</div>
    </Section>
  );
}
