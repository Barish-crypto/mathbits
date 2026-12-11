/** Grouped nav IA — MathBits M8.11 Autonomous Creator only (/ and /create). */

export type NavLink = { href: string; label: string };

/** Primary navigation — only active M8.11 routes. */
export const PRIMARY: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/create", label: "Create" },
];

/** @deprecated alias kept for backwards compatibility. */
export const DISCOVER: NavLink[] = PRIMARY;

export const STUDIO_MODULE_NAV: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/create", label: "Create" },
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
    label: "Autonomous Creator",
    category: "Studio",
    description: "One-button M8.11 zero-configuration educational video studio",
  },
  {
    href: "/create",
    label: "Create Reel",
    category: "Pipeline",
    description: "Direct route to launch autonomous M8.11 video production",
  },
];

export const NAV_GROUPS = {
  PRIMARY,
  DISCOVER,
  STUDIO_MODULE_NAV,
  MORE_MODULES_NAV,
  QUICK_ACCESS_HUB,
};
