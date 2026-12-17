// How this operates content. Everything here is a plan or a point of view. It contains no results and no career statistics.
export interface PlanPhase { id: string; when: string; headline: string; items: { area: string; text: string; href: string }[] }
export const PLAN: PlanPhase[] = [
  { id: "d30", when: "Days 1 to 30", headline: "Measure one number the same way for everyone", items: [
    { area: "Measure", text: "Agree one definition of a lead, a qualified lead, an appointment and a signed client with the operations lead, the Head of Sales and the agents. Publish it as a metrics dictionary.", href: "/metrics" },
    { area: "Measure", text: "Report the funnel weekly to the operations lead from first contact to closed deal, with marketing cost and fully loaded cost per signed client side by side.", href: "/reports" },
    { area: "Fix first", text: "Find where leads wait. Set a response target with the inside sales team and clear the overdue follow-up queue before adding any budget.", href: "/leads/follow-up" },
    { area: "Fix first", text: "Audit the website forms and landing pages and rank the conversion fixes by the leads they could add.", href: "/marketing/website" },
    { area: "Agents", text: "Meet each agent and ask what a good lead looks like. Turn the answers into structured feedback after every appointment.", href: "/leads/inside-sales" },
  ] },
  { id: "d60", when: "Days 31 to 60", headline: "Move budget to what signs clients", items: [
    { area: "Budget", text: "Set the channel budget from cost per signed client with a minimum sample, then move a small share each month and read the result.", href: "/marketing" },
    { area: "Budget", text: "Run paid search, paid social and retargeting tests for buyers and sellers, each with one question and a stop rule.", href: "/marketing/paid" },
    { area: "Coaching", text: "With the Head of Sales, set activity and appointment targets for inside sales and review rep scorecards weekly.", href: "/leads/inside-sales" },
    { area: "Coaching", text: "Route leads to the agents with capacity and the right neighbourhood fit, and review the routing rules monthly.", href: "/leads/routing" },
    { area: "Relationships", text: "Start segmented nurture journeys for past clients, referral partners and dormant contacts. Nothing sends without approval.", href: "/marketing/crm" },
  ] },
  { id: "d90", when: "Days 61 to 90", headline: "Take the model to the West End", items: [
    { area: "Launch", text: "Build the acquisition plan for the Bloor West Village launch: search pages, direct mail to homeowners, events with the Head of Brand, and a paid test.", href: "/expansion" },
    { area: "Launch", text: "Make sure the agents who cover the area have appointments in their first month by matching lead flow to accept slots.", href: "/leads/planner" },
    { area: "Systems", text: "Review the MarTech stack and agency scorecards with the Head of Operations and set one owner for each backlog item.", href: "/marketing/agencies" },
    { area: "Partners", text: "Present the first monthly report to the partners with the budget story, the forecast and the decisions needed.", href: "/reports" },
  ] },
];

export const PRINCIPLES = [
  "One number every week: signed clients, with the cost to win each one.",
  "Agents judge lead quality, so their feedback goes into the data after every appointment.",
  "Budget follows signed clients, not clicks, and moves in small steps with a stop rule.",
  "Every recommendation shows its numbers and waits for a person to approve it.",
];
