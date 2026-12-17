// Operating assumptions. All synthetic and configurable. None is a Halden & Rowe figure.
import { DAY, monthKey } from "../lib/time.ts";
import { CH, CHANNELS } from "../data/entities.ts";

export const MONTHLY_BUDGET = 277000; // reference monthly marketing budget, synthetic
export const REF_LEADS = 1040; // reference monthly leads, synthetic
export const SEASON = [0.85, 0.95, 1.15, 1.25, 1.2, 1.05, 0.8, 0.75, 1.15, 1.2, 1.0, 0.8];
export const growth = (t: number) => 1 + 0.12 * (t / (374 * DAY));
export const INSIDE_SALES_MONTHLY = 56000; // 8 reps at 7,000 loaded cost per month, synthetic
export const SHARED_ALLOCATION_MONTHLY: Record<string, number> = { organic: 6000, crm_email: 3000, referral: 4500, repeat: 1500 }; // team time and CRM platform allocated to relationship and owned channels
export const SLA_MINUTES_DEFAULT = 15; // configurable operating target, not a universal standard
export const COMMISSION = { seller: 0.022, buyer: 0.0125 };
export const QUALIFIED_SCORE_MIN = 55;
/** Approved monthly budget for a channel, a synthetic plan. */
export function budgetFor(chId: string, month: string): number {
  const c = CHANNELS[CH[chId]];
  const t = Date.parse(month + "-15T00:00:00Z");
  const origin = Date.UTC(2025, 11, 1);
  return MONTHLY_BUDGET * c.spendShare * growth((t - origin) / 60000) * Math.pow(SEASON[Number(month.slice(5, 7)) - 1], 0.7);
}
export { monthKey };
