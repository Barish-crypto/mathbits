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

/**
 * Suggested Create topics — algorithm engines + M4.2 IMPLEMENTED domain boards.
 * Domain chips route through `attachDomainVisuals` (music_only · 20–25s).
 */
export const ALGORITHM_TOPIC_SUGGESTIONS = [
  "Merge Sort chia để trị",
  "Bubble Sort hoạt động thế nào",
  "Binary Search tìm kiếm nhị phân",
  "Hàm bậc hai y = x² − 2x − 3",
  "Chuyển động ném xiên",
  "Nhân bản DNA",
  "Big O: O(n) vs O(n²)",
  "Hash map dùng để làm gì",
  "BFS vs DFS",
  "Gradient Descent là gì",
  "Phân tử nước H₂O",
  "Quỹ đạo tròn hành tinh",
] as const;
