"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "./Providers";
import { COLORS, Section, fmt, money, pct } from "./ui";
import { Gate, PageHead, Pill } from "./leads/common";
import { Recommendation, Stat } from "./marketing/parts";
import { NEIGHBOURHOODS } from "@/data/entities";
import type { Model } from "@/lib/calculations";
import { COMPARE_ROWS, DEFAULT_WEIGHTS, FACTORS, RANKINGS, commentary, nbMetrics, opportunity, rank, type FactorKey, type NbRow, type ScoreRow } from "@/lib/growth";
import { MIN_SAMPLE } from "@/lib/stats";

export function Neighbourhoods() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

type ColourBy = "score" | "leads" | "signed" | "cost";
const COLOUR_LABEL: Record<ColourBy, string> = { score: "Opportunity index", leads: "Total leads", signed: "Signed clients", cost: "Cost per signed client (lower is darker)" };
const LABEL_AT: Record<string, { dx: number; dy: number; a: "start" | "end" | "middle" }> = {
  kingsway: { dx: -26, dy: 5, a: "end" }, "baby-point": { dx: -22, dy: 5, a: "end" }, "bloor-west-village": { dx: -28, dy: 5, a: "end" }, "high-park": { dx: 0, dy: 42, a: "middle" }, junction: { dx: 0, dy: -28, a: "middle" },
  roncesvalles: { dx: 28, dy: 5, a: "start" }, leaside: { dx: 28, dy: 5, a: "start" }, rosedale: { dx: 28, dy: 5, a: "start" }, summerhill: { dx: 26, dy: 5, a: "start" }, yorkville: { dx: -26, dy: 5, a: "end" },
  leslieville: { dx: 26, dy: 5, a: "start" }, riverdale: { dx: 0, dy: -30, a: "middle" }, "south-eglinton": { dx: -26, dy: 5, a: "end" },
};
function ramp(t: number) { const a = [233, 229, 221], b = [58, 74, 63]; const c = a.map((x, i) => Math.round(x + (b[i] - x) * Math.max(0, Math.min(1, t)))); return `rgb(${c.join(",")})`; }
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null); const [w, setW] = useState(900);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w] as const;
}

function Page({ m }: { m: Model }) {
  const { filter, label } = useApp();
  const rows = useMemo(() => nbMetrics(m, filter), [m, filter]);
  const [weights, setWeights] = useState<Record<FactorKey, number>>(DEFAULT_WEIGHTS);
  const scores = useMemo(() => opportunity(m, filter, weights), [m, filter, weights]);
  const notes = useMemo(() => commentary(m, filter), [m, filter]);
  const [selRaw, setSel] = useState<number | null>(null); const [other, setOther] = useState(1); const [by, setBy] = useState<ColourBy>("score");
  const order = useMemo(() => [...scores].sort((a, b) => b.score - a.score), [scores]);
  const sel = selRaw ?? order[0].nb;
  const top = order[0]; const low = order[order.length - 1];
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="nb-stage">
        <aside className="nb-left">
          <header>
            <div className="hero-eyebrow" style={{ color: "var(--color-muted)" }}>Overview / Local Market Growth</div>
            <h1>{top.name} leads the opportunity index at {top.score.toFixed(0)}. <em>Read the commentary before moving budget.</em></h1>
            <p className="muted" style={{ margin: "10px 0 0", fontSize: 14.5 }}>Where demand exists and where Halden & Rowe could invest to win new clients. Showing {label.toLowerCase()}, all 13 areas. The header neighbourhood filter does not apply here. <span style={{ fontSize: 12.5 }}>Synthetic data.</span></p>
          </header>
          <ol className="nb-rank" aria-label="Neighbourhoods ranked by opportunity index">
            {order.slice(0, 7).map((o, i) => <li key={o.nb}><button onClick={() => setSel(o.nb)} aria-pressed={sel === o.nb}><span className="rk">{i + 1}</span><span>{o.name}</span><b className="figure">{o.score.toFixed(0)}</b></button></li>)}
          </ol>
          <div className="muted" style={{ fontSize: 12.5 }}>Lowest: {low.name}, {low.score.toFixed(0)}. Leads in view {fmt(rows.reduce((a, r) => a + r.leads, 0))}, signed clients {fmt(rows.reduce((a, r) => a + r.signed, 0))}.</div>
          <Detail row={rows[sel]} score={scores[sel]} order={order} onCompare={() => { setOther(sel === 0 ? 1 : 0); document.getElementById("compare")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
        </aside>
        <MapCard rows={rows} scores={scores} sel={sel} onSel={setSel} by={by} onBy={setBy} />
      </div>
      <ScoreCard scores={scores} order={order} weights={weights} onWeights={setWeights} sel={sel} onSel={setSel} />
      <Rankings rows={rows} sel={sel} onSel={setSel} />
      <div id="compare"><Compare rows={rows} scores={scores} a={sel} b={other} onA={setSel} onB={setOther} /></div>
      <Section title="Opportunity commentary" sub="Each item comes from a rule that runs over the synthetic data. These are simulated scenarios. Each one says what I would check first, and none is a verdict on Halden & Rowe. Demonstration mode: rules engine over synthetic data. No live AI processing.">
        <div className="grid-2">
          {notes.map((n) => (
            <article key={n.id} className="card" style={{ display: "grid", gap: 8, alignContent: "start" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><div className="eyebrow">{n.theme}</div><Pill tone={n.fired ? "amber" : "muted"}>{n.fired ? "Detected in the data" : "Not detected this period"}</Pill></div>
              <h3 style={{ margin: 0 }}>{n.headline}</h3>
              <p style={{ margin: 0, fontSize: 14 }}>{n.detail}</p>
              <p style={{ margin: 0, fontSize: 14 }}><strong>Check first:</strong> {n.check}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{n.nbs.map((i) => <button key={i} className="chip" onClick={() => { setSel(i); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Show {NEIGHBOURHOODS[i].name} on the map</button>)}</div>
            </article>
          ))}
        </div>
      </Section>
      <Recommendation><p style={{ margin: 0 }}>Start with {top.name}, where the index is highest, and read the commentary before moving budget. Check agent capacity first in any area where qualified leads outrun open accept slots.</p></Recommendation>
    </div>
  );
}

function MapCard({ rows, scores, sel, onSel, by, onBy }: { rows: NbRow[]; scores: ScoreRow[]; sel: number; onSel: (i: number) => void; by: ColourBy; onBy: (b: ColourBy) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(); const scale = w / 1000; const narrow = w < 560;
  const value = (i: number): number | null => (by === "score" ? scores[i].score : by === "leads" ? rows[i].leads : by === "signed" ? rows[i].signed : rows[i].signed >= 3 ? rows[i].costPerSigned : null);
  const vals = NEIGHBOURHOODS.map((_, i) => value(i)); const ok = vals.filter((v): v is number => v != null); const lo = Math.min(...ok), hi = Math.max(...ok);
  const t = (i: number) => { const v = vals[i]; if (v == null || hi === lo) return 0.5; const s = (v - lo) / (hi - lo); return by === "cost" ? 1 - s : s; };
  const maxLeads = Math.max(...rows.map((r) => r.leads)); const fs = 12.5 / Math.max(scale, 0.2);
  return (
    <section className="map-bare" aria-label="Schematic Toronto map" style={{ display: "grid", gap: 10, alignContent: "start" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div><h2>Where demand is</h2><div className="muted" style={{ fontSize: 13 }}>Portfolio demonstration. Neighbourhood positions are approximate and the lines are schematic. This is not an authoritative boundary map.</div></div>
        <label style={{ fontSize: 13, display: "grid", gap: 3 }}>Colour by<select value={by} onChange={(e) => onBy(e.target.value as ColourBy)}>{(Object.keys(COLOUR_LABEL) as ColourBy[]).map((k) => <option key={k} value={k}>{COLOUR_LABEL[k]}</option>)}</select></label>
      </div>
      <div ref={ref} style={{ width: "100%" }}>
        <svg viewBox="0 0 1000 640" width="100%" role="group" aria-label="Schematic map of thirteen Toronto neighbourhoods. Circle size shows leads. Colour shows the chosen measure." style={{ display: "block", background: "#F1EEE7", borderRadius: 8, maxHeight: 680 }}>
          <rect x="0" y="548" width="1000" height="92" fill="#DCE3E2" />
          <text x="500" y="600" textAnchor="middle" fontSize={fs} fill="#7D8A88" style={{ letterSpacing: 4 }}>LAKE ONTARIO</text>
          <g stroke="#CFC9BC" strokeWidth="5" fill="none" strokeLinecap="round">
            <path d="M40 410 L960 330" /><path d="M470 80 L470 548" /><path d="M110 60 C130 250 120 400 150 548" /><path d="M640 90 C690 250 620 380 660 548" />
          </g>
          <g fontSize={fs * 0.85} fill="#8E887A">
            <text x="60" y="400">Bloor Street</text><text x="478" y="100">Yonge Street</text><text x="116" y="90">Humber River</text><text x="668" y="110">Don Valley</text>
          </g>
          {NEIGHBOURHOODS.map((n, i) => {
            const r = 11 + 15 * Math.sqrt(rows[i].leads / maxLeads); const on = i === sel; const lab = LABEL_AT[n.id] ?? { dx: 0, dy: 40, a: "middle" as const };
            return (
              <g key={n.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${n.name}: ${rows[i].leads} leads, ${rows[i].signed} signed clients`} style={{ cursor: "pointer", outline: "none" }}
                onClick={() => onSel(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSel(i); } }}>
                <circle cx={n.x} cy={n.y} r={r + 7} fill="transparent" />
                <circle cx={n.x} cy={n.y} r={r} fill={vals[i] == null ? "#E9E6DF" : ramp(t(i))} stroke={on ? COLORS.bronze : vals[i] == null ? "#9A9588" : "#fff"} strokeWidth={on ? 5 : 2.5} strokeDasharray={vals[i] == null && !on ? "3 3" : undefined} />
                {n.group === "expansion" && <circle cx={n.x} cy={n.y} r={r + 6} fill="none" stroke={COLORS.bronze} strokeWidth="1.5" strokeDasharray="4 4" />}
                {(!narrow || on) && <text x={n.x + lab.dx} y={n.y + lab.dy} textAnchor={lab.a} fontSize={fs} fontWeight={on ? 700 : 500} fill={COLORS.ink} stroke="#F1EEE7" strokeWidth="4" paintOrder="stroke">{n.name}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="muted" style={{ fontSize: 12.5 }}>Circle size shows leads. Colour shows {COLOUR_LABEL[by].toLowerCase()}. A dashed bronze ring marks West End areas. A pale grey circle means too little data for this measure. Synthetic data.</div>
      <div role="group" aria-label="Select a neighbourhood" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {NEIGHBOURHOODS.map((n, i) => <button key={n.id} className="chip" aria-pressed={i === sel} onClick={() => onSel(i)} style={i === sel ? { background: COLORS.deep, color: "#fff", borderColor: COLORS.deep } : undefined}>{n.name}</button>)}
      </div>
    </section>
  );
}

function Detail({ row, score, order, onCompare }: { row: NbRow; score: ScoreRow; order: ScoreRow[]; onCompare: () => void }) {
  const rk = order.findIndex((o) => o.nb === row.nb) + 1;
  const items: [string, string, string?][] = [
    ["Total leads", fmt(row.leads)], ["Qualified leads", fmt(row.qualified), row.leads ? `${pct(row.qualified / row.leads)} of leads` : undefined], ["Buyer leads", fmt(row.buyers)], ["Seller leads", fmt(row.sellers)],
    ["Appointments booked", fmt(row.booked), row.qualToAppt != null ? `${pct(row.qualToAppt)} of qualified` : undefined], ["Signed clients", fmt(row.signed)], ["Marketing spend", money(row.spend), "Campaigns aimed at this area"],
    ["Cost per signed client", row.signed >= 3 ? money(row.costPerSigned) : "n/a", row.signed >= 3 ? "Marketing spend only" : `Fewer than 3 signed clients`],
    ["Organic search contribution", `${fmt(row.organicLeads)} leads`, `${pct(row.organicShare)} of leads, ${row.organicSigned} signed`], ["Referral contribution", `${fmt(row.referralLeads)} leads`, `${pct(row.referralShare)} of leads, ${row.referralSigned} signed`],
  ];
  return (
    <aside className="card" aria-label={`Details for ${row.name}`} style={{ display: "grid", gap: 10, alignContent: "start" }}>
      <span className="sr-only" role="status">Selected {row.name}</span>
      <div><div className="eyebrow">{NEIGHBOURHOODS[row.nb].group === "expansion" ? "West End" : "Established area"}</div><h2>{row.name}</h2>
        <div className="muted" style={{ fontSize: 13 }}>Opportunity index {score.score.toFixed(0)} of 100, rank {rk} of 13. Internal index.</div></div>
      <dl style={{ margin: 0, display: "grid", gap: 0 }}>
        {items.map(([k, v, s]) => <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderTop: "1px solid var(--line)" }}><dt className="muted" style={{ fontSize: 13.5 }}>{k}</dt><dd style={{ margin: 0, textAlign: "right", fontSize: 14, fontWeight: 600 }}>{v}{s && <div className="muted" style={{ fontWeight: 400, fontSize: 12 }}>{s}</div>}</dd></div>)}
      </dl>
      <button className="btn" onClick={onCompare}>Compare with another neighbourhood</button>
    </aside>
  );
}

function ScoreCard({ scores, order, weights, onWeights, sel, onSel }: { scores: ScoreRow[]; order: ScoreRow[]; weights: Record<FactorKey, number>; onWeights: (w: Record<FactorKey, number>) => void; sel: number; onSel: (i: number) => void }) {
  const total = FACTORS.reduce((a, f) => a + weights[f.key], 0);
  return (
    <Section title="Neighbourhood opportunity index" sub="An internal index from seven factors. It is a calculated score over synthetic data, not a market statistic and not an external ranking.">
      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="card" style={{ display: "grid", gap: 10 }}>
          <h3 style={{ margin: 0 }}>Weights</h3>
          {FACTORS.map((f) => (
            <label key={f.key} style={{ display: "grid", gap: 2, fontSize: 13.5 }}>
              <span style={{ display: "flex", justifyContent: "space-between" }}><span>{f.label}</span><span className="muted">{total ? Math.round((weights[f.key] / total) * 100) : 0}% of the score</span></span>
              <input type="range" min={0} max={40} value={weights[f.key]} onChange={(e) => onWeights({ ...weights, [f.key]: Number(e.target.value) })} style={{ accentColor: COLORS.deep }} aria-label={`${f.label} weight`} />
            </label>
          ))}
          <button className="chip" onClick={() => onWeights(DEFAULT_WEIGHTS)} style={{ justifySelf: "start" }}>Reset to default weights</button>
          <h3 style={{ margin: "8px 0 0" }}>Method</h3>
          <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: 13.5 }}>
            {FACTORS.map((f) => <li key={f.key}><strong>{f.label}.</strong> {f.how}</li>)}
          </ol>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Each factor is scaled from 0 to 100 across the 13 areas, with the best area at 100. A missing value takes 50, and so does a factor with too little data (under {MIN_SAMPLE} leads or qualified leads, or under 3 signed clients for cost), so a thin sample cannot win or lose the ranking. The index is the weighted average. Change the weights to see how the ranking moves.</p>
        </div>
        <div className="card" style={{ display: "grid", gap: 6 }}>
          <h3 style={{ margin: 0 }}>Ranked areas</h3>
          <ol style={{ display: "grid", gap: 6, listStyle: "none", margin: 0, padding: 0 }}>
            {order.map((o, k) => (
              <li key={o.nb}><button onClick={() => onSel(o.nb)} aria-pressed={o.nb === sel} style={{ display: "grid", gridTemplateColumns: "22px 130px 1fr 40px", gap: 8, alignItems: "center", textAlign: "left", background: o.nb === sel ? "#F1EEE7" : "transparent", border: "none", padding: "4px 6px", borderRadius: 6, cursor: "pointer", font: "inherit", color: "inherit" }}>
                <span className="muted" style={{ fontSize: 12 }}>{k + 1}</span><span style={{ fontSize: 13.5 }}>{o.name}</span>
                <span aria-hidden style={{ display: "flex", height: 12, background: "#EAE6DD", borderRadius: 3, overflow: "hidden" }}>
                  {FACTORS.map((f, j) => <span key={f.key} title={`${f.label}: ${o.part[f.key].toFixed(0)}`} style={{ width: `${(Math.max(0, weights[f.key]) * o.part[f.key]) / (total || 1) }%`, background: ["#3A4A3F", "#5B6B60", "#7F8E83", "#8C7650", "#A89368", "#C5B898", "#7F7B70"][j], borderRight: "1px solid #fff" }} />)}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, textAlign: "right" }}>{o.score.toFixed(0)}</span>
              </button></li>
            ))}
          </ol>
          <div className="muted" style={{ fontSize: 12.5 }}>Bar segments in order: {FACTORS.map((f) => f.label).join(", ")}. Hover a segment for its 0 to 100 factor score. Select an area to see it on the map.</div>
          <details>
            <summary style={{ cursor: "pointer", fontSize: 13.5 }}>Show factor values for {scores[sel].name}</summary>
            <table style={{ width: "100%", fontSize: 13, marginTop: 6, display: "table" }}><caption className="sr-only">Factor values</caption>
              <thead><tr><th scope="col" style={{ textAlign: "left" }}>Factor</th><th scope="col" className="num">Raw value</th><th scope="col" className="num">Score</th></tr></thead>
              <tbody>{FACTORS.map((f) => { const v = scores[sel].raw[f.key]; const shown = v == null ? "not enough data" : f.key === "growth" || f.key === "appt" || f.key === "search" || f.key === "brand" ? pct(v, 1) : f.key === "cost" ? money(v) : fmt(v, 1); return <tr key={f.key}><td>{f.label}</td><td className="num">{shown}</td><td className="num">{scores[sel].part[f.key].toFixed(0)}</td></tr>; })}</tbody>
            </table>
          </details>
        </div>
      </div>
    </Section>
  );
}

function Rankings({ rows, sel, onSel }: { rows: NbRow[]; sel: number; onSel: (i: number) => void }) {
  const fmtV = (k: string, v: number | null) => (v == null ? "n/a" : k === "conv" ? pct(v, 1) : k === "cost" ? money(v) : fmt(v));
  return (
    <Section title="Neighbourhood ranking" sub="Five rankings over the selected period. Select an area to highlight it everywhere. Cost uses areas with at least 3 signed clients. Conversion uses all leads older than 90 days from the whole year.">
      <div className="grid-3">
        {RANKINGS.map((r) => {
          const list = rank(rows, r.key); const best = list.find((x) => x.v != null)?.v ?? 1;
          return (
            <div key={r.key} className="card" style={{ display: "grid", gap: 4, alignContent: "start" }}>
              <h3 style={{ margin: 0 }}>{r.label}</h3><div className="muted" style={{ fontSize: 12.5 }}>{r.unit}{r.higher ? "" : ", lower is better"}</div>
              <ol style={{ margin: "6px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 3 }}>
                {list.map((x) => (
                  <li key={x.nb}><button onClick={() => onSel(x.nb)} aria-pressed={x.nb === sel} style={{ display: "grid", gridTemplateColumns: "20px 118px 1fr 64px", gap: 6, alignItems: "center", width: "100%", textAlign: "left", background: x.nb === sel ? "#F1EEE7" : "transparent", border: "none", padding: "2px 4px", borderRadius: 5, cursor: "pointer", font: "inherit", color: "inherit" }}>
                    <span className="muted" style={{ fontSize: 12 }}>{x.rank ?? "-"}</span><span style={{ fontSize: 13 }}>{x.name}</span>
                    <span aria-hidden style={{ display: "block", height: 8, background: "#EAE6DD", borderRadius: 3 }}><span style={{ display: "block", height: 8, borderRadius: 3, background: COLORS.olive, width: x.v == null || !best ? 0 : `${r.higher ? (x.v / best) * 100 : (best / (x.v || best)) * 100}%` }} /></span>
                    <span style={{ fontSize: 12.5, textAlign: "right" }}>{fmtV(r.key, x.v)}</span>
                  </button></li>
                ))}
              </ol>
            </div>
          );
        })}
        <div className="card" style={{ display: "grid", gap: 6, alignContent: "start" }}>
          <h3 style={{ margin: 0 }}>Reading the rankings</h3>
          <p style={{ margin: 0, fontSize: 14 }}>A high rank on lead volume does not mean a high rank on cost or conversion. Read two or three lists together before acting.</p>
          <p style={{ margin: 0, fontSize: 14 }}>Areas with fewer than 3 signed clients show n/a for cost. Conversion uses every lead older than 90 days from the whole year, so open leads are never counted as lost.</p>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Spend covers campaigns aimed at one area. Citywide campaigns are not split across areas. Synthetic data.</p>
        </div>
      </div>
    </Section>
  );
}

function Compare({ rows, scores, a, b, onA, onB }: { rows: NbRow[]; scores: ScoreRow[]; a: number; b: number; onA: (i: number) => void; onB: (i: number) => void }) {
  const f = (kind: string, v: number | null) => (v == null ? "n/a" : kind === "pct" ? pct(v, 1) : kind === "money" ? money(v) : kind === "score" ? v.toFixed(0) : fmt(v));
  return (
    <Section title="Compare two neighbourhoods" sub="Pick any two areas. The better value in each row is in bold when one direction is better.">
      <div style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 3, fontSize: 13 }}>First area<select value={a} onChange={(e) => onA(Number(e.target.value))}>{NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}</select></label>
          <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Second area<select value={b} onChange={(e) => onB(Number(e.target.value))}>{NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}</select></label>
          {a === b && <span role="status" className="muted" style={{ alignSelf: "end", fontSize: 13 }}>Both areas are the same. Pick a different second area.</span>}
        </div>
        <div className="table-wrap"><table style={{ width: "100%", fontSize: 14, display: "table" }}>
          <caption className="sr-only">Comparison of {rows[a].name} and {rows[b].name}</caption>
          <thead><tr><th scope="col" style={{ textAlign: "left" }}>Measure</th><th scope="col" className="num">{rows[a].name}</th><th scope="col" className="num">{rows[b].name}</th><th scope="col" className="num">Difference</th></tr></thead>
          <tbody>
            {COMPARE_ROWS.map((c) => {
              const va = c.get(rows[a], scores[a]), vb = c.get(rows[b], scores[b]); const better = c.higher == null || va == null || vb == null || va === vb ? null : (va > vb) === c.higher ? "a" : "b";
              const d = va != null && vb != null ? va - vb : null;
              return <tr key={c.key}><th scope="row" style={{ textAlign: "left", fontWeight: 400 }}>{c.label}</th><td className="num" style={{ fontWeight: better === "a" ? 700 : 400 }}>{f(c.kind, va)}</td><td className="num" style={{ fontWeight: better === "b" ? 700 : 400 }}>{f(c.kind, vb)}</td><td className="num muted">{d == null ? "n/a" : (d > 0 ? "+" : "") + (c.kind === "pct" ? (d * 100).toFixed(1) + " points" : c.kind === "money" ? money(d).replace("$-", "-$") : c.kind === "score" ? d.toFixed(0) : fmt(d))}</td></tr>;
            })}
          </tbody>
        </table></div>
      </div>
    </Section>
  );
}
