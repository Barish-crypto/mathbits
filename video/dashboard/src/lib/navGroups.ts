/** Grouped nav IA — Video/TikTok primary; Knowledge learning routes demoted. */

export type NavLink = { href: string; label: string };

/**
 * Primary product: MathBits cinematic algorithm reels (visualize) → edit/render → TikTok.
 * Knowledge learning surfaces are not primary.
 */
export const PRIMARY: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/create", label: "Create" },
  { href: "/jobs", label: "Jobs" },
  { href: "/rendering", label: "Render" },
  { href: "/publishing", label: "Publish" },
  { href: "/settings", label: "Settings" },
];

/** @deprecated alias — Discover learning IA demoted; keep name for older imports. */
export const DISCOVER: NavLink[] = PRIMARY;

/** Legacy Knowledge group — pages still exist, not in primary nav. */
export const KNOWLEDGE: NavLink[] = [
  { href: "/create", label: "Video Studio" },
  { href: "/content", label: "Content" },
  { href: "/knowledge", label: "Knowledge Studio" },
  { href: "/explore", label: "Explore" },
  { href: "/research", label: "Research Library" },
  { href: "/graph", label: "Graph Explorer" },
  { href: "/teacher", label: "Teacher Studio" },
];

export const PRODUCE: NavLink[] = [
  { href: "/dashboard", label: "Ops Dashboard" },
  { href: "/creator-studio", label: "Creator Studio" },
  { href: "/distribution", label: "Distribution" },
  { href: "/autopilot", label: "Autopilot" },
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

/** Suggested algorithm topics for Create (content titles, not a learning app). */
export const ALGORITHM_TOPIC_SUGGESTIONS = [
  "Bubble Sort hoạt động thế nào",
  "Binary Search trong 15 giây",
  "Big O: O(n) vs O(n²)",
  "Quick Sort chia để trị",
  "Stack vs Queue",
  "Hash map dùng để làm gì",
  "BFS vs DFS",
  "Gradient Descent là gì",
  "Recursion giải thích dễ",
  "Linked list vs array",
] as const;
