"use client";
import { useMemo, useState } from "react";
import { Section, fmt, money } from "../ui";
import { useOps } from "../OpsProvider";
import { useSim } from "../SimProvider";
import { Recommendation, Stat } from "./parts";
import { CHANNELS } from "@/data/entities";
import type { Model } from "@/lib/calculations";
import { DEFAULT_DISCOUNT, planBase, planOutcome, scaleTo, type Discount } from "@/lib/marketing";
import { CUTOFF } from "@/lib/time";

const d1 = (x: number) => (x >= 0 ? "+" : "") + x.toFixed(1);
export function BudgetPlanner({ m }: { m: Model }) {
  const ops = useOps(); const sim = useSim();
  const base = useMemo(() => planBase(m), [m]); const cur = base.spend.map((x) => Math.round(x));
  const [alloc, setAlloc] = useState<number[]>(cur); const [total, setTotal] = useState(cur.reduce((a, b) => a + b, 0)); const [disc, setDisc] = useState<Discount>({ ...DEFAULT_DISCOUNT }); const [name, setName] = useState("");
  const curRes = useMemo(() => planOutcome(base, base.spend, disc), [base, disc]); const res = useMemo(() => planOutcome(base, alloc, disc), [base, alloc, disc]);
  const sum = alloc.reduce((a, b) => a + b, 0); const off = Math.abs(sum - total) > 1;
  const set = (i: number, v: number) => setAlloc((a) => a.map((x, k) => (k === i ? Math.max(0, v) : x)));
  const save = () => {
    const nm = name.trim() || `Proposal ${ops.plans.length + 1}`; const id = `plan-${ops.plans.length + 1}-${Math.round(sum)}`;
    ops.savePlan({ id, name: nm, at: CUTOFF, total: sum, alloc, signedBase: curRes.signed, signedProposed: res.signed });
    sim.propose({ agent: "Budget agent", title: `Review saved budget proposal: ${nm}`, why: `Monthly spend ${money(sum)} against ${money(curRes.spend)} now. Scenario signed clients ${fmt(res.signed, 1)} against ${fmt(curRes.signed, 1)} (range ${fmt(res.signedLo, 1)} to ${fmt(res.signedHi, 1)}).`, rule: "Budget Allocation Planner response curves with incrementality discount", dataRead: ["last 90 days spend", "lead counts by channel", "mature lead conversion rates"], confidence: 0.55, href: "/marketing" });
    setName("");
  };
  return (
    <Section title="Budget Allocation Planner" sub="Move monthly budget between channels and see a scenario for leads, signed clients and cost. This is a planning model on synthetic data, not a forecast or a guarantee.">
      <div className="grid-kpi">
        <Stat label="Monthly budget now" value={money(curRes.spend)} sub="Average of the last 90 days" />
        <Stat label="Proposed monthly budget" value={money(sum)} sub={off ? `Differs from the ${money(total)} target by ${money(sum - total)}` : "Matches the target total"} />
        <Stat label="Signed clients per month, scenario" value={fmt(res.signed, 1)} sub={`Now ${fmt(curRes.signed, 1)}. Scenario range ${fmt(res.signedLo, 1)} to ${fmt(res.signedHi, 1)}`} />
        <Stat label="Cost per signed client, scenario" value={money(res.paidCac)} sub={`Fully loaded ${money(res.fullCac)} (range ${money(res.fullCacLo)} to ${money(res.fullCacHi)}). Now ${money(curRes.paidCac)} and ${money(curRes.fullCac)}`} />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ fontSize: 13 }}>Total monthly budget<br /><input className="chip" type="number" min={0} step={1000} value={total} onChange={(e) => setTotal(Math.max(0, Number(e.target.value)))} style={{ width: 130 }} /></label>
        <button className="btn ghost" onClick={() => setAlloc(scaleTo(alloc, total, true))}>Scale allocation to total</button>
        <button className="btn ghost" onClick={() => { setAlloc(cur); setTotal(cur.reduce((a, b) => a + b, 0)); }}>Reset to current</button>
      </div>
      <div style={{ overflowX: "auto" }}><table aria-label="Budget allocation by channel"><thead><tr><th>Channel</th><th className="num">Current per month</th><th>Proposed per month</th><th className="num">Leads now</th><th className="num">Leads proposed</th><th className="num">Signed now</th><th className="num">Signed proposed</th><th className="num">Change in signed</th><th className="num">Lead to signed</th><th className="num">Cost per signed client</th></tr></thead>
        <tbody>{CHANNELS.map((c, i) => { const a = curRes.rows[i], b = res.rows[i]; return (
          <tr key={c.id}><td>{c.name}{(c.id === "retargeting" || c.id === "paid_search") && <span className="muted" style={{ fontSize: 12 }}> (discounted)</span>}</td><td className="num">{money(cur[i])}</td>
            <td><div style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="range" aria-label={`${c.name} monthly budget`} min={0} max={Math.max(60000, cur[i] * 2.5)} step={500} value={alloc[i]} onChange={(e) => set(i, Number(e.target.value))} style={{ width: 110 }} /><input className="chip" type="number" aria-label={`${c.name} proposed dollars`} min={0} step={500} value={Math.round(alloc[i])} onChange={(e) => set(i, Number(e.target.value))} style={{ width: 90 }} /></div></td>
            <td className="num">{fmt(a.leads, 1)}</td><td className="num">{fmt(b.leads, 1)}</td><td className="num">{fmt(a.signed, 1)}</td><td className="num">{fmt(b.signed, 1)}</td><td className="num">{d1(b.signed - a.signed)}</td><td className="num">{base.rates[i].n >= 30 ? ((base.rates[i].sign) * 100).toFixed(1) + "%" : "n/a"}</td><td className="num">{b.signed > 0.5 ? money(b.spend / b.signed) : "n/a"}</td></tr>); })}</tbody></table></div>
      <div className="grid-2">
        <div className="card"><h3>Assumptions on screen</h3>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13.5, display: "grid", gap: 4 }}>
            <li>Leads follow a diminishing-returns curve: leads = current leads x (new spend / current spend) ^ b. The exponent b is 0.45 to 0.70 for search, social, retargeting, organic, CRM and relationship channels. Direct mail, events and open houses use 1.0, so their leads rise in line with spend. These exponents are set in the synthetic model, not fitted to real data.</li>
            <li>The scenario range moves b by 0.1 either way. It is a range of assumptions, not a statistical interval.</li>
            <li>Only part of a change in retargeting and search leads is treated as new. The rest would have come anyway.</li>
            <li>Leads convert to qualified, booked and signed at each channel&apos;s own rate for leads older than 90 days.</li>
            <li>Fully loaded cost adds a fixed monthly pool of {money(base.fixedMonthly)} for inside sales and shared team cost. The pool does not change with the plan.</li>
            <li>Signed clients take weeks to months to appear. The scenario is a steady-state month.</li>
          </ul>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
            <label style={{ fontSize: 13 }}>Retargeting discount<br /><input className="chip" type="number" min={0} max={0.9} step={0.05} value={disc.retargeting} onChange={(e) => setDisc({ ...disc, retargeting: Math.min(0.9, Math.max(0, Number(e.target.value))) })} style={{ width: 80 }} /></label>
            <label style={{ fontSize: 13 }}>Paid search discount (brand share)<br /><input className="chip" type="number" min={0} max={0.9} step={0.05} value={disc.paid_search} onChange={(e) => setDisc({ ...disc, paid_search: Math.min(0.9, Math.max(0, Number(e.target.value))) })} style={{ width: 80 }} /></label>
          </div></div>
        <div className="card"><h3>Save a proposal</h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginTop: 6 }}><label style={{ fontSize: 13 }}>Name<br /><input className="chip" value={name} onChange={(e) => setName(e.target.value)} placeholder="Proposal name" style={{ width: 180 }} /></label><button className="btn" onClick={save}>Save proposal</button></div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Saved in this browser. A saved proposal also goes to the decision queue for approval. Nothing is sent or changed.</div>
          <ul style={{ margin: "10px 0 0", paddingLeft: 0, listStyle: "none", display: "grid", gap: 6, fontSize: 13.5 }}>
            {ops.plans.map((p) => <li key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><strong>{p.name}</strong><span className="muted">{money(p.total)} per month, {fmt(p.signedProposed, 1)} signed (scenario)</span><button className="chip" onClick={() => { setAlloc(p.alloc); setTotal(Math.round(p.total)); }}>Load</button><button className="chip" onClick={() => ops.removePlan(p.id)}>Remove</button></li>)}
            {ops.plans.length === 0 && <li className="muted">No saved proposals yet.</li>}
          </ul></div>
      </div>
      <Recommendation><div style={{ fontSize: 14 }}>Treat any shift as a test. Move budget in steps of 10 to 15 percent, wait for leads older than 90 days to mature, then compare results with this scenario.</div></Recommendation>
    </Section>
  );
}
