// Static entities shared by the generator and the app. All synthetic. Reps and agents are fictional.
export type Family = "paid" | "owned" | "earned" | "relationship";
export interface Neighbourhood { id: string; name: string; group: "established" | "expansion"; x: number; y: number; share: number; medianPrice: number; searchBase: number; capacity: number }
export interface Channel { id: string; name: string; family: Family; leadChannel: boolean; curveB: number; spendShare: number; contact: number; qual: number; book: number; held: number; accept: number; sign: number; leadShare: number }

// Schematic positions on a 1000 by 640 canvas, lake at the bottom. Approximate, not a boundary map.
export const NEIGHBOURHOODS: Neighbourhood[] = [
  { id: "leaside", name: "Leaside", group: "established", x: 690, y: 190, share: 0.13, medianPrice: 2100000, searchBase: 5200, capacity: 23 },
  { id: "rosedale", name: "Rosedale", group: "established", x: 560, y: 285, share: 0.12, medianPrice: 3400000, searchBase: 4800, capacity: 21 },
  { id: "summerhill", name: "Summerhill", group: "established", x: 520, y: 330, share: 0.09, medianPrice: 2400000, searchBase: 3100, capacity: 16 },
  { id: "yorkville", name: "Yorkville", group: "established", x: 470, y: 380, share: 0.08, medianPrice: 3000000, searchBase: 4100, capacity: 14 },
  { id: "leslieville", name: "Leslieville", group: "established", x: 700, y: 440, share: 0.08, medianPrice: 1500000, searchBase: 3600, capacity: 14 },
  { id: "riverdale", name: "Riverdale", group: "established", x: 650, y: 395, share: 0.08, medianPrice: 1600000, searchBase: 3300, capacity: 14 },
  { id: "south-eglinton", name: "South Eglinton", group: "established", x: 520, y: 215, share: 0.08, medianPrice: 1700000, searchBase: 2900, capacity: 14 },
  { id: "kingsway", name: "The Kingsway", group: "expansion", x: 150, y: 215, share: 0.06, medianPrice: 2600000, searchBase: 2200, capacity: 10 },
  { id: "high-park", name: "High Park", group: "expansion", x: 255, y: 395, share: 0.08, medianPrice: 1800000, searchBase: 3900, capacity: 14 },
  { id: "roncesvalles", name: "Roncesvalles", group: "expansion", x: 305, y: 455, share: 0.06, medianPrice: 1700000, searchBase: 2800, capacity: 10 },
  { id: "junction", name: "The Junction", group: "expansion", x: 285, y: 335, share: 0.05, medianPrice: 1400000, searchBase: 2600, capacity: 9 },
  { id: "baby-point", name: "Baby Point", group: "expansion", x: 195, y: 305, share: 0.03, medianPrice: 2400000, searchBase: 1200, capacity: 5 },
  { id: "bloor-west-village", name: "Bloor West Village", group: "expansion", x: 215, y: 365, share: 0.06, medianPrice: 1700000, searchBase: 2400, capacity: 6 },
];
export const NB = Object.fromEntries(NEIGHBOURHOODS.map((n, i) => [n.id, i])) as Record<string, number>;

// Per-stage conversion bases. contact, qual (given contact), book (given qualified), held (given booked), accept (given held), sign (given accepted).
// leadShare is the share of all leads. spendShare is the share of monthly marketing spend.
export const CHANNELS: Channel[] = [
  { id: "paid_search", name: "Google paid search", family: "paid", leadChannel: true, curveB: 0.7, spendShare: 0.19, leadShare: 0.14, contact: 0.84, qual: 0.72, book: 0.6, held: 0.8, accept: 0.89, sign: 0.5 },
  { id: "paid_social", name: "Meta paid social", family: "paid", leadChannel: true, curveB: 0.65, spendShare: 0.22, leadShare: 0.3, contact: 0.8, qual: 0.6, book: 0.33, held: 0.78, accept: 0.88, sign: 0.42 },
  { id: "retargeting", name: "Retargeting", family: "paid", leadChannel: true, curveB: 0.6, spendShare: 0.05, leadShare: 0.06, contact: 0.83, qual: 0.68, book: 0.55, held: 0.8, accept: 0.89, sign: 0.48 },
  { id: "organic", name: "Organic search", family: "owned", leadChannel: true, curveB: 0.55, spendShare: 0.11, leadShare: 0.17, contact: 0.83, qual: 0.76, book: 0.62, held: 0.81, accept: 0.89, sign: 0.54 },
  { id: "direct_mail", name: "Direct mail", family: "paid", leadChannel: true, curveB: 1, spendShare: 0.115, leadShare: 0.05, contact: 0.84, qual: 0.74, book: 0.6, held: 0.8, accept: 0.89, sign: 0.52 },
  { id: "events", name: "Events", family: "owned", leadChannel: true, curveB: 1, spendShare: 0.075, leadShare: 0.05, contact: 0.45, qual: 0.7, book: 0.52, held: 0.8, accept: 0.89, sign: 0.5 },
  { id: "open_houses", name: "Open houses", family: "owned", leadChannel: true, curveB: 1, spendShare: 0.025, leadShare: 0.05, contact: 0.5, qual: 0.66, book: 0.5, held: 0.79, accept: 0.88, sign: 0.48 },
  { id: "crm_email", name: "CRM and email", family: "owned", leadChannel: true, curveB: 0.5, spendShare: 0.04, leadShare: 0.04, contact: 0.86, qual: 0.78, book: 0.66, held: 0.82, accept: 0.9, sign: 0.56 },
  { id: "referral", name: "Past-client referrals", family: "relationship", leadChannel: true, curveB: 0.45, spendShare: 0.05, leadShare: 0.07, contact: 0.92, qual: 0.86, book: 0.58, held: 0.84, accept: 0.92, sign: 0.52 },
  { id: "repeat", name: "Repeat clients", family: "relationship", leadChannel: true, curveB: 0.45, spendShare: 0.025, leadShare: 0.03, contact: 0.94, qual: 0.88, book: 0.64, held: 0.86, accept: 0.93, sign: 0.56 },
  { id: "partnership", name: "Strategic partnerships", family: "earned", leadChannel: true, curveB: 0.5, spendShare: 0.02, leadShare: 0.02, contact: 0.86, qual: 0.78, book: 0.6, held: 0.82, accept: 0.9, sign: 0.52 },
  { id: "community", name: "Lantern Hall and community", family: "earned", leadChannel: true, curveB: 0.5, spendShare: 0.035, leadShare: 0.02, contact: 0.82, qual: 0.72, book: 0.56, held: 0.8, accept: 0.89, sign: 0.52 },
  { id: "qlines", name: "Quarter Lines magazine", family: "earned", leadChannel: false, curveB: 1, spendShare: 0.045, leadShare: 0, contact: 0, qual: 0, book: 0, held: 0, accept: 0, sign: 0 },
];
export const CH = Object.fromEntries(CHANNELS.map((c, i) => [c.id, i])) as Record<string, number>;
export const PAID_CHANNELS = ["paid_search", "paid_social", "retargeting"];

export interface Rep { id: string; name: string; speed: number; contactSkill: number; shiftStart: number }
export const REPS: Rep[] = Array.from({ length: 8 }, (_, i) => ({ id: `rep-${String(i + 1).padStart(2, "0")}`, name: `Rep ${String(i + 1).padStart(2, "0")}`, speed: [0.85, 1, 1.1, 0.9, 1.35, 1, 0.95, 1.05][i], contactSkill: [1.03, 1, 0.99, 1.02, 0.94, 1, 1.01, 0.99][i], shiftStart: i % 2 === 0 ? 8 : 12 }));

export interface Agent { id: string; name: string; specialty: "buyer" | "seller" | "both"; nbs: number[]; slots: number; skill: number; volumeWeight: number }
const ag = (i: number, specialty: Agent["specialty"], nbs: string[], slots: number, skill = 1, volumeWeight = 1): Agent => ({ id: `ag-${String(i).padStart(2, "0")}`, name: `Agent ${String(i).padStart(2, "0")}`, specialty, nbs: nbs.map((n) => NB[n]), slots, skill, volumeWeight });
// Agent 07: converts well, thin pipeline (scenario 8). Agent 19: high volume, weak conversion.
export const AGENTS: Agent[] = [
  ag(1, "both", ["leaside", "south-eglinton"], 6), ag(2, "seller", ["rosedale", "summerhill"], 6), ag(3, "both", ["summerhill", "yorkville"], 6, 1.05),
  ag(4, "buyer", ["yorkville", "rosedale"], 5), ag(5, "both", ["leslieville", "riverdale"], 6), ag(6, "buyer", ["riverdale", "leslieville"], 5),
  ag(7, "seller", ["rosedale", "leaside"], 6, 1.4, 0.5), ag(8, "both", ["south-eglinton", "leaside"], 6), ag(9, "seller", ["yorkville", "summerhill"], 5),
  ag(10, "both", ["kingsway", "baby-point"], 5), ag(11, "seller", ["high-park", "bloor-west-village"], 5), ag(12, "buyer", ["high-park", "roncesvalles"], 5, 1.05),
  ag(13, "both", ["roncesvalles", "junction"], 5), ag(14, "buyer", ["junction", "bloor-west-village"], 4), ag(15, "both", ["bloor-west-village", "baby-point"], 4),
  ag(16, "seller", ["leaside", "rosedale"], 5), ag(17, "buyer", ["leslieville", "riverdale"], 5), ag(18, "both", ["kingsway", "high-park"], 5),
  ag(19, "both", ["leaside", "south-eglinton", "riverdale"], 5, 0.6, 2.1), ag(20, "seller", ["summerhill", "rosedale"], 5), ag(21, "buyer", ["south-eglinton", "leaside"], 5),
  ag(22, "both", ["leslieville", "yorkville"], 4), ag(23, "both", ["bloor-west-village", "roncesvalles"], 4), ag(24, "seller", ["junction", "high-park"], 4),
];
export const SELF_REPORTED = ["Google search", "Instagram or Facebook", "A friend or past client", "Quarter Lines magazine", "Mailer", "Open house", "Event or seminar", "Walked by", "Online ad", "Other"] as const;
export const LOST_REASONS = ["Unresponsive", "Not ready yet", "Bought or sold elsewhere", "Price expectations", "Outside coverage area", "Invalid or duplicate"] as const;
export const REJECT_REASONS = ["Not ready to proceed", "Price expectations", "Outside agent specialty", "Capacity", "Chose another agent"] as const;
export const FEEDBACK_OUTCOMES = ["Signed", "Nurture", "Lost"] as const;
export const FEEDBACK_REASONS = ["Timing", "Price", "Not ready", "Fit with agent", "Competing offer"] as const;
