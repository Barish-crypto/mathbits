"use client";

import { useEffect, useId, useState } from "react";
import { PRIMARY, type NavLink } from "@/lib/navGroups";

function LinkRow({ links, onNavigate }: { links: NavLink[]; onNavigate?: () => void }) {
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileId = useId();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-ku-border bg-ku-bg/85 backdrop-blur-md">
      <div className="ku-container flex items-center justify-between gap-3 py-3">
        <a href="/" className="shrink-0 group">
          <div className="ku-display text-lg sm:text-xl text-ku-text group-hover:text-ku-accentText transition">
            MathBits
          </div>
          <div className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-ku-faint">
            1 board · 20–25s · TikTok
          </div>
        </a>

        <nav className="hidden lg:flex items-center gap-1 min-w-0" aria-label="Primary">
          {PRIMARY.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="/create"
            className="hidden sm:inline-flex rounded-lg bg-ku-accent text-ku-bg px-3 py-2 text-sm font-semibold hover:brightness-110 min-h-[40px] items-center"
          >
            Tạo video
          </a>
          <button
            type="button"
            className="lg:hidden rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-text min-h-[44px]"
            aria-expanded={mobileOpen}
            aria-controls={mobileId}
            onClick={() => setMobileOpen((v) => !v)}
          >
            Menu
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id={mobileId}
          className="lg:hidden border-t border-ku-border bg-ku-elevated px-4 py-4 space-y-4"
        >
          <LinkRow links={PRIMARY} onNavigate={() => setMobileOpen(false)} />
        </div>
      ) : null}
    </header>
  );
}
