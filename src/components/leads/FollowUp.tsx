"use client";
import { useMemo, useState } from "react";
import { useOps } from "../OpsProvider";
import { DecisionQueue } from "../SimProvider";
import { Section, fmt, pct } from "../ui";
import { Gate, LeadDrawer, PageHead, Pill, SortTable, mins, rel, type Col } from "./common";
import { AGENTS, NEIGHBOURHOODS, REPS } from "@/data/entities";
import { STATUS_LABELS, responseMinutes, statusOf, type Model } from "@/lib/calculations";
import { QUEUE_KINDS, QUEUE_LABELS, WORK_WINDOW_DAYS, agentOf, isOverdue, lastContact, nextAction, prospectName, queueKinds, slaFor, type QueueKind } from "@/lib/leadops";
import { CUTOFF, DAY } from "@/lib/time";
import type { Lead } from "@/data/types";

export function FollowUp() { return <Gate>{(m) => <Page m={m} />}</Gate>; }

function Page({ m }: { m: Model }) {
  const ops = useOps(); const c = ops.config; const [kind, setKind] = useState<QueueKind>("awaiting"); const [open, setOpen] = useState<Lead | null>(null);
  const kinds = useMemo(() => { const out = new Map<number, QueueKind[]>(); for (const l of m.ds.leads) { if (ops.done[l.i] != null) continue; const k = queueKinds(l, c); if (k.length) out.set(l.i, k); } return out; }, [m, c, ops.done]);
  const counts = QUEUE_KINDS.map((k) => [...kinds.values()].filter((v) => v.includes(k)).length);
  const rows = useMemo(() => m.ds.leads.filter((l) => kinds.get(l.i)?.includes(kind)), [m, kinds, kind]);
  const recent = m.ds.leads.filter((l) => CUTOFF - l.created < 30 * DAY && l.tFirst >= 0);
  const within = recent.length ? recent.filter((l) => (responseMinutes(l) ?? Infinity) <= slaFor(l, c)).length / recent.length : null;
  const owner = (l: Lead) => { const s = statusOf(l); if (["handed_to_agent", "appointment_held"].includes(s) && agentOf(l, ops) >= 0) return AGENTS[agentOf(l, ops)].name; return l.rep >= 0 ? REPS[l.rep].name : "Unassigned"; };
  const cols: Col<Lead>[] = [
    { key: "id", label: "Lead", get: (l) => l.id, render: (l) => <span style={{ whiteSpace: "nowrap" }}><strong>{l.id}</strong><br /><span className="muted" style={{ fontSize: 12 }}>{prospectName(l)}</span></span> },
    { key: "t", label: "Type", get: (l) => l.bs, render: (l) => (l.bs ? "Seller" : "Buyer") }, { key: "nb", label: "Neighbourhood", get: (l) => NEIGHBOURHOODS[l.nb].name },
    { key: "score", label: "Score", num: true, get: (l) => l.score },
    { key: "owner", label: "Owner", get: owner },
    { key: "status", label: "Status", get: (l) => STATUS_LABELS[statusOf(l)] },
    { key: "hist", label: "Contact history", get: (l) => l.attempts, render: (l) => <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 170 }}>{l.attempts} {l.attempts === 1 ? "attempt" : "attempts"}<br /><span className="muted" style={{ fontSize: 12 }}>last {rel(lastContact(l))}</span></span> },
    { key: "next", label: "Next action", get: (l) => nextAction(l, c).label, render: (l) => <span style={{ whiteSpace: "normal", display: "inline-block", maxWidth: 210 }}>{nextAction(l, c).label}</span> },
    { key: "due", label: "Deadline", get: (l) => nextAction(l, c).due, render: (l) => { const d = nextAction(l, c).due; return <span>{rel(d)} {d != null && d < CUTOFF && <Pill tone="alert">{mins(CUTOFF - d)} late</Pill>}</span>; } },
    { key: "sla", label: "SLA", get: (l) => slaFor(l, c), render: (l) => `${slaFor(l, c)} min` },
    { key: "act", label: "", get: () => null, render: (l) => <button className="chip" onClick={(e) => { e.stopPropagation(); ops.markDone(l.i); }}>Mark done</button> },
  ];
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="roncesvalles" headline={`${fmt(kinds.size)} leads have an open follow-up task, and ${fmt(counts[QUEUE_KINDS.indexOf("overdue" as QueueKind)] ?? 0)} are due now. *Start with the oldest deadline.*`} figures={[{ n: fmt(kinds.size), l: "Leads with an open task", tag: "synthetic" }, { n: pct(within), l: "First contact within target, 30 days" }, { n: fmt(rows.length), l: "In the list below" }]} title="Follow-up Queue" sub="The daily work list for inside sales and agents. Each list shows the owner, contact history, next action and deadline. Response-time targets are configurable." />
      <div className="grid-2">
        <Section title="Response-time targets" sub="A configurable operating target, not a universal standard. Changes apply to every list and to the lead profiles.">
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <label style={{ fontSize: 13.5 }}>Standard leads: {c.slaStandardMin} min<br /><input type="range" min={5} max={120} step={5} value={c.slaStandardMin} onChange={(e) => ops.setConfig({ slaStandardMin: Number(e.target.value) })} /></label>
            <label style={{ fontSize: 13.5 }}>High-intent leads: {c.slaHighIntentMin} min<br /><input type="range" min={2} max={60} step={1} value={c.slaHighIntentMin} onChange={(e) => ops.setConfig({ slaHighIntentMin: Number(e.target.value) })} /></label>
            <label style={{ fontSize: 13.5 }}>High intent means score of {c.highIntentScore} or more<br /><input type="range" min={50} max={90} step={5} value={c.highIntentScore} onChange={(e) => ops.setConfig({ highIntentScore: Number(e.target.value) })} /></label>
          </div>
          <div style={{ fontSize: 14 }}>Last 30 days: <strong>{pct(within)}</strong> of contacted leads were reached within their target on the business clock (08:00 to 20:00). After-hours leads count from the next opening.</div>
        </Section>
        <DecisionQueue agents={["SLA rescue agent", "Nurture agent", "Dormant reactivation agent"]} title="Follow-up decisions waiting for approval" />
      </div>
      <Section title="Work queue" sub={`Leads created in the last ${WORK_WINDOW_DAYS} days. A lead can sit in more than one list.`}>
        <div role="group" aria-label="Queue lists" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {QUEUE_KINDS.map((k, i) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{QUEUE_LABELS[k]} <strong>{fmt(counts[i])}</strong></button>)}
        </div>
        <SortTable rows={rows} cols={cols} rowKey={(l) => l.i} onRow={setOpen} init={{ key: "due", dir: 1 }} caption={QUEUE_LABELS[kind]} />
        <div className="muted" style={{ fontSize: 12.5 }}>Mark done removes a lead from every list in this browser. Nothing is sent to a prospect.</div>
      </Section>
      {open && <LeadDrawer m={m} lead={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
