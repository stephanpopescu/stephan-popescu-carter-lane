// Deterministic rules behind the five AI Growth Workspace demonstrations. No model, no API, no randomness.
// Each function reads the same synthetic dataset as the rest of the dashboard and returns text built from its numbers.
import { CHANNELS, CH, FEEDBACK_REASONS, LOST_REASONS, NEIGHBOURHOODS, REJECT_REASONS } from "../data/entities.ts";
import { channelTable, counts, funnel, median, opsStats, previousPeriod, select, spendIn, STAGE_LABELS, type Filter, type Model } from "./calculations.ts";
import { nbMetrics, seoReadiness } from "./growth.ts";
import { keywordTable, websiteStats } from "./marketing.ts";
import { pageStats, weeklyOps } from "../engine/scenarios.ts";
import { eventCount, scopeLeads } from "./exec.ts";
import { MIN_SAMPLE } from "./stats.ts";
import { CUTOFF, DAY, hourOf } from "./time.ts";

const div = (a: number, b: number) => (b > 0 ? a / b : null);
const pc = (v: number | null, d = 0) => (v == null ? "n/a" : (v * 100).toFixed(d) + "%");
const money = (v: number | null) => (v == null ? "n/a" : "$" + Math.round(v).toLocaleString("en-CA"));
export interface Output { title: string; body: string[]; list?: string[] }
export interface Result { tool: string; summary: string; sections: Output[]; read: string[]; queueTitle: string; queueWhy: string }

// ------------------------------------------------------------------ 1. Campaign brief
export const OBJECTIVES = ["Generate qualified leads", "Book appointments", "Win seller listings", "Build local awareness", "Reactivate past contacts"] as const;
export interface BriefInput { nb: number; bs: 0 | 1; ch: number; objective: (typeof OBJECTIVES)[number]; audience: string; offer: string }
export const LEAD_CHANNELS = CHANNELS.map((c, i) => ({ c, i })).filter((x) => x.c.leadChannel);
export function defaultAudience(bs: 0 | 1): string { return bs === 1 ? "Homeowners who have owned for seven years or more and may be thinking about selling" : "Renters and owners researching a move into the area"; }
export function defaultOffer(bs: 0 | 1): string { return bs === 1 ? "A private home valuation" : "A neighbourhood guide and a buyer consultation"; }
export function campaignBrief(m: Model, f: Filter, i: BriefInput): Result {
  const n = NEIGHBOURHOODS[i.nb]; const side = i.bs === 1 ? "seller" : "buyer"; const rows = nbMetrics(m, f); const r = rows[i.nb];
  const ch = channelTable(m, f)[i.ch]; const page = pageStats(m).filter((p) => p.kind === "neighbourhood"); const mine = page.find((p) => p.nb === i.nb); const medConv = median(page.map((p) => p.conv ?? 0));
  const seo = seoReadiness(m, i.nb); const name = CHANNELS[i.ch].name;
  const ws = websiteStats(m, m.ds.meta.months.filter((k) => k >= "2026-09" && k < "2026-12")); const mobileLine = ws.mobileConv != null && ws.desktopConv != null ? `Check the mobile layout before launch. Mobile converts ${pc(ws.mobileConv, 1)} of sessions against ${pc(ws.desktopConv, 1)} on desktop.` : "Check the mobile layout before launch.";
  const sideLeads = side === "seller" ? r.sellers : r.buyers;
  const convLine = mine && mine.conv != null && medConv != null ? `The ${n.name} page converts ${pc(mine.conv, 1)} of sessions to leads against a median of ${pc(medConv, 1)} across neighbourhood pages.` : "Page conversion is not available for this area.";
  return {
    tool: "Campaign Brief Generator", summary: `${name} ${side} campaign for ${n.name}`, queueTitle: `Review campaign brief: ${name}, ${n.name} ${side}s`,
    queueWhy: `${r.leads} leads and ${r.signed} signed clients in the period in ${n.name}. ${name} has ${ch.leads} leads and ${ch.signed} signed clients across all areas.`,
    read: ["neighbourhood table", "channel table", "page conversion", "search demand"],
    sections: [
      { title: "Campaign brief", body: [`Objective: ${i.objective.toLowerCase()} from ${side}s in ${n.name} through ${name}.`, `Context: ${n.name} produced ${r.leads} leads in the period, ${sideLeads} of them from ${side}s, with ${r.qualified} qualified and ${r.signed} signed. ${ch.leads >= MIN_SAMPLE ? `${name} qualifies ${pc(ch.qualRate)} of its leads and books ${pc(ch.bookRate)} of the qualified ones.` : `${name} has under ${MIN_SAMPLE} leads, so no channel rate is quoted.`}`, `Offer: ${i.offer.trim() || defaultOffer(i.bs)}.`] },
      { title: "Audience targeting", body: [`Primary: ${i.audience.trim() || defaultAudience(i.bs)}.`], list: ["Seed the audience with past clients and referral partners who live in or near " + n.name + ", with consent.", `Exclude current clients and contacts already in an active ${side} nurture journey.`, `Cap the radius to ${n.name} and its neighbouring areas so spend matches agent coverage.`] },
      { title: "Messaging direction", body: [side === "seller" ? `Lead with what homes like theirs sold for nearby and how a private valuation works. Keep the tone local and plain.` : `Lead with how the area lives day to day, then how the buying process works. Keep the tone local and plain.`, `Use one clear offer. Avoid price promises and market predictions.`] },
      { title: "Headline options", body: [], list: side === "seller" ? [`What is your ${n.name} home worth today?`, `A private valuation from a ${n.name} team`, `Thinking of selling in ${n.name}? Start with the numbers`] : [`Find your place in ${n.name}`, `${n.name} homes, explained by people who work there`, `Your ${n.name} buyer guide, ready to read`] },
      { title: "Call-to-action options", body: [], list: side === "seller" ? ["Request a private valuation", "Book a 20 minute seller consultation", "Get the local market snapshot"] : ["Get the neighbourhood guide", "Book a buyer consultation", "Join the neighbourhood insider list"] },
      { title: "Landing-page recommendation", body: [convLine, `Search: ${seo.keywords} tracked keywords for ${n.name}, ${seo.top10} in the top 10.`], list: [`Send traffic to a ${side}-specific page so the offer matches the ad. Avoid the general neighbourhood page.`, "Put the form above the fold and keep it to name, email and one question.", mobileLine] },
      { title: "Measurement plan", body: [], list: [`Primary: qualified ${side} leads and appointments booked. Clicks are a secondary read.`, `Outcome: signed clients and cost per signed client, shown as marketing cost and fully loaded cost. Sample rule: no claim under ${MIN_SAMPLE} leads or 3 signed clients.`, "Report first touch, last touch, assisted and self-reported views side by side.", "Review at 2 and 6 weeks. Pause or change the creative if the qualified rate sits well below the channel average.", `In the period ${name} spends ${money(spendIn(m, f.from, f.to, { chs: [i.ch] }))} in the period. Set a capped test budget and agree it before launch.`] },
    ],
  };
}

// ------------------------------------------------------------------ 2. Weekly performance analyst
function signedBy(m: Model, f: Filter) { const out = CHANNELS.map(() => 0); for (const l of m.ds.leads) if (l.tSign >= f.from && l.tSign < f.to) out[l.src]++; return out; }
export function weeklyAnalyst(m: Model, f: Filter): Result {
  const p = previousPeriod(f); const scope = scopeLeads(m, { from: 0, to: CUTOFF }); const ev = (g: Filter) => ({ new: eventCount(scope, "new", g), qualified: eventCount(scope, "qualified", g), booked: eventCount(scope, "booked", g) }); const a = ev(f), b = ev(p); const days = Math.round((f.to - f.from) / DAY);
  const sa = signedBy(m, f), sb = signedBy(m, p); const totA = sa.reduce((x, y) => x + y, 0), totB = sb.reduce((x, y) => x + y, 0);
  const diffs = CHANNELS.map((c, i) => ({ c, d: sa[i] - sb[i], a: sa[i] })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const fa = funnel(m, f), fb = funnel(m, p);
  const drop = fa.map((r, i) => ({ r, d: r.matureRate != null && fb[i].matureRate != null ? r.matureRate - (fb[i].matureRate as number) : null })).filter((x) => x.d != null && !x.r.small).sort((x, y) => (x.d as number) - (y.d as number))[0];
  const ct = channelTable(m, f).filter((r) => r.leads >= MIN_SAMPLE && r.signed >= 3 && r.paidCac != null); const medCac = median(ct.map((r) => r.paidCac as number));
  const worst = [...ct].sort((x, y) => (y.paidCac as number) - (x.paidCac as number))[0];
  const lowBook = channelTable(m, f).filter((r) => r.qualified >= MIN_SAMPLE && r.bookRate != null).sort((x, y) => (x.bookRate as number) - (y.bookRate as number))[0];
  const o = opsStats(select(m, f)), po = opsStats(select(m, p));
  const dl = (x: number, y: number) => (y ? `${x >= y ? "up" : "down"} ${Math.abs((x / y - 1) * 100).toFixed(0)}%` : "no comparison");
  return {
    tool: "Weekly Performance Analyst", summary: `Last ${days} days against the ${days} before`, queueTitle: "Review the weekly performance narrative", queueWhy: `Signed clients ${totA} against ${totB}. ${worst ? `${worst.name} has the highest marketing cost per signed client.` : ""}`,
    read: ["lead table", "channel table", "funnel", "response times"],
    sections: [
      { title: "What changed?", body: [`Leads ${dl(a.new, b.new)} (${a.new} against ${b.new}). Qualified ${dl(a.qualified, b.qualified)}. Appointments booked ${dl(a.booked, b.booked)}. Signed clients ${dl(totA, totB)} (${totA} against ${totB}). Every count is of events in the period, so a lead that qualified this week counts this week.`] },
      { title: "What drove performance?", body: [diffs[0] && diffs[0].d !== 0 ? `${diffs[0].c.name} moved most, ${diffs[0].d > 0 ? "adding" : "losing"} ${Math.abs(diffs[0].d)} signed clients (${diffs[0].a} this period). ${diffs[1] && diffs[1].d !== 0 ? `${diffs[1].c.name} followed, ${diffs[1].d > 0 ? "up" : "down"} ${Math.abs(diffs[1].d)}.` : ""}` : "No channel moved signed clients by more than a client or two."] },
      { title: "Where did conversion weaken?", body: [drop && (drop.d as number) < -0.02 ? `${STAGE_LABELS[drop.r.stage]} fell ${((drop.d as number) * -100).toFixed(1)} points to ${pc(drop.r.matureRate, 1)} of the stage before. This uses leads old enough to reach the stage, so open leads are not counted as lost.` : "No stage with a reliable sample fell by more than 2 points."] },
      { title: "Which channel requires attention?", body: [worst && medCac != null ? `${worst.name} costs ${money(worst.paidCac)} per signed client in marketing spend, against a median of ${money(medCac)} for channels with enough data.` : "No channel has enough signed clients for a cost comparison.", lowBook ? `${lowBook.name} books ${pc(lowBook.bookRate)} of its qualified leads, the lowest of the channels with enough data.` : ""].filter(Boolean) },
      { title: "What should happen next?", body: [], list: [o.medianResponse != null && po.medianResponse != null && o.medianResponse > po.medianResponse * 1.15 ? `Median response time rose from ${Math.round(po.medianResponse)} to ${Math.round(o.medianResponse)} minutes. Review inside sales coverage first.` : "Keep the current response coverage and watch the median weekly.", worst ? `Review the audience and offer on ${worst.name} before adding budget.` : "Gather more signed-client data before moving budget.", lowBook ? `Check the follow-up path for ${lowBook.name} leads between qualification and booking.` : "Check appointment booking after qualification."] },
    ],
  };
}

// ------------------------------------------------------------------ 3. Neighbourhood SEO assistant
export function neighbourhoodSeo(m: Model, nb: number): Result {
  const n = NEIGHBOURHOODS[nb]; const kws = keywordTable(m).filter((k) => k.nb === nb).sort((x, y) => y.volume - x.volume); const seo = seoReadiness(m, nb);
  const pages = pageStats(m).filter((p) => p.nb === nb); const medConv = median(pageStats(m).filter((p) => p.kind === "neighbourhood").map((p) => p.conv ?? 0));
  const gap = kws.filter((k) => k.position > 3 && k.position <= 10).sort((x, y) => y.volume - x.volume)[0];
  const seller = kws.filter((k) => k.intent === "seller"), buyer = kws.filter((k) => k.intent === "buyer");
  return {
    tool: "Neighbourhood SEO Assistant", summary: `Search plan for ${n.name}`, queueTitle: `Review the ${n.name} SEO plan`, queueWhy: `${seo.keywords} tracked keywords, ${seo.top10} in the top 10. Search demand ${seo.growth == null ? "n/a" : pc(seo.growth)} over six months.`,
    read: ["keyword table", "search demand", "page sessions", "AI search prompts"],
    sections: [
      { title: "Search intent opportunities", body: [seo.growth != null ? `Local search demand is ${seo.growth >= 0 ? "up" : "down"} ${pc(Math.abs(seo.growth))} over six months, and organic visits capture ${pc(seo.capture)} of it.` : "Search growth is not available."], list: [...kws.slice(0, 4).map((k) => `"${k.text}" (${k.intent} intent): position ${k.position.toFixed(1)}, about ${k.volume.toLocaleString("en-CA")} searches a month`), ...(gap ? [`Best near-term gain: "${gap.text}", now at position ${gap.position.toFixed(1)}.`] : [])] },
      { title: "Local landing-page recommendations", body: [pages.length ? `${pages.map((p) => `${p.kind} page: ${p.sessions.toLocaleString("en-CA")} sessions, ${p.leads} leads, ${pc(p.conv, 1)} conversion`).join(". ")}.` : "No tracked page for this area.", medConv != null ? `The median neighbourhood page converts ${pc(medConv, 1)}.` : ""].filter(Boolean), list: ["One page per intent: a buyer guide and a seller valuation page, each with a single form.", "Add a short market snapshot with the month and source named.", "Check the form on mobile and keep it to name, email and one question."] },
      { title: "Content topics", body: [], list: [`Living in ${n.name}: streets, schools, parks and transit`, `${n.name} market snapshot, updated monthly`, `What homes in ${n.name} sold for and how long they took`, `A walking tour of ${n.name}`, `Questions people ask before moving to ${n.name}`] },
      { title: "Internal linking suggestions", body: [], list: [`Link the ${n.name} page to the seller valuation page and the buyer guide.`, "Link each market snapshot to the neighbourhood page and back.", "Link neighbouring area pages to each other so related searches reach the right page.", "Link event and walking tour pages to the neighbourhood page."] },
      { title: "Buyer and seller content themes", body: [`Tracked keywords: ${buyer.length} buyer intent and ${seller.length} seller intent.`], list: ["Buyer: area guide, school and commute questions, first-time buyer steps, how an offer works", "Seller: valuation, when to list, preparing a home, how a private sale works"] },
    ],
  };
}

// ------------------------------------------------------------------ 4. CRM journey planner
export const SEGMENT_PLAN: Record<string, { trigger: string; timing: string; email: string; sms: string; follow: string; goal: string; measure: string }> = {
  "New enquiries": { trigger: "A new enquiry is created", timing: "Day 0, 2, 5, 9 and 14", email: "Welcome, how the process works, a neighbourhood guide matched to the enquiry", sms: "A short check-in on day 5 asking one question, with a reply option", follow: "Inside sales call within the 15 minute target, then an agent introduction after qualification", goal: "Books a consultation", measure: "Consultation booking rate within 21 days" },
  "Active buyers": { trigger: "A buyer is qualified and has an appointment", timing: "Weekly while active", email: "New listings that match the search and a short market note", sms: "Showing reminders only, sent with consent", follow: "Agent contact after each showing", goal: "Signs a buyer agreement", measure: "Signed clients per 100 active buyers" },
  "Active sellers": { trigger: "A seller is qualified", timing: "Weekly while active", email: "Valuation follow-up, preparation checklist and recent nearby sales", sms: "Appointment reminders only, sent with consent", follow: "Agent walks through the valuation in person", goal: "Signs a listing agreement", measure: "Listings signed per 100 active sellers" },
  "Long-term prospects": { trigger: "Qualified but not ready, 90 days or more", timing: "Monthly", email: "A short market update and one useful guide", sms: "None until they ask for it", follow: "A call from inside sales once a quarter", goal: "Re-engages with a request or a reply", measure: "Re-engagement rate per quarter" },
  "Previous buyers": { trigger: "Closing date plus 30 days", timing: "30 days after, then every quarter", email: "Thank you, home care tips and neighbourhood news", sms: "An annual anniversary note, sent with consent", follow: "Personal check-in from the agent each year", goal: "Refers a friend or returns for a sale", measure: "Referral and repeat leads per 100 past clients" },
  "Previous sellers": { trigger: "Closing date plus 30 days", timing: "30 days after, then every quarter", email: "Thank you and neighbourhood news. A buyer guide when they move on.", sms: "An annual anniversary note, sent with consent", follow: "Personal check-in from the agent each year", goal: "Refers a friend or returns as a buyer", measure: "Referral and repeat leads per 100 past clients" },
  "Past clients": { trigger: "Closing date plus 30 days", timing: "30 days after, then every quarter", email: "Home care tips, local events and market notes", sms: "A holiday note, sent with consent", follow: "Annual call from the agent", goal: "Refers a friend or returns for a sale", measure: "Referral and repeat leads per 100 past clients" },
  "Referral partners": { trigger: "A positive review or a referral received", timing: "Within 2 days, then at 30 days", email: "A personal thank you and a short update on the referred client", sms: "None. Use a personal call.", follow: "Personal call from the agent", goal: "Sends another referral", measure: "Referral enquiries per 100 advocates" },
  "Event attendees": { trigger: "Registration or attendance at an event", timing: "Within 24 hours, then day 7", email: "Thanks for coming, slides or photos and the next event", sms: "A reply prompt where consent exists", follow: "Inside sales call for attendees who asked a question", goal: "Enquires after the event", measure: "Enquiries per 100 attendees" },
  "Newsletter subscribers": { trigger: "A subscriber has not clicked in 60 days", timing: "Twice a month", email: "A shorter issue with one clear link and one offer", sms: "None", follow: "Invite to a neighbourhood event", goal: "Clicks through and requests a guide", measure: "Click rate and guide requests per 1,000 subscribers" },
  "Dormant contacts": { trigger: "No engagement in 12 months", timing: "Three sends over 6 weeks", email: "A plain check-in asking if plans changed, with one useful link", sms: "None until they reply by email", follow: "Remove contacts who do not respond, with an unsubscribe option", goal: "Replies or clicks", measure: "Reactivation rate" },
};
export function crmJourney(m: Model, segId: string): Result {
  const s = m.ds.segments.find((x) => x.id === segId) ?? m.ds.segments[0]; const j = SEGMENT_PLAN[s.name]; const eng = div(s.engaged, s.size);
  return {
    tool: "CRM Journey Planner", summary: `Nurture journey for ${s.name}`, queueTitle: `Review the ${s.name} nurture journey`, queueWhy: `${s.size.toLocaleString("en-CA")} contacts, ${pc(eng)} engaged in the last 90 days.`, read: ["CRM segments", "engagement", "dormant groups"],
    sections: [
      { title: "Segment", body: [`${s.name}: ${s.size.toLocaleString("en-CA")} contacts, ${s.engaged.toLocaleString("en-CA")} engaged in the last 90 days (${pc(eng)}). Synthetic. A contact can sit in more than one segment.`] },
      { title: "Trigger", body: [j.trigger] }, { title: "Timing", body: [j.timing] }, { title: "Email", body: [j.email] }, { title: "SMS", body: [j.sms + ". SMS goes only to contacts who consented."] },
      { title: "Follow-up", body: [j.follow] }, { title: "Desired conversion", body: [j.goal] }, { title: "Measurement", body: [j.measure, "Hold a small group out of the journey to show what it adds. Nothing sends until a person approves it."] },
    ],
  };
}

// ------------------------------------------------------------------ 5. Lead quality insights
export function leadQuality(m: Model, f: Filter): Result {
  const ls = select(m, f); const mature = m.ds.leads.filter((l) => CUTOFF - l.created >= 90 * DAY && l.created < f.to);
  const rates = CHANNELS.map((c, i) => { const x = mature.filter((l) => l.src === i); return { name: c.name, n: x.length, rate: div(x.filter((l) => l.tSign >= 0).length, x.length) }; }).filter((x) => x.n >= MIN_SAMPLE && x.rate != null).sort((a, b) => (b.rate as number) - (a.rate as number));
  const early = ls.filter((l) => l.tQual < 0 && l.tLost >= 0); const late = ls.filter((l) => l.tQual >= 0 && l.tLost >= 0);
  const tally = (xs: typeof ls, key: (l: (typeof ls)[number]) => number, names: readonly string[]) => names.map((nm, i) => ({ nm, n: xs.filter((l) => key(l) === i).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const e = tally(early, (l) => l.lostReason, LOST_REASONS), t = tally(late, (l) => l.lostReason, LOST_REASONS);
  const fb = tally(ls.filter((l) => l.fbReason >= 0), (l) => l.fbReason, FEEDBACK_REASONS); const rj = tally(ls.filter((l) => l.rejectReason >= 0), (l) => l.rejectReason, REJECT_REASONS);
  const byHour = Array.from({ length: 24 }, (_, h) => ({ h, med: median(ls.filter((l) => hourOf(l.created) === h).map((l) => (l.tFirst >= 0 ? l.tFirst - l.created : null)).filter((x): x is number => x != null)), n: ls.filter((l) => hourOf(l.created) === h).length })).filter((x) => x.med != null && x.n >= MIN_SAMPLE).sort((a, b) => (b.med as number) - (a.med as number));
  const o = opsStats(ls); const wk = weeklyOps(m).filter((w) => w.median != null); const wLast = wk[wk.length - 1]?.median, wBase = wk.length > 20 ? median(wk.slice(8, 28).map((w) => w.median as number)) : null;
  const share = (x: { n: number }[], n: number) => (n ? pc(x[0].n / n) : "n/a");
  return {
    tool: "Lead Quality Insights", summary: `${ls.length.toLocaleString("en-CA")} anonymized leads in the period`, queueTitle: "Review the lead quality findings", queueWhy: `Best source ${rates[0]?.name ?? "n/a"}. Median response ${o.medianResponse == null ? "n/a" : Math.round(o.medianResponse)} minutes.`, read: ["anonymized lead records", "lost reasons", "agent feedback", "response times"],
    sections: [
      { title: "Strong-performing lead sources", body: [`Share of leads that signed, for leads older than 90 days and sources with at least ${MIN_SAMPLE} leads.`], list: rates.slice(0, 4).map((r) => `${r.name}: ${pc(r.rate, 1)} signed from ${r.n} leads`) },
      { title: "Common qualification issues", body: [early.length >= MIN_SAMPLE && e.length ? `${early.length} leads were lost before qualifying. The most common reason is ${e[0].nm.toLowerCase()} (${share(e, early.length)}).` : "Too few leads lost before qualifying for a pattern."], list: e.slice(0, 3).map((x) => `${x.nm}: ${x.n}`) },
      { title: "Lost-lead patterns", body: [late.length >= MIN_SAMPLE && t.length ? `${late.length} qualified leads were later lost. The most common reason is ${t[0].nm.toLowerCase()} (${share(t, late.length)}).` : "Too few qualified leads lost for a pattern."], list: t.slice(0, 3).map((x) => `${x.nm}: ${x.n}`) },
      { title: "Response-time problems", body: [`Median first response is ${o.medianResponse == null ? "n/a" : Math.round(o.medianResponse) + " minutes"} and ${pc(o.withinSla)} of leads are contacted within 15 minutes. ${wLast != null && wBase != null ? `The latest week is ${Math.round(wLast)} minutes against a baseline of ${Math.round(wBase)}.` : ""}`, byHour[0] ? `Leads created around ${String(byHour[0].h).padStart(2, "0")}:00 wait longest for a first contact, with a median wall-clock wait of ${Math.round(byHour[0].med as number)} minutes. Leads created outside 08:00 to 20:00 wait for the next morning queue.` : ""].filter(Boolean) },
      { title: "Agent feedback themes", body: [fb.length ? `After a held appointment, agents most often cite ${fb[0].nm.toLowerCase()} (${share(fb, fb.reduce((a, x) => a + x.n, 0))}).` : "No agent feedback in the period.", rj.length ? `When agents decline an opportunity, the most common reason is ${rj[0].nm.toLowerCase()}.` : ""].filter(Boolean), list: [...fb.slice(0, 3).map((x) => `Feedback: ${x.nm}, ${x.n}`), ...rj.slice(0, 2).map((x) => `Declined: ${x.nm}, ${x.n}`)] },
    ],
  };
}
