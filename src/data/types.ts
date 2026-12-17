// Shared data types. Leads carry their stage timestamps (minutes since 2025-12-01 00:00 Toronto local, -1 = not reached).
// Contact, appointment, handoff, feedback, signed-client and closed-transaction entities are views over these columns (src/data/views.ts).
export interface Lead {
  i: number; id: string; created: number; bs: 0 | 1; nb: number; src: number; camp: number; page: number; self: number; score: number; value: number;
  rep: number; agent: number; tFirst: number; attempts: number; tQual: number; tBook: number; apptAt: number; held: -1 | 0 | 1;
  tAssign: number; tAccept: number; tReject: number; rejectReason: number; fbQ: number; fbOutcome: number; fbReason: number;
  tSign: number; tClose: number; commission: number; tNurture: number; tLost: number; lostReason: number; evt: number; drop: number; existing: 0 | 1;
}
export interface Touch { lead: number; ch: number; camp: number; t: number; kind: number }
export const TOUCH_KINDS = ["impression", "visit", "form", "qr", "event", "mail", "email", "sms", "call", "print", "referral", "walk-in"] as const;
export interface Campaign { id: string; name: string; ch: number; nb: number; focus: 0 | 1 | 2; purpose: string; audience: string; creative: string; weight: number }
export interface SpendRow { camp: number; month: string; spend: number; impressions: number; clicks: number }
export interface EventRow { id: string; name: string; type: "seminar" | "walking_tour" | "hall" | "community" | "open_house"; nb: number; camp: number; t: number; registrations: number; attendance: number; cost: number }
export interface MailDrop { id: string; n: number; nb: number; camp: number; t: number; audience: string; pieces: number; cost: number; qrVisits: number; landingSessions: number }
export interface PageRow { id: string; name: string; kind: "neighbourhood" | "buyer" | "seller" | "consultation" | "off_market" | "snapshot" | "west_end"; nb: number; url: string }
export interface PageMonth { page: number; month: string; sessions: number; organic: number; paid: number; returning: number; mobile: number; formStarts: number; mobileLeads: number }
export interface SearchMonth { nb: number; month: string; demand: number; visits: number }
export interface Keyword { id: string; text: string; nb: number; intent: "buyer" | "seller" | "general"; position: number; volume: number; visits: number; url: string; page: number }
export interface AiPrompt { id: string; text: string; nb: number; snapshots: { month: string; mention: boolean; cited: boolean; neighbourhood: boolean; competitors: number }[]; referralVisits: number }
export interface Agency { id: string; name: string; scope: string; deliverables: string; budget: number; actual: number; targetMet: number; outstanding: string; tests: string; owner: string; nextReview: string }
export interface CrmMonth { month: string; database: number; engaged: number; emailSends: number; emailOpens: number; emailClicks: number; replies: number; smsSends: number; smsReplies: number; reactivated: number }
export interface Segment { id: string; name: string; size: number; engaged: number }
export interface DormantGroup { nb: number; prior: "buyer" | "seller"; size: number; reactivationRate: number; avgCommission: number }
export interface LaunchWeek { week: number; planTotal: number; planOrganic: number; planSeller: number }
export interface Meta { seed: number; asOf: string; cutoff: number; months: string[]; generatedWith: string }
export interface Dataset {
  meta: Meta; leads: Lead[]; touches: Touch[]; campaigns: Campaign[]; spend: SpendRow[]; events: EventRow[]; drops: MailDrop[];
  pages: PageRow[]; pageMonths: PageMonth[]; searchMonths: SearchMonth[]; keywords: Keyword[]; aiPrompts: AiPrompt[]; agencies: Agency[];
  crmMonths: CrmMonth[]; segments: Segment[]; dormant: DormantGroup[]; launchPlan: LaunchWeek[];
}
