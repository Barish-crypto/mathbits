/** Grouped nav IA — Discover (primary) · Studio Ops (secondary) */

export type NavLink = { href: string; label: string };

/** Primary learner/explorer destinations — only real backends. */
export const DISCOVER: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/knowledge", label: "Knowledge Studio" },
  { href: "/graph", label: "Graph" },
  { href: "/teacher", label: "AI Teacher" },
  { href: "/research", label: "Research" },
  { href: "/create", label: "Video Studio" },
  { href: "/settings", label: "Settings" },
];

/** Legacy Knowledge group — kept for smoke compatibility aliases. */
export const KNOWLEDGE: NavLink[] = [
  { href: "/explore", label: "Explore" },
  { href: "/knowledge", label: "Knowledge Studio" },
  { href: "/research", label: "Research Library" },
  { href: "/graph", label: "Graph Explorer" },
  { href: "/teacher", label: "Teacher Studio" },
  { href: "/content", label: "Content" },
  { href: "/create", label: "Video Studio" },
];

export const PRODUCE: NavLink[] = [
  { href: "/dashboard", label: "Ops Dashboard" },
  { href: "/creator-studio", label: "Creator Studio" },
  { href: "/distribution", label: "Distribution" },
  { href: "/autopilot", label: "Autopilot" },
  { href: "/jobs", label: "Jobs" },
  { href: "/virtual-studio", label: "Virtual Studio" },
  { href: "/studio", label: "Autonomous Studio" },
  { href: "/content", label: "Content" },
];

export const INTELLIGENCE: NavLink[] = [
  { href: "/visual", label: "Visual" },
  { href: "/audio", label: "Audio" },
  { href: "/strategy", label: "Strategy" },
  { href: "/creative", label: "Creative" },
  { href: "/continuity", label: "Continuity" },
  { href: "/cinematic", label: "Cinematic" },
  { href: "/learning", label: "Adaptive Learning" },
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
];

export const NAV_GROUPS = { DISCOVER, KNOWLEDGE, PRODUCE, INTELLIGENCE, OPS };

/** Routes intentionally not in primary nav until backends exist. */
export const UNAVAILABLE_PRODUCT_ROUTES = [
  "/simulations",
  "/learning-paths",
  "/experiments",
  "/my-learning",
  "/algorithms",
  "/science",
  "/mathematics",
] as const;
