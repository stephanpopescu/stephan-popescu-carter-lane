"use client";
import { Fragment, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight } from "lucide-react";
import { useApp } from "../Providers";
import { useOps } from "../OpsProvider";
import { COLORS, Section, fmt, money, pct } from "../ui";
import { Gate, PageHead, Pill, SortTable, type Col } from "../leads/common";
import { CampaignSection, ChannelTabs, List, Recommendation, Stat, axis, tip } from "./parts";
import { CH, CHANNELS, NEIGHBOURHOODS } from "@/data/entities";
import { counts, select, type Model } from "@/lib/calculations";
import { LIFECYCLES, LTV_ASSUMPTION, brandCommunity, crmCac, dropStats, eventStats, journey, lifetimeValue, relationshipEconomics } from "@/lib/marketing";
import { monthLabel } from "@/lib/time";

// ------------------------------------------------------------------ Email and SMS
export function EmailSms() { return <Gate>{(m) => <EmailPage m={m} />}</Gate>; }
function EmailPage({ m }: { m: Model }) {
  const { filter } = useApp(); const crm = m.ds.crmMonths.filter((c) => c.month >= "2026-01" && c.month < "2026-12");
  const data = crm.map((c) => ({ label: monthLabel(c.month), open: c.emailSends ? c.emailOpens / c.emailSends : 0, click: c.emailSends ? c.emailClicks / c.emailSends : 0, reply: c.emailSends ? c.replies / c.emailSends : 0, sms: c.smsSends ? c.smsReplies / c.smsSends : 0, sends: c.emailSends, smsSends: c.smsSends }));
  const sum = (k: "emailSends" | "emailOpens" | "emailClicks" | "replies" | "smsSends" | "smsReplies") => crm.reduce((a, c) => a + c[k], 0);
  const lastM = [...data].reverse().find((d) => d.sends > 0); const emailHead = lastM ? `Email clicks reached ${pct(lastM.click, 1)} in ${lastM.label}, while opens read ${pct(lastM.open, 1)}. *Judge campaigns on clicks and replies.*` : "Email and SMS in one view. *Judge campaigns on clicks and replies.*";
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="shaw" headline={emailHead} figures={[{ n: fmt(sum("emailSends")), l: "Emails sent, Jan to Nov", tag: "synthetic" }, { n: pct(sum("emailSends") ? sum("emailClicks") / sum("emailSends") : null, 1), l: "Click rate" }, { n: pct(sum("smsSends") ? sum("smsReplies") / sum("smsSends") : null, 1), l: "SMS reply rate" }]} title="Email and SMS" sub="Email campaigns, automated journeys and SMS, with engagement from the CRM and the leads they produce. Complete months only. Opens are a weak signal, so clicks and replies carry more weight." />
      <div className="grid-kpi">
        <Stat label="Emails sent" value={fmt(sum("emailSends"))} sub={`${pct(sum("emailSends") ? sum("emailOpens") / sum("emailSends") : null, 1)} opened, ${pct(sum("emailSends") ? sum("emailClicks") / sum("emailSends") : null, 1)} clicked`} />
        <Stat label="Email replies" value={fmt(sum("replies"))} sub={`${pct(sum("emailSends") ? sum("replies") / sum("emailSends") : null, 2)} of sends`} />
        <Stat label="SMS sent" value={fmt(sum("smsSends"))} sub={`${pct(sum("smsSends") ? sum("smsReplies") / sum("smsSends") : null, 1)} replied`} />
        <Stat label="Reactivated contacts" value={fmt(crm.reduce((a, c) => a + c.reactivated, 0))} sub="Dormant contacts who engaged again" />
      </div>
      <div className="grid-2">
        <Section title="Email engagement by month" sub="Share of emails sent that were opened, clicked or replied to."><div style={{ height: 240 }} role="img" aria-label="Email engagement by month"><ResponsiveContainer><LineChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={40} tickFormatter={(v) => `${Math.round(v * 100)}%`} /><Tooltip {...tip} formatter={(v) => `${(Number(v) * 100).toFixed(1)}%`} />
          <Line dataKey="open" name="Opened" stroke={COLORS.ink} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} /><Line dataKey="click" name="Clicked" stroke={COLORS.bronze} strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div><div className="muted" style={{ fontSize: 12.5 }}>Dashed ink is opened, bronze is clicked.</div></Section>
        <Section title="Messages sent by month" sub="Email and SMS volume."><div style={{ height: 240 }} role="img" aria-label="Messages sent by month"><ResponsiveContainer><BarChart data={data}><CartesianGrid stroke={COLORS.grid} vertical={false} /><XAxis dataKey="label" {...axis} interval={1} /><YAxis {...axis} width={44} tickFormatter={(v) => `${Math.round(v / 1000)}k`} /><Tooltip {...tip} /><Bar dataKey="sends" name="Emails" fill={COLORS.olive} radius={[3, 3, 0, 0]} maxBarSize={16} /><Bar dataKey="smsSends" name="SMS" fill={COLORS.bronze} radius={[3, 3, 0, 0]} maxBarSize={16} /></BarChart></ResponsiveContainer></div><div className="muted" style={{ fontSize: 12.5 }}>Olive is email, bronze is SMS.</div></Section>
      </div>
      <Section title="Automated journeys" sub="Eight lifecycle journeys. Each runs from a trigger, so nothing is sent as a blast. Full design is on the CRM page.">
        <div style={{ overflowX: "auto" }}><table aria-label="Automated journeys"><thead><tr><th>Journey</th><th>Trigger</th><th>Timing</th><th>Channel</th><th>Measure</th></tr></thead><tbody>{LIFECYCLES.map((j) => <tr key={j.id}><td><strong>{j.name}</strong></td><td style={{ whiteSpace: "normal", minWidth: 170 }}>{j.trigger}</td><td>{j.timing}</td><td style={{ whiteSpace: "normal" }}>{j.channel}</td><td style={{ whiteSpace: "normal", minWidth: 180 }}>{j.measure}</td></tr>)}</tbody></table></div>
      </Section>
      <ChannelTabs m={m} chs={[CH.crm_email]} intro="CRM and email as a lead source: budget, leads, quality and signed clients." />
      <CampaignSection m={m} f={filter} chs={[CH.crm_email]} title="Email and CRM campaigns" />
    </div>
  );
}

// ------------------------------------------------------------------ CRM and Relationships
export function Crm() { return <Gate>{(m) => <CrmPage m={m} />}</Gate>; }
function Flow({ steps }: { steps: string[] }) {
  return <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>{steps.map((s, i) => <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span className="chip" style={{ background: "var(--color-stone)" }}>{s}</span>{i < steps.length - 1 && <ArrowRight size={14} aria-hidden color={COLORS.muted} />}</span>)}</div>;
}
function CrmPage({ m }: { m: Model }) {
  const { filter } = useApp(); const last = m.ds.crmMonths.filter((c) => c.month < "2026-12").at(-1)!; const first = m.ds.crmMonths[0];
  const eco = useMemo(() => relationshipEconomics(m, { from: 0, to: filter.to }), [m, filter.to]); const ltv = lifetimeValue(m); const cac = crmCac(m, { from: 0, to: filter.to });
  const [lc, setLc] = useState(LIFECYCLES[0].id); const j = LIFECYCLES.find((x) => x.id === lc)!;
  const crmLeads = m.ds.leads.filter((l) => [CH.crm_email, CH.referral, CH.repeat].includes(l.src));
  const active = m.ds.leads.filter((l) => l.tQual >= 0 && l.tSign < 0 && l.tLost < 0 && l.tNurture < 0 && l.tReject < 0).length;
  const evStats = useMemo(() => eventStats(m), [m]); const ev = m.ds.events;
  const perf: [string, string, string?][] = [["Database size", fmt(last.database), `Up from ${fmt(first.database)} in Dec 2025`], ["Engaged contacts", fmt(last.engaged), pct(last.database ? last.engaged / last.database : null) + " of the database"], ["Active prospects", fmt(active), "Qualified leads still open"], ["Reactivation", fmt(last.reactivated), "Dormant contacts re-engaged last month"],
    ["Email engagement", pct(last.emailSends ? last.emailClicks / last.emailSends : null, 1), "Clicks per email sent, last full month"], ["SMS engagement", pct(last.smsSends ? last.smsReplies / last.smsSends : null, 1), "Replies per SMS sent"], ["Referral enquiries", fmt(m.ds.leads.filter((l) => l.src === CH.referral).length), "Twelve months"], ["Repeat-client enquiries", fmt(m.ds.leads.filter((l) => l.src === CH.repeat).length), "Twelve months"],
    ["Signed clients from CRM", fmt(crmLeads.filter((l) => l.tSign >= 0).length), "CRM and email, referral and repeat"], ["Relationship acquisition cost", money(cac), "Spend plus allocated team cost, per signed client"], ["Customer lifetime value", money(ltv), `Illustrative: average commission x ${LTV_ASSUMPTION.transactionsPerClient} transactions`]];
  const dormant = m.ds.dormant.reduce((a, d) => a + Math.round(d.size * d.reactivationRate * d.avgCommission), 0);
  const community = [["Quarter Lines magazine", "Published twice a year, a brand touchpoint. QR codes tie readers to landing pages."], ["Lantern Hall", "Community program that brings neighbours together."], ["Events", `${ev.length} events and open houses, ${fmt(ev.reduce((a, e) => a + e.attendance, 0))} attendees. Attendees are not leads until they enquire.`], ["Neighbourhood tours", `${ev.filter((e) => e.type === "walking_tour").length} walking tours`], ["Open houses", `${ev.filter((e) => e.type === "open_house").length} open houses`]];
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="cabbagetown" headline={`Dormant client groups hold about ${money(dormant)} in modelled commission. *Start reactivation with the three largest groups.*`} figures={[{ n: fmt(last.database), l: "Contacts in the database", tag: "synthetic" }, { n: fmt(last.engaged), l: "Engaged contacts" }, { n: money(cac), l: "Relationship cost per signed client" }]} title="Client Relationship Intelligence" sub="Build value between transactions and turn relationships into future business." />
      <Section title="CRM segments" sub="Eleven segments. Engaged means opened, clicked, replied or attended in the last 90 days. A contact can sit in more than one segment, so segment sizes add up to more than the database.">
        <div className="grid-kpi">{m.ds.segments.map((s) => <div key={s.id} className="card"><div className="eyebrow">{s.name}</div><div className="figure" style={{ fontSize: 28 }}>{fmt(s.size)}</div><div className="muted" style={{ fontSize: 12.5 }}>{pct(s.size ? s.engaged / s.size : null)} engaged</div></div>)}</div>
      </Section>
      <Section title="CRM performance" sub="Eleven measures. Synthetic.">
        <div className="grid-kpi">{perf.map(([k, v, s]) => <Stat key={k} label={k} value={v} sub={s} />)}</div>
      </Section>
      <Section title="Lifecycle journeys" sub="Eight journeys, each with a trigger, audience, message, timing, channel, desired behaviour and measure. Select one." right={<label><span className="sr-only">Journey</span><select className="chip" value={lc} onChange={(e) => setLc(e.target.value)}>{LIFECYCLES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}>
        <div className="card" style={{ display: "grid", gap: 10 }}><h3>{j.name}</h3><Flow steps={j.steps} />
          <dl style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: "6px 12px", margin: 0, fontSize: 14 }}>{([["Trigger", j.trigger], ["Audience", j.audience], ["Message", j.message], ["Timing", j.timing], ["Channel", j.channel], ["Desired behaviour", j.behaviour], ["Measurement", j.measure]] as const).map(([k, v]) => <Fragment key={k}><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{v}</dd></Fragment>)}</dl></div>
        <div style={{ overflowX: "auto" }}><table aria-label="All lifecycle journeys"><thead><tr><th>Journey</th><th>Trigger</th><th>Audience</th><th>Timing</th><th>Channel</th><th>Measurement</th></tr></thead><tbody>{LIFECYCLES.map((x) => <tr key={x.id} style={{ cursor: "pointer" }} tabIndex={0} onClick={() => setLc(x.id)} onKeyDown={(e) => e.key === "Enter" && setLc(x.id)}><td><strong>{x.name}</strong></td><td style={{ whiteSpace: "normal", minWidth: 150 }}>{x.trigger}</td><td style={{ whiteSpace: "normal" }}>{x.audience}</td><td>{x.timing}</td><td style={{ whiteSpace: "normal" }}>{x.channel}</td><td style={{ whiteSpace: "normal", minWidth: 160 }}>{x.measure}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="Relationship economics" sub="Paid media, organic search, referral and repeat clients side by side. None of them is free: organic, referral and repeat carry allocated team and platform cost.">
        <div style={{ overflowX: "auto" }}><table aria-label="Acquisition source comparison"><thead><tr><th>Source</th><th className="num">Lead volume</th><th className="num">To appointment</th><th className="num">To signed client</th><th className="num">Allocated team cost</th><th className="num">Cost per signed client</th><th className="num">Existing-client share of signed</th></tr></thead>
          <tbody>{eco.map((r) => <tr key={r.name}><td><strong>{r.name}</strong></td><td className="num">{fmt(r.leads)}</td><td className="num">{pct(r.toAppt)}</td><td className="num">{pct(r.toSigned, 1)}</td><td className="num">{money(r.allocated)}</td><td className="num">{money(r.cac)}</td><td className="num">{pct(r.repeat)}</td></tr>)}</tbody></table></div>
        <div className="muted" style={{ fontSize: 12.5 }}>Cost per signed client includes spend plus allocated cost. Repeat potential: past clients return and refer, so each signed client from any source adds to the relationship base. Lifetime value assumes {LTV_ASSUMPTION.transactionsPerClient} transactions per client over {LTV_ASSUMPTION.years} years at the average synthetic commission. It is not property value.</div>
      </Section>
      <Section title="Community lifecycle" sub="Quarter Lines, Lantern Hall, events, neighbourhood tours and open houses are relationship touchpoints. Attendance, consented registration, later enquiries and assisted conversions are counted separately.">
        <div className="grid-3">{community.map(([k, v]) => <div key={k} className="card"><div className="eyebrow">{k}</div><div style={{ fontSize: 14 }}>{v}</div></div>)}</div>
        <div className="muted" style={{ fontSize: 12.5 }}>Events produced {fmt(evStats.reduce((a, e) => a + e.leads, 0))} enquiries from {fmt(ev.reduce((a, e) => a + e.attendance, 0))} attendees ({pct(ev.reduce((a, e) => a + e.attendance, 0) ? evStats.reduce((a, e) => a + e.leads, 0) / ev.reduce((a, e) => a + e.attendance, 0) : null)}). See Events and Direct Mail.</div>
      </Section>
      <Recommendation><div style={{ fontSize: 14 }}>Dormant client groups in the model hold about {money(dormant)} in expected commission if reactivated at the modelled rates. Start with the groups in neighbourhoods where an agent has open capacity.</div></Recommendation>
    </div>
  );
}

// ------------------------------------------------------------------ Events and Direct Mail
export function EventsMail() { return <Gate>{(m) => <EventsPage m={m} />}</Gate>; }
const EV_TYPES = [["all", "All"], ["seminar", "Seminars"], ["walking_tour", "Walking tours"], ["hall", "Lantern Hall"], ["community", "Community"], ["open_house", "Open houses"]] as const;
function EventsPage({ m }: { m: Model }) {
  const stats = useMemo(() => eventStats(m), [m]); const drops = useMemo(() => dropStats(m), [m]); const brand = useMemo(() => brandCommunity(m), [m]); const [type, setType] = useState<string>("all");
  const rows = m.ds.events.map((e, i) => ({ e, s: stats[i] })).filter((r) => type === "all" || r.e.type === type);
  const ecols: Col<(typeof rows)[number]>[] = [
    { key: "n", label: "Event", get: (r) => r.e.name + " " + r.e.id }, { key: "nb", label: "Neighbourhood", get: (r) => NEIGHBOURHOODS[r.e.nb].name, render: (r) => NEIGHBOURHOODS[r.e.nb].name }, { key: "t", label: "Type", get: (r) => r.e.type, render: (r) => r.e.type.replace("_", " ") },
    { key: "r", label: "Registrations", num: true, get: (r) => r.e.registrations }, { key: "a", label: "Attendance", num: true, get: (r) => r.e.attendance }, { key: "l", label: "Leads captured", num: true, get: (r) => r.s.leads },
    { key: "f", label: "Follow-up completion", num: true, get: (r) => r.s.followUp, render: (r) => pct(r.s.followUp) }, { key: "ap", label: "Appointments", num: true, get: (r) => r.s.appts }, { key: "sg", label: "Signed clients", num: true, get: (r) => r.s.signed },
    { key: "cpa", label: "Cost per attendee", num: true, get: (r) => r.s.costPerAttendee, render: (r) => money(r.s.costPerAttendee) }, { key: "cs", label: "Cost per signed client", num: true, get: (r) => r.s.costPerSigned, render: (r) => (r.s.signed ? money(r.s.costPerSigned) : "n/a") },
  ];
  const dcols: Col<{ d: (typeof m.ds.drops)[number]; s: (typeof drops)[number] }>[] = [
    { key: "n", label: "Drop", get: (r) => r.d.n, render: (r) => `Drop ${r.d.n}` }, { key: "nb", label: "Target neighbourhood", get: (r) => NEIGHBOURHOODS[r.d.nb].name }, { key: "a", label: "Audience", get: (r) => r.d.audience, render: (r) => <span style={{ whiteSpace: "normal", display: "inline-block", minWidth: 160 }}>{r.d.audience}</span> }, { key: "p", label: "Distribution", num: true, get: (r) => r.d.pieces, render: (r) => `${fmt(r.d.pieces)} pieces` },
    { key: "c", label: "Campaign cost", num: true, get: (r) => r.d.cost, render: (r) => money(r.d.cost) }, { key: "q", label: "QR visits", num: true, get: (r) => r.d.qrVisits }, { key: "ls", label: "Landing-page sessions", num: true, get: (r) => r.d.landingSessions },
    { key: "e", label: "Enquiries", num: true, get: (r) => r.s.leads }, { key: "ql", label: "Qualified", num: true, get: (r) => r.s.qualified }, { key: "ap", label: "Appointments", num: true, get: (r) => r.s.appts }, { key: "s", label: "Signed clients", num: true, get: (r) => r.s.signed },
  ];
  const dr = m.ds.drops.map((d, i) => ({ d, s: drops[i] }));
  const totalAtt = m.ds.events.reduce((a, e) => a + e.attendance, 0); const totalLeads = stats.reduce((a, s) => a + s.leads, 0);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="roncesvalles" headline={`${fmt(totalAtt)} people attended events and ${fmt(totalLeads)} became enquiries. *Count attendance and leads separately.*`} figures={[{ n: fmt(m.ds.events.length), l: "Events and open houses", tag: "synthetic" }, { n: fmt(m.ds.drops.length), l: "Mail drops" }, { n: fmt(totalLeads), l: "Enquiries from events" }]} title="Events and Direct Mail" sub="Events, open houses and neighbourhood mail drops, with the enquiries, appointments and signed clients each produced. Attendance is not the same as a lead, so both are counted separately." />
      <div className="grid-kpi"><Stat label="Events and open houses" value={fmt(m.ds.events.length)} sub={`${fmt(totalAtt)} attendees`} /><Stat label="Enquiries from events" value={fmt(totalLeads)} sub={`${pct(totalAtt ? totalLeads / totalAtt : null)} of attendees enquired`} /><Stat label="Mail drops" value={fmt(m.ds.drops.length)} sub={`${fmt(m.ds.drops.reduce((a, d) => a + d.pieces, 0))} pieces`} /><Stat label="Signed from mail" value={fmt(drops.reduce((a, d) => a + d.signed, 0))} sub={`Cost ${money(m.ds.drops.reduce((a, d) => a + d.cost, 0))}`} /></div>
      <Section title="Events and open houses" sub="Eleven measures per event. Follow-up completion is the share of captured leads reached at least once." right={<div role="group" aria-label="Event type" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{EV_TYPES.map(([k, l]) => <button key={k} className="chip" aria-pressed={type === k} onClick={() => setType(k)}>{l}</button>)}</div>}>
        <SortTable rows={rows} cols={ecols} rowKey={(r) => r.e.id} pageSize={12} init={{ key: "a", dir: -1 }} caption="Events and open houses" />
      </Section>
      <Section title="Direct mail" sub="Ten measures per drop. Spend is campaign cost. Enquiries are leads credited to the drop."><SortTable rows={dr} cols={dcols} rowKey={(r) => r.d.id} pageSize={12} init={{ key: "n", dir: 1 }} caption="Direct mail drops" /></Section>
      <Section title="Quarter Lines and Lantern Hall" sub="Brand and community touchpoints are reported apart from direct response. Exposure, engagement, capture, direct response and assisted conversion are not added together.">
        <div style={{ overflowX: "auto" }}><table aria-label="Brand and community touchpoints"><thead><tr><th>Touchpoint</th><th className="num">Spend, 12 months</th><th className="num">Brand exposure</th><th className="num">Community engagement</th><th className="num">Leads captured</th><th className="num">Direct response, signed</th><th className="num">Assisted leads</th><th className="num">Assisted signed</th></tr></thead>
          <tbody>{brand.map((b) => <tr key={b.ch}><td><strong>{b.name}</strong></td><td className="num">{money(b.spend)}</td><td className="num">{b.exposure ? fmt(b.exposure) : "Not measured"}</td><td className="num">{b.engagement ? fmt(b.engagement) : "Not measured"}</td><td className="num">{fmt(b.captured)}</td><td className="num">{fmt(b.directSigned)}</td><td className="num">{fmt(b.assisted)}</td><td className="num">{fmt(b.assistedSigned)}</td></tr>)}</tbody></table></div>
        <div className="muted" style={{ fontSize: 12.5 }}>Assisted counts leads from other sources that had a Quarter Lines or Lantern Hall touch before they enquired. Print exposure is not measured in this dataset, so it shows as not measured. Lantern Hall exposure is event registrations and engagement is attendance.</div>
      </Section>
      <Recommendation><div style={{ fontSize: 14 }}>Judge events on enquiries and signed clients per attendee as well as attendance. Judge Quarter Lines on assisted conversion, since few readers enquire directly.</div></Recommendation>
    </div>
  );
}

// ------------------------------------------------------------------ Referrals and Community
export function Referrals() { return <Gate>{(m) => <RefPage m={m} />}</Gate>; }
function RefPage({ m }: { m: Model }) {
  const { filter, label } = useApp(); const eco = useMemo(() => relationshipEconomics(m, filter), [m, filter]); const chs = [CH.referral, CH.repeat, CH.partnership, CH.community];
  const ls = useMemo(() => select(m, filter), [m, filter]);
  const dormant = useMemo(() => m.ds.dormant.map((d) => ({ ...d, expected: Math.round(d.size * d.reactivationRate * d.avgCommission) })).sort((a, b) => b.expected - a.expected), [m]);
  const cols: Col<(typeof dormant)[number]>[] = [{ key: "nb", label: "Neighbourhood", get: (r) => NEIGHBOURHOODS[r.nb].name }, { key: "p", label: "Prior client type", get: (r) => r.prior }, { key: "s", label: "Contacts", num: true, get: (r) => r.size }, { key: "r", label: "Modelled reactivation rate", num: true, get: (r) => r.reactivationRate, render: (r) => pct(r.reactivationRate, 1) }, { key: "c", label: "Average commission", num: true, get: (r) => r.avgCommission, render: (r) => money(r.avgCommission) }, { key: "e", label: "Expected commission if reactivated", num: true, get: (r) => r.expected, render: (r) => money(r.expected) }];
  const c = (id: number) => counts(ls.filter((l) => l.src === id));
  const refSigned = chs.reduce((a, id) => a + c(id).signed, 0);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead photo="leslieville" headline={`Referral, repeat and partner sources signed ${fmt(refSigned)} clients. *Ask every happy past client for one introduction.*`} figures={[{ n: fmt(refSigned), l: "Signed clients from relationships", tag: "synthetic" }, { n: fmt(ls.filter((l) => chs.includes(l.src)).length), l: "Leads from relationships" }, { n: money(dormant.reduce((a, d) => a + d.expected, 0)), l: "Modelled dormant commission" }]} title="Referrals and Community" sub={`Past-client referrals, repeat clients, strategic partnerships and Lantern Hall, for ${label.toLowerCase()}. These sources are not free: each carries an allocated team cost.`} />
      <div className="grid-kpi">{chs.map((id) => <Stat key={id} label={CHANNELS[id].name} value={`${fmt(c(id).signed)} signed`} sub={`${fmt(ls.filter((l) => l.src === id).length)} leads, ${pct(ls.filter((l) => l.src === id).length ? c(id).signed / ls.filter((l) => l.src === id).length : null, 1)} signed`} />)}</div>
      <ChannelTabs m={m} chs={chs} intro="Budget, quality, cost and optimization opportunities for each relationship and community channel." />
      <Section title="Paid, organic, referral and repeat compared" sub="The same comparison as the CRM page, which uses all twelve months. This one follows the selected period."><div style={{ overflowX: "auto" }}><table aria-label="Source comparison"><thead><tr><th>Source</th><th className="num">Leads</th><th className="num">To appointment</th><th className="num">To signed</th><th className="num">Allocated team cost</th><th className="num">Cost per signed client</th></tr></thead><tbody>{eco.map((r) => <tr key={r.name}><td><strong>{r.name}</strong></td><td className="num">{fmt(r.leads)}</td><td className="num">{pct(r.toAppt)}</td><td className="num">{pct(r.toSigned, 1)}</td><td className="num">{money(r.allocated)}</td><td className="num">{money(r.cac)}</td></tr>)}</tbody></table></div></Section>
      <Section title="Dormant client groups" sub="Past clients who have not engaged in 12 months, by neighbourhood. Expected commission uses a modelled reactivation rate, so it is an estimate and not a forecast."><SortTable rows={dormant} cols={cols} rowKey={(r) => r.nb + r.prior} pageSize={10} init={{ key: "e", dir: -1 }} caption="Dormant client groups" /></Section>
      <Recommendation><List items={[`Ask every happy past client for one introduction within 30 days of closing. The referral journey on the CRM page sets the timing.`, `Start reactivation with the three largest dormant groups above, then measure replies before widening.`, `Report Lantern Hall on enquiries and assisted conversion as well as attendance.`]} /></Recommendation>
    </div>
  );
}

// ------------------------------------------------------------------ Customer Journeys
export function Journeys() { return <Gate>{(m) => <JourneyPage m={m} />}</Gate>; }
function JourneyMap({ m, bs }: { m: Model; bs: 0 | 1 }) {
  const { filter } = useApp(); const st = useMemo(() => journey(m, bs, filter), [m, bs, filter]); const [k, setK] = useState(0); const s = st[k]; const prev = k > 0 ? st[k - 1].count : null; const top = s.byChannel[0]?.n || 1;
  return (
    <Section title={bs ? "Seller acquisition journey" : "Buyer acquisition journey"} sub="Select a stage to see how many leads reach it and which channels contribute.">
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "stretch" }}>{st.map((x, i) => <span key={x.key} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><button className="chip" aria-pressed={k === i} onClick={() => setK(i)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "8px 10px", maxWidth: 170, textAlign: "left" }}><span className="muted" style={{ fontSize: 11, color: k === i ? "#fff" : undefined }}>Stage {i + 1}</span><span style={{ whiteSpace: "normal" }}>{x.label}</span><strong>{fmt(x.count)}</strong></button>{i < st.length - 1 && <ArrowRight size={14} aria-hidden color={COLORS.muted} />}</span>)}</div>
      <div className="card" style={{ display: "grid", gap: 8 }} aria-live="polite">
        <h3>{s.label}</h3><div style={{ fontSize: 14 }}><strong>{fmt(s.count)}</strong> leads{prev ? <>, {pct(prev ? s.count / prev : null)} of the previous stage</> : null}. {s.note}</div>
        <div className="eyebrow">Channels contributing, by lead source</div>
        <div style={{ display: "grid", gap: 4 }}>{s.byChannel.slice(0, 8).map((c) => <div key={c.ch} style={{ display: "grid", gridTemplateColumns: "170px 1fr 60px", gap: 8, alignItems: "center", fontSize: 13.5 }}><span>{CHANNELS[c.ch].name}</span><div style={{ background: "var(--color-stone)", height: 10, borderRadius: 4 }}><div style={{ width: `${(c.n / top) * 100}%`, height: 10, background: COLORS.olive, borderRadius: 4 }} /></div><span className="num">{fmt(c.n)}</span></div>)}</div>
      </div>
    </Section>
  );
}
function JourneyPage({ m }: { m: Model }) {
  const { label, filter } = useApp();
  const worst = ([0, 1] as const).map((bs) => { const st = journey(m, bs, filter); let w = { k: 1, r: 1 }; for (let k = 1; k < st.length - 1; k++) { const r = st[k - 1].count ? st[k].count / st[k - 1].count : 1; if (r < w.r) w = { k, r }; } return { bs, name: st[w.k]?.label ?? "", r: w.r }; });
  const drops = worst.every((x) => x.r < 1 && x.name);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead art="skyline" headline={!drops ? "Buyer and seller journeys need more leads in this period. *Widen the date range to see the drop-off.*" : `Buyers drop out most at ${worst[0].name.toLowerCase()}, sellers at ${worst[1].name.toLowerCase()}. *Open the channel that feeds each stage.*`} figures={!drops ? undefined : worst.map((x) => ({ n: pct(x.r), l: `of ${x.bs ? "sellers" : "buyers"} move on to ${x.name.toLowerCase()}` }))} title="Customer Journeys" sub={`How buyers and sellers move from first touch to signed client and referrals, for ${label.toLowerCase()}. Each lead is one unique record, so no stage double counts.`} />
      <JourneyMap m={m} bs={0} /><JourneyMap m={m} bs={1} />
      <Recommendation><div style={{ fontSize: 14 }}>Find the stage with the sharpest drop for each journey, then open the channel that feeds it on Channel Overview. Attribution views and channel pairs are there too.</div></Recommendation>
    </div>
  );
}

// ------------------------------------------------------------------ Agencies and MarTech
export function Agencies() { return <Gate>{(m) => <AgencyPage m={m} />}</Gate>; }
const LAYERS = [["web", "Website and landing pages"], ["crm", "CRM"], ["email", "Email and SMS"], ["ads", "Paid media platforms"], ["analytics", "Analytics and attribution"], ["routing", "Lead routing and inside sales tools"], ["reporting", "Reporting"]] as const;
const ROLES = [["Head of Brand", "Brand, Quarter Lines, creative direction and the website experience", "Approves creative and brand standards"], ["Head of Operations", "Process, systems and team capacity", "Owns CRM configuration and lead routing rules"], ["Head of Sales", "Agent network and appointment follow-up", "Owns agent feedback and capacity"], ["Growth lead", "Acquisition, measurement and the growth plan", "Owns budget, channel mix, targets and agency accountability"], ["External agencies", "Paid search, paid social, SEO, website and conversion work", "Deliver the scope and report against targets"]];
function AgencyPage({ m }: { m: Model }) {
  const ops = useOps();
  const low = m.ds.agencies.filter((a) => !(a.targetMet >= 0.9));
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead art="streets" streets={["tower", "row", "semi"]} headline={!m.ds.agencies.length ? "No partners are loaded. *Add each partner scope and review date.*" : low.length ? `${fmt(low.length)} of ${fmt(m.ds.agencies.length)} partners sit under 90% of target. *Ask each to bring a result and a proposed test.*` : `All ${fmt(m.ds.agencies.length)} partners are at or above 90% of target. *Keep each review date.*`} figures={[{ n: fmt(m.ds.agencies.length), l: "External partners", tag: "fictional" }, { n: money(m.ds.agencies.reduce((a, x) => a + x.budget, 0)), l: "Monthly partner budget" }, { n: fmt(low.length), l: "Under 90% of target" }]} title="Campaign and Partner Management" sub="Accountability for the five external partners, the platforms behind the work, and how the teams collaborate. Budgets and results are synthetic." />
      <Section title="External agency scorecards" sub="Nine fields per partner: scope, deliverables, budget, actual spend, performance against target, outstanding work, test results, owner and next review.">
        <div className="grid-2">{m.ds.agencies.map((a) => <article key={a.id} className="card" style={{ display: "grid", gap: 6 }} aria-label={a.name}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><h3>{a.name}</h3><Pill tone={a.targetMet >= 0.95 ? "ok" : a.targetMet >= 0.85 ? "amber" : "alert"}>{pct(a.targetMet)} of target</Pill></div>
          <dl style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "4px 10px", margin: 0, fontSize: 13.5 }}>
            <dt className="muted">Monthly scope</dt><dd style={{ margin: 0 }}>{a.scope}</dd><dt className="muted">Agreed deliverables</dt><dd style={{ margin: 0 }}>{a.deliverables}</dd>
            <dt className="muted">Budget</dt><dd style={{ margin: 0 }}>{money(a.budget)} per month</dd><dt className="muted">Actual spend</dt><dd style={{ margin: 0 }}>{money(a.actual)} ({pct(a.budget ? a.actual / a.budget : null)} of budget)</dd>
            <dt className="muted">Outstanding work</dt><dd style={{ margin: 0 }}>{a.outstanding}</dd><dt className="muted">Test results</dt><dd style={{ margin: 0 }}>{a.tests}</dd>
            <dt className="muted">Responsible owner</dt><dd style={{ margin: 0 }}>{a.owner}</dd><dt className="muted">Next review</dt><dd style={{ margin: 0 }}>{a.nextReview}</dd></dl></article>)}</div>
      </Section>
      <Section title="MarTech architecture" sub="The data flow below is the model. The platform behind each layer is up to you: no CRM or tool is assumed. Type a name to record it. Saved in this browser only.">
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>{["Lead sources", "Capture", "CRM", "Inside sales", "Agents", "Reporting"].map((x, i, a) => <span key={x} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><span className="chip" style={{ background: "var(--color-stone)" }}>{x}</span>{i < a.length - 1 && <ArrowRight size={14} aria-hidden color={COLORS.muted} />}</span>)}</div>
        <div className="grid-3">{LAYERS.map(([k, l]) => <label key={k} className="card" style={{ display: "grid", gap: 4, fontSize: 13.5 }}><span className="eyebrow">{l}</span><input className="chip" value={ops.martech[k] ?? ""} placeholder="Platform not selected" onChange={(e) => ops.setMartech(k, e.target.value)} aria-label={`${l} platform`} /></label>)}</div>
      </Section>
      <Section title="Collaboration" sub="Who owns what between the directors and the agencies.">
        <div style={{ overflowX: "auto" }}><table aria-label="Collaboration roles"><thead><tr><th>Role</th><th>Focus</th><th>Responsibility on this dashboard</th></tr></thead><tbody>{ROLES.map(([a, b, c]) => <tr key={a}><td><strong>{a}</strong></td><td style={{ whiteSpace: "normal", minWidth: 220 }}>{b}</td><td style={{ whiteSpace: "normal", minWidth: 220 }}>{c}</td></tr>)}</tbody></table></div>
      </Section>
      <Recommendation><div style={{ fontSize: 14 }}>Review any partner under 90% of target at the next review date, and ask each agency to bring one test result and one proposed test.</div></Recommendation>
    </div>
  );
}
