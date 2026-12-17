import { REPS } from "../../data/entities.ts";
import { opsStats, responseMinutes, select, type Filter, type Model } from "../../lib/calculations.ts";
import { followUpCompletion, type OpsConfig } from "../../lib/leadops.ts";

/** Representative scorecard. Average response is the mean on the business clock, median is shown beside it. */
export function repScorecardOps(m: Model, f: Filter, c: OpsConfig) {
  const leads = select(m, f);
  return REPS.map((r, i) => {
    const ls = leads.filter((l) => l.rep === i); const o = opsStats(ls, c.slaStandardMin); const rs = ls.map(responseMinutes).filter((x): x is number => x != null);
    return { rep: i, name: r.name, leads: ls.length, attempts: ls.reduce((a, l) => a + l.attempts, 0), contactRate: o.contactRate, qualified: o.qualified, booked: o.booked, held: o.held, signed: o.signed, avgResponse: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null, medianResponse: o.medianResponse, followUp: followUpCompletion(ls) };
  });
}
