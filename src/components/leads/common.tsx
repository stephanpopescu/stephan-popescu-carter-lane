"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useApp } from "../Providers";
import { Hero, HUB_NAME, hubOf, type HeroProps } from "../Hero";
import { useOps } from "../OpsProvider";
import { COLORS, fmt, money } from "../ui";
import { AGENTS, CHANNELS, FEEDBACK_REASONS, LOST_REASONS, NEIGHBOURHOODS, REPS } from "@/data/entities";
import { STATUS_LABELS, responseMinutes, statusOf, type Model } from "@/lib/calculations";
import { agentLoads, agentOf, isOverdue, lastContact, nextAction, prospectName, repeatShare, routeScores } from "@/lib/leadops";
import { timeline, fmtStamp } from "@/data/views";
import type { Lead } from "@/data/types";
import { CUTOFF } from "@/lib/time";

export function Gate({ children }: { children: (m: Model) => React.ReactNode }) {
  const { model, error } = useApp();
  if (error) return <div className="card" role="alert">{error}. Refresh the page to try again.</div>;
  if (!model) return <div className="card" aria-busy="true" style={{ minHeight: "120vh" }}>Loading the demonstration dataset…</div>;
  return <>{children(model)}</>;
}
/** Page hero. `headline` is the finding-then-action line (use *asterisks* for the italic phrase). Without it the page title is the headline. */
export function PageHead({ title, sub, headline, ...rest }: { title: string; sub: string; headline?: string } & Omit<HeroProps, "title" | "lede" | "eyebrow">) {
  const hub = HUB_NAME[hubOf(usePathname() || "/")];
  return <Hero {...rest} eyebrow={headline ? `${hub} / ${title}` : hub} title={headline ?? title} lede={<>{sub} <span className="hero-note">All records are anonymized and synthetic.</span></>} />;
}
export const Pill = ({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "alert" | "ok" | "amber" }) => {
  const c = { muted: [COLORS.muted, "var(--color-stone)"], alert: ["#9B3B2E", "#F6E4E0"], ok: ["#3A4A3F", "#E3EAE4"], amber: ["#7A4F00", "#F6EBD2"] }[tone];
  return <span style={{ fontSize: 12, fontWeight: 600, color: c[0], background: c[1], borderRadius: 5, padding: "2px 7px", whiteSpace: "nowrap" }}>{children}</span>;
};

export interface Col<T> { key: string; label: string; num?: boolean; get: (r: T) => string | number | null; render?: (r: T) => React.ReactNode; width?: number }
export function SortTable<T>({ rows, cols, pageSize = 25, onRow, init, rowKey, caption }: { rows: T[]; cols: Col<T>[]; pageSize?: number; onRow?: (r: T) => void; init?: { key: string; dir: 1 | -1 }; rowKey: (r: T) => string | number; caption: string }) {
  const [sort, setSort] = useState(init ?? { key: cols[0].key, dir: 1 as 1 | -1 }); const [page, setPage] = useState(0);
  const sorted = useMemo(() => { const c = cols.find((x) => x.key === sort.key)!; return [...rows].sort((a, b) => { const x = c.get(a), y = c.get(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; }); }, [rows, cols, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize)); const p = Math.min(page, pages - 1); const view = sorted.slice(p * pageSize, (p + 1) * pageSize);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ overflowX: "auto" }}>
        <table aria-label={caption}>
          <thead><tr>{cols.map((c) => <th key={c.key} className={c.num ? "num" : ""} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}><button style={{ background: "none", border: 0, padding: 0, fontWeight: 600, color: "inherit", fontSize: "inherit" }} onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : 1 }))}>{c.label || <span className="sr-only">Column</span>}{sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>)}</tr></thead>
          <tbody>{view.map((r) => (
            <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} style={{ cursor: onRow ? "pointer" : undefined }} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === "Enter") onRow(r); } : undefined}>
              {cols.map((c) => <td key={c.key} className={c.num ? "num" : ""}>{c.render ? c.render(r) : c.get(r) ?? "n/a"}</td>)}
            </tr>))}
            {view.length === 0 && <tr><td colSpan={cols.length} className="muted">No records match.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
        <button className="chip" onClick={() => setPage(Math.max(0, p - 1))} disabled={p === 0} aria-label="Previous page"><ChevronLeft size={14} /></button>
        <span>Page {p + 1} of {pages} · {fmt(rows.length)} records</span>
        <button className="chip" onClick={() => setPage(Math.min(pages - 1, p + 1))} disabled={p >= pages - 1} aria-label="Next page"><ChevronRight size={14} /></button>
      </div>
    </div>
  );
}
export const csv = (rows: (string | number | null)[][]) => rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
export function download(name: string, text: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); URL.revokeObjectURL(a.href); }
export const rel = (t: number | null | undefined) => (t == null || t < 0 ? "n/a" : fmtStamp(t).slice(0, 16));
export const mins = (x: number | null | undefined) => (x == null ? "n/a" : x < 120 ? `${Math.round(x)} min` : x < 2880 ? `${(x / 60).toFixed(1)} h` : `${(x / 1440).toFixed(1)} d`);

/** Lead profile: complete activity timeline, closed-loop chain, routing history, reassignment and agent feedback. */
export function LeadDrawer({ m, lead, onClose }: { m: Model; lead: Lead; onClose: () => void }) {
  const ops = useOps(); const ref = useRef<HTMLButtonElement>(null); const closeRef = useRef(onClose); useEffect(() => { closeRef.current = onClose; });
  useEffect(() => { const opener = document.activeElement as HTMLElement | null; return () => opener?.focus?.(); }, []);
  useEffect(() => { ref.current?.focus(); const k = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  const l = lead; const status = statusOf(l); const agent = agentOf(l, ops); const na = nextAction(l, ops.config);
  const tl = useMemo(() => timeline(m, l), [m, l]);
  const recs = useMemo(() => routeScores(l, ops.config, agentLoads(m, ops), repeatShare(m)).slice(0, 5), [m, l, ops]);
  const camp = m.ds.campaigns[l.camp]; const sub = ops.feedback.find((f) => f.lead === l.i);
  const [q, setQ] = useState(4); const [o, setO] = useState<0 | 1 | 2>(0); const [r, setR] = useState(0); const [to, setTo] = useState<number>(recs[0]?.agent ?? 0);
  const chain: [string, string, boolean][] = [
    ["Marketing source", `${CHANNELS[l.src].name}${camp ? `, ${camp.name}` : ""}`, true],
    ["Lead captured", rel(l.created), true],
    ["Inside sales contact", l.tFirst >= 0 ? `${rel(l.tFirst)} by ${REPS[l.rep].name}, ${mins(responseMinutes(l))} to respond` : "Not yet contacted", l.tFirst >= 0],
    ["Qualification", l.tQual >= 0 ? rel(l.tQual) : "Not qualified", l.tQual >= 0],
    ["Agent assignment", agent >= 0 ? `${AGENTS[agent].name}${ops.reassign[l.i] != null ? " (reassigned)" : ""}, ${rel(l.tAssign)}` : "Not assigned", agent >= 0],
    ["Appointment", l.tBook >= 0 ? `${l.held === 1 ? "Held" : l.held === 0 ? "Not held" : "Scheduled"} ${rel(l.apptAt)}` : "None", l.held === 1],
    ["Agent feedback", sub ? `Submitted: quality ${sub.quality} of 5` : l.fbQ > 0 ? `Quality ${l.fbQ} of 5, ${l.fbOutcome >= 0 ? ["Signed", "Nurture", "Lost"][l.fbOutcome] : "outcome pending"}` : "None yet", l.fbQ > 0 || !!sub],
    ["Signed client", l.tSign >= 0 ? rel(l.tSign) : "Not signed", l.tSign >= 0],
    ["Closed transaction", l.tClose >= 0 ? `${rel(l.tClose)}, commission ${money(l.commission)}` : "Not closed", l.tClose >= 0],
    ["Referral or repeat business", l.tClose >= 0 ? "Eligible for a referral request" : "After closing", false],
  ];
  return (
    <div role="dialog" aria-modal="true" aria-label={`Lead ${l.id}`} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(38,40,36,0.35)", display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} style={{ width: "min(560px, 100%)", background: "var(--color-ivory)", height: "100%", overflowY: "auto", padding: 20, display: "grid", gap: 14, alignContent: "start" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <div><div className="eyebrow">{l.id} · {l.bs ? "Seller" : "Buyer"} · {NEIGHBOURHOODS[l.nb].name}</div><h2 style={{ marginTop: 4 }}>{prospectName(l)}</h2><div className="muted" style={{ fontSize: 13 }}>Anonymized demonstration record. No personal information.</div></div>
          <button ref={ref} className="chip" aria-label="Close profile" onClick={onClose}><X size={14} /></button>
        </div>
        <div className="card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 14px", fontSize: 13.5 }}>
          <div><span className="muted">Status</span><br /><strong>{STATUS_LABELS[status]}</strong></div><div><span className="muted">Lead score</span><br /><strong>{l.score}</strong> of 100</div>
          <div><span className="muted">Inside sales rep</span><br />{l.rep >= 0 ? REPS[l.rep].name : "n/a"}</div><div><span className="muted">Agent</span><br />{agent >= 0 ? AGENTS[agent].name : "Unassigned"}</div>
          <div><span className="muted">Last contact</span><br />{rel(lastContact(l))}</div><div><span className="muted">Estimated opportunity</span><br />{money(l.value)} expected commission</div>
          <div style={{ gridColumn: "1 / -1" }}><span className="muted">Next action</span><br /><strong>{na.label}</strong>{na.due != null && <> · due {rel(na.due)} {ops.done[l.i] != null ? <Pill tone="ok">Marked done</Pill> : isOverdue(l, ops.config) && <Pill tone="alert">Overdue</Pill>}</>}</div>
          {l.tLost >= 0 && <div style={{ gridColumn: "1 / -1" }}><span className="muted">Lost-lead reason</span><br />{LOST_REASONS[l.lostReason]}</div>}
          {l.tReject >= 0 && <div style={{ gridColumn: "1 / -1" }}><span className="muted">Agent declined</span><br />{["Not ready to proceed", "Price expectations", "Outside agent specialty", "Capacity", "Chose another agent"][l.rejectReason]}</div>}
        </div>
        <div className="card"><h3>Closed-loop trace</h3>
          <ol style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 4 }}>{chain.map(([a, b, ok]) => <li key={a} style={{ display: "grid", gridTemplateColumns: "14px 1fr", gap: 8, fontSize: 13.5 }}><span aria-hidden style={{ width: 10, height: 10, borderRadius: 10, marginTop: 6, background: ok ? COLORS.olive : "var(--color-stone)", border: ok ? 0 : "1px solid var(--line)" }} /><span><strong>{a}</strong><span className="muted"> {ok ? "reached" : "not reached"}</span><br />{b}</span></li>)}</ol>
        </div>
        <div className="card"><h3>Activity timeline</h3>
          <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 4, fontSize: 13.5 }} tabIndex={0} aria-label="Activity timeline">{tl.map((e, i) => <li key={i} style={{ display: "grid", gridTemplateColumns: "118px 1fr", gap: 8, borderBottom: "1px solid var(--line)", padding: "3px 0" }}><span className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>{rel(e.t)}</span><span>{e.label}</span></li>)}</ul>
        </div>
        <div className="card" style={{ display: "grid", gap: 8 }}><h3>Routing and reassignment</h3>
          <div style={{ fontSize: 13 }}>Recommended agents under the current rules. Open slots count active opportunities after a booked appointment.</div>
          <table><thead><tr><th>Agent</th><th className="num">Score</th><th>Why</th></tr></thead><tbody>{recs.map((r) => <tr key={r.agent}><td>{AGENTS[r.agent].name}</td><td className="num">{r.score.toFixed(1)}</td><td style={{ whiteSpace: "normal" }}>{r.reasons.join(", ")}</td></tr>)}</tbody></table>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><label><span className="sr-only">Reassign to</span><select className="chip" value={to} onChange={(e) => setTo(Number(e.target.value))}>{AGENTS.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}</select></label>
            <button className="btn" disabled={to === agent} onClick={() => ops.reassignLead(l.i, agent, to, "Manual reassignment from the lead profile")}>Reassign lead</button>
            <button className="btn ghost" onClick={() => ops.markDone(l.i)} disabled={ops.done[l.i] != null}>{ops.done[l.i] != null ? "Follow-up marked done" : "Mark follow-up done"}</button></div>
          {ops.routingLog.filter((x) => x.lead === l.i).map((x, i) => <div key={i} style={{ fontSize: 12.5 }}>Reassigned {x.from >= 0 ? AGENTS[x.from].name : "unassigned"} to {AGENTS[x.to].name}. {x.why}.</div>)}
          <div className="muted" style={{ fontSize: 12 }}>Reassignment is a demonstration action. It changes this page&apos;s view only and nothing is sent.</div>
        </div>
        {l.held === 1 && (
          <div className="card" style={{ display: "grid", gap: 8 }}><h3>Agent feedback</h3>
            {sub ? <div style={{ fontSize: 13.5 }}>Submitted: quality {sub.quality} of 5, {["signed", "nurture", "lost"][sub.outcome]}, reason {FEEDBACK_REASONS[sub.reason]}. This is now counted in channel quality.</div> : null}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <label style={{ fontSize: 13 }}>Lead quality <select className="chip" value={q} onChange={(e) => setQ(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
              <label style={{ fontSize: 13 }}>Outcome <select className="chip" value={o} onChange={(e) => setO(Number(e.target.value) as 0 | 1 | 2)}><option value={0}>Signed</option><option value={1}>Nurture</option><option value={2}>Lost</option></select></label>
              <label style={{ fontSize: 13 }}>Reason <select className="chip" value={r} onChange={(e) => setR(Number(e.target.value))}>{FEEDBACK_REASONS.map((x, i) => <option key={x} value={i}>{x}</option>)}</select></label>
              <button className="btn" onClick={() => ops.submitFeedback({ lead: l.i, quality: q, outcome: o, reason: r })}>Submit feedback</button>
            </div>
          </div>)}
        <div className="muted" style={{ fontSize: 12 }}>As of {fmtStamp(CUTOFF).slice(0, 10)}. Synthetic data.</div>
      </aside>
    </div>
  );
}
