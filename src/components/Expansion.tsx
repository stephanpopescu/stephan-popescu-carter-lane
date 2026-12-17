"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useOps } from "./OpsProvider";
import { COLORS, Section, fmt, money, pct } from "./ui";
import { Gate, PageHead, Pill } from "./leads/common";
import { Recommendation, Stat, axis, tip } from "./marketing/parts";
import { AGENTS, NEIGHBOURHOODS } from "@/data/entities";
import type { Model } from "@/lib/calculations";
import { LAUNCH_CAMPAIGN_TYPES, PHASES, bwvProject, elapsedDays, launchActuals, launchAgents, launchCampaigns, launchEvents, launchFinding, milestoneStatus, newProject, seoReadiness, type LaunchProject, type Milestone } from "@/lib/growth";
import { CUTOFF, fromIso, isoDate } from "@/lib/time";

export function Expansion() { return <Gate>{(m) => <Page m={m} />}</Gate>; }
const STATUSES = ["Complete", "In progress", "Not started"] as const;
const tone = (s: string) => (s === "Complete" ? "ok" : s === "In progress" ? "amber" : "muted") as "ok" | "amber" | "muted";
const addDays = (d: string, n: number) => isoDate(fromIso(d) + n * 1440);

function Page({ m }: { m: Model }) {
  const ops = useOps(); const base = useMemo(() => bwvProject(m), [m]);
  const projects = useMemo(() => [base, ...ops.launches], [base, ops.launches]);
  const [id, setId] = useState("bwv"); const [form, setForm] = useState<LaunchProject | null>(null);
  const p = projects.find((x) => x.id === id) ?? base;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead framed photo="bloorwest" headline={`${base.name} is the simulated launch to test first. *Check the 90-day plan before committing budget.*`} figures={[{ n: money(base.budget), l: "Launch budget", tag: "simulated" }, { n: fmt(base.buyerTarget), l: "Buyer lead target" }, { n: fmt(base.sellerTarget), l: "Seller lead target" }]} title="Market Launch Intelligence" sub="Plan, track and repeat neighbourhood launches. The featured project is Bloor West Village, Toronto, built as a simulated launch you can edit and copy." />
      <Facts />
      <div role="group" aria-label="Launch projects" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {projects.map((x) => <button key={x.id} aria-pressed={x.id === id} className="chip" onClick={() => { setId(x.id); setForm(null); }} style={x.id === id ? { background: COLORS.deep, color: "#fff", borderColor: COLORS.deep } : undefined}>{x.name}{x.builtIn ? " (featured)" : ""}</button>)}
        <button className="btn" onClick={() => setForm(newProject(m, NEIGHBOURHOODS.findIndex((n) => n.id === "kingsway"), addDays(isoDate(CUTOFF), 30), `lp-${Date.now().toString(36)}`))}>New launch project</button>
      </div>
      {form && <ProjectForm key={form.id} init={form} m={m} isNew={!ops.launches.some((x) => x.id === form.id)} onCancel={() => setForm(null)} onSave={(v) => { ops.saveLaunch(v); setId(v.id); setForm(null); }} />}
      <Project m={m} p={p} onEdit={() => setForm(p)} onCopy={() => setForm({ ...p, id: `lp-${Date.now().toString(36)}`, name: `${p.name} copy`, builtIn: false, milestones: p.milestones.map((x, i) => ({ ...x, id: `c${Date.now().toString(36)}-${i}`, status: undefined })) })} onDelete={() => { if (window.confirm("Delete this launch project from this browser? This cannot be undone.")) { ops.removeLaunch(p.id); setId("bwv"); ; }}} />
    </div>
  );
}

function Facts() {
  return (
    <section className="card" aria-label="Simulated launch scenario" style={{ display: "grid", gap: 6, background: "#FBFAF7" }}>
      <div className="eyebrow">Simulated launch scenario</div>
      <p style={{ margin: 0, fontSize: 14 }}><strong>Fictional scenario:</strong> the Bloor West Village launch is a simulated scenario for a fictional team. It describes no real office, address, opening date or announcement.</p>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Everything else on this page is a simulated launch over synthetic data. The simulated launch starts on 26 October 2026 so the dashboard has results to show. That date is a scenario assumption. Budgets and targets are editable assumptions, not Halden & Rowe plans.</p>
    </section>
  );
}

function Project({ m, p, onEdit, onCopy, onDelete }: { m: Model; p: LaunchProject; onEdit: () => void; onCopy: () => void; onDelete: () => void }) {
  const ops = useOps(); const act = useMemo(() => launchActuals(m, p), [m, p]); const e = elapsedDays(p);
  const stat = (ms: Milestone) => milestoneStatus(p, ms, ops.msStatus[`${p.id}:${ms.id}`]);
  const done = p.milestones.filter((x) => stat(x) === "Complete").length; const phase1 = p.milestones.filter((x) => x.phase === 1); const phase1Done = phase1.filter((x) => stat(x) === "Complete").length;
  const camps = useMemo(() => launchCampaigns(m, p.nb), [m, p.nb]); const seo = useMemo(() => seoReadiness(m, p.nb), [m, p.nb]);
  const ag = useMemo(() => launchAgents(m, p), [m, p]); const evts = useMemo(() => launchEvents(m, p.nb), [m, p.nb]);
  const slots = ag.reduce((a, x) => a + x.slots, 0), free = ag.reduce((a, x) => a + x.free, 0);
  const planTo = act.weeks.reduce((a, w) => a + w.target, 0); const t = act.totals; const started = e >= 0;
  const status = !started ? `Starts ${p.launchDate}, in ${-e} days` : e < 90 ? `Day ${e + 1} of 90` : "90-day plan finished";
  const find = p.id === "bwv" ? launchFinding(m) : null;
  const weekly = act.weeks.map((w) => ({ label: `Week ${w.week}`, actual: w.leads, target: w.target }));
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
        <div><h2 style={{ margin: 0 }}>{p.name} launch</h2><div className="muted" style={{ fontSize: 13 }}>Simulated launch project. Launch date {p.launchDate}. Reporting through {isoDate(CUTOFF - 1440)}.</div></div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {!p.builtIn && <button className="chip" onClick={onEdit}>Edit project</button>}
          <button className="chip" onClick={onCopy}>Copy as new project</button>
          {!p.builtIn && <button className="chip" onClick={onDelete}>Delete project</button>}
        </div>
      </div>
      <div className="grid-kpi">
        <Stat label="Launch status" value={status} sub={`${done} of ${p.milestones.length} milestones complete`} />
        <Stat label="Local marketing preparation" value={`${phase1Done} of ${phase1.length}`} sub="Days 1 to 30 milestones complete" />
        <Stat label="Lead targets" value={started ? `${fmt(t.leads)} of ${fmt(planTo)}` : "Not started"} sub={`Leads against target so far. Weekly target ${p.buyerTarget} buyer and ${p.sellerTarget} seller leads, average.`} />
        <Stat label="Budget" value={`${money(t.spend)} of ${money(p.budget)}`} sub={`${pct(p.budget ? t.spend / p.budget : null)} of the editable synthetic launch budget used`} />
        <Stat label="Target audiences" value={`${fmt(t.buyers)} buyer, ${fmt(t.sellers)} seller`} sub={`Leads since launch. Seller share ${pct(t.leads ? t.sellers / t.leads : null)}.`} />
        <Stat label="Campaign status" value={`${camps.filter((c) => c.status === "Live").length} live of ${camps.length}`} sub={camps.map((c) => c.channel).join(", ") || "No campaigns aimed at this area"} />
        <Stat label="SEO readiness" value={`${seo.top10} of ${seo.keywords} keywords in top 10`} sub={seo.avgPosition != null ? `Average position ${seo.avgPosition.toFixed(1)}. Search demand ${seo.growth == null ? "n/a" : pct(seo.growth, 0)} over six months.` : "No tracked keywords"} />
        <Stat label="Landing-page performance" value={seo.conv != null ? pct(seo.conv, 1) : "n/a"} sub={`${fmt(seo.sessions)} sessions, ${seo.leads} leads, last three full months`} />
        <Stat label="Agent capacity" value={`${free.toFixed(0)} of ${slots} slots open`} sub={`${ag.length} agents cover this area`} />
        <Stat label="Acquisition results" value={`${fmt(t.signed)} signed`} sub={`${fmt(t.qualified)} qualified, ${fmt(t.booked)} appointments. Cost per signed client ${t.signed >= 3 ? money(t.cps) : "n/a, under 3 signed"}.`} />
        <Stat label="Event calendar" value={`${evts.length} events`} sub={`${evts.filter((x) => x.t < CUTOFF).length} held in the data. Planned events are in the 60-day plan.`} />
        <Stat label="Organic search leads" value={fmt(t.organic)} sub="Leads from organic search since launch" />
      </div>
      <div className="grid-2" style={{ alignItems: "start" }}>
        <Section title="Weekly leads against target" sub="Bars are actual leads. The dashed line is the target. Synthetic.">
          <div>
            {weekly.length ? (
              <div role="img" aria-label={`Weekly leads against target for ${p.name}. ${weekly.map((w) => `${w.label}: ${w.actual} of ${w.target}`).join(". ")}.`} style={{ height: 260 }}>
                <ResponsiveContainer><ComposedChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...axis} /><Tooltip {...tip} /><Legend />
                  <Bar dataKey="actual" name="Actual leads" fill={COLORS.olive} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Line dataKey="target" name="Target" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: COLORS.ink }} isAnimationActive={false} />
                </ComposedChart></ResponsiveContainer>
              </div>
            ) : <p className="muted" style={{ margin: 0 }}>This launch has not started, so there are no weekly results yet. Targets begin on {p.launchDate}.</p>}
          </div>
        </Section>
        <Section title="Agent coverage" sub="Agents assigned to this area, with open accept slots now.">
          <div><div className="table-wrap"><table style={{ display: "table" }}>
            <caption className="sr-only">Agent capacity for {p.name}</caption>
            <thead><tr><th scope="col">Agent</th><th scope="col">Specialty</th><th scope="col" className="num">Slots</th><th scope="col" className="num">Open pipeline</th><th scope="col" className="num">Free slots</th></tr></thead>
            <tbody>{ag.map((a) => <tr key={a.agent}><td>{a.name}</td><td>{a.specialty}</td><td className="num">{a.slots}</td><td className="num">{a.open}</td><td className="num">{a.free}</td></tr>)}{!ag.length && <tr><td colSpan={5} className="muted">No agents assigned. Edit the project to add coverage.</td></tr>}</tbody>
          </table></div></div>
        </Section>
      </div>
      <Plan p={p} stat={stat} />
      <div className="grid-2" style={{ alignItems: "start" }}>
        <Section title="Campaigns aimed at this area" sub="All time in the dataset, synthetic. Status is live when the campaign spent money in the last 45 days.">
          <div><div className="table-wrap"><table style={{ display: "table" }}>
            <caption className="sr-only">Campaigns for {p.name}</caption>
            <thead><tr><th scope="col">Campaign</th><th scope="col">Status</th><th scope="col" className="num">Spend</th><th scope="col" className="num">Leads</th><th scope="col" className="num">Signed</th></tr></thead>
            <tbody>{camps.map((c) => <tr key={c.camp}><td>{c.name}</td><td><Pill tone={c.status === "Live" ? "ok" : "muted"}>{c.status}</Pill></td><td className="num">{money(c.spend)}</td><td className="num">{fmt(c.leads)}</td><td className="num">{fmt(c.signed)}</td></tr>)}{!camps.length && <tr><td colSpan={5} className="muted">No campaigns in the dataset for this area. The launch campaign types are in the project settings.</td></tr>}</tbody>
          </table></div><p className="muted" style={{ margin: "8px 0 0", fontSize: 12.5 }}>Planned campaign types: {p.campaigns.join(", ") || "none selected"}.</p></div>
        </Section>
        <Section title="Event calendar" sub="Events in this area from the dataset, plus the events in the 60-day plan.">
          <div><div className="table-wrap"><table style={{ display: "table" }}>
            <caption className="sr-only">Events for {p.name}</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Event</th><th scope="col" className="num">Registered</th><th scope="col" className="num">Attended</th></tr></thead>
            <tbody>
              {evts.slice(-8).map((x) => <tr key={x.id}><td style={{ whiteSpace: "nowrap" }}>{isoDate(x.t)}</td><td>{x.name}</td><td className="num">{x.registrations}</td><td className="num">{x.attendance}</td></tr>)}
              {p.milestones.filter((x) => /event|open house/i.test(x.title)).map((x) => <tr key={x.id}><td style={{ whiteSpace: "nowrap" }}>{addDays(p.launchDate, x.due - 1)}</td><td>{x.title} (plan)</td><td className="num muted">n/a</td><td className="num muted">n/a</td></tr>)}
            </tbody>
          </table></div></div>
        </Section>
      </div>
      {find && (
        <Section title="Simulated scenario: launch against plan" sub="Here is what I would check first. This is a scenario in synthetic data and not a verdict on Halden & Rowe. Demonstration mode: rules engine over synthetic data. No live AI processing.">
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><Pill tone={find.finding.fired ? "amber" : "muted"}>{find.finding.fired ? "Detected in the data" : "Not detected"}</Pill><strong>{find.finding.detail}</strong></div>
            <p style={{ margin: 0, fontSize: 14 }}>Organic search is running ahead of plan with {find.stats.organic} organic leads against {find.stats.planOrganic} planned, while seller leads are {find.stats.sellers} against {find.stats.planSeller} planned. Qualified leads arrive at {find.stats.qualPerWeek.toFixed(1)} a week and the area has {find.stats.slots} accept slots.</p>
            <p style={{ margin: 0, fontSize: 14 }}><strong>Check first:</strong> agent coverage before raising spend, then the seller offer and audience, then whether the organic gain comes from one page or a few.</p>
          </div>
        </Section>
      )}
      <Recommendation><p style={{ margin: 0 }}>{p.id === "bwv" ? "Add seller-focused campaigns and confirm agent coverage before the next paid push. Qualified leads already outrun open accept slots." : "Review the milestone dates and agent coverage, then save the project. Targets and budget are placeholders you can change."}</p></Recommendation>
    </div>
  );
}

function Plan({ p, stat }: { p: LaunchProject; stat: (m: Milestone) => (typeof STATUSES)[number] }) {
  const ops = useOps();
  return (
    <Section title="30, 60 and 90-day plan" sub="Three phases from the launch date. Set each milestone to Complete, In progress or Not started. Dates and statuses are saved in this browser.">
      <div className="grid-3" style={{ alignItems: "start" }}>
        {PHASES.map((ph) => (
          <div key={ph.n} className="card" style={{ display: "grid", gap: 6, alignContent: "start" }}>
            <h3 style={{ margin: 0 }}>{ph.title}</h3>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
              {p.milestones.filter((x) => x.phase === ph.n).map((x) => (
                <li key={x.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 6 }}>
                  <div><div style={{ fontSize: 14 }}>{x.title}</div><div className="muted" style={{ fontSize: 12 }}>Due {addDays(p.launchDate, x.due - 1)}, day {x.due}</div></div>
                  <select aria-label={`Status of ${x.title}`} value={stat(x)} onChange={(e) => ops.setMilestone(`${p.id}:${x.id}`, e.target.value)} style={{ fontSize: 12.5 }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="card" style={{ display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0 }}>Timeline</h3>
        <div style={{ position: "relative", display: "grid", gap: 3 }}>
          {p.milestones.map((x) => {
            const s = stat(x); const left = ((Math.max(1, x.due - 5) - 1) / 90) * 100; const width = (Math.min(6, x.due) / 90) * 100;
            return (
              <div key={x.id} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 190px) 1fr", gap: 8, alignItems: "center", fontSize: 12.5 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={x.title}>{x.title}<span className="sr-only">, due day {x.due}, {s}</span></span>
                <span style={{ position: "relative", height: 12, background: "#EAE6DD", borderRadius: 3 }}><span style={{ position: "absolute", left: `${left}%`, width: `${Math.max(width, 3)}%`, top: 0, bottom: 0, borderRadius: 3, background: s === "Complete" ? COLORS.deep : s === "In progress" ? COLORS.bronze : "#B9B3A5" }} /></span>
              </div>
            );
          })}
          <div className="muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginLeft: "min(198px, 30%)" }}><span>Day 1</span><span>Day 30</span><span>Day 60</span><span>Day 90</span></div>
        </div>
        <div className="muted" style={{ fontSize: 12.5 }}>Dark green is complete, bronze is in progress, grey is not started. Each bar ends on the due day.</div>
      </div>
    </Section>
  );
}

function ProjectForm({ init, m, isNew, onCancel, onSave }: { init: LaunchProject; m: Model; isNew: boolean; onCancel: () => void; onSave: (p: LaunchProject) => void }) {
  const [p, setP] = useState<LaunchProject>(init); const [err, setErr] = useState<string | null>(null); const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const set = <K extends keyof LaunchProject>(k: K, v: LaunchProject[K]) => setP((x) => ({ ...x, [k]: v }));
  const changeNb = (nb: number) => setP((x) => ({ ...x, nb, name: NEIGHBOURHOODS[nb].name, agents: AGENTS.map((a, i) => (a.nbs.includes(nb) ? i : -1)).filter((i) => i >= 0) }));
  const save = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.launchDate) || isNaN(Date.parse(p.launchDate))) return setErr("Enter a valid launch date.");
    if (!(p.budget >= 0) || !(p.buyerTarget >= 0) || !(p.sellerTarget >= 0)) return setErr("Budget and targets must be zero or more.");
    if (!p.milestones.length || p.milestones.some((x) => !x.title.trim() || !(x.due >= 1 && x.due <= 90))) return setErr("Every milestone needs a title and a due day from 1 to 90.");
    setErr(null); onSave({ ...p, name: p.name.trim() || NEIGHBOURHOODS[p.nb].name, builtIn: false });
  };
  void m;
  return (
    <section className="card" aria-label={isNew ? "New launch project" : "Edit launch project"} style={{ display: "grid", gap: 12 }}>
      <h2>{isNew ? "New launch project" : "Edit launch project"}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Starts from the Bloor West Village template. All values are editable assumptions and none is a Halden & Rowe plan.</p>
      <div className="grid-kpi" style={{ alignItems: "end" }}>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Project name<input ref={first} value={p.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Neighbourhood<select value={p.nb} onChange={(e) => changeNb(Number(e.target.value))}>{NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}</select></label>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Launch date<input type="date" value={p.launchDate} onChange={(e) => set("launchDate", e.target.value)} /></label>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Budget, synthetic ($)<input type="number" min={0} step={1000} value={p.budget} onChange={(e) => set("budget", Number(e.target.value))} /></label>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Buyer leads per week<input type="number" min={0} value={p.buyerTarget} onChange={(e) => set("buyerTarget", Number(e.target.value))} /></label>
        <label style={{ display: "grid", gap: 3, fontSize: 13 }}>Seller leads per week<input type="number" min={0} value={p.sellerTarget} onChange={(e) => set("sellerTarget", Number(e.target.value))} /></label>
      </div>
      <fieldset style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10 }}><legend style={{ fontSize: 13 }}>Campaigns</legend>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>{LAUNCH_CAMPAIGN_TYPES.map((c) => <label key={c} style={{ fontSize: 13.5, display: "flex", gap: 5 }}><input type="checkbox" checked={p.campaigns.includes(c)} onChange={(e) => set("campaigns", e.target.checked ? [...p.campaigns, c] : p.campaigns.filter((x) => x !== c))} />{c}</label>)}</div>
      </fieldset>
      <fieldset style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10 }}><legend style={{ fontSize: 13 }}>Agent coverage</legend>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{AGENTS.map((a, i) => <label key={a.id} style={{ fontSize: 13, display: "flex", gap: 4 }}><input type="checkbox" checked={p.agents.includes(i)} onChange={(e) => set("agents", e.target.checked ? [...p.agents, i].sort((x, y) => x - y) : p.agents.filter((x) => x !== i))} />{a.name}</label>)}</div>
      </fieldset>
      <fieldset style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10 }}><legend style={{ fontSize: 13 }}>Milestones</legend>
        <div style={{ display: "grid", gap: 6 }}>
          {p.milestones.map((x, i) => (
            <div key={x.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 90px auto", gap: 8, alignItems: "center" }}>
              <input aria-label={`Milestone ${i + 1} title`} value={x.title} onChange={(e) => set("milestones", p.milestones.map((y) => (y.id === x.id ? { ...y, title: e.target.value } : y)))} />
              <input aria-label={`Milestone ${i + 1} due day`} type="number" min={1} max={90} value={x.due} onChange={(e) => set("milestones", p.milestones.map((y) => (y.id === x.id ? { ...y, due: Number(e.target.value), phase: Number(e.target.value) <= 30 ? 1 : Number(e.target.value) <= 60 ? 2 : 3 } : y)))} />
              <button className="chip" onClick={() => set("milestones", p.milestones.filter((y) => y.id !== x.id))} aria-label={`Remove milestone ${i + 1}`}>Remove</button>
            </div>
          ))}
          <button className="chip" style={{ justifySelf: "start" }} onClick={() => set("milestones", [...p.milestones, { id: `${p.id}-n${Date.now().toString(36)}`, phase: 2, title: "New milestone", due: 45 }])}>Add milestone</button>
        </div>
      </fieldset>
      {err && <div role="alert" style={{ color: "#9B3B2E", fontSize: 14 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8 }}><button className="btn" onClick={save}>Save project</button><button className="chip" onClick={onCancel}>Cancel</button></div>
    </section>
  );
}
