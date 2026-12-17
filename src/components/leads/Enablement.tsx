"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useOps } from "../OpsProvider";
import { Section, fmt, money, pct } from "../ui";
import { Gate, LeadDrawer, PageHead, Pill, csv, download, mins, rel } from "./common";
import { AGENTS, CHANNELS, FEEDBACK_REASONS, NEIGHBOURHOODS } from "@/data/entities";
import { STATUS_LABELS, counts, statusOf, type Model } from "@/lib/calculations";
import { agentOf, isOverdue, nextAction, prospectName } from "@/lib/leadops";
import { pageStats } from "@/engine/scenarios";
import { MIN_SAMPLE } from "@/lib/stats";
import { CUTOFF, DAY, monthKey } from "@/lib/time";
import type { Lead } from "@/data/types";

export function Enablement() { return <Gate>{(m) => <Page m={m} />}</Gate>; }
const KINDS = ["Seller valuation report", "Neighbourhood market update", "Open house flyer", "Past-client email", "Landing page change", "Mail drop for a street"];

function Page({ m }: { m: Model }) {
  const ops = useOps(); const [sel, setSel] = useState(6); const [open, setOpen] = useState<Lead | null>(null);
  const [kind, setKind] = useState(KINDS[0]); const [note, setNote] = useState(""); const a = AGENTS[sel];
  const terr = useMemo(() => new Set(a.nbs), [a]);
  const mine = useMemo(() => m.ds.leads.filter((l) => agentOf(l, ops) === sel), [m, ops, sel]);
  const recent = useMemo(() => m.ds.leads.filter((l) => terr.has(l.nb) && CUTOFF - l.created < 90 * DAY), [m, terr]);
  const intel = a.nbs.map((n) => {
    const ls = recent.filter((l) => l.nb === n); const c = counts(ls); const months = m.ds.meta.months.filter((k) => k < "2026-12");
    const dem = (ks: string[]) => m.ds.searchMonths.filter((s) => s.nb === n && ks.includes(s.month)).reduce((t, s) => t + s.demand, 0);
    const g = dem(months.slice(-3)) / Math.max(1, dem(months.slice(-6, -3))) - 1;
    return { n, name: NEIGHBOURHOODS[n].name, leads: ls.length, buyers: ls.filter((l) => l.bs === 0).length, sellers: ls.filter((l) => l.bs === 1).length, signed: c.signed, price: NEIGHBOURHOODS[n].medianPrice, g };
  });
  const campaigns = useMemo(() => {
    const mp = new Map<number, { n: number; q: number; s: number }>();
    for (const l of m.ds.leads.filter((x) => terr.has(x.nb) && CUTOFF - x.created > 90 * DAY)) { const c = mp.get(l.camp) ?? { n: 0, q: 0, s: 0 }; c.n++; if (l.tQual >= 0) c.q++; if (l.tSign >= 0) c.s++; mp.set(l.camp, c); }
    return [...mp.entries()].filter(([, v]) => v.n >= MIN_SAMPLE).map(([k, v]) => ({ name: m.ds.campaigns[k]?.name ?? "n/a", ch: CHANNELS[m.ds.campaigns[k]?.ch ?? 0].name, ...v })).sort((x, y) => y.s / y.n - x.s / x.n).slice(0, 5);
  }, [m, terr]);
  const prospects = useMemo(() => mine.filter((l) => l.bs === 1 && l.tQual >= 0 && !["signed", "lost", "nurture"].includes(statusOf(l)) && CUTOFF - l.created < 120 * DAY).sort((x, y) => y.score - x.score).slice(0, 8), [mine]);
  const follow = useMemo(() => mine.filter((l) => isOverdue(l, ops.config) && CUTOFF - l.created < 120 * DAY && ops.done[l.i] == null && statusOf(l) !== "nurture" && CUTOFF - (nextAction(l, ops.config).due ?? CUTOFF) < 30 * DAY).sort((x, y) => (nextAction(x, ops.config).due ?? 0) - (nextAction(y, ops.config).due ?? 0)).slice(0, 6), [mine, ops]);
  const pages = useMemo(() => pageStats(m).filter((p) => p.kind === "neighbourhood" && terr.has(p.nb)), [m, terr]);
  const held = mine.filter((l) => l.held === 1); const fq = held.filter((l) => l.fbQ > 0);
  const netQ = (() => { const hs = m.ds.leads.filter((l) => l.held === 1 && l.fbQ > 0); return hs.reduce((s, l) => s + l.fbQ, 0) / Math.max(1, hs.length); })();
  const myQ = fq.length ? fq.reduce((s, l) => s + l.fbQ, 0) / fq.length : null;
  const declines = mine.filter((l) => l.tReject >= 0).length; const reasons: Record<string, number> = {};
  for (const l of held) if (l.fbReason >= 0 && l.fbOutcome > 0) reasons[FEEDBACK_REASONS[l.fbReason]] = (reasons[FEEDBACK_REASONS[l.fbReason]] ?? 0) + 1;
  const myRequests = ops.assetRequests.filter((r) => r.agent === sel);
  const exportReport = () => download(`agent-lead-report-${a.id}.csv`, csv([["Lead", "Type", "Neighbourhood", "Source", "Received", "Score", "Status", "Next action"], ...mine.filter((l) => CUTOFF - l.created < 90 * DAY).map((l) => [l.id, l.bs ? "Seller" : "Buyer", NEIGHBOURHOODS[l.nb].name, CHANNELS[l.src].name, rel(l.created), l.score, STATUS_LABELS[statusOf(l)], nextAction(l, ops.config).label])]));
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="cabbagetown" headline={`${a.name} has ${fmt(follow.length)} overdue follow-ups and ${fmt(prospects.length)} seller prospects to call. *Hand them the list before the next open house.*`} figures={[{ n: fmt(mine.filter((l) => CUTOFF - l.created < 90 * DAY).length), l: "Leads, last 90 days", tag: "synthetic" }, { n: fmt(held.length), l: "Appointments held" }, { n: fmt(declines), l: "Leads declined" }]} title="Agent Sales Enablement" sub="Marketing as a growth partner to the agent network. Pick an agent to see the intelligence, prospects and follow-up marketing can hand them." />
      <Section title="Agent" sub="The same data the Agent Opportunity Planner uses.">
        <label style={{ fontSize: 13.5 }}>Agent <select className="chip" value={sel} onChange={(e) => setSel(Number(e.target.value))}>{AGENTS.map((x, i) => <option key={x.id} value={i}>{x.name}</option>)}</select></label>
        <div style={{ fontSize: 14 }}>{a.specialty === "both" ? "Buyer and seller" : a.specialty === "seller" ? "Seller" : "Buyer"} focus in {a.nbs.map((n) => NEIGHBOURHOODS[n].name).join(" and ")}. {fmt(mine.length)} leads over twelve months.</div>
      </Section>
      <Section title="Neighbourhood intelligence and local market update" sub="The last 90 days in the agent's territory. Median prices and search demand are synthetic.">
        <div style={{ overflowX: "auto" }}><table><thead><tr><th>Neighbourhood</th><th className="num">Leads, 90 days</th><th className="num">Buyer leads</th><th className="num">Seller leads</th><th className="num">Signed</th><th className="num">Median home price</th><th className="num">Search demand, 3 months vs prior</th></tr></thead>
          <tbody>{intel.map((r) => <tr key={r.n}><td>{r.name}</td><td className="num">{fmt(r.leads)}</td><td className="num">{fmt(r.buyers)}</td><td className="num">{fmt(r.sellers)}</td><td className="num">{fmt(r.signed)}</td><td className="num">{money(r.price)}</td><td className="num">{r.g >= 0 ? "+" : ""}{pct(r.g, 0)}</td></tr>)}</tbody></table></div>
        <div className="card" style={{ background: "#FBFAF7", fontSize: 14 }}><div className="eyebrow">Draft market update for the agent to adapt</div>
          {intel.map((r) => <p key={r.n} style={{ margin: "6px 0" }}>{r.name}: {r.leads} new enquiries in 90 days, {pct(r.leads ? r.sellers / r.leads : 0)} from sellers. Online search interest is {r.g >= 0.05 ? "rising" : r.g <= -0.05 ? "easing" : "steady"} ({r.g >= 0 ? "+" : ""}{pct(r.g, 0)} over the prior three months). Illustrative figures only.</p>)}</div>
      </Section>
      <div className="grid-2">
        <Section title="Campaign insights" sub="Campaigns in the agent's territory ranked by share of leads that signed, from leads older than 90 days.">
          <table><thead><tr><th>Campaign</th><th>Channel</th><th className="num">Leads</th><th className="num">Qualified</th><th className="num">Signed</th></tr></thead><tbody>{campaigns.map((c) => <tr key={c.name}><td style={{ whiteSpace: "normal" }}>{c.name}</td><td>{c.ch}</td><td className="num">{c.n}</td><td className="num">{pct(c.q / c.n)}</td><td className="num">{pct(c.s / c.n)}</td></tr>)}{campaigns.length === 0 && <tr><td className="muted" colSpan={5}>No campaign has {MIN_SAMPLE} or more leads here.</td></tr>}</tbody></table>
        </Section>
        <Section title="Agent feedback on lead quality" sub="What this agent reported after appointments, against the network.">
          <div style={{ fontSize: 14 }}>Average quality <strong>{myQ == null ? "n/a" : myQ.toFixed(2)}</strong> of 5 from {fq.length} ratings, against {netQ.toFixed(2)} across the network. {declines} opportunities declined.</div>
          <table><tbody>{Object.entries(reasons).sort((x, y) => y[1] - x[1]).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v}</td></tr>)}{Object.keys(reasons).length === 0 && <tr><td className="muted">No nurture or lost outcomes recorded yet.</td></tr>}</tbody></table>
          <div className="muted" style={{ fontSize: 12.5 }}>Reasons shown are for appointments that did not sign. Submit new feedback on the Inside Sales page.</div>
        </Section>
      </div>
      <Section title="Seller lead summary and prospect profiles" sub="Highest-intent open seller leads assigned to the agent. Select a prospect for the full timeline. Records are anonymized." right={<button className="chip" onClick={exportReport}><Download size={13} /> Agent lead report (CSV)</button>}>
        <table><thead><tr><th>Prospect</th><th>Neighbourhood</th><th className="num">Score</th><th>Status</th><th>Next action</th><th className="num">Est. commission</th></tr></thead><tbody>{prospects.map((l) => <tr key={l.i} onClick={() => setOpen(l)} onKeyDown={(e) => e.key === "Enter" && setOpen(l)} tabIndex={0} style={{ cursor: "pointer" }}><td>{prospectName(l)}</td><td>{NEIGHBOURHOODS[l.nb].name}</td><td className="num">{l.score}</td><td><Pill>{STATUS_LABELS[statusOf(l)]}</Pill></td><td style={{ whiteSpace: "normal" }}>{nextAction(l, ops.config).label}</td><td className="num">{money(l.value)}</td></tr>)}{prospects.length === 0 && <tr><td className="muted" colSpan={6}>No open seller leads right now.</td></tr>}</tbody></table>
        <div className="muted" style={{ fontSize: 12.5 }}>Buyer property requirements such as price range or bedrooms are not collected in this dataset, so no buyer requirement profile is shown.</div>
      </Section>
      <div className="grid-2">
        <Section title="Personalized follow-up recommendations" sub="The agent's leads that went overdue in the last 30 days, oldest deadline first. Nurture check-ins are left out.">
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14 }}>{follow.map((l) => <li key={l.i}><button className="chip" onClick={() => setOpen(l)}>{l.id}</button> {nextAction(l, ops.config).label}, due {rel(nextAction(l, ops.config).due)} ({mins(CUTOFF - (nextAction(l, ops.config).due ?? CUTOFF))} late). Recommendation only.</li>)}{follow.length === 0 && <li className="muted">Nothing overdue.</li>}</ul>
        </Section>
        <Section title="Landing-page and campaign opportunities" sub="Neighbourhood pages in the territory, with traffic and enquiry conversion over twelve months.">
          <table><thead><tr><th>Page</th><th className="num">Sessions</th><th className="num">Enquiries</th><th className="num">Conversion</th></tr></thead><tbody>{pages.map((p) => <tr key={p.id}><td>{NEIGHBOURHOODS[p.nb].name}</td><td className="num">{fmt(p.sessions)}</td><td className="num">{fmt(p.leads)}</td><td className="num">{pct(p.conv, 1)}</td></tr>)}</tbody></table>
        </Section>
      </div>
      <Section title="Marketing asset requests" sub="Agents ask marketing for material. Requests are stored in this browser and nothing is sent.">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ fontSize: 13 }}>Request<br /><select className="chip" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label style={{ fontSize: 13 }}>Note<br /><input className="chip" style={{ minWidth: 240 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Street, timing or audience" /></label>
          <button className="btn" onClick={() => { ops.requestAsset(sel, kind, note); setNote(""); }}>Request for {a.name}</button>
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>{myRequests.map((r, i) => <li key={i}>{r.kind}{r.note ? `: ${r.note}` : ""}. Requested.</li>)}{myRequests.length === 0 && <li className="muted">No requests for this agent yet.</li>}</ul>
      </Section>
      <div className="muted" style={{ fontSize: 12.5 }}>Demonstration mode: rules engine over synthetic data. No live AI processing. Every item on this page is a recommendation and nothing is sent.</div>
      {open && <LeadDrawer m={m} lead={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
