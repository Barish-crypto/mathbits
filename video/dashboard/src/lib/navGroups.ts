/** Grouped nav IA — MathBits M8.11 Valid 9:16 CREATE only (/ and /create). */

export type NavLink = { href: string; label: string };

/** Primary navigation — only active M8.11 routes. */
export const PRIMARY: NavLink[] = [
  { href: "/", label: "Valid 9:16 CREATE home" },
  { href: "/create", label: "Valid 9:16 CREATE" },
];

/** @deprecated alias kept for backwards compatibility. */
export const DISCOVER: NavLink[] = PRIMARY;

export const STUDIO_MODULE_NAV: NavLink[] = [
  { href: "/", label: "Valid 9:16 CREATE home" },
  { href: "/create", label: "Valid 9:16 CREATE" },
];

export const MORE_MODULES_NAV: NavLink[] = [];

export type QuickAccessHubItem = {
  href: string;
  label: string;
  category: "CREATE Studio" | "CREATE Pipeline" | "CREATE Intelligence" | "CREATE Operations";
  description: string;
};

/**
 * Quick Access links rendered on / and /create as pure Next.js <Link> cards
 * (zero extra <button> elements).
 */
export const QUICK_ACCESS_HUB: QuickAccessHubItem[] = [
  {
    href: "/",
    label: "Valid 9:16 CREATE",
    category: "CREATE Studio",
    description: "One-button Valid 9:16 CREATE (myth · quiz · number) with Voice + Music",
  },
  {
    href: "/create",
    label: "Valid 9:16 CREATE (/create)",
    category: "CREATE Pipeline",
    description: "Same one-button Valid 9:16 CREATE flow on /create (CREATE Voice + Music default)",
  },
];

export const NAV_GROUPS = {
  PRIMARY,
  DISCOVER,
  STUDIO_MODULE_NAV,
  MORE_MODULES_NAV,
  QUICK_ACCESS_HUB,
};
