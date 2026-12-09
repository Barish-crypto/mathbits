/** Grouped nav IA — MathBits TikTok primary; legacy labs kept off primary. */

export type NavLink = { href: string; label: string };

/**
 * Primary product: MathBits — one-board algorithm sim → TikTok.
 * Keep nav short: Home / Create / Jobs / Knowledge / Settings.
 */
export const PRIMARY: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/create", label: "Create" },
  { href: "/jobs", label: "Jobs" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/settings", label: "Settings" },
];

/** @deprecated alias — Discover learning IA demoted; keep name for older imports. */
export const DISCOVER: NavLink[] = PRIMARY;

/** Legacy Knowledge group — secondary routes still exist if bookmarked. */
export const KNOWLEDGE: NavLink[] = [
  { href: "/knowledge", label: "Knowledge Studio" },
  { href: "/explore", label: "Explore" },
  { href: "/research", label: "Research Library" },
  { href: "/graph", label: "Graph Explorer" },
  { href: "/teacher", label: "Teacher Studio" },
];

/** Advanced / lab surfaces — not in primary nav (bookmark or Settings deep links). */
export const PRODUCE: NavLink[] = [
  { href: "/m6", label: "M6 Video OS" },
  { href: "/m5", label: "M5 Autonomous Intelligence" },
  { href: "/m45", label: "M4.5 AI Director" },
  { href: "/m43", label: "M4.3 Orchestrator" },
  { href: "/dashboard", label: "Ops Dashboard" },
  { href: "/rendering", label: "Render" },
  { href: "/publishing", label: "Publish" },
  { href: "/virtual-studio", label: "Virtual Studio" },
];

export const INTELLIGENCE: NavLink[] = [
  { href: "/visual", label: "Visual" },
  { href: "/audio", label: "Audio" },
  { href: "/prompts", label: "Prompts" },
  { href: "/analysis", label: "Analysis" },
];

export const OPS: NavLink[] = [
  { href: "/qa", label: "QA" },
  { href: "/production-qa", label: "Production QA" },
  { href: "/analytics", label: "Analytics" },
];

export const NAV_GROUPS = { PRIMARY, DISCOVER, KNOWLEDGE, PRODUCE, INTELLIGENCE, OPS };

/** Learning-product vanity routes — not primary. */
export const UNAVAILABLE_PRODUCT_ROUTES = [
  "/simulations",
  "/learning-paths",
  "/experiments",
  "/my-learning",
  "/algorithms",
  "/science",
  "/mathematics",
] as const;

/** @deprecated Prefer `CREATE_SUBJECT_GROUPS` — flat list kept for Home/legacy. */
export {
  ALGORITHM_TOPIC_SUGGESTIONS,
  CREATE_SUBJECT_GROUPS,
  findSubjectForTopic,
  subjectBlurb,
  subjectGroupById,
  subjectLabel,
  type SubjectGroup,
  type SubjectId,
} from "./createSubjectCatalog";
