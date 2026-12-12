/** Grouped nav IA — MathBits M8.11 Autonomous Creator only (/ and /create). */

export type NavLink = { href: string; label: string };

/** Primary navigation — only active M8.11 routes. */
export const PRIMARY: NavLink[] = [
  { href: "/", label: "Viral STEM Valid 9:16 home" },
  { href: "/create", label: "Viral STEM Valid 9:16 job" },
];

/** @deprecated alias kept for backwards compatibility. */
export const DISCOVER: NavLink[] = PRIMARY;

export const STUDIO_MODULE_NAV: NavLink[] = [
  { href: "/", label: "Viral STEM Valid 9:16 home" },
  { href: "/create", label: "Viral STEM Valid 9:16 job" },
];

export const MORE_MODULES_NAV: NavLink[] = [];

export type QuickAccessHubItem = {
  href: string;
  label: string;
  category: "Studio" | "Pipeline" | "Intelligence" | "Operations";
  description: string;
};

/**
 * Quick Access links rendered on / and /create as pure Next.js <Link> cards
 * (zero extra <button> elements).
 */
export const QUICK_ACCESS_HUB: QuickAccessHubItem[] = [
  {
    href: "/",
    label: "Viral STEM Valid 9:16 job",
    category: "Studio",
    description: "One-button Viral STEM Valid 9:16 job (myth · quiz · number) with Voice + Music",
  },
  {
    href: "/create",
    label: "Viral STEM Valid 9:16 job (/create)",
    category: "Pipeline",
    description: "Same one-button Viral STEM Valid 9:16 job flow on /create (Voice + Music default)",
  },
];

export const NAV_GROUPS = {
  PRIMARY,
  DISCOVER,
  STUDIO_MODULE_NAV,
  MORE_MODULES_NAV,
  QUICK_ACCESS_HUB,
};
