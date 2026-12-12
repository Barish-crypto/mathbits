"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MORE_MODULES_NAV, PRIMARY, STUDIO_MODULE_NAV } from "@/lib/navGroups";

function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav() {
  const pathname = usePathname();
  const navLinks = [...STUDIO_MODULE_NAV, ...MORE_MODULES_NAV];

  // M8.11 Valid 9:16 CREATE: Normal user-facing website (/ and /create) keeps ONLY the single
  // CREATE <button> in the hero — header uses pure <Link> (<a>) with zero competing
  // <button>, <input>, or <select> so CREATE stays one-button.
  if (pathname === "/" || pathname === "/create") {
    return (
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="ku-container flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <Link href="/" className="shrink-0 group flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)]"
            />
            <div>
              <div className="ku-display text-lg sm:text-xl leading-none text-white group-hover:text-cyan-300 transition">
                MathBits
              </div>
              <div className="hidden sm:block mt-0.5 text-[10px] uppercase tracking-[0.18em] text-slate-400">
                Valid 9:16 CREATE · M8.11 one-button
              </div>
            </div>
          </Link>

          <nav
            data-testid="m811-module-nav"
            className="flex flex-wrap items-center gap-x-1 gap-y-1 min-w-0"
            aria-label="Valid 9:16 CREATE navigation"
          >
            {navLinks.map((l) => {
              const active = isActivePath(pathname, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-2.5 py-1.5 text-xs sm:text-sm transition whitespace-nowrap border ${
                    active
                      ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 font-medium"
                      : "border-transparent text-slate-300 hover:text-white hover:bg-slate-800/70"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <span
            data-testid="m811-nav-mode-pill"
            className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-400 whitespace-nowrap"
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Valid 9:16 CREATE
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <div className="ku-container flex items-center justify-between gap-3 py-3">
        <Link href="/" className="shrink-0 group flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)]"
          />
          <div>
            <div className="ku-display text-lg sm:text-xl leading-none text-white group-hover:text-cyan-300 transition">
              MathBits
            </div>
            <div className="hidden sm:block mt-0.5 text-[10px] uppercase tracking-[0.18em] text-slate-400">
              Valid 9:16 CREATE · M8.11 one-button
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 min-w-0" aria-label="Valid 9:16 CREATE navigation">
          {PRIMARY.map((l) => {
            const active = isActivePath(pathname, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-2.5 py-2 text-sm transition whitespace-nowrap border ${
                  active
                    ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 font-medium"
                    : "border-transparent text-slate-300 hover:text-white hover:bg-slate-800/70"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
