"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Printer } from "lucide-react";
import { useSim } from "./SimProvider";
import { COLORS } from "./ui";
import { Gate, PageHead, csv, download } from "./leads/common";
import { DEMO, axis, tip } from "./marketing/parts";
import type { Model } from "@/lib/calculations";
import { monthlySeries } from "@/lib/exec";
import { fmtKind, monthOptions, monthlyReport, reportCsv, weekOptions, weeklyReport, type Metric, type Report, type Section } from "@/lib/reports";
import { CUTOFF, isoDate } from "@/lib/time";

export function Reports() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

function Page({ m }: { m: Model }) {
  const [kind, setKind] = useState<"weekly" | "monthly">("weekly");
  const weeks = useMemo(() => weekOptions(12), []); const months = useMemo(() => monthOptions(m), [m]);
  const [week, setWeek] = useState(weeks[0].to); const [month, setMonth] = useState("2026-11");
  const report = useMemo(() => (kind === "weekly" ? weeklyReport(m, week) : monthlyReport(m, month)), [m, kind, week, month]);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="noprint"><PageHead tone="light" art="skyline" headline="One weekly page for the operations lead and one monthly page for the partners. *Commercial outcomes come first.*" figures={[{ n: report.periodLabel, l: report.kind === "weekly" ? "Weekly report period" : "Monthly report period", tag: "synthetic" }]} title="Executive Growth Reports" sub="A weekly report for the operations lead and a monthly report for the partners. Commercial outcomes come first. Every figure comes from the same synthetic dataset as the rest of the dashboard." /></div>
      <section className="card noprint" aria-label="Report controls" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "end" }}>
        <div role="group" aria-label="Report type" style={{ display: "flex", gap: 6 }}>
          {([["weekly", "Weekly leadership report"], ["monthly", "Monthly partners report"]] as const).map(([k, l]) => <button key={k} aria-pressed={kind === k} className="chip" onClick={() => setKind(k)} style={kind === k ? { background: COLORS.deep, color: "#fff", borderColor: COLORS.deep } : undefined}>{l}</button>)}
        </div>
        {kind === "weekly"
          ? <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Week<select value={week} onChange={(e) => setWeek(Number(e.target.value))}>{weeks.map((w) => <option key={w.to} value={w.to}>{w.label}</option>)}</select></label>
          : <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Month<select value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>}
        <div style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
          <button className="chip" onClick={() => download(`${report.kind}-report-${report.periodLabel.replace(/[^0-9a-z]+/gi, "-")}.csv`, csv(reportCsv(report)))}><Download size={14} aria-hidden /> Export CSV</button>
          <button className="btn" onClick={() => window.print()}><Printer size={14} aria-hidden /> Print or save as PDF</button>
        </div>
      </section>
      <ReportView m={m} r={report} />
    </div>
  );
}

function MetricCard({ x }: { x: Metric }) {
  const d = x.value != null && x.prev ? x.value / x.prev - 1 : null; const good = d == null || x.goodUp == null ? null : (d > 0) === x.goodUp;
  return (
    <div style={{ display: "grid", gap: 3, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8, alignContent: "start" }}>
      <div className="eyebrow">{x.label}</div>
      <div className="figure" style={{ fontSize: 28 }}>{fmtKind(x.value, x.kind)}</div>
      <div className="muted" style={{ fontSize: 12.5 }}>
        {x.prev != null ? <>Previous {fmtKind(x.prev, x.kind)}{d != null && <> · <span style={{ color: good == null ? undefined : good ? COLORS.deep : "#9B3B2E", fontWeight: 600 }}>{d >= 0 ? "+" : ""}{(d * 100).toFixed(0)}%</span></>}</> : "No previous period"}
      </div>
      {x.note && <div className="muted" style={{ fontSize: 12 }}>{x.note}</div>}
    </div>
  );
}

function SectionView({ s, i }: { s: Section; i: number }) {
  return (
    <section className="card report-section" aria-labelledby={`h-${s.id}`} style={{ display: "grid", gap: 10, breakInside: "avoid" }}>
      <h2 id={`h-${s.id}`}><span className="muted" style={{ fontSize: 14, marginRight: 8 }}>{i + 1}</span>{s.title}</h2>
      {s.metrics.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>{s.metrics.map((x) => <MetricCard key={x.label} x={x} />)}</div>}
      <p style={{ margin: 0, fontSize: 14.5, maxWidth: 900 }}>{s.commentary}</p>
      {s.list && <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 4, fontSize: 14.5, maxWidth: 900 }}>{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
      {s.table && (
        <div className="table-wrap"><table style={{ display: "table", width: "100%" }}>
          <caption className="sr-only">{s.table.caption}</caption>
          <thead><tr>{s.table.head.map((h, k) => <th key={h} scope="col" className={k > 0 && typeof s.table!.rows[0]?.[k] === "number" ? "num" : undefined}>{h}</th>)}</tr></thead>
          <tbody>{s.table.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className={typeof c === "number" ? "num" : undefined}>{typeof c === "number" ? c.toLocaleString("en-CA") : c ?? "n/a"}</td>)}</tr>)}</tbody>
        </table></div>
      )}
      {s.demo && <div className="muted" style={{ fontSize: 12.5 }}>{DEMO}</div>}
    </section>
  );
}

function ReportView({ m, r }: { m: Model; r: Report }) {
  const sim = useSim(); const [sent, setSent] = useState<Record<string, boolean>>({});
  const series = useMemo(() => monthlySeries(m, { from: 0, to: CUTOFF }), [m]);
  const sig = r.sections.find((x) => x.id === (r.kind === "weekly" ? "signed" : "growth"))!; const cac = r.sections.find((x) => x.id === "cac")!; const spend = r.sections.find((x) => x.id === (r.kind === "weekly" ? "spend" : "budget"))!;
  const head: Metric[] = [sig.metrics.find((x) => x.label === "Signed clients")!, cac.metrics.find((x) => x.label.startsWith("Fully loaded cost"))!, spend.metrics[0]];
  const decide = (title: string, why: string) => { sim.propose({ agent: "Reporting agent", title: `Review decision: ${title}`, why, rule: "Partner report rules over findings and the Bloor West Village launch scenario", dataRead: ["findings", "launch plan", "agency scorecard"], confidence: 0.7, href: "/reports" }); setSent((s) => ({ ...s, [title]: true })); };
  return (
    <article className="report" aria-label={r.title} style={{ display: "grid", gap: 14 }}>
      <header className="card" style={{ display: "grid", gap: 8 }}>
        <div className="eyebrow">Illustrative demo data. Independent portfolio concept.</div>
        <h2 style={{ fontSize: 28 }}>{r.title}</h2>
        <div className="muted" style={{ fontSize: 14 }}>Period {r.periodLabel}. Reporting through {isoDate(CUTOFF - 1440)}. All figures are synthetic.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>{head.map((x) => <MetricCard key={x.label} x={x} />)}</div>
        <div><h3 style={{ margin: "4px 0" }}>{r.kind === "monthly" ? "Partner summary" : "Summary"}</h3><ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 4, fontSize: 14.5 }}>{r.summary.map((s) => <li key={s}>{s}</li>)}</ul></div>
      </header>
      {r.kind === "monthly" && (
        <div className="grid-2" style={{ breakInside: "avoid" }}>
          <section className="card" style={{ display: "grid", gap: 6 }}><h3 style={{ margin: 0 }}>Signed clients by month</h3>
            <div role="img" aria-label={`Signed clients by month: ${series.map((s) => `${s.label} ${s.signed}`).join(", ")}`} style={{ height: 210 }}><ResponsiveContainer><BarChart data={series} margin={{ top: 6, right: 6, bottom: 0, left: -14 }}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...axis} /><Tooltip {...tip} /><Bar dataKey="signed" name="Signed clients" fill={COLORS.olive} radius={[3, 3, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
            <div className="muted" style={{ fontSize: 12 }}>The latest month is partial.</div></section>
          <section className="card" style={{ display: "grid", gap: 6 }}><h3 style={{ margin: 0 }}>Cost per signed client by month</h3>
            <div role="img" aria-label={`Cost per signed client by month: ${series.map((s) => `${s.label} marketing ${s.paidCac == null ? "n/a" : Math.round(s.paidCac)}, fully loaded ${s.fullCac == null ? "n/a" : Math.round(s.fullCac)}`).join(", ")}`} style={{ height: 210 }}><ResponsiveContainer><LineChart data={series} margin={{ top: 6, right: 6, bottom: 0, left: 4 }}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...axis} tickFormatter={(v) => "$" + v} /><Tooltip {...tip} /><Legend />
              <Line dataKey="paidCac" name="Marketing only" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: COLORS.ink }} isAnimationActive={false} connectNulls />
              <Line dataKey="fullCac" name="Fully loaded" stroke={COLORS.bronze} strokeWidth={2} dot={{ r: 3, fill: COLORS.bronze }} isAnimationActive={false} connectNulls /></LineChart></ResponsiveContainer></div>
            <div className="muted" style={{ fontSize: 12 }}>Dashed ink line is marketing spend only. Bronze line adds inside sales and shared team cost.</div></section>
        </div>
      )}
      {r.sections.map((s, i) => (
        <div key={s.id}>
          <SectionView s={s} i={i} />
          {s.id === "decisions" && r.kind === "monthly" && (
            <div className="noprint" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              {s.table!.rows.map((row) => <button key={String(row[0])} className="chip" style={{ textAlign: "left", whiteSpace: "normal" }} onClick={() => decide(String(row[0]), String(row[1]))} disabled={sent[String(row[0])]}>{sent[String(row[0])] ? "Added to the decision queue: " : "Add to the decision queue: "}{String(row[0])}</button>)}
            </div>
          )}
        </div>
      ))}
    </article>
  );
}
