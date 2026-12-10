"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { MORE_MODULES_NAV, STUDIO_MODULE_NAV } from "@/lib/navGroups";
import { primaryNav, uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function LinkRow({
  links,
  pathname,
  onNavigate,
}: {
  links: Array<{ href: string; label: string }>;
  pathname: string | null;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((l) => {
        const active = isActivePath(pathname, l.href);
        return (
          <a
            key={l.href}
            href={l.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-2.5 py-2 text-sm transition duration-ku min-h-[40px] inline-flex items-center border ${
              active
                ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 font-medium"
                : "border-transparent text-ku-muted hover:bg-ku-surface2 hover:text-ku-text"
            }`}
          >
            {l.label}
          </a>
        );
      })}
    </div>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileId = useId();
  const [lang, setLang] = useUiLang();
  const links = primaryNav(lang);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  // M8.11: Normal user-facing website (/ and /create) keeps ONLY the single CREATE <button>
  // in the hero — header uses pure <Link> (<a>) and native <details> so users can reach every
  // studio/module without adding any competing <button>, <input>, or <select>.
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
                Autonomous Universal Creator · M8.11
              </div>
            </div>
          </Link>

          <nav
            data-testid="m811-module-nav"
            className="flex flex-wrap items-center gap-x-1 gap-y-1 min-w-0"
            aria-label="Platform Modules"
          >
            {STUDIO_MODULE_NAV.map((l) => {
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

            <details className="relative">
              <summary className="list-none cursor-pointer rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-slate-300 hover:text-white hover:bg-slate-800/70 transition whitespace-nowrap select-none">
                Modules ▾
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-700/80 bg-slate-950/95 backdrop-blur-xl p-2 shadow-2xl z-50 flex flex-col gap-0.5 max-h-[70vh] overflow-y-auto">
                {MORE_MODULES_NAV.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 transition"
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            </details>
          </nav>

          <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-400 whitespace-nowrap">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Zero-Configuration Mode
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
              {uiCopy.nav(lang, "tagline")}
            </div>
          </div>
        </Link>

        <nav
          className="hidden lg:flex items-center gap-1 min-w-0"
          aria-label={lang === "en" ? "Primary" : "Điều hướng chính"}
        >
          {links.map((l) => {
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
          <Link
            href="/studio"
            aria-current={isActivePath(pathname, "/studio") ? "page" : undefined}
            className={`rounded-lg px-2.5 py-2 text-sm transition whitespace-nowrap border ${
              isActivePath(pathname, "/studio")
                ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 font-medium"
                : "border-transparent text-slate-300 hover:text-white hover:bg-slate-800/70"
            }`}
          >
            Studio
          </Link>
          <details className="relative">
            <summary className="list-none cursor-pointer rounded-lg px-2.5 py-2 text-sm text-slate-300 hover:text-white hover:bg-slate-800/70 transition whitespace-nowrap select-none">
              {lang === "en" ? "Modules ▾" : "Phân hệ ▾"}
            </summary>
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-700/80 bg-slate-950/95 backdrop-blur-xl p-2 shadow-2xl z-50 grid grid-cols-1 gap-0.5 max-h-[70vh] overflow-y-auto">
              {[...STUDIO_MODULE_NAV, ...MORE_MODULES_NAV].map((l) => {
                const active = isActivePath(pathname, l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-lg px-2.5 py-1.5 text-xs transition ${
                      active
                        ? "bg-cyan-400/15 text-cyan-200 font-medium"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                    }`}
                  >
                    {l.label}
                  </Link>
                );
              })}
            </div>
          </details>
        </nav>

        <div className="flex items-center gap-2">
          <LangSwitch lang={lang} onChange={setLang} compact />
          <Link
            href="/create"
            className="hidden sm:inline-flex rounded-lg bg-cyan-400 text-slate-950 px-3.5 py-2 text-sm font-semibold hover:bg-cyan-300 transition min-h-[40px] items-center shadow-sm shadow-cyan-500/20"
          >
            {uiCopy.nav(lang, "createCta")}
          </Link>
          <button
            type="button"
            className="lg:hidden rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 min-h-[44px] hover:bg-slate-800 transition"
            aria-expanded={mobileOpen}
            aria-controls={mobileId}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {uiCopy.nav(lang, "menu")}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id={mobileId}
          className="lg:hidden border-t border-slate-800 bg-slate-950/95 backdrop-blur-xl px-4 py-4 space-y-4"
        >
          <LinkRow links={links} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          <div className="border-t border-slate-800 pt-3">
            <p className="mb-2 text-[11px] uppercase tracking-wider text-slate-400">
              {lang === "en" ? "Studios & Modules" : "Studio & Phân hệ"}
            </p>
            <LinkRow
              links={[...STUDIO_MODULE_NAV, ...MORE_MODULES_NAV]}
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
