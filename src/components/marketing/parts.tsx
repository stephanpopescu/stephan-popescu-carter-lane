"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { X } from "lucide-react";
import { useApp } from "../Providers";
import { COLORS, Section, fmt, money, pct } from "../ui";
import { Pill, SortTable, type Col } from "../leads/common";
import { CHANNELS, NEIGHBOURHOODS } from "@/data/entities";
import { channelTable, type Filter, type Model } from "@/lib/calculations";
import { FOCUS_LABELS, campaignAdvice, campaignTable, channelOpportunities, monthlyByChannel, type CampaignRow } from "@/lib/marketing";
import { monthLabel } from "@/lib/time";
import { MIN_SAMPLE } from "@/lib/stats";

export const axis = { stroke: COLORS.muted, fontSize: 12, tickLine: false, axisLine: false } as const;
export const tip = { contentStyle: { border: "1px solid rgba(38,40,36,.15)", borderRadius: 8, fontSize: 13, boxShadow: "none" } } as const;
export const DEMO = "Demonstration mode: rules engine over synthetic data. No live AI processing.";

export function Drawer({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { const opener = document.activeElement as HTMLElement | null; return () => opener?.focus?.(); }, []);
  useEffect(() => { ref.current?.focus(); const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(38,40,36,0.35)", display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} style={{ width: "min(600px, 100%)", background: "var(--color-ivory)", height: "100%", overflowY: "auto", padding: 20, display: "grid", gap: 14, alignContent: "start" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><div><h2>{title}</h2>{sub && <div className="muted" style={{ fontSize: 13 }}>{sub}</div>}</div><button ref={ref} className="chip" aria-label="Close" onClick={onClose}><X size={14} /></button></div>
        {children}
      </aside>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="card" style={{ display: "grid", gap: 4 }}><div className="eyebrow">{label}</div><div className="figure" style={{ fontSize: 30 }}>{value}</div>{sub && <div className="muted" style={{ fontSize: 12.5 }}>{sub}</div>}</div>;
}
export const List = ({ items, empty }: { items: React.ReactNode[]; empty?: string }) => <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 14 }}>{items.length ? items.map((x, i) => <li key={i}>{x}</li>) : <li className="muted">{empty ?? "None."}</li>}</ul>;

export function Recommendation({ children }: { children: React.ReactNode }) {
  return <div className="card" style={{ background: "#FBFAF7", display: "grid", gap: 6 }}><div className="eyebrow">Recommendation</div>{children}<div className="muted" style={{ fontSize: 12.5 }}>{DEMO}</div></div>;
}

export function CampaignDrawer({ m, row, rows, onClose }: { m: Model; row: CampaignRow; rows: CampaignRow[]; onClose: () => void }) {
  const c = m.ds.campaigns[row.camp]; const adv = campaignAdvice(row, rows);
  const steps: [string, number][] = [["Leads", row.leads], ["Qualified", row.qualified], ["Appointments booked", row.booked], ["Appointments held", row.held], ["Signed clients", row.signed]];
  const top = steps[0][1] || 1;
  return (
    <Drawer title={row.name} sub={`${row.channel}. Illustrative synthetic results for the selected period.`} onClose={onClose}>
      <div className="card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 14px", fontSize: 13.5 }}>
        <div style={{ gridColumn: "1 / -1" }}><span className="muted">Campaign purpose</span><br />{c.purpose}</div>
        <div><span className="muted">Target audience</span><br />{c.audience}</div><div><span className="muted">Buyer or seller focus</span><br />{FOCUS_LABELS[c.focus]}</div>
        <div><span className="muted">Neighbourhood</span><br />{c.nb >= 0 ? NEIGHBOURHOODS[c.nb].name : "All neighbourhoods"}</div><div><span className="muted">Spend</span><br />{money(row.spend)}</div>
        <div style={{ gridColumn: "1 / -1" }}><span className="muted">Creative or landing page</span><br />{c.creative}</div>
      </div>
      <div className="card"><h3>Results and conversion funnel</h3>
        <div style={{ display: "grid", gap: 6, marginTop: 8 }}>{steps.map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "150px 1fr 50px", gap: 8, alignItems: "center", fontSize: 13.5 }}><span>{k}</span><div style={{ background: "var(--color-stone)", height: 10, borderRadius: 4 }}><div style={{ width: `${(v / top) * 100}%`, height: 10, background: COLORS.olive, borderRadius: 4 }} /></div><span className="num">{fmt(v)}</span></div>)}</div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Cost per lead {money(row.cpl)}. Cost per qualified lead {money(row.cpql)}. Cost per appointment {money(row.costPerAppt)}. Cost per signed client {money(row.cac)} (marketing spend only).</div>
      </div>
      <Recommendation><div style={{ fontSize: 14 }}><strong>Performance commentary.</strong> {adv.comment}</div><div style={{ fontSize: 14 }}><strong>Recommended next action.</strong> {adv.action}</div></Recommendation>
    </Drawer>
  );
}

export function campaignCols(): Col<CampaignRow>[] {
  return [
    { key: "name", label: "Campaign", get: (r) => r.name, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 200 }}>{r.name}</span> },
    { key: "ch", label: "Channel", get: (r) => r.channel },
    { key: "spend", label: "Spend", num: true, get: (r) => r.spend, render: (r) => money(r.spend) },
    { key: "leads", label: "Leads", num: true, get: (r) => r.leads },
    { key: "qual", label: "Qualified", num: true, get: (r) => r.qualified },
    { key: "booked", label: "Appointments", num: true, get: (r) => r.booked },
    { key: "signed", label: "Signed", num: true, get: (r) => r.signed },
    { key: "cpl", label: "Cost per lead", num: true, get: (r) => r.cpl, render: (r) => money(r.cpl) },
    { key: "cac", label: "Cost per signed client", num: true, get: (r) => r.cac, render: (r) => (r.signed < 3 ? <Pill>Small sample</Pill> : money(r.cac)) },
    { key: "conv", label: "Lead to signed", num: true, get: (r) => r.conv, render: (r) => (r.leads < MIN_SAMPLE ? <Pill>Small sample</Pill> : pct(r.conv, 1)) },
  ];
}

/** Campaign table with a drill-down drawer for the given channels. */
export function CampaignSection({ m, f, chs, title = "Campaigns", sub }: { m: Model; f: Filter; chs?: number[]; title?: string; sub?: string }) {
  const all = useMemo(() => campaignTable(m, f), [m, f]); const rows = useMemo(() => all.filter((r) => (!chs || chs.includes(r.ch)) && (r.leads > 0 || r.spend > 0)), [all, chs]);
  const [sel, setSel] = useState<CampaignRow | null>(null);
  return (
    <Section title={title} sub={sub ?? "Select a campaign for purpose, audience, funnel and a recommended next action. Cost per signed client is marketing spend only, and small samples are flagged."}>
      <SortTable rows={rows} cols={campaignCols()} rowKey={(r) => String(r.camp)} onRow={setSel} pageSize={12} init={{ key: "spend", dir: -1 }} caption="Campaigns" />
      {sel && <CampaignDrawer m={m} row={sel} rows={all} onClose={() => setSel(null)} />}
    </Section>
  );
}

/** Full single-channel view: overview, budget tracking, quality, CAC, trend, campaigns and optimisation opportunities. */
export function ChannelPanel({ m, ch }: { m: Model; ch: number }) {
  const { filter } = useApp(); const rows = useMemo(() => channelTable(m, filter), [m, filter]); const r = rows[ch]; const c = CHANNELS[ch];
  const trend = useMemo(() => monthlyByChannel(m, ch, filter.bs, filter.nbs).map((x) => ({ ...x, label: monthLabel(x.month) })), [m, ch, filter.bs, filter.nbs]);
  const opps = useMemo(() => channelOpportunities(m, filter, ch), [m, filter, ch]);
  const allocated = r.allocated;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="grid-kpi">
        <Stat label="Spend" value={money(r.spend)} sub={r.budget ? `${money(r.budget)} budget, pacing ${pct(r.pacing)}` : "No separate budget line"} />
        <Stat label="Leads" value={fmt(r.leads)} sub={`${pct(r.qualRate)} qualified`} />
        <Stat label="Appointments and signed" value={`${fmt(r.booked)} and ${fmt(r.signed)}`} sub={`Lead to signed ${pct(r.convRate, 1)}`} />
        <Stat label="Cost per signed client" value={money(r.paidCac)} sub={`Fully loaded ${money(r.fullCac)}${allocated ? `, includes ${money(allocated)} allocated team cost` : ""}`} />
      </div>
      <div className="grid-2">
        <div className="card"><h3>Leads and qualified leads by month</h3>
          <div style={{ height: 200 }} role="img" aria-label={`${c.name} leads and qualified leads by month`}><ResponsiveContainer><LineChart data={trend}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={34} /><Tooltip {...tip} />
            <Line dataKey="leads" name="Leads" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} /><Line dataKey="qualified" name="Qualified" stroke={COLORS.bronze} strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
          <div className="muted" style={{ fontSize: 12.5 }}>Dashed ink is leads, bronze is qualified leads. Month to date for the latest month.</div></div>
        <div className="card"><h3>Spend by month</h3>
          <div style={{ height: 200 }} role="img" aria-label={`${c.name} spend by month`}><ResponsiveContainer><BarChart data={trend}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={46} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} /><Tooltip {...tip} formatter={(v) => [money(Number(v)), "Spend"]} /><Bar dataKey="spend" fill={COLORS.olive} radius={[3, 3, 0, 0]} maxBarSize={20} /></BarChart></ResponsiveContainer></div></div>
      </div>
      <Recommendation><div style={{ fontWeight: 600 }}>Optimization opportunities</div><List items={opps.map((o) => <span key={o.headline}><strong>{o.headline}</strong> {o.action}</span>)} /></Recommendation>
      <div className="muted" style={{ fontSize: 12.5 }}>{c.family === "relationship" || c.family === "earned" ? "Relationship and earned channels are not free: allocated team cost is shown where the model has one. " : ""}Figures are synthetic.</div>
    </div>
  );
}

export function ChannelTabs({ m, chs, intro, value, onChange }: { m: Model; chs: number[]; intro?: string; value?: number; onChange?: (c: number) => void }) {
  const [own, setOwn] = useState(chs[0]); const sel = value ?? own; const setSel = (c: number) => (onChange ? onChange(c) : setOwn(c));
  return (
    <Section title={`${CHANNELS[sel].name}`} sub={intro ?? "Channel performance, budget tracking, quality and optimization opportunities for the selected period."}
      right={<div role="group" aria-label="Channel" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{chs.map((c) => <button key={c} className="chip" aria-pressed={sel === c} onClick={() => setSel(c)}>{CHANNELS[c].name}</button>)}</div>}>
      <ChannelPanel m={m} ch={sel} />
    </Section>
  );
}
