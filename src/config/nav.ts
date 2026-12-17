export interface NavItem { href: string; label: string; built: boolean }
export interface NavGroup { title: string; items: NavItem[] }
export const NAV: NavGroup[] = [
  { title: "Overview", items: [
    { href: "/", label: "Executive Command Centre", built: true },
    { href: "/neighbourhoods", label: "Neighbourhood Intelligence", built: true },
  ] },
  { title: "Marketing Hub", items: [
    { href: "/marketing", label: "Channel Overview", built: true },
    { href: "/marketing/paid", label: "Paid Media", built: true },
    { href: "/marketing/website", label: "Website", built: true },
    { href: "/marketing/search", label: "SEO and AI Search", built: true },
    { href: "/marketing/email-sms", label: "Email and SMS", built: true },
    { href: "/marketing/crm", label: "CRM and Relationships", built: true },
    { href: "/marketing/events-mail", label: "Events and Direct Mail", built: true },
    { href: "/marketing/referrals", label: "Referrals and Community", built: true },
    { href: "/marketing/journeys", label: "Customer Journeys", built: true },
    { href: "/marketing/agencies", label: "Agencies and MarTech", built: true },
  ] },
  { title: "Leads and Agent Growth", items: [
    { href: "/leads", label: "Lead Management", built: true },
    { href: "/leads/routing", label: "Lead Routing", built: true },
    { href: "/leads/follow-up", label: "Follow-up Queue", built: true },
    { href: "/leads/inside-sales", label: "Inside Sales", built: true },
    { href: "/leads/agents", label: "Agent Performance", built: true },
    { href: "/leads/planner", label: "Agent Opportunity Planner", built: true },
    { href: "/leads/enablement", label: "Sales Enablement", built: true },
  ] },
  { title: "Leadership", items: [
    { href: "/expansion", label: "Geographic Expansion", built: true },
    { href: "/reports", label: "Weekly and Partner Reporting", built: true },
    { href: "/approach", label: "How this operates", built: true },
    { href: "/ai", label: "AI Growth Workspace", built: true },
    { href: "/metrics", label: "Metrics Dictionary", built: true },
  ] },
];
export const ALL_ITEMS = NAV.flatMap((g) => g.items);
