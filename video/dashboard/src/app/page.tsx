"use client";

import { useEffect, useState } from "react";
import {
  CREATE_SUBJECT_GROUPS,
  subjectBlurb,
  subjectLabel,
} from "@/lib/createSubjectCatalog";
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
        <div className="rounded-lg border border-ku-accent/30 bg-ku-surface/70 px-3.5 py-2.5 text-xs text-ku-muted flex flex-wrap items-center justify-between gap-2">
          <span>{uiCopy.home(lang, "hudBadge")}</span>
          <a
            href="/create?topic=Binary%20Search%20chia%20%C4%91%C3%B4i%20kh%C3%B4ng%20gian%20t%C3%ACm%20ki%E1%BA%BFm%20O(log%20n)"
            className="text-ku-accentText font-medium hover:underline shrink-0"
          >
            {lang === "en" ? "Try Binary Search HUD →" : "Thử ngay Binary Search HUD →"}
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

      <Panel className="space-y-4">
        <h2 className="font-medium">{uiCopy.home(lang, "topics")}</h2>
        <div className="space-y-4">
          {CREATE_SUBJECT_GROUPS.map((g) => (
            <div key={g.id} className="space-y-2">
              <div>
                <h3 className="text-sm font-medium text-ku-accentText">{subjectLabel(g, lang)}</h3>
                <p className="text-xs text-ku-faint">{subjectBlurb(g, lang)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.topics.map((item) => (
                  <a
                    key={item.topic}
                    href={`/create?topic=${encodeURIComponent(item.topic)}`}
                    className="rounded-lg border border-ku-border px-3 py-2 text-sm text-ku-muted hover:border-ku-accent/40 hover:text-ku-accentText"
                  >
                    {item.topic}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="space-y-2">
        <h2 className="font-medium">{uiCopy.home(lang, "domainsTitle")}</h2>
        <p className="text-sm text-ku-muted max-w-2xl">{uiCopy.home(lang, "domainsBlurb")}</p>
        <p className="text-xs text-ku-faint">{uiCopy.home(lang, "domainsUnsupported")}</p>
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <a href="/knowledge" className="inline-block text-sm text-ku-accentText hover:underline">
            {uiCopy.home(lang, "ctaSim")} →
          </a>
          <a href="/m6" className="inline-block text-sm text-cyan-300 hover:underline font-medium">
            {lang === "en"
              ? "Open M6 Universal Video OS (Workflow · Registry · Traceability · Multi-Job · 68 Templates) →"
              : "Mở M6 Universal Video OS (Workflow · Registry · Truy xuất · Đa Job · 68 Mẫu) →"}
          </a>
        </div>
      </Panel>

      <Panel className="space-y-3 border-cyan-500/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-cyan-300">M6.1 – M6.7</p>
            <h2 className="font-medium">
              {lang === "en"
                ? "Universal Knowledge-to-Video OS & 68-Template Intelligence"
                : "Hệ điều hành Video Giáo dục M6 & Kho 68 Mẫu Sản xuất"}
            </h2>
          </div>
          <a href="/m6">
            <Button type="button" variant="secondary">
              {lang === "en" ? "Open /m6 Console" : "Mở trang /m6"}
            </Button>
          </a>
        </div>
        <p className="text-xs text-ku-muted max-w-3xl">
          {lang === "en"
            ? "Includes M6.2 DAG Workflow Engine, M6.4 Content-Addressed Artifact Registry, M6.5 10-Link Knowledge Traceability, M6.6 Multi-Job Autonomous Execution, and M6.7 Domain-Aware Template Library (9 disciplines with honest IMPLEMENTED / PARTIAL / EXPERIMENTAL / UNSUPPORTED status)."
            : "Tích hợp M6.2 Workflow DAG, M6.4 Kho Artifact mã băm SHA-256, M6.5 Truy xuất nguồn khoa học 10 tầng, M6.6 Điều phối đa Job song song và M6.7 Thư viện 68 mẫu sản xuất theo 9 lĩnh vực (hiển thị trung thực trạng thái IMPLEMENTED / PARTIAL / EXPERIMENTAL / UNSUPPORTED)."}
        </p>
      </Panel>
    </div>
  );
}
