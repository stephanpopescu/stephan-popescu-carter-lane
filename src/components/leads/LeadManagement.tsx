"use client";
import { useMemo, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { useApp } from "../Providers";
import { useOps } from "../OpsProvider";
import { Section, fmt, money } from "../ui";
import { PipelineLanes } from "../art/Signatures";
import { CUTOFF } from "@/lib/time";
import { Gate, LeadDrawer, PageHead, Pill, SortTable, csv, download, mins, rel, type Col } from "./common";
import { AGENTS, CHANNELS, LOST_REASONS, NEIGHBOURHOODS, REPS } from "@/data/entities";
import { STATUS_LABELS, responseMinutes, statusOf, type Model, type Status } from "@/lib/calculations";
import { SAVED_VIEWS, agentOf, isOverdue, lastContact, nextAction, prospectName, viewMatches, type SavedView } from "@/lib/leadops";
import type { Lead } from "@/data/types";

export function LeadManagement() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

function Page({ m }: { m: Model }) {
  const { controls } = useApp(); const ops = useOps();
  const [viewId, setViewId] = useState("all"); const [q, setQ] = useState(""); const [status, setStatus] = useState<Status | "">(""); const [src, setSrc] = useState<number | null>(null); const [minScore, setMinScore] = useState(0);
  const [open, setOpen] = useState<Lead | null>(null); const [name, setName] = useState("");
  const views = [...SAVED_VIEWS, ...ops.savedViews];
  const base = views.find((v) => v.id === viewId) ?? SAVED_VIEWS[0];
  const rows = useMemo(() => {
    const extra: SavedView = { id: "x", label: "x", custom: true, q: q.trim() || undefined, status: status || undefined, src, minScore: minScore || undefined, bs: controls.bs, nb: controls.nb };
    return m.ds.leads.filter((l) => viewMatches(base, l, ops.config, ops) && viewMatches(extra, l, ops.config, ops));
  }, [m, base, q, status, src, minScore, controls.bs, controls.nb, ops]);
  const lanes = useMemo(() => {
    const n: Record<string, number> = {}; for (const l of m.ds.leads) { const st = statusOf(l); const k = st === "awaiting_contact" ? "new" : st; n[k] = (n[k] ?? 0) + 1; }
    return (["new", "contacted", "qualified", "appointment_booked", "appointment_held", "handed_to_agent", "signed"] as Status[]).filter((k) => n[k]).map((k) => ({ label: STATUS_LABELS[k], count: n[k] }));
  }, [m]);
  const headline = useMemo(() => {
    const open = m.ds.leads.filter((l) => !["signed", "lost", "nurture"].includes(statusOf(l)) && CUTOFF - l.created < 30 * 1440 && ops.done[l.i] == null && isOverdue(l, ops.config));
    const sellers = open.filter((l) => l.bs === 1).length;
    return open.length ? `${fmt(open.length)} recent leads are overdue for a follow-up, ${fmt(sellers)} of them sellers. *Call the sellers first.*` : "No recent lead is overdue. *Keep the first call under the target.*";
  }, [m, ops.done, ops.config]);
  const cols: Col<Lead>[] = [
    { key: "id", label: "Lead", get: (l) => l.id, render: (l) => <span style={{ whiteSpace: "nowrap" }}><strong>{l.id}</strong><br /><span className="muted" style={{ fontSize: 12 }}>{prospectName(l)}</span></span> },
    { key: "bs", label: "Type", get: (l) => l.bs, render: (l) => (l.bs ? "Seller" : "Buyer") },
    { key: "nb", label: "Neighbourhood", get: (l) => NEIGHBOURHOODS[l.nb].name },
    { key: "src", label: "Source", get: (l) => CHANNELS[l.src].name },
    { key: "camp", label: "Campaign", get: (l) => m.ds.campaigns[l.camp]?.name ?? "n/a", render: (l) => <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 190 }}>{m.ds.campaigns[l.camp]?.name ?? "n/a"}</span> },
    { key: "created", label: "First interaction", get: (l) => l.created, render: (l) => rel(l.created) },
    { key: "last", label: "Last contact", get: (l) => { const t = lastContact(l); return t < 0 ? null : t; }, render: (l) => rel(lastContact(l)) },
    { key: "score", label: "Score", num: true, get: (l) => l.score },
    { key: "qual", label: "Qualification", get: (l) => (l.tQual >= 0 ? 1 : 0), render: (l) => (l.tQual >= 0 ? <Pill tone="ok">Qualified</Pill> : l.tFirst >= 0 ? <Pill>Not qualified</Pill> : <Pill tone="amber">Not reached</Pill>) },
    { key: "rep", label: "Rep", get: (l) => (l.rep >= 0 ? REPS[l.rep].name : null) },
    { key: "agent", label: "Agent", get: (l) => { const a = agentOf(l, ops); return a >= 0 ? AGENTS[a].name : null; }, render: (l) => { const a = agentOf(l, ops); return a >= 0 ? AGENTS[a].name : "Unassigned"; } },
    { key: "resp", label: "Response", num: true, get: (l) => responseMinutes(l), render: (l) => mins(responseMinutes(l)) },
    { key: "status", label: "Status", get: (l) => STATUS_LABELS[statusOf(l)], render: (l) => <Pill tone={statusOf(l) === "signed" ? "ok" : statusOf(l) === "lost" ? "alert" : "muted"}>{STATUS_LABELS[statusOf(l)]}</Pill> },
    { key: "next", label: "Next follow-up", get: (l) => nextAction(l, ops.config).due, render: (l) => { const a = nextAction(l, ops.config); return <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 200 }}>{a.label}{a.due != null && <><br /><span className="muted" style={{ fontSize: 12 }}>{rel(a.due)}</span> {isOverdue(l, ops.config) && <Pill tone="alert">Overdue</Pill>}</>}</span>; } },
    { key: "value", label: "Est. value", num: true, get: (l) => l.value, render: (l) => money(l.value) },
    { key: "signed", label: "Signed", get: (l) => (l.tSign >= 0 ? 1 : 0), render: (l) => (l.tSign >= 0 ? "Yes" : "No") },
    { key: "lost", label: "Lost reason", get: (l) => (l.tLost >= 0 ? LOST_REASONS[l.lostReason] : null), render: (l) => (l.tLost >= 0 ? LOST_REASONS[l.lostReason] : "n/a") },
  ];
  const exportCsv = () => download("lead-view.csv", csv([["Lead", "Type", "Neighbourhood", "Source", "Received", "Score", "Rep", "Agent", "Status"], ...rows.map((l) => [l.id, l.bs ? "Seller" : "Buyer", NEIGHBOURHOODS[l.nb].name, CHANNELS[l.src].name, rel(l.created), l.score, l.rep >= 0 ? REPS[l.rep].name : "", agentOf(l, ops) >= 0 ? AGENTS[agentOf(l, ops)].name : "", STATUS_LABELS[statusOf(l)]])]));
  const saveCurrent = () => { if (!name.trim()) return; ops.saveView({ id: "u" + Date.now(), label: name.trim(), custom: true, q: q.trim() || undefined, status: status || undefined, src, minScore: minScore || undefined, bs: controls.bs, nb: controls.nb }); setName(""); };
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead tone="light" art="streets" streets={["detached", "semi", "laneway"]} title="Lead Management Centre" headline={headline} sub="Every enquiry, from first interaction to signed client. Search, filter, save views and open any lead for its full timeline and closed-loop trace." wide={<PipelineLanes lanes={lanes} summary="Leads by current status, widest first stage to signed" />} />
      <Section title="Saved views" sub="Segmented views and your own. The header neighbourhood and Buyer or Seller filters also apply here. The header period does not: this database always holds all 12 months of leads.">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label="Saved views">
          {views.map((v) => <span key={v.id} style={{ display: "inline-flex" }}><button className="chip" aria-pressed={viewId === v.id} onClick={() => { setViewId(v.id); setQ(v.q ?? ""); setStatus(v.status ?? ""); setSrc(v.src ?? null); setMinScore(v.minScore ?? 0); }}>{v.label}</button>{v.custom && <button className="chip" aria-label={`Delete view ${v.label}`} onClick={() => { ops.removeView(v.id); if (viewId === v.id) setViewId("all"); }}><Trash2 size={12} /></button>}</span>)}
        </div>
      </Section>
      <Section title={`${fmt(rows.length)} leads`} sub={`All 12 months, not the header period. Showing ${base.label.toLowerCase()}${controls.nb != null ? ", " + NEIGHBOURHOODS[controls.nb].name : ""}${controls.bs != null ? ", " + (controls.bs ? "sellers" : "buyers") : ""}.`} right={<button className="chip" onClick={exportCsv}><Download size={13} /> Export CSV</button>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ fontSize: 13 }}>Search<br /><input className="chip" style={{ minWidth: 190 }} placeholder="Lead ID, area or source" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label style={{ fontSize: 13 }}>Status<br /><select className="chip" value={status} onChange={(e) => setStatus(e.target.value as Status | "")}><option value="">Any status</option>{(Object.keys(STATUS_LABELS) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>
          <label style={{ fontSize: 13 }}>Source<br /><select className="chip" value={src ?? ""} onChange={(e) => setSrc(e.target.value === "" ? null : Number(e.target.value))}><option value="">Any source</option>{CHANNELS.map((c, i) => <option key={c.id} value={i}>{c.name}</option>)}</select></label>
          <label style={{ fontSize: 13 }}>Minimum score {minScore}<br /><input type="range" min={0} max={90} step={5} value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} /></label>
          <span style={{ display: "inline-flex", gap: 4 }}><input className="chip" aria-label="Name for this view" placeholder="Name this view" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn ghost" onClick={saveCurrent} disabled={!name.trim()}>Save view</button></span>
        </div>
        <SortTable rows={rows} cols={cols} rowKey={(l) => l.i} onRow={setOpen} init={{ key: "created", dir: -1 }} caption="Lead database" />
        <div className="muted" style={{ fontSize: 12.5 }}>Select a row, or press Enter on it, to open the lead profile. The table scrolls sideways on narrow screens. Lead score is a synthetic 0 to 100 intent score.</div>
      </Section>
      {open && <LeadDrawer m={m} lead={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
