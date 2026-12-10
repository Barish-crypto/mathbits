"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { MORE_MODULES_NAV, STUDIO_MODULE_NAV } from "@/lib/navGroups";
import { primaryNav, uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

function LinkRow({
  links,
  onNavigate,
}: {
  links: Array<{ href: string; label: string }>;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          onClick={onNavigate}
          className="rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:bg-ku-surface2 hover:text-ku-text transition duration-ku min-h-[40px] inline-flex items-center"
        >
          {l.label}
        </a>
      ))}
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
      <header className="sticky top-0 z-50 border-b border-ku-border bg-ku-bg/85 backdrop-blur-md">
        <div className="ku-container flex flex-wrap items-center justify-between gap-3 py-3">
          <Link href="/" className="shrink-0 group">
            <div className="ku-display text-lg sm:text-xl text-ku-text group-hover:text-ku-accentText transition">
              MathBits
            </div>
            <div className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-ku-faint">
              Autonomous Universal Creator · M8.11
            </div>
          </Link>

          <nav
            data-testid="m811-module-nav"
            className="flex flex-wrap items-center gap-1 min-w-0"
            aria-label="Platform Modules"
          >
            {STUDIO_MODULE_NAV.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap"
              >
                {l.label}
              </Link>
            ))}

            <details className="relative">
              <summary className="list-none cursor-pointer rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap select-none">
                Modules ▾
              </summary>
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-ku-border bg-ku-elevated p-2 shadow-2xl z-50 flex flex-col gap-0.5">
                {MORE_MODULES_NAV.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition"
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            </details>
          </nav>

          <span className="hidden xl:inline-block text-[11px] text-ku-faint whitespace-nowrap">
            Zero-Configuration Mode
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-ku-border bg-ku-bg/85 backdrop-blur-md">
      <div className="ku-container flex items-center justify-between gap-3 py-3">
        <Link href="/" className="shrink-0 group">
          <div className="ku-display text-lg sm:text-xl text-ku-text group-hover:text-ku-accentText transition">
            MathBits
          </div>
          <div className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-ku-faint">
            {uiCopy.nav(lang, "tagline")}
          </div>
        </Link>

        <nav
          className="hidden lg:flex items-center gap-1 min-w-0"
          aria-label={lang === "en" ? "Primary" : "Điều hướng chính"}
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/studio"
            className="rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap"
          >
            Studio
          </Link>
          <details className="relative">
            <summary className="list-none cursor-pointer rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap select-none">
              {lang === "en" ? "Modules ▾" : "Phân hệ ▾"}
            </summary>
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-ku-border bg-ku-elevated p-2 shadow-2xl z-50 grid grid-cols-1 gap-0.5 max-h-[70vh] overflow-y-auto">
              {[...STUDIO_MODULE_NAV, ...MORE_MODULES_NAV].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="rounded-lg px-2.5 py-1.5 text-xs text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
        </nav>

        <div className="flex items-center gap-2">
          <LangSwitch lang={lang} onChange={setLang} compact />
          <Link
            href="/create"
            className="hidden sm:inline-flex rounded-lg bg-ku-accent text-ku-bg px-3 py-2 text-sm font-semibold hover:brightness-110 min-h-[40px] items-center"
          >
            {uiCopy.nav(lang, "createCta")}
          </Link>
          <button
            type="button"
            className="lg:hidden rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-text min-h-[44px]"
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
          className="lg:hidden border-t border-ku-border bg-ku-elevated px-4 py-4 space-y-4"
        >
          <LinkRow links={links} onNavigate={() => setMobileOpen(false)} />
          <div className="border-t border-ku-border pt-3">
            <p className="mb-2 text-[11px] uppercase tracking-wider text-ku-faint">
              {lang === "en" ? "Studios & Modules" : "Studio & Phân hệ"}
            </p>
            <LinkRow
              links={[...STUDIO_MODULE_NAV, ...MORE_MODULES_NAV]}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
