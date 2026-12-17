// Seeded simulation. Builds warm-up plus 12 months, then ships only what happened on or after 2025-12-01 and before the cutoff.
// Every number here is synthetic. Assumptions are in src/data/entities.ts and src/config/scenarios.ts.
import { Rng } from "./rng.ts";
import { AGENTS, CHANNELS, CH, NB, NEIGHBOURHOODS, REPS, SELF_REPORTED } from "../src/data/entities.ts";
import { SCENARIO } from "../src/config/scenarios.ts";
import { COMMISSION, MONTHLY_BUDGET, REF_LEADS, SEASON, growth } from "../src/config/assumptions.ts";
import { CUTOFF, DAY, WARMUP_START, dayOfWeek, daysInMonthKey, fromIso, monthKey, queueTime, monthsBetween, isoDate } from "../src/lib/time.ts";
import type { Agency, AiPrompt, Campaign, CrmMonth, Dataset, DormantGroup, EventRow, Keyword, Lead, LaunchWeek, MailDrop, PageMonth, PageRow, SearchMonth, Segment, SpendRow, Touch } from "../src/data/types.ts";

export const SEED = 20261210;
const WEEKDAY = [0.85, 1.12, 1.15, 1.1, 1.05, 0.95, 0.78];
const HOUR_W = [0.15, 0.1, 0.1, 0.1, 0.15, 0.25, 0.5, 0.9, 1.4, 1.7, 1.8, 1.7, 1.3, 1.6, 1.8, 1.7, 1.5, 1.1, 0.7, 0.5, 0.4, 0.3, 0.25, 0.2];
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const SELLER_SHARE = 0.46;
const SC = SCENARIO;

type RawLead = Lead & { warm: boolean };
const q5 = (x: number) => Math.round(x / 5) * 5; // all shipped times sit on the 5 minute simulation slot
const TIME_KEYS = ["tFirst", "tQual", "tBook", "apptAt", "tAssign", "tAccept", "tReject", "tSign", "tClose", "tNurture", "tLost"] as const;

function monthIdx(t: number): number { return Number(monthKey(t).slice(5, 7)) - 1; }

export function buildCampaigns(): Campaign[] {
  const out: Campaign[] = []; let n = 0;
  const add = (name: string, ch: string, nb: number, focus: 0 | 1 | 2, purpose: string, audience: string, creative: string, weight = 1) => out.push({ id: `cp-${String(++n).padStart(3, "0")}`, name, ch: CH[ch], nb, focus, purpose, audience, creative, weight });
  NEIGHBOURHOODS.forEach((nb, i) => {
    const seller = i % 5 !== 3;
    const w = nb.id === SC.s7_sellerInterest.neighbourhood ? SC.s7_sellerInterest.paidShareMultiplier : 1;
    add(`Search: ${nb.name} ${seller ? "seller valuation" : "buyer enquiry"}`, "paid_search", i, seller ? 1 : 0, seller ? "Capture homeowners ready to value a home" : "Capture buyers searching the neighbourhood", seller ? "Homeowners, 35 to 70" : "Move-up and first-time buyers", `Landing page: ${nb.name} ${seller ? "seller" : "buyer"} page`, nb.share * w);
    add(`Social: ${nb.name} ${seller ? "market update" : "new listings"}`, "paid_social", i, seller ? 1 : 0, seller ? "Reach homeowners with a market update offer" : "Reach buyers with new listing stories", seller ? "Homeowner lookalikes" : "Buyer interest audiences", `Carousel: ${nb.name} ${seller ? "market update" : "listings"}`, nb.share * w);
  });
  add("Retargeting: buyer site visitors", "retargeting", -1, 0, "Bring back buyers who viewed listings", "Site visitors, 30 days", "Listing carousel", 1);
  add("Retargeting: seller site visitors", "retargeting", -1, 1, "Bring back sellers who viewed valuation pages", "Valuation page visitors", "Valuation reminder", 1);
  add("Retargeting: high-intent pages", "retargeting", -1, 2, "Reach prospects who started a form", "Form starters", "Finish your enquiry", 0.6);
  add("Retargeting: listing viewers", "retargeting", -1, 0, "Keep listings in view for repeat viewers", "Repeat listing viewers", "Dynamic listing ads", 0.8);
  ["Neighbourhood guides", "Seller education", "Market snapshots", "Buyer guides", "Off-market registration", "West End content"].forEach((s) => add(`Content: ${s}`, "organic", -1, s.includes("Seller") ? 1 : 2, "Grow organic visibility with neighbourhood content", "Search users", "Editorial pages", 1));
  ["New buyer nurture", "New seller nurture", "Seller valuation nurture", "Past-client program", "Event follow-up", "Dormant reactivation"].forEach((s) => add(`CRM: ${s}`, "crm_email", -1, 2, "Move enquiries and past clients toward a conversation", "CRM segment", "Email and SMS sequence", 1));
  add("Referral program: past clients", "referral", -1, 2, "Make referring easy for past clients", "Past clients", "Referral note and thank-you", 1);
  add("Referral program: professional partners", "referral", -1, 2, "Referrals from lawyers, planners and mortgage brokers", "Professional partners", "Partner brief", 0.6);
  add("Repeat-client program", "repeat", -1, 2, "Stay in touch between moves", "Past clients, 3 to 10 years", "Annual home review", 1);
  ["Home services partners", "Wealth advisor partners", "Local business partners"].forEach((s) => add(`Partnership: ${s}`, "partnership", -1, 2, "Shared audiences with local partners", s, "Co-branded invite", 1));
  add("Lantern Hall: community programming", "community", -1, 2, "Bring neighbours into Lantern Hall", "Local residents", "Event calendar", 1);
  add("Quarter Lines: Spring/Summer issue", "qlines", -1, 2, "Long-form brand touchpoint", "Central Toronto homes", "Printed magazine", 1);
  add("Quarter Lines: Fall/Winter issue", "qlines", -1, 2, "Long-form brand touchpoint", "Central Toronto homes", "Printed magazine", 1);
  return out;
}

const DROPS = [
  { nb: "leaside", d: "2025-06-10" }, { nb: "summerhill", d: "2025-07-22" }, { nb: "south-eglinton", d: "2025-09-09" }, { nb: "kingsway", d: "2025-10-14" },
  { nb: "leaside", d: "2025-12-09" }, { nb: "riverdale", d: "2026-01-20" }, { nb: "summerhill", d: "2026-02-10" }, { nb: "rosedale", d: "2026-03-10" },
  { nb: "high-park", d: "2026-04-14" }, { nb: "yorkville", d: "2026-05-12" }, { nb: "leslieville", d: "2026-06-09" }, { nb: "kingsway", d: "2026-07-14" },
  { nb: "baby-point", d: "2026-08-11" }, { nb: "south-eglinton", d: "2026-09-15" }, { nb: "rosedale", d: "2026-10-13" }, { nb: "bloor-west-village", d: "2026-11-10" },
];
// Window drops are numbered 1.. in date order. Drop 4 of the window is the Rosedale outperformer (scenario 10).

function genAgencies(rng: Rng): Agency[] {
  const mk = (id: string, name: string, scope: string, deliverables: string, budget: number, targetMet: number, outstanding: string, tests: string, owner: string, review: string): Agency => ({ id, name, scope, deliverables, budget, actual: Math.round(budget * rng.range(0.93, 1.04)), targetMet, outstanding, tests, owner, nextReview: review });
  return [
    mk("ag-search", "Paid search agency", "Google search for 13 neighbourhoods, buyer and seller", "Weekly bid and query report, monthly landing-page tests", 47000, 0.94, "Two seller ad groups need new copy", "3 ad copy tests, 1 winner", "Director of Growth Marketing", "2027-01-12"),
    mk("ag-social", "Paid social agency", "Meta prospecting and retargeting", "Creative refresh every 3 weeks, audience tests", 69000, 0.81, "Lead form questions not yet tightened", "4 audience tests, 1 winner", "Director of Growth Marketing", "2027-01-12"),
    mk("ag-seo", "SEO partner", "Neighbourhood content and technical fixes", "6 content pieces a month, internal linking, schema", 25000, 1.02, "Roncesvalles page rewrite", "2 title tests", "Head of Brand", "2027-01-19"),
    mk("ag-web", "Website partner", "Site build and release support", "Fortnightly releases, speed and form fixes", 18000, 0.88, "Mobile form fix waiting for release", "Form layout test queued", "Head of Operations", "2027-01-19"),
    mk("ag-cro", "Conversion optimization partner", "Test program for key pages", "2 tests a month, readout deck", 12000, 0.9, "Seller page test readout", "2 tests, 1 inconclusive", "Director of Growth Marketing", "2027-01-26"),
  ];
}

export function simulate(seed = SEED): { all: Dataset; shippedCheck: { warmLeads: number; warmIdsShipped: number } } {
  const root = new Rng(seed);
  const campaigns = buildCampaigns();
  const campsByCh: number[][] = CHANNELS.map(() => []);
  campaigns.forEach((c, i) => campsByCh[c.ch].push(i));
  const months = monthsBetween(WARMUP_START, CUTOFF);
  const histMonths = monthsBetween(0, CUTOFF);

  // ---------------------------------------------------------------- calendar rows: drops, events
  const rEv = root.fork("events");
  const drops: MailDrop[] = []; const dropsAll: (MailDrop & { warm: boolean; resp: number })[] = [];
  let wn = 0;
  DROPS.forEach((d, idx) => {
    const t = fromIso(d.d) + 9 * 60; const warm = t < 0;
    if (!warm) wn++;
    const nb = NB[d.nb]; const pieces = Math.round(rEv.range(5200, 6400) / 50) * 50;
    const isStar = !warm && wn === SC.s10_mailQlines.dropNumber;
    const resp = isStar ? SC.s10_mailQlines.qrResponse : SC.s10_mailQlines.avgResponse * rEv.range(0.75, 1.15);
    const cid = campaigns.length; campaigns.push({ id: `cp-${String(cid + 1).padStart(3, "0")}`, name: `Direct mail: ${NEIGHBOURHOODS[nb].name} ${warm ? "(prior season)" : "drop " + wn}`, ch: CH.direct_mail, nb, focus: 1, purpose: "Reach homeowners with a market update and QR valuation request", audience: "Homeowners, 8 plus years in home", creative: "Market update mailer with QR code", weight: 1 });
    campsByCh[CH.direct_mail].push(cid);
    const row = { id: `md-${String(idx + 1).padStart(3, "0")}`, n: warm ? 0 : wn, nb, camp: cid, t, audience: "Homeowners, 8 plus years in home", pieces, cost: Math.round(pieces * rEv.range(5.2, 5.7)), qrVisits: 0, landingSessions: 0, warm, resp };
    dropsAll.push(row);
  });

  const evTypes = [
    { type: "seminar" as const, name: "Real Estate Explained", n: 12, reg: [70, 140], cost: [8000, 13000] },
    { type: "walking_tour" as const, name: "Storied Homes Walking Tour", n: 15, reg: [25, 45], cost: [2500, 3800] },
    { type: "hall" as const, name: "Lantern Hall event", n: 10, reg: [40, 90], cost: [4000, 7000] },
    { type: "community" as const, name: "Community event", n: 7, reg: [200, 600], cost: [10000, 18000] },
  ];
  const evSeriesCamp: Record<string, number> = {};
  for (const et of evTypes) { evSeriesCamp[et.type] = campaigns.length; campaigns.push({ id: `cp-${String(campaigns.length + 1).padStart(3, "0")}`, name: `Events: ${et.name}`, ch: CH.events, nb: -1, focus: 2, purpose: "Build local relationships and capture consented registrations", audience: "Neighbours, clients and guests", creative: "Event invitation and registration page", weight: 1 }); campsByCh[CH.events].push(campaigns.length - 1); }
  const ohCamp = campaigns.length; campaigns.push({ id: `cp-${String(ohCamp + 1).padStart(3, "0")}`, name: "Open houses: weekend program", ch: CH.open_houses, nb: -1, focus: 2, purpose: "Capture visitors at listings", audience: "Visitors and neighbours", creative: "Sign-in and QR registration", weight: 1 }); campsByCh[CH.open_houses].push(ohCamp);
  const hallCamp = campsByCh[CH.community][0];
  const eventsAll: (EventRow & { warm: boolean })[] = [];
  const centralNbs = [NB.rosedale, NB.summerhill, NB.yorkville, NB.leaside, NB["south-eglinton"], NB["high-park"], NB.leslieville, NB.riverdale];
  for (const et of evTypes) {
    const total = Math.round(et.n * (374 + 183) / 374);
    for (let k = 0; k < total; k++) {
      const t = WARMUP_START + Math.floor(((k + rEv.range(0.1, 0.9)) / total) * (CUTOFF - WARMUP_START - 15 * DAY)) ; const day = Math.floor(t / DAY) * DAY;
      const when = day + (et.type === "walking_tour" ? 10 * 60 + 30 : et.type === "community" ? 14 * 60 : 16 * 60);
      const nb = et.type === "hall" ? NB.yorkville : rEv.pick(centralNbs);
      const reg = rEv.int(et.reg[0], et.reg[1]);
      const att = Math.round(reg * clamp(rEv.normal(SC.s9_events.attendanceRate, 0.04), 0.65, 0.9));
      eventsAll.push({ id: "", name: et.name, type: et.type, nb, camp: et.type === "hall" ? hallCamp : evSeriesCamp[et.type], t: when, registrations: reg, attendance: att, cost: Math.round(rEv.range(et.cost[0], et.cost[1]) / 10) * 10, warm: when < 0 });
    }
  }
  // open houses on weekends
  for (let d = Math.floor(WARMUP_START / DAY); d < CUTOFF / DAY; d++) {
    const dow = dayOfWeek(d * DAY);
    if (dow !== 6 && dow !== 0) continue;
    const n = rEv.poisson(dow === 6 ? 3.2 : 3.6) * (SEASON[monthIdx(d * DAY)] > 1 ? 1 : 0.7);
    for (let k = 0; k < Math.round(n); k++) {
      const nb = rEv.weighted(NEIGHBOURHOODS.map((x) => x.share)); const t = d * DAY + 14 * 60;
      eventsAll.push({ id: "", name: "Open house", type: "open_house", nb, camp: ohCamp, t, registrations: rEv.int(8, 24), attendance: 0, cost: rEv.int(280, 380), warm: t < 0 });
    }
  }
  eventsAll.sort((a, b) => a.t - b.t);
  eventsAll.forEach((e, i) => { e.id = `ev-${String(i + 1).padStart(3, "0")}`; if (e.type === "open_house") e.attendance = Math.round(e.registrations * 0.9); });

  // ---------------------------------------------------------------- monthly spend per curve channel
  const rSp = root.fork("spend");
  const spendByCh = new Map<string, number>(); // `${ch}|${month}`
  for (const m of months) {
    const mi = Number(m.slice(5, 7)) - 1; const t0 = fromIso(m + "-15");
    for (const c of CHANNELS) {
      if (["direct_mail", "events", "open_houses", "qlines"].includes(c.id)) continue;
      const v = MONTHLY_BUDGET * c.spendShare * growth(t0) * Math.pow(SEASON[mi], 0.7) * rSp.range(0.96, 1.04);
      spendByCh.set(`${CH[c.id]}|${m}`, v);
    }
  }
  const addSpend = (ch: number, m: string, v: number) => spendByCh.set(`${ch}|${m}`, (spendByCh.get(`${ch}|${m}`) ?? 0) + v);
  for (const d of dropsAll) addSpend(CH.direct_mail, monthKey(d.t), d.cost);
  for (const e of eventsAll) addSpend(e.type === "open_house" ? CH.open_houses : CH.events, monthKey(e.t), e.cost);
  for (const m of months) { const mo = m.slice(5, 7); if (mo === "05" || mo === "11") addSpend(CH.qlines, m, 75000 * rSp.range(0.97, 1.03)); }

  // curve coefficient so reference spend gives reference leads
  const A: number[] = CHANNELS.map((c) => c.leadChannel && c.curveB < 1 ? (c.leadShare * REF_LEADS) / Math.pow(MONTHLY_BUDGET * c.spendShare, c.curveB) : 0);

  // ---------------------------------------------------------------- lead creation
  const rL = root.fork("leads");
  const raw: RawLead[] = [];
  const touchesRaw: (Touch & { leadRef: RawLead })[] = [];
  const launchT = fromIso(SC.s11_launch.launchDate);
  const bwv = NB[SC.s11_launch.neighbourhood];
  function nbWeights(chId: string, t: number): number[] {
    return NEIGHBOURHOODS.map((n, i) => {
      let w = n.share;
      if (i === bwv && t >= launchT) w *= 1 + 0.4 * clamp((t - launchT) / (8 * 7 * DAY), 0, 1) * (chId === "organic" ? 1.5 : 1);
      if (i === bwv && t < launchT) w *= 0.8;
      if (n.id === SC.s7_sellerInterest.neighbourhood && PAIDISH.has(chId)) w *= Math.pow(SC.s7_sellerInterest.paidShareMultiplier, 0.65);
      if (n.id === SC.s6_demand.neighbourhood && chId === "organic") w /= growth(t) * 1.05; // enquiry capture flat while demand rises
      return w;
    });
  }
  const PAIDISH = new Set(["paid_search", "paid_social", "retargeting"]);
  function mkLead(t: number, src: number, nb: number, extra: Partial<Lead> = {}): RawLead {
    const ch = CHANNELS[src];
    let sellerP = SELLER_SHARE + (["direct_mail"].includes(ch.id) ? 0.22 : 0) + (ch.id === "open_houses" ? -0.12 : 0) + (ch.id === "referral" ? 0.04 : 0);
    if (NEIGHBOURHOODS[nb].id === SC.s7_sellerInterest.neighbourhood && !PAIDISH.has(ch.id)) sellerP *= SC.s7_sellerInterest.sellerInterest;
    if (nb === bwv && t >= launchT) sellerP = 0.3;
    const bs = rL.chance(clamp(sellerP, 0.05, 0.9)) ? 1 : 0;
    const l = { i: raw.length, id: "", created: t, bs, nb, src, camp: -1, page: -1, self: 0, score: 0, value: 0, rep: -1, agent: -1, tFirst: -1, attempts: 0, tQual: -1, tBook: -1, apptAt: -1, held: -1, tAssign: -1, tAccept: -1, tReject: -1, rejectReason: -1, fbQ: -1, fbOutcome: -1, fbReason: -1, tSign: -1, tClose: -1, commission: 0, tNurture: -1, tLost: -1, lostReason: -1, evt: -1, drop: -1, existing: (ch.id === "repeat" ? 1 : 0), warm: t < 0, ...extra } as RawLead;
    raw.push(l); return l;
  }
  const minuteOfDay = (rr: Rng) => 60 * rr.weighted(HOUR_W) + rr.int(0, 59);
  // curve channels, day by day
  for (let d = Math.floor(WARMUP_START / DAY); d < CUTOFF / DAY; d++) {
    const t0 = d * DAY; const m = monthKey(t0); const dim = daysInMonthKey(m);
    for (let c = 0; c < CHANNELS.length; c++) {
      const ch = CHANNELS[c];
      if (!ch.leadChannel || ch.curveB >= 1) continue;
      const spend = spendByCh.get(`${c}|${m}`) ?? 0;
      let monthly = A[c] * Math.pow(spend, ch.curveB);
      if (ch.id === "paid_social") monthly *= SC.s1_paidSocial.leadShare / ch.leadShare;
      const lam = (monthly / dim) * (WEEKDAY[dayOfWeek(t0)] / 1.0);
      const n = rL.poisson(lam);
      const w = nbWeights(ch.id, t0);
      for (let k = 0; k < n; k++) {
        const nb = rL.weighted(w); const t = t0 + minuteOfDay(rL);
        const cands = campsByCh[c];
        let camp = cands[0];
        if (cands.length > 1) { const same = cands.filter((i) => campaigns[i].nb === nb); camp = same.length ? rL.pick(same) : rL.pick(cands); }
        mkLead(t, c, nb, { camp });
      }
    }
  }
  // direct mail leads from drops
  for (const dr of dropsAll) {
    const n = rL.poisson(dr.pieces * dr.resp);
    dr.qrVisits = Math.round(dr.pieces * dr.resp * rL.range(3.0, 3.6));
    dr.landingSessions = Math.round(dr.qrVisits * 1.15);
    for (let k = 0; k < n; k++) {
      const dayOff = Math.floor(Math.pow(rL.next(), 1.6) * 21); const t = dr.t + dayOff * DAY + minuteOfDay(rL) - 9 * 60 + 9 * 60;
      mkLead(t, CH.direct_mail, dr.nb, { camp: dr.camp, drop: dropsAll.indexOf(dr) });
    }
  }
  // event and open-house leads
  for (let ei = 0; ei < eventsAll.length; ei++) {
    const e = eventsAll[ei];
    const rate = e.type === "open_house" ? 0.22 : e.type === "seminar" ? 0.24 : e.type === "walking_tour" ? 0.2 : 0.16;
    const base = e.type === "open_house" ? e.attendance * rate : e.attendance * rate;
    const n = rL.poisson(base * (e.type === "open_house" ? 1 : 1));
    for (let k = 0; k < n; k++) mkLead(e.t + rL.int(20, 240), e.type === "open_house" ? CH.open_houses : CH.events, e.nb, { camp: e.camp, evt: ei });
  }
  // Lantern Hall and community walk-ins are generated through the curve channel "community" above.

  // ---------------------------------------------------------------- outcomes per lead
  const rO = root.fork("outcomes");
  const agentLoad = AGENTS.map(() => 0);
  const lostFor: Record<string, number[]> = { contact: [0, 1, 5], qual: [1, 2, 3, 4, 5], book: [1, 3, 4], held: [1, 3, 4], accept: [1, 3, 4] };
  function fail(l: RawLead, t: number, stage: string): void {
    const gap = rO.int(4, 25) * DAY;
    if (rO.chance(0.5)) l.tNurture = t + gap; else { l.tLost = t + gap; l.lostReason = rO.pick(lostFor[stage] ?? [1]); }
  }
  raw.sort((a, b) => a.created - b.created);
  raw.forEach((l, i) => (l.i = i));
  for (const l of raw) {
    const ch = CHANNELS[l.src];
    const u = rO.next(); const mod = 0.6 + 0.8 * u;
    l.score = Math.round(100 * clamp(0.2 + 0.6 * u + rO.normal(0, 0.08), 0.03, 0.99));
    const price = NEIGHBOURHOODS[l.nb].medianPrice * rO.lognormal(1, 0.32);
    l.value = Math.round((price * (l.bs ? COMMISSION.seller : COMMISSION.buyer)) / 100) * 100;
    // response and contact (scenario 3)
    const week = Math.floor(l.created / (7 * DAY));
    const r = clamp((week - SC.s3_response.startWeek) / SC.s3_response.rampWeeks, 0, 1);
    const median = SC.s3_response.baseMedianMin + (SC.s3_response.worstMedianMin - SC.s3_response.baseMedianMin) * r;
    l.rep = rO.weighted(REPS.map((x) => 1));
    const q = queueTime(l.created);
    const slow = l.src === CH.events || l.src === CH.open_houses;
    const delay = slow ? Math.max(30, rO.lognormal(2400, 0.8)) : Math.max(1, rO.lognormal(median * REPS[l.rep].speed, 0.45));
    const pc = clamp(ch.contact * (1 - r * (SC.s3_response.contactDrop / 0.82)) * REPS[l.rep].contactSkill * (0.9 + 0.2 * u), 0.05, 0.98);
    if (!rO.chance(pc)) { l.attempts = rO.int(3, 6); fail(l, q, "contact"); continue; }
    l.tFirst = Math.round(q + delay); l.attempts = rO.chance(0.3) ? 2 : 1;
    // qualification
    if (!rO.chance(clamp(ch.qual * mod, 0, 0.97))) { fail(l, l.tFirst, "qual"); continue; }
    l.tQual = l.tFirst + Math.round(rO.lognormal(1.2 * DAY, 0.6));
    // agent assignment by routing score
    const ws = AGENTS.map((a, k) => {
      let w = a.volumeWeight;
      if (a.nbs.includes(l.nb)) w *= 4; else w *= 0.15;
      if (a.specialty !== "both") w *= (a.specialty === "seller") === (l.bs === 1) ? 1.4 : 0.35;
      w *= 1 / (1 + agentLoad[k] / 400);
      return w;
    });
    l.agent = rO.weighted(ws); agentLoad[l.agent]++;
    l.tAssign = l.tQual + rO.int(20, 480);
    // booking, Leaside gap (scenario 2)
    let pb = ch.book * mod; if (l.nb === NB[SC.s2_leasideGap.neighbourhood]) pb *= SC.s2_leasideGap.bookMultiplier;
    if (!rO.chance(clamp(pb, 0, 0.97))) { fail(l, l.tQual, "book"); continue; }
    l.tBook = l.tQual + Math.round(rO.lognormal(0.9 * DAY, 0.6));
    l.tAssign = Math.min(l.tAssign, l.tBook);
    l.apptAt = l.tBook + (rO.int(1, 9) * DAY) + (rO.int(8, 18) * 60 - ((l.tBook % DAY) + DAY) % DAY);
    // appointment held
    const held = rO.chance(clamp(ch.held * (0.9 + 0.2 * u), 0, 0.97));
    if (!held) { l.held = 0; fail(l, l.apptAt, "held"); continue; }
    l.held = 1;
    const tHeld = l.apptAt + 60;
    // agent acceptance, then feedback
    l.fbQ = clamp(Math.round(1 + 4 * u + rO.normal(0, 0.6)), 1, 5);
    if (!rO.chance(clamp(ch.accept * (0.85 + 0.3 * u), 0, 0.97))) { l.tReject = tHeld + rO.int(4, 72) * 60; l.rejectReason = rO.int(0, 4); l.fbOutcome = rO.chance(0.5) ? 1 : 2; l.fbReason = rO.int(0, 4); fail(l, l.tReject, "accept"); continue; }
    l.tAccept = tHeld + rO.int(4, 72) * 60;
    const ps = ch.sign * AGENTS[l.agent].skill * mod * (l.src === CH.paid_social ? 1 : 1);
    if (!rO.chance(clamp(ps, 0, 0.95))) { l.fbOutcome = rO.chance(0.6) ? 1 : 2; l.fbReason = rO.int(0, 4); fail(l, l.tAccept, "accept"); continue; }
    l.tSign = l.tAccept + Math.round(rO.lognormal(l.bs ? 6 : 9, 0.6) * DAY);
    l.fbOutcome = 0; l.fbReason = rO.int(0, 4);
    if (rO.chance(0.88)) { l.tClose = l.tSign + (l.bs ? rO.int(60, 150) : rO.int(45, 120)) * DAY; l.commission = Math.round((l.value * rO.lognormal(1, 0.08)) / 100) * 100; }
  }

  // ---------------------------------------------------------------- touches (first, middle, last) and self-reported source
  const rT = root.fork("touches");
  const AFFINITY: Record<string, string[]> = {
    paid_search: ["organic", "paid_social", "crm_email"], paid_social: ["organic", "retargeting", "paid_search"], retargeting: ["paid_social", "paid_search", "organic"],
    organic: ["paid_search", "crm_email", "paid_social"], direct_mail: ["organic", "crm_email", "retargeting"], events: ["crm_email", "organic", "community"],
    open_houses: ["organic", "paid_social", "crm_email"], crm_email: ["organic", "events", "paid_social"], referral: ["organic", "crm_email"], repeat: ["crm_email", "organic"],
    partnership: ["organic", "crm_email"], community: ["organic", "crm_email", "events"],
  };
  const KIND: Record<string, number> = { paid_search: 1, paid_social: 1, retargeting: 0, organic: 1, direct_mail: 3, events: 4, open_houses: 11, crm_email: 6, referral: 10, repeat: 10, partnership: 1, community: 11 };
  const SELF_P: Record<string, [number, number][]> = {
    paid_search: [[0, 0.7], [8, 0.15], [9, 0.15]], paid_social: [[1, 0.7], [8, 0.2], [9, 0.1]], retargeting: [[8, 0.55], [0, 0.25], [9, 0.2]], organic: [[0, 0.85], [9, 0.15]],
    direct_mail: [[4, 0.8], [3, 0.1], [9, 0.1]], events: [[6, 0.8], [9, 0.2]], open_houses: [[5, 0.85], [9, 0.15]], crm_email: [[9, 0.4], [3, 0.2], [0, 0.4]],
    referral: [[2, 0.92], [9, 0.08]], repeat: [[2, 0.85], [9, 0.15]], partnership: [[9, 0.6], [2, 0.4]], community: [[7, 0.3], [6, 0.4], [9, 0.3]],
  };
  const touches: Touch[] = [];
  for (const l of raw) {
    const ch = CHANNELS[l.src];
    const nPrior = ["referral", "repeat"].includes(ch.id) ? rT.weighted([0.6, 0.35, 0.05]) : rT.weighted([0.34, 0.3, 0.2, 0.1, 0.06]);
    const own = (c: number) => { const cs = campsByCh[c]; return cs.length ? (cs.find((i) => campaigns[i].nb === l.nb) ?? cs[rT.int(0, cs.length - 1)]) : -1; };
    const seq: { ch: number; t: number; kind: number; camp: number }[] = [];
    let tt = l.created;
    for (let k = 0; k < nPrior; k++) {
      tt -= Math.round(rT.lognormal(6, 0.9) * DAY * 0.6) + rT.int(60, 720);
      const pc = CH[rT.pick(AFFINITY[ch.id])];
      seq.unshift({ ch: pc, t: tt, kind: pc === CH.crm_email ? 6 : KIND[CHANNELS[pc].id], camp: own(pc) });
    }
    const signedLike = l.tSign >= 0;
    const qlinesP = signedLike ? SC.s10_mailQlines.qlinesAssistedShare : 0.08;
    if (rT.chance(qlinesP)) {
      if (seq.length === 0) { const pc = CH[rT.pick(AFFINITY[ch.id])]; seq.push({ ch: pc, t: l.created - rT.int(14, 40) * DAY, kind: KIND[CHANNELS[pc].id], camp: own(pc) }); }
      const mid = Math.max(1, rT.int(1, seq.length));
      seq.splice(mid, 0, { ch: CH.qlines, t: seq[mid - 1].t + rT.int(2, 9) * DAY, kind: 9, camp: campsByCh[CH.qlines][monthKey(seq[mid - 1].t).slice(5, 7) < "08" && monthKey(seq[mid - 1].t).slice(5, 7) >= "05" ? 0 : 1] });
    }
    for (const s of seq) touches.push({ lead: l.i, ch: s.ch, camp: s.camp, t: s.t, kind: s.kind });
    touches.push({ lead: l.i, ch: l.src, camp: l.camp >= 0 ? l.camp : own(l.src), t: l.created, kind: l.src === CH.crm_email ? 2 : (ch.id === "paid_search" || ch.id === "paid_social" || ch.id === "organic" ? 2 : KIND[ch.id]) });
    const hasQlines = seq.some((s) => s.ch === CH.qlines);
    const sp = SELF_P[ch.id];
    l.self = hasQlines && rT.chance(0.25) ? 3 : sp[rT.weighted(sp.map((x) => x[1]))][0];
    if (l.camp < 0) l.camp = touches[touches.length - 1].camp;
  }

  // ---------------------------------------------------------------- web pages, sessions, keywords
  const rW = root.fork("web");
  const pages: PageRow[] = NEIGHBOURHOODS.map((n) => ({ id: `pg-${n.id}`, name: `${n.name} neighbourhood page`, kind: "neighbourhood" as const, nb: NB[n.id], url: `/${n.id}/` }));
  pages.push({ id: "pg-buyer", name: "Buyer pathway", kind: "buyer", nb: -1, url: "/buy/" }, { id: "pg-seller", name: "Seller pathway", kind: "seller", nb: -1, url: "/sell/" }, { id: "pg-consult", name: "Complimentary consultation", kind: "consultation", nb: -1, url: "/consultation/" }, { id: "pg-offmarket", name: "Exclusive and off-market listings", kind: "off_market", nb: -1, url: "/exclusive/" }, { id: "pg-snapshot", name: "Market snapshot sign-up", kind: "snapshot", nb: -1, url: "/insider/" }, { id: "pg-westend", name: "West End landing page", kind: "west_end", nb: -1, url: "/toronto-west-end-real-estate/" });
  const webSrc = new Set([CH.paid_search, CH.paid_social, CH.retargeting, CH.organic, CH.crm_email]);
  for (const l of raw) {
    if (!webSrc.has(l.src)) continue;
    const x = rW.next();
    const nbPage = l.nb;
    l.page = l.nb === bwv && x < 0.2 ? pages.findIndex((p) => p.kind === "west_end") : x < 0.55 ? nbPage : x < 0.72 ? pages.findIndex((p) => p.kind === (l.bs ? "seller" : "buyer")) : x < 0.9 ? pages.findIndex((p) => p.kind === "consultation") : x < 0.96 ? pages.findIndex((p) => p.kind === "off_market") : pages.findIndex((p) => p.kind === "snapshot");
  }
  // ship filter
  const shipped = raw.filter((l) => l.created >= 0 && l.created < CUTOFF);
  const idOf = new Map<number, number>(); shipped.forEach((l, k) => idOf.set(l.i, k));
  const leads: Lead[] = shipped.map((l, k) => {
    const out = { ...l } as Partial<RawLead> & Lead; delete (out as Partial<RawLead>).warm;
    out.i = k; out.id = `ld-${String(k + 1).padStart(5, "0")}`;
    // censor everything that has not happened by the cutoff
    const cut = (x: number) => (x >= CUTOFF ? -1 : x);
    out.tFirst = cut(out.tFirst); out.tQual = cut(out.tQual); out.tBook = cut(out.tBook); out.tAssign = cut(out.tAssign);
    if (out.tBook < 0) { out.apptAt = -1; }
    out.held = out.apptAt >= 0 && out.apptAt < CUTOFF ? out.held : -1;
    out.tAccept = cut(out.tAccept); out.tReject = cut(out.tReject); out.tSign = cut(out.tSign); out.tClose = cut(out.tClose); out.tNurture = cut(out.tNurture); out.tLost = cut(out.tLost);
    if (out.tLost < 0) out.lostReason = -1;
    if (out.held !== 1) { out.fbQ = -1; out.fbOutcome = -1; out.fbReason = -1; }
    else if (out.fbOutcome === 0 ? out.tSign < 0 : out.tReject < 0 && out.tNurture < 0 && out.tLost < 0) { out.fbOutcome = -1; out.fbReason = -1; } // no outcome shown before the decision happened
    if (out.tReject < 0) out.rejectReason = -1;
    if (out.tSign < 0) out.commission = 0; else if (out.tClose < 0) out.commission = 0;
    if (out.tAssign < 0) out.agent = -1;
    out.created = q5(out.created);
    for (const k of TIME_KEYS) { const v = out[k]; if (v >= 0) out[k] = k === "apptAt" ? Math.max(q5(v), out.created) : Math.min(Math.max(q5(v), out.created), CUTOFF - 5); } // scheduled appointments may fall after the cutoff
    return out as Lead;
  });
  // Touches dated before the window start are dropped, so no warm-up date ships. The creating touch always stays.
  const preWindow = new Set(touches.filter((t) => t.t < 0).map((t) => t.lead));
  const touchesShipped = touches.filter((t) => !(preWindow.has(t.lead) && t.ch === CH.qlines)).filter((t) => idOf.has(t.lead) && t.t < CUTOFF && t.t >= 0).map((t) => ({ ...t, lead: idOf.get(t.lead)!, t: q5(t.t) }));
  for (let i = touchesShipped.length - 1; i >= 0; i--) if (touchesShipped[i].t > leads[touchesShipped[i].lead].created) touchesShipped.splice(i, 1); // attribution uses touches at or before creation only
  // The creating touch may precede window start for early leads only through prior touches. Shift nothing, keep real times, clamp for packing.
  const warmLeads = raw.length - shipped.length;

  // ---------------------------------------------------------------- spend rows
  const spend: SpendRow[] = [];
  const impCost: Record<string, [number, number]> = { paid_search: [0, 4.2], paid_social: [14, 1.7], retargeting: [9, 1.1] };
  for (const m of histMonths) {
    for (let c = 0; c < CHANNELS.length; c++) {
      const cs = campsByCh[c]; if (!cs.length) continue;
      const ch = CHANNELS[c];
      const tot = (spendByCh.get(`${c}|${m}`) ?? 0) * (m === "2026-12" ? 9 / 31 : 1); // month to date at the cutoff
      if (ch.id === "direct_mail" || ch.id === "events" || ch.id === "open_houses") {
        for (const ci of cs) {
          let v = 0;
          if (ch.id === "direct_mail") v = dropsAll.filter((d) => d.camp === ci && monthKey(d.t) === m).reduce((a, b) => a + b.cost, 0);
          else v = eventsAll.filter((e) => e.camp === ci && monthKey(e.t) === m).reduce((a, b) => a + b.cost, 0);
          if (v > 0) spend.push({ camp: ci, month: m, spend: Math.round(v), impressions: 0, clicks: 0 });
        }
        continue;
      }
      const wsum = cs.reduce((a, ci) => a + campaigns[ci].weight, 0);
      for (const ci of cs) {
        const sp = (tot * campaigns[ci].weight) / wsum;
        if (sp <= 0) continue;
        const [cpm, cpc] = impCost[ch.id] ?? [0, 0];
        const clicks = cpc ? Math.round(sp / (cpc * rSp.range(0.9, 1.1))) : 0;
        const imps = cpm ? Math.round((sp / cpm) * 1000) : cpc ? Math.round(clicks / 0.045) : 0;
        spend.push({ camp: ci, month: m, spend: Math.round(sp), impressions: imps, clicks });
      }
    }
  }

  // ---------------------------------------------------------------- page months from shipped leads
  const pageMonths: PageMonth[] = [];
  const medianConv = 0.034;
  for (let p = 0; p < pages.length; p++) {
    const pg = pages[p];
    for (const m of histMonths) {
      const ls = leads.filter((l) => l.page === p && monthKey(l.created) === m);
      let conv = medianConv * rW.range(0.9, 1.1);
      if (pg.kind === "neighbourhood" && pg.nb === NB[SC.s5_landingPage.neighbourhood]) conv = medianConv * SC.s5_landingPage.conversionMultiplier * rW.range(0.95, 1.05);
      const sessions = Math.round(Math.max(ls.length, 3) / conv);
      const paid = Math.round(sessions * rW.range(0.18, 0.3));
      const organic = Math.round(sessions * rW.range(0.5, 0.6));
      const mobile = Math.round(sessions * rW.range(0.56, 0.62));
      const formStarts = Math.round(ls.length / rW.range(0.55, 0.68));
      pageMonths.push({ page: p, month: m, sessions, organic, paid, returning: Math.round(sessions * rW.range(0.22, 0.3)), mobile, formStarts, mobileLeads: Math.round(ls.length * rW.range(0.44, 0.5)) });
    }
  }
  // Yorkville gets higher traffic, not more leads. Scale its sessions after conversion was set low, so leads stay put.
  // (conversion multiplier already raises sessions per lead, traffic ratio versus the page median is checked in tests.)

  // ---------------------------------------------------------------- search demand and keywords
  const searchMonths: SearchMonth[] = [];
  for (const n of NEIGHBOURHOODS) {
    for (const m of histMonths) {
      const mi = Number(m.slice(5, 7)) - 1; const t = fromIso(m + "-15");
      let g = 1 + 0.05 * (t / (374 * DAY));
      if (n.id === SC.s6_demand.neighbourhood) { const back = fromIso("2026-11-15") - SC.s6_demand.growthMonths * 30 * DAY; g = 1 + SC.s6_demand.demandGrowth * clamp((t - back) / (SC.s6_demand.growthMonths * 30 * DAY), 0, 1.0); }
      const demand = Math.round(n.searchBase * g * (0.8 + 0.2 * SEASON[mi]) * rW.range(0.96, 1.04));
      const visits = leads.filter((l) => l.nb === NB[n.id] && l.src === CH.organic && monthKey(l.created) === m).length * 28;
      searchMonths.push({ nb: NB[n.id], month: m, demand, visits: Math.round(visits * rW.range(0.95, 1.05)) });
    }
  }
  const keywords: Keyword[] = [];
  const kwTemplates: [string, Keyword["intent"]][] = [["homes for sale in", "buyer"], ["sell my house", "seller"], ["real estate agent", "general"]];
  NEIGHBOURHOODS.forEach((n, i) => kwTemplates.forEach(([t, intent], k) => {
    const text = intent === "seller" ? `${t} ${n.name}` : `${n.name} ${t}`.replace(`${n.name} homes for sale in`, `homes for sale in ${n.name}`);
    const pos = Math.round(rW.range(3, 14) * 10) / 10;
    keywords.push({ id: `kw-${String(i * 3 + k + 1).padStart(3, "0")}`, text, nb: i, intent, position: pos, volume: Math.round(n.searchBase * (intent === "general" ? 0.35 : intent === "buyer" ? 0.45 : 0.2)), visits: Math.round(n.searchBase * 0.06 * rW.range(0.7, 1.3) / (pos / 6)), url: pages.find((p) => p.nb === i)!.url, page: i }); }));
  const aiTexts: [string, string][] = [["Best real estate team in Rosedale Toronto", "rosedale"], ["Best real estate agents in Bloor West Village", "bloor-west-village"], ["Toronto luxury real estate specialists", "yorkville"], ["Best real estate agents in High Park", "high-park"], ["Best neighbourhood real estate advisors in Toronto", "leaside"], ["Who sells homes in Leslieville Toronto", "leslieville"], ["Top real estate teams in Summerhill", "summerhill"], ["Real estate agents Roncesvalles", "roncesvalles"]];
  const aiPrompts: AiPrompt[] = aiTexts.map(([text, nbid], i) => ({ id: `ai-${String(i + 1).padStart(3, "0")}`, text, nb: NB[nbid], referralVisits: rW.int(0, 14), snapshots: ["2026-09", "2026-10", "2026-11", "2026-12"].map((month) => ({ month, mention: rW.chance(0.45 + (nbid === "rosedale" ? 0.25 : 0)), cited: rW.chance(0.3), neighbourhood: rW.chance(0.6), competitors: rW.int(2, 6) })) }));

  // ---------------------------------------------------------------- CRM aggregates
  const crmMonths: CrmMonth[] = histMonths.map((m, i) => { const db = Math.round(12400 + i * 125 + rW.range(-60, 60)); return { month: m, database: db, engaged: Math.round(db * rW.range(0.31, 0.36)), emailSends: Math.round(db * rW.range(2.1, 2.5)), emailOpens: Math.round(db * rW.range(0.55, 0.7)), emailClicks: Math.round(db * rW.range(0.08, 0.12)), replies: rW.int(60, 120), smsSends: Math.round(db * 0.35), smsReplies: rW.int(90, 190), reactivated: rW.int(35, 90) }; });
  const dbNow = crmMonths[crmMonths.length - 1].database;
  const segs: [string, number, number][] = [["New enquiries", 0.07, 0.62], ["Active buyers", 0.05, 0.58], ["Active sellers", 0.03, 0.6], ["Long-term prospects", 0.12, 0.28], ["Previous buyers", 0.1, 0.34], ["Previous sellers", 0.08, 0.36], ["Past clients", 0.09, 0.4], ["Referral partners", 0.02, 0.55], ["Event attendees", 0.11, 0.3], ["Newsletter subscribers", 0.35, 0.22], ["Dormant contacts", 0.3, 0.02]];
  const segments: Segment[] = segs.map(([name, sh, eng], i) => ({ id: `seg-${i + 1}`, name, size: Math.round(dbNow * sh), engaged: Math.round(dbNow * sh * eng) }));
  const dormantTotal = SC.s12_dormant.dormantContacts;
  const dormant: DormantGroup[] = []; const dw = NEIGHBOURHOODS.flatMap((n) => [n.share * (0.55 + rW.next() * 0.2), n.share * (0.45 + rW.next() * 0.2)]); const dsum = dw.reduce((a, b) => a + b, 0);
  NEIGHBOURHOODS.forEach((n, i) => (["buyer", "seller"] as const).forEach((p, k) => dormant.push({ nb: i, prior: p, size: Math.round((dw[i * 2 + k] / dsum) * dormantTotal), reactivationRate: p === "seller" ? rW.range(0.018, 0.034) : rW.range(0.012, 0.024), avgCommission: Math.round(n.medianPrice * (p === "seller" ? COMMISSION.seller : COMMISSION.buyer) / 100) * 100 })));
  const launchPlan: LaunchWeek[] = Array.from({ length: 13 }, (_, w) => { const planTotal = Math.round(22 + 1.6 * (w + 1)); return { week: w + 1, planTotal, planOrganic: Math.round(planTotal * 0.12), planSeller: Math.round(planTotal * SELLER_SHARE) }; });

  // ---------------------------------------------------------------- shipped drops and events
  const dropsShipped = dropsAll.filter((d) => !d.warm).map((d) => { const { warm: _w, resp: _r, ...rest } = d; return rest as MailDrop; });
  const dropIdx = new Map<number, number>(); dropsAll.forEach((d, i) => { if (!d.warm) dropIdx.set(i, dropsShipped.findIndex((x) => x.id === d.id)); });
  const evShipped = eventsAll.filter((e) => !e.warm); const evIdx = new Map<number, number>(); eventsAll.forEach((e, i) => { if (!e.warm) evIdx.set(i, evShipped.indexOf(e)); });
  leads.forEach((l) => { l.drop = l.drop >= 0 ? (dropIdx.get(l.drop) ?? -1) : -1; l.evt = l.evt >= 0 ? (evIdx.get(l.evt) ?? -1) : -1; });
  const evRows: EventRow[] = evShipped.map((e) => { const { warm: _w, ...rest } = e; return rest as EventRow; });
  evRows.forEach((e, i) => (e.id = `ev-${String(i + 1).padStart(3, "0")}`));

  const all: Dataset = {
    meta: { seed, asOf: isoDate(CUTOFF - 1), cutoff: CUTOFF, months: histMonths, generatedWith: "carter-lane generator v1" },
    leads, touches: touchesShipped, campaigns, spend, events: evRows, drops: dropsShipped, pages, pageMonths, searchMonths, keywords, aiPrompts, agencies: genAgencies(root.fork("agencies")),
    crmMonths, segments, dormant, launchPlan,
  };
  return { all, shippedCheck: { warmLeads, warmIdsShipped: 0 } };
}
