"use client";

import { useEffect, useState } from "react";
import { ALGORITHM_TOPIC_SUGGESTIONS } from "@/lib/navGroups";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { ttsCircuitAlertLines, type TtsCircuitSnap } from "@/lib/ttsCircuitUi";
import { Button, ErrorBanner, LoadingBlock, Panel } from "@/components/ui";

type Stats = {
  totalVideos: number;
  inProgress: number;
  completed: number;
  failed: number;
};

type CapQuota = {
  capability: string;
  used: number;
  limitValue: number | null;
  remaining: number | null;
  cooldownUntil: string | null;
  nearExhaustion: boolean;
  lastError: string | null;
};

type StatusProvider = {
  id: string;
  name: string;
  capabilities: string[];
  costTier: string;
  status: string;
  keyConfigured: boolean;
  keyFingerprint: string | null;
  remainingQuotaHint: string | null;
  quotas?: CapQuota[];
  lastSuccessAt: string | null;
  lastError: string | null;
  allowedUnderCostMode: boolean;
};

type StatusBoard = {
  costMode: string;
  daily: {
    produced: number;
    target: number;
    remaining: number;
    spentCents: number;
    paused: boolean;
  };
  imageOrder?: string[];
  preferPollinations?: boolean;
  ttsCircuit?: TtsCircuitSnap;
  providers: StatusProvider[];
};

function statusClass(status: string): string {
  if (status === "ready") return "bg-green-700";
  if (status === "cooldown" || status === "exhausted") return "bg-orange-700";
  if (status === "needs_key" || status === "needs_registration") return "bg-yellow-700";
  if (status === "disabled") return "bg-gray-600";
  return "bg-red-800";
}

export default function Home() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [board, setBoard] = useState<StatusBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);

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
        if (!cancelled) {
          setStats(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    (async () => {
      try {
        const res = await fetch("/api/providers/status", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<StatusBoard & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) {
          setBoard(data as StatusBoard);
          setBoardError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setBoard(null);
          setBoardError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const finiteStat = (n: number | undefined): string | number =>
    typeof n === "number" && Number.isFinite(n) ? n : "—";
  const cards = [
    { label: "Total Videos", value: finiteStat(stats?.totalVideos), color: "bg-blue-600" },
    { label: "In Progress", value: finiteStat(stats?.inProgress), color: "bg-yellow-600" },
    { label: "Completed", value: finiteStat(stats?.completed), color: "bg-green-600" },
    { label: "Failed", value: finiteStat(stats?.failed), color: "bg-red-600" },
  ];

  const freeProviders = (board?.providers || []).filter(
    (p) => p.allowedUnderCostMode && !["openai", "elevenlabs", "gemini"].includes(p.id)
  );
  const dailyRemaining =
    board?.daily?.remaining != null && Number.isFinite(board.daily.remaining)
      ? board.daily.remaining
      : board &&
          Number.isFinite(board.daily.target) &&
          Number.isFinite(board.daily.produced)
        ? Math.max(0, board.daily.target - board.daily.produced)
        : null;
  const spentCents =
    board && Number.isFinite(board.daily.spentCents) ? board.daily.spentCents : null;
  const ttsAlert = ttsCircuitAlertLines(board?.ttsCircuit);

  return (
    <div className="text-ku-text space-y-8 ku-fade-in">
      <section className="space-y-4">
        <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">
          MathBits · Cinematic algorithm shorts · TikTok
        </p>
        <h1 className="ku-display text-3xl sm:text-4xl">Visualize thuật toán → đăng TikTok</h1>
        <p className="text-ku-muted max-w-2xl">
          Không phải app học tập. Mỗi clip xoay quanh thuật toán: cinematic mode, array-bar
          visualize (Bubble Sort từ execution engine), render 15s, rồi publish.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/create">
            <Button type="button">Tạo video mới</Button>
          </a>
          <a href="/jobs">
            <Button type="button" variant="secondary">
              Xem Jobs
            </Button>
          </a>
          <a href="/publishing">
            <Button type="button" variant="ghost">
              Publish TikTok
            </Button>
          </a>
        </div>
      </section>

      <Panel className="space-y-3">
        <h2 className="font-medium">Pipeline MathBits</h2>
        <ol className="text-sm text-ku-muted space-y-1 list-decimal list-inside">
          <li>Chủ đề thuật toán (Bubble Sort, Binary Search, Big O…)</li>
          <li>Mode cinematic + visualize thanh array / diagram</li>
          <li>Render + QA → Jobs → Publish TikTok</li>
        </ol>
        <p className="text-xs text-ku-faint">
          Ảnh: Pixabay/Pexels → Pollinations → SVG. FreeLLM image không bắt buộc.
        </p>
      </Panel>

      <Panel className="space-y-3">
        <h2 className="font-medium">Gợi ý tiêu đề / chủ đề thuật toán</h2>
        <p className="text-sm text-ku-muted">
          Bấm để mở Create với topic sẵn — nội dung video có visualize, không mở bài học.
        </p>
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

      {error ? <ErrorBanner message={`Stats unavailable: ${error}`} /> : null}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((stat) => (
          <div key={stat.label} className={`${stat.color} rounded-lg p-4`}>
            <div className="text-sm opacity-80">{stat.label}</div>
            <div className="text-2xl font-bold">{stat.value}</div>
          </div>
        ))}
      </div>

      <section className="bg-ku-surface rounded-lg p-6 border border-ku-border">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold">Free Providers</h2>
          {board ? (
            <span className="text-xs text-ku-faint font-mono">
              image order: {(board.imageOrder || []).join(" → ") || "—"}
              {board.preferPollinations ? " · prefer Pollinations" : ""}
            </span>
          ) : null}
        </div>

        {boardError ? (
          <p className="text-ku-danger text-sm mb-4">Provider board unavailable: {boardError}</p>
        ) : null}

        {ttsAlert ? (
          <div className="mb-4 rounded-lg border border-orange-700/70 bg-orange-950/40 px-4 py-3 text-sm text-orange-100">
            <div className="font-medium">{ttsAlert.title}</div>
            <div className="mt-1 text-xs text-orange-200/90">{ttsAlert.detail}</div>
          </div>
        ) : null}

        {board ? (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6 text-sm">
            <div className="bg-ku-surface2 rounded p-3">
              <div className="text-ku-faint">Cost mode</div>
              <div className="font-bold">{board.costMode}</div>
            </div>
            <div className="bg-ku-surface2 rounded p-3">
              <div className="text-ku-faint">Daily produced</div>
              <div className="font-bold">
                {Number.isFinite(board.daily.produced) && Number.isFinite(board.daily.target)
                  ? `${board.daily.produced}/${board.daily.target}`
                  : "—"}
              </div>
            </div>
            <div className="bg-ku-surface2 rounded p-3">
              <div className="text-ku-faint">Daily remaining</div>
              <div className="font-bold text-emerald-300">{dailyRemaining ?? "—"}</div>
            </div>
            <div className="bg-ku-surface2 rounded p-3">
              <div className="text-ku-faint">Spending</div>
              <div className="font-bold">
                {spentCents != null ? `$${(spentCents / 100).toFixed(2)}` : "—"}
              </div>
            </div>
            <div className="bg-ku-surface2 rounded p-3">
              <div className="text-ku-faint">Paused</div>
              <div className="font-bold">{board.daily.paused ? "yes" : "no"}</div>
            </div>
          </div>
        ) : !boardError ? (
          <LoadingBlock label="Loading free provider board…" />
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-ku-border text-ku-faint">
                <th className="pb-2 pr-3">Provider</th>
                <th className="pb-2 pr-3">Caps</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2 pr-3">Quota remaining</th>
                <th className="pb-2">Last OK / error</th>
              </tr>
            </thead>
            <tbody>
              {freeProviders.map((p) => {
                const imageQ = p.quotas?.find((q) => q.capability === "image");
                return (
                  <tr key={p.id} className="border-b border-ku-border/60 align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-ku-faint font-mono">{p.id}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-ku-muted">{p.capabilities.join(", ")}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-1 rounded text-xs ${statusClass(p.status)}`}>
                        {p.status}
                      </span>
                      {imageQ?.nearExhaustion ? (
                        <div className="text-xs text-orange-300 mt-1">image near limit</div>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">
                      {p.remainingQuotaHint ?? "—"}
                      {imageQ?.cooldownUntil &&
                      Number.isFinite(Date.parse(imageQ.cooldownUntil)) &&
                      Date.parse(imageQ.cooldownUntil) > Date.now() ? (
                        <div className="text-orange-300 mt-1">
                          cooldown until {new Date(imageQ.cooldownUntil).toLocaleString("vi-VN")}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 text-xs text-ku-muted">
                      {p.lastSuccessAt && Number.isFinite(Date.parse(p.lastSuccessAt))
                        ? new Date(p.lastSuccessAt).toLocaleString("vi-VN")
                        : "—"}
                      {p.lastError ? <div className="text-ku-danger mt-1">{p.lastError}</div> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
