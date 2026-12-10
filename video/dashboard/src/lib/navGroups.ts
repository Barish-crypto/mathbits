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

/**
 * Clean link-only navigation for reaching all studios & modules from / and /create
 * (rendered as pure <Link> / <a> elements so the M8.11 1-button CREATE rule is preserved).
 */
export const STUDIO_MODULE_NAV: NavLink[] = [
  { href: "/studio", label: "Studio" },
  { href: "/studio-home", label: "Studio Home" },
  { href: "/jobs", label: "Jobs" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/rendering", label: "Rendering" },
  { href: "/qa", label: "QA" },
  { href: "/m6", label: "M6" },
  { href: "/settings", label: "Settings" },
];

/** Additional studio & subsystem deep links accessible from the "Modules" disclosure menu. */
export const MORE_MODULES_NAV: NavLink[] = [
  { href: "/m43", label: "M4.3 Orchestrator" },
  { href: "/m45", label: "M4.5 AI Director" },
  { href: "/m5", label: "M5 Intelligence" },
  { href: "/visual", label: "Visual Studio" },
  { href: "/audio", label: "Audio" },
  { href: "/publishing", label: "Publishing" },
  { href: "/production-qa", label: "Production QA" },
  { href: "/analytics", label: "Analytics" },
  { href: "/virtual-studio", label: "Virtual Studio" },
  { href: "/research", label: "Research" },
  { href: "/graph", label: "Graph" },
  { href: "/teacher", label: "Teacher" },
];

export type QuickAccessHubItem = {
  href: string;
  label: string;
  category: "Studio" | "Pipeline" | "Intelligence" | "Operations";
  description: string;
};

/**
 * Unified Quick Access Hub cards rendered on / and /create as pure Next.js <Link> cards
 * (zero extra <button> elements) to reach all major studios & modules in one click.
 */
export const QUICK_ACCESS_HUB: QuickAccessHubItem[] = [
  {
    href: "/studio",
    label: "Unified Studio",
    category: "Studio",
    description: "Manual & M8.10 experience creation workbench",
  },
  {
    href: "/studio-home",
    label: "Studio Home",
    category: "Studio",
    description: "Classic MathBits production hub & presets",
  },
  {
    href: "/creator-studio",
    label: "Creator Studio",
    category: "Studio",
    description: "Multi-format educational creator workspace",
  },
  {
    href: "/jobs",
    label: "Jobs & Queue",
    category: "Pipeline",
    description: "Live production jobs, logs & render outputs",
  },
  {
    href: "/dashboard",
    label: "Ops Dashboard",
    category: "Operations",
    description: "System health, throughput & pipeline telemetry",
  },
  {
    href: "/knowledge",
    label: "Knowledge",
    category: "Intelligence",
    description: "Curriculum facts, research & concept graph",
  },
  {
    href: "/rendering",
    label: "Rendering",
    category: "Pipeline",
    description: "FFmpeg visual & audio-mix render engine",
  },
  {
    href: "/qa",
    label: "Quality Gate",
    category: "Operations",
    description: "M8.8 scientific verification & media audits",
  },
  {
    href: "/m6",
    label: "M6 Video OS",
    category: "Pipeline",
    description: "Autonomous video operating system console",
  },
  {
    href: "/settings",
    label: "Settings",
    category: "Operations",
    description: "Local/free policy, providers & studio config",
  },
];

export const NAV_GROUPS = {
  PRIMARY,
  DISCOVER,
  KNOWLEDGE,
  PRODUCE,
  INTELLIGENCE,
  OPS,
  STUDIO_MODULE_NAV,
  MORE_MODULES_NAV,
  QUICK_ACCESS_HUB,
};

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
