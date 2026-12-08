"use client";

import { useEffect, useState } from "react";
import { ALGORITHM_TOPIC_SUGGESTIONS } from "@/lib/navGroups";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { Button, ErrorBanner, Panel } from "@/components/ui";

type Stats = {
  totalVideos: number;
  inProgress: number;
  completed: number;
  failed: number;
};

export default function Home() {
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
          MathBits · 1 board · 20–25s · TikTok
        </p>
        <h1 className="ku-display text-3xl sm:text-4xl">Chạy thuật toán thật → xuất reel</h1>
        <p className="text-ku-muted max-w-2xl">
          Một board + simulation liên tục (state = f(t)). Binary Search / Bubble Sort / Hash map từ
          engine deterministic; MP4 nhạc epic — không hook, không TTS, không caption.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/create">
            <Button type="button">Tạo video mới</Button>
          </a>
          <a href="/knowledge">
            <Button type="button" variant="secondary">
              Simulate trên web
            </Button>
          </a>
          <a href="/jobs">
            <Button type="button" variant="ghost">
              Jobs
            </Button>
          </a>
        </div>
        {stats ? (
          <p className="text-xs text-ku-faint">
            Jobs: {stats.completed} xong · {stats.inProgress} đang chạy · {stats.failed} lỗi
          </p>
        ) : null}
        {error ? <ErrorBanner message={`Stats unavailable: ${error}`} /> : null}
      </section>

      <Panel className="space-y-3">
        <h2 className="font-medium">Pipeline</h2>
        <ol className="text-sm text-ku-muted space-y-1.5 list-decimal list-inside">
          <li>
            <span className="text-ku-text">Algorithm Engine</span> — chạy thật, emit bước
          </li>
          <li>
            <span className="text-ku-text">Simulation</span> — discrete sim · state = f(t)
          </li>
          <li>
            <span className="text-ku-text">Render</span> —{" "}
            <strong className="text-ku-text font-medium">1 board</strong> animate suốt clip
          </li>
          <li>
            <span className="text-ku-text">Export</span> — TikTok MP4 · 20–25s ·{" "}
            <code className="text-ku-muted">music_only</code> · không hook
          </li>
        </ol>
      </Panel>

      <Panel className="space-y-3">
        <h2 className="font-medium">Gợi ý chủ đề</h2>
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
    </div>
  );
}
