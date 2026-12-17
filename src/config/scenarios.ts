// Planted scenarios. Effect sizes live here, the generator applies them, engine/scenarios.ts detects them, tests prove both.
// Every scenario is shown as "simulated scenario, here is what I would check first". None is a verdict on Halden & Rowe.
export const SCENARIO = {
  s1_paidSocial: { channel: "paid_social", leadShare: 0.3, bookVsSearch: 0.55 },
  s2_leasideGap: { neighbourhood: "leaside", bookMultiplier: 0.75 },
  s3_response: { startWeek: 40, rampWeeks: 8, baseMedianMin: 9, worstMedianMin: 31, contactDrop: 0.11 },
  s4_referral: { signedVsPaid: 2.3, costVsPaid: 0.45 },
  s5_landingPage: { neighbourhood: "yorkville", sessionsMultiplier: 2.2, conversionMultiplier: 0.45 },
  s6_demand: { neighbourhood: "high-park", demandGrowth: 0.38, growthMonths: 6 },
  s7_sellerInterest: { neighbourhood: "leslieville", sellerInterest: 1.6, paidShareMultiplier: 0.4 },
  s8_agents: { thin: "ag-07", convMultiplier: 1.4, pipelineMultiplier: 0.5, volume: "ag-19", volumeMultiplier: 2.1, volumeConvMultiplier: 0.6 },
  s9_events: { attendanceRate: 0.78, followUpCompletion: 0.31, stallDays: 9 },
  s10_mailQlines: { neighbourhood: "rosedale", dropNumber: 4, qrResponse: 0.024, avgResponse: 0.009, qlinesAssistedShare: 0.18 },
  s11_launch: { neighbourhood: "bloor-west-village", organicVsPlan: 1.24, sellerVsPlan: 0.68, acceptSlotsPerWeek: 6, qualifiedPerWeekApprox: 16, launchDate: "2026-10-26" },
  s12_dormant: { dormantContacts: 4200, databaseSize: 14000 },
} as const;
export type ScenarioKey = keyof typeof SCENARIO;
