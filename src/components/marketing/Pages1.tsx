"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../Providers";
import { COLORS, Section, fmt, money, pct } from "../ui";
import { Gate, PageHead, Pill, SortTable, type Col } from "../leads/common";
import { CampaignSection, ChannelTabs, List, Recommendation, Stat, axis, tip } from "./parts";
import { CH, CHANNELS, NEIGHBOURHOODS } from "@/data/entities";
import { channelTable, select, totals, type Model } from "@/lib/calculations";
import { VISIBILITY_METHOD, auditBacklog, keywordTable, visibility, websiteStats, type AuditItem, type KeywordRow } from "@/lib/marketing";
import { monthKey, monthLabel, monthsBetween } from "@/lib/time";

// ------------------------------------------------------------------ Paid Media
export function PaidMedia() { return <Gate>{(m) => <PaidPage m={m} />}</Gate>; }
function PaidPage({ m }: { m: Model }) {
  const { filter, label } = useApp(); const paid = [CH.paid_search, CH.paid_social, CH.retargeting];
  const rows = useMemo(() => channelTable(m, filter), [m, filter]); const t = totals(paid.map((c) => rows[c]));
  const paidRows = paid.map((c) => ({ id: c, r: rows[c] })).filter((x) => x.r.signed >= 5 && x.r.spend > 0).map((x) => ({ id: x.id, cps: x.r.spend / x.r.signed }));
  const paidName: Record<number, string> = { [CH.paid_search]: "Paid search", [CH.paid_social]: "Paid social", [CH.retargeting]: "Retargeting" };
  const paidBest = [...paidRows].sort((a, b) => a.cps - b.cps)[0]; const paidWorst = [...paidRows].sort((a, b) => b.cps - a.cps)[0];
  const paidHead = paidBest && paidWorst && paidBest.id !== paidWorst.id ? `${paidName[paidBest.id]} signs clients at ${money(paidBest.cps)} each in media spend, against ${money(paidWorst.cps)} for ${paidName[paidWorst.id].toLowerCase()}. *Shift test budget toward the cheaper channel.*` : "Paid media in one view. *Check cost per signed client before adding budget.*";
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="distillery" headline={paidHead} figures={[{ n: money(t.spend), l: "Paid media spend", tag: "synthetic" }, { n: fmt(t.signed), l: "Signed clients from paid" }, { n: t.signed ? money(t.spend / t.signed) : "n/a", l: "Media cost per signed client" }]} title="Paid Media" sub={`Search, paid social and retargeting for ${label.toLowerCase()}. Paid cost per signed client uses media spend only, and fully loaded adds inside sales and shared team cost.`} />
      <div className="grid-kpi">
        <Stat label="Paid media spend" value={money(t.spend)} sub="Search, social and retargeting" />
        <Stat label="Paid leads" value={fmt(t.leads)} sub={`${pct(t.leads ? t.qualified / t.leads : null)} qualified`} />
        <Stat label="Signed clients" value={fmt(t.signed)} sub="From paid leads in the period" />
        <Stat label="Cost per signed client" value={money(t.paidCac)} sub={`Fully loaded ${money(t.fullCac)}`} />
      </div>
      <ChannelTabs m={m} chs={paid} intro="Each paid channel with its own budget tracking, quality and optimization opportunities." />
      <CampaignSection m={m} f={filter} chs={paid} title="Paid campaigns" />
      <Recommendation><div style={{ fontSize: 14 }}>Retargeting and brand search capture demand that other channels created. The Budget Allocation Planner on Channel Overview discounts both, so test any increase before treating it as new demand.</div></Recommendation>
    </div>
  );
}

// ------------------------------------------------------------------ Website
export function Website() { return <Gate>{(m) => <WebPage m={m} />}</Gate>; }
function WebPage({ m }: { m: Model }) {
  const { filter, label } = useApp(); const keys = useMemo(() => monthsBetween(filter.from, filter.to).filter((k) => k <= "2026-12"), [filter]);
  const w = useMemo(() => websiteStats(m, keys), [m, keys]); const audit = useMemo(() => auditBacklog(m, keys), [m, keys]);
  const series = useMemo(() => m.ds.meta.months.filter((k) => k >= "2026-01" && k < "2026-12").map((k) => { const x = websiteStats(m, [k]); return { label: monthLabel(k), organic: x.organic, paid: x.paid, other: Math.max(0, x.sessions - x.organic - x.paid) }; }), [m]);
  const pageRows = useMemo(() => m.ds.pages.map((p, i) => { const set = new Set(keys); const pm = m.ds.pageMonths.filter((r) => r.page === i && set.has(r.month)); const s = pm.reduce((a, r) => a + r.sessions, 0); const fs = pm.reduce((a, r) => a + r.formStarts, 0); const l = m.ds.leads.filter((x) => x.page === i && set.has(monthKey(x.created))).length; return { id: p.id, name: p.name, kind: p.kind, sessions: s, starts: fs, leads: l, conv: s ? l / s : null }; }), [m, keys]);
  const cards: [string, string, string?][] = [["Total sessions", fmt(w.sessions)], ["Organic sessions", fmt(w.organic), pct(w.sessions ? w.organic / w.sessions : null) + " of sessions"], ["Paid sessions", fmt(w.paid), pct(w.sessions ? w.paid / w.sessions : null) + " of sessions"], ["Returning visitors", fmt(w.returning), pct(w.sessions ? w.returning / w.sessions : null) + " of sessions"],
    ["Buyer page conversion", pct(w.buyerConv, 1), "Leads per session"], ["Seller page conversion", pct(w.sellerConv, 1), "Leads per session"], ["Neighbourhood page conversion", pct(w.nbConv, 1), "Leads per session"], ["Consultation bookings", fmt(w.consultations), "Leads from consultation pages"],
    ["Contact form completion", pct(w.formCompletion), `${fmt(w.leads)} leads from ${fmt(w.formStarts)} form starts`], ["Form abandonment", pct(w.abandonment), "Started and not completed"], ["Mobile conversion", pct(w.mobileConv, 1), pct(w.sessions ? w.mobile / w.sessions : null) + " of sessions"], ["Desktop conversion", pct(w.desktopConv, 1)]];
  const webHead = w.mobileConv != null && w.desktopConv != null && w.desktopConv > 0 ? `Mobile visitors enquire at ${pct(w.mobileConv, 1)}, desktop at ${pct(w.desktopConv, 1)}. *${w.mobileConv < w.desktopConv ? "Fix the mobile form first." : "Protect the mobile form."}*` : "The website turns visits into enquiries. *Start with the contact form.*";
  const cols: Col<AuditItem>[] = [
    { key: "page", label: "Page", get: (r) => r.page, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 100 }}>{r.page}</span> },
    { key: "issue", label: "Issue", get: (r) => r.issue, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 150 }}>{r.issue}</span> },
    { key: "opp", label: "Opportunity", get: (r) => r.opportunity, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 150 }}>{r.opportunity}</span> },
    { key: "impact", label: "Business impact", get: (r) => r.impact, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 150 }}>{r.impact}</span> },
    { key: "pri", label: "Priority", get: (r) => ({ High: 0, Medium: 1, Low: 2 })[r.priority], render: (r) => <Pill tone={r.priority === "High" ? "alert" : r.priority === "Medium" ? "amber" : "muted"}>{r.priority}</Pill> },
    { key: "partner", label: "Responsible partner", get: (r) => r.partner, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 90 }}>{r.partner}</span> },
    { key: "status", label: "Status", get: (r) => r.status, render: (r) => <Pill>{r.status}</Pill> },
    { key: "measure", label: "Success measurement", get: (r) => r.measure, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 110 }}>{r.measure}</span> },
  ];
  const pcols: Col<(typeof pageRows)[number]>[] = [
    { key: "name", label: "Page", get: (r) => r.name }, { key: "kind", label: "Type", get: (r) => r.kind.replace("_", " ") }, { key: "s", label: "Sessions", num: true, get: (r) => r.sessions, render: (r) => fmt(r.sessions) },
    { key: "fs", label: "Form starts", num: true, get: (r) => r.starts, render: (r) => fmt(r.starts) }, { key: "l", label: "Leads", num: true, get: (r) => r.leads }, { key: "c", label: "Conversion", num: true, get: (r) => r.conv, render: (r) => (r.sessions < 100 ? <Pill>Small sample</Pill> : pct(r.conv, 1)) },
  ];
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="yorkville" headline={webHead} figures={[{ n: fmt(w.sessions), l: "Sessions", tag: "synthetic" }, { n: pct(w.formCompletion), l: "Form completion" }, { n: pct(w.abandonment), l: "Form abandonment" }]} title="Digital Acquisition Performance" sub={`How the website turns visits into enquiries, for ${label.toLowerCase()}. Mobile and desktop conversion use a modelled split of leads in this synthetic dataset.`} />
      <div className="grid-kpi">{cards.map(([k, v, s]) => <Stat key={k} label={k} value={v} sub={s} />)}</div>
      <div className="grid-2">
        <Section title="Sessions by source and month" sub="Organic, paid and other sessions. Other covers direct, referral and email.">
          <div style={{ height: 260 }} role="img" aria-label="Sessions by source and month"><ResponsiveContainer><BarChart data={series}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={44} tickFormatter={(v) => `${Math.round(v / 1000)}k`} /><Tooltip {...tip} />
            <Bar dataKey="organic" name="Organic" stackId="a" fill={COLORS.olive} stroke="#fff" /><Bar dataKey="paid" name="Paid" stackId="a" fill={COLORS.bronze} stroke="#fff" /><Bar dataKey="other" name="Other" stackId="a" fill="#7F7B70" stroke="#fff" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
          <div className="muted" style={{ fontSize: 12.5 }}>Olive is organic, bronze is paid, grey is other. All sessions are synthetic.</div>
        </Section>
        <Section title="Page conversion" sub="Leads per session by page. Pages under 100 sessions carry a small-sample label."><SortTable rows={pageRows} cols={pcols} rowKey={(r) => r.id} pageSize={8} init={{ key: "c", dir: 1 }} caption="Page conversion" /></Section>
      </div>
      <Section title="Website conversion audit backlog" sub="Prioritized by estimated lead impact. The first three items come from the page data and change with the period. The last two are standing recommendations. Impact figures are illustrative.">
        <SortTable rows={audit} cols={cols} rowKey={(r) => r.page + r.issue} pageSize={10} init={{ key: "pri", dir: 1 }} caption="Conversion audit backlog" />
        <div className="muted" style={{ fontSize: 12.5 }}>Responsible partners are the roles on the Agencies and MarTech page. {"Demonstration mode: rules engine over synthetic data. No live AI processing."}</div>
      </Section>
    </div>
  );
}

// ------------------------------------------------------------------ SEO and AI Search
export function Search() { return <Gate>{(m) => <SearchPage m={m} />}</Gate>; }
function SearchPage({ m }: { m: Model }) {
  const kws = useMemo(() => keywordTable(m), [m]); const vis = useMemo(() => visibility(m), [m]); const [intent, setIntent] = useState("all");
  const shown = kws.filter((k) => intent === "all" || k.intent === intent);
  const cols: Col<KeywordRow>[] = [
    { key: "t", label: "Target keyword", get: (r) => r.text }, { key: "nb", label: "Neighbourhood", get: (r) => NEIGHBOURHOODS[r.nb].name }, { key: "i", label: "Search intent", get: (r) => r.intent },
    { key: "p", label: "Ranking position", num: true, get: (r) => r.position, render: (r) => r.position.toFixed(1) }, { key: "v", label: "Search volume", num: true, get: (r) => r.volume, render: (r) => fmt(r.volume) },
    { key: "o", label: "Organic visits", num: true, get: (r) => r.visits, render: (r) => fmt(r.visits) }, { key: "q", label: "Qualified leads", num: true, get: (r) => r.qualified }, { key: "a", label: "Appointments", num: true, get: (r) => r.appts }, { key: "u", label: "Content URL", get: (r) => r.url },
  ];
  const latest = vis.months.at(-1)!; const prompts = m.ds.aiPrompts.map((p) => { const s = p.snapshots.find((x) => x.month === latest); const hist = p.snapshots.filter((x) => x.mention).length; return { p, s, hist }; });
  const gaps = prompts.filter((x) => x.s && !x.s.mention);
  const byNb = NEIGHBOURHOODS.map((n, i) => { const ks = kws.filter((k) => k.nb === i); return { name: n.name, n: ks.length, avg: ks.length ? ks.reduce((a, k) => a + k.position, 0) / ks.length : null, visits: ks.reduce((a, k) => a + k.visits, 0), q: ks.reduce((a, k) => a + k.qualified, 0) }; }).filter((x) => x.n);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="bloorwest" headline={`${fmt(gaps.length)} of ${fmt(prompts.length)} AI search prompts do not mention the team. *Fix the neighbourhood pages those prompts point to.*`} figures={[{ n: fmt(kws.length), l: "Tracked keywords", tag: "synthetic" }, { n: fmt(kws.reduce((a, k) => a + k.visits, 0)), l: "Organic visits" }, { n: fmt(gaps.length), l: "AI answers with no mention" }]} title="SEO and AI Search" sub="Neighbourhood search visibility and a labelled demonstration of AI search visibility. Keyword rankings, volumes and AI answers are synthetic. No search or AI platform was queried." />
      <Section title="Neighbourhood search performance" sub="Keywords with their rank, volume, visits and the leads and appointments credited to the neighbourhood page. Lead figures are shares of organic leads on the page." right={<div role="group" aria-label="Intent" style={{ display: "flex", gap: 4 }}>{["all", "buyer", "seller", "general"].map((k) => <button key={k} className="chip" aria-pressed={intent === k} onClick={() => setIntent(k)}>{k === "all" ? "All intents" : k[0].toUpperCase() + k.slice(1)}</button>)}</div>}>
        <SortTable rows={shown} cols={cols} rowKey={(r) => r.id} pageSize={12} init={{ key: "o", dir: -1 }} caption="Keyword performance" />
        <h3>By neighbourhood</h3>
        <div style={{ overflowX: "auto" }}><table aria-label="Search by neighbourhood"><thead><tr><th>Neighbourhood</th><th className="num">Keywords tracked</th><th className="num">Average position</th><th className="num">Organic visits</th><th className="num">Qualified leads</th></tr></thead><tbody>{byNb.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.n}</td><td className="num">{r.avg?.toFixed(1)}</td><td className="num">{fmt(r.visits)}</td><td className="num">{r.q}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="AI search visibility, demonstration dataset" sub={`Eight sample prompts, checked monthly. Latest month ${monthLabel(latest)}. This is a labelled demonstration dataset, not data from any AI platform.`}>
        <div className="grid-2">
          <div><div style={{ overflowX: "auto" }}><table aria-label="AI prompt visibility"><thead><tr><th>Prompt</th><th>Brand mentioned</th><th>Source cited</th><th>Neighbourhood named</th><th className="num">Competitors shown</th><th className="num">Referral visits</th></tr></thead>
            <tbody>{prompts.map(({ p, s }) => <tr key={p.id}><td style={{ whiteSpace: "normal", minWidth: 200 }}>{p.text}</td><td>{s?.mention ? <Pill tone="ok">Yes</Pill> : <Pill tone="amber">No</Pill>}</td><td>{s?.cited ? <Pill tone="ok">Yes</Pill> : <Pill>No</Pill>}</td><td>{s?.neighbourhood ? "Yes" : "No"}</td><td className="num">{s?.competitors ?? "n/a"}</td><td className="num">{p.referralVisits}</td></tr>)}</tbody></table></div></div>
          <div className="card"><h3>Visibility score by month</h3>
            <div style={{ height: 200 }} role="img" aria-label="AI visibility score by month"><ResponsiveContainer><LineChart data={vis.series.map((s) => ({ label: monthLabel(s.month), score: s.score == null ? null : Math.round(s.score) }))}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...axis} width={30} domain={[0, 100]} /><Tooltip {...tip} /><Line dataKey="score" name="Score" stroke={COLORS.ink} strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
            <div className="muted" style={{ fontSize: 12.5 }}>{VISIBILITY_METHOD}</div></div>
        </div>
        <Recommendation><div style={{ fontWeight: 600 }}>Content opportunities</div>
          <List items={gaps.map(({ p }) => <span key={p.id}>Not mentioned for &ldquo;{p.text}&rdquo;. Publish a {NEIGHBOURHOODS[p.nb].name} guide that answers it directly, with local sale results and a named agent.</span>)} empty="The brand is mentioned for every sample prompt this month." /></Recommendation>
      </Section>
    </div>
  );
}
