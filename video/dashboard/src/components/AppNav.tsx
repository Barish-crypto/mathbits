"use client";

import { useEffect, useId, useState } from "react";
import {
  DISCOVER,
  INTELLIGENCE,
  OPS,
  PRODUCE,
  type NavLink,
} from "@/lib/navGroups";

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
  const [opsOpen, setOpsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const opsId = useId();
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
            AI Knowledge Universe
          </div>
          <div className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-ku-faint">
            Science · Algorithms · Interactive Learning
          </div>
        </a>

        <nav className="hidden xl:flex items-center gap-1 min-w-0" aria-label="Primary">
          {DISCOVER.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-2.5 py-2 text-sm text-ku-muted hover:text-ku-text hover:bg-ku-surface2 transition whitespace-nowrap"
            >
              {l.label}
            </a>
          ))}
          <div className="relative ml-1">
            <button
              type="button"
              aria-expanded={opsOpen}
              aria-controls={opsId}
              onClick={() => setOpsOpen((v) => !v)}
              className="rounded-lg px-2.5 py-2 text-sm text-ku-faint hover:text-ku-text hover:bg-ku-surface2"
            >
              Studio Ops
            </button>
            {opsOpen ? (
              <div
                id={opsId}
                className="absolute right-0 mt-2 w-[min(92vw,36rem)] rounded-xl border border-ku-border bg-ku-elevated shadow-ku p-4 space-y-3"
              >
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-ku-faint mb-1">Produce</div>
                  <LinkRow links={PRODUCE} onNavigate={() => setOpsOpen(false)} />
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-ku-faint mb-1">
                    Intelligence
                  </div>
                  <LinkRow links={INTELLIGENCE} onNavigate={() => setOpsOpen(false)} />
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-ku-faint mb-1">Ops</div>
                  <LinkRow links={OPS} onNavigate={() => setOpsOpen(false)} />
                </div>
              </div>
            ) : null}
          </div>
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="/explore"
            className="hidden sm:inline-flex rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-muted hover:text-ku-accentText hover:border-ku-accent/40"
          >
            Search
          </a>
          <button
            type="button"
            className="xl:hidden rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-text min-h-[44px]"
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
          className="xl:hidden border-t border-ku-border bg-ku-elevated px-4 py-4 space-y-4"
        >
          <div>
            <div className="text-[10px] uppercase tracking-widest text-ku-faint mb-2">Discover</div>
            <LinkRow links={DISCOVER} onNavigate={() => setMobileOpen(false)} />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-ku-faint mb-2">Studio Ops</div>
            <LinkRow links={[...PRODUCE, ...OPS.slice(0, 4)]} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}
    </header>
  );
}
