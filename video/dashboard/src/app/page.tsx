"use client";

import { useEffect, useState } from "react";
import { ALGORITHM_TOPIC_SUGGESTIONS } from "@/lib/navGroups";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";
import { Button, ErrorBanner, Panel } from "@/components/ui";

type Stats = {
  totalVideos: number;
  inProgress: number;
  completed: number;
  failed: number;
};

export default function Home() {
  const [lang] = useUiLang();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/stats", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<Stats & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) {
          setStats(data as Stats);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="text-ku-text space-y-8 ku-fade-in">
      <section className="space-y-4">
        <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">
          {uiCopy.home(lang, "eyebrow")}
        </p>
        <h1 className="ku-display text-3xl sm:text-4xl">{uiCopy.home(lang, "title")}</h1>
        <p className="text-ku-muted max-w-2xl">{uiCopy.home(lang, "blurb")}</p>
        <div className="flex flex-wrap gap-3">
          <a href="/create">
            <Button type="button">{uiCopy.home(lang, "ctaCreate")}</Button>
          </a>
          <a href="/knowledge">
            <Button type="button" variant="secondary">
              {uiCopy.home(lang, "ctaSim")}
            </Button>
          </a>
          <a href="/jobs">
            <Button type="button" variant="ghost">
              {uiCopy.home(lang, "ctaJobs")}
            </Button>
          </a>
        </div>
        {stats ? (
          <p className="text-xs text-ku-faint">
            {uiCopy.home(lang, "stats", {
              done: stats.completed,
              run: stats.inProgress,
              fail: stats.failed,
            })}
          </p>
        ) : null}
        {error ? <ErrorBanner message={uiCopy.home(lang, "statsErr", { err: error })} /> : null}
      </section>

      <Panel className="space-y-3">
        <h2 className="font-medium">{uiCopy.home(lang, "pipeline")}</h2>
        <ol className="text-sm text-ku-muted space-y-1.5 list-decimal list-inside">
          <li>
            <span className="text-ku-text">{uiCopy.home(lang, "p1")}</span>
          </li>
          <li>
            <span className="text-ku-text">{uiCopy.home(lang, "p2")}</span>
          </li>
          <li>
            <span className="text-ku-text">{uiCopy.home(lang, "p3")}</span>
          </li>
          <li>
            <span className="text-ku-text">{uiCopy.home(lang, "p4")}</span>
          </li>
          <li>
            <span className="text-ku-text">{uiCopy.home(lang, "p5")}</span>
          </li>
        </ol>
      </Panel>

      <Panel className="space-y-3">
        <h2 className="font-medium">{uiCopy.home(lang, "topics")}</h2>
        <div className="flex flex-wrap gap-2">
          {ALGORITHM_TOPIC_SUGGESTIONS.map((topic) => (
            <a
              key={topic}
              href={`/create?topic=${encodeURIComponent(topic)}`}
              className="rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-muted hover:border-ku-accent/40 hover:text-ku-accentText"
            >
              {topic}
            </a>
          ))}
        </div>
      </Panel>

      <Panel className="space-y-2">
        <h2 className="font-medium">{uiCopy.home(lang, "domainsTitle")}</h2>
        <p className="text-sm text-ku-muted max-w-2xl">{uiCopy.home(lang, "domainsBlurb")}</p>
        <p className="text-xs text-ku-faint">{uiCopy.home(lang, "domainsUnsupported")}</p>
        <a href="/knowledge" className="inline-block text-sm text-ku-accentText hover:underline">
          {uiCopy.home(lang, "ctaSim")} →
        </a>
      </Panel>
    </div>
  );
}
