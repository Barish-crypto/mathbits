/** Grouped nav IA — Knowledge · Produce · Intelligence · Ops */

export type NavLink = { href: string; label: string };

/** Functional Knowledge Universe entry only — no empty placeholder pages. */
export const KNOWLEDGE: NavLink[] = [
  { href: "/knowledge", label: "Knowledge Universe" },
  { href: "/research", label: "Research Library" },
  { href: "/graph", label: "Graph Explorer" },
  { href: "/teacher", label: "Teacher Studio" },
  { href: "/content", label: "Content" },
  { href: "/create", label: "Video Studio" },
];

export const PRODUCE: NavLink[] = [
  { href: "/", label: "Dashboard" },
  { href: "/creator-studio", label: "Creator Studio" },
  { href: "/distribution", label: "Distribution" },
  { href: "/autopilot", label: "Autopilot" },
  { href: "/jobs", label: "Jobs" },
  { href: "/virtual-studio", label: "Virtual Studio" },
  { href: "/studio", label: "Autonomous Studio" },
];

export const INTELLIGENCE: NavLink[] = [
  { href: "/visual", label: "Visual" },
  { href: "/audio", label: "Audio" },
  { href: "/strategy", label: "Strategy" },
  { href: "/creative", label: "Creative" },
  { href: "/continuity", label: "Continuity" },
  { href: "/cinematic", label: "Cinematic" },
  { href: "/learning", label: "Learning" },
  { href: "/business-intelligence", label: "Business Intelligence" },
  { href: "/prompts", label: "Prompts" },
  { href: "/analysis", label: "Analysis" },
];

export const OPS: NavLink[] = [
  { href: "/qa", label: "QA" },
  { href: "/production-qa", label: "Production QA" },
  { href: "/rendering", label: "Render" },
  { href: "/publishing", label: "Publish" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
];

export const NAV_GROUPS = { KNOWLEDGE, PRODUCE, INTELLIGENCE, OPS };
