"use client";

import { useEffect, useState } from "react";
import { LangSwitch } from "@/components/LangSwitch";
import { M69UnifiedOpsDashboard } from "@/components/M69UnifiedOpsDashboard";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { ttsCircuitAlertLines, type TtsCircuitSnap } from "@/lib/ttsCircuitUi";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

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
    windowDay?: string;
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
  const [lang, setLang] = useUiLang();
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
    { label: uiCopy.dashboard(lang, "totalVideos"), value: finiteStat(stats?.totalVideos), color: "bg-blue-600" },
    { label: uiCopy.dashboard(lang, "inProgress"), value: finiteStat(stats?.inProgress), color: "bg-yellow-600" },
    { label: uiCopy.dashboard(lang, "completed"), value: finiteStat(stats?.completed), color: "bg-green-600" },
    { label: uiCopy.dashboard(lang, "failed"), value: finiteStat(stats?.failed), color: "bg-red-600" },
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
    <div className="text-white">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-2">
        <h1 className="text-3xl font-bold">{uiCopy.dashboard(lang, "title")}</h1>
        <LangSwitch lang={lang} onChange={setLang} />
      </div>
      <p className="text-gray-400 mb-2">
        {uiCopy.dashboard(lang, "blurb")}{" "}
        <a href="/" className="text-teal-300 hover:underline">
          MathBits
        </a>{" "}
        ·{" "}
        <a href="/create" className="text-teal-300 hover:underline">
          {uiCopy.dashboard(lang, "linkCreate")}
        </a>{" "}
        /{" "}
        <a href="/jobs" className="text-teal-300 hover:underline">
          {uiCopy.dashboard(lang, "linkJobs")}
        </a>
      </p>
      <p className="text-xs text-gray-500 mb-6">
        {uiCopy.dashboard(lang, "productMeta")} ·{" "}
        <code className="text-gray-500">music_only</code>
      </p>

      {/* M6.9 Unified Operations Dashboard (18 live /api/v1 views + SSE/polling) */}
      <M69UnifiedOpsDashboard />

      {error ? (
        <p className="text-red-400 mb-4 text-sm">
          {uiCopy.dashboard(lang, "statsErr", { err: error })}
        </p>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map((stat) => (
          <div key={stat.label} className={`${stat.color} rounded-lg p-4`}>
            <div className="text-sm opacity-80">{stat.label}</div>
            <div className="text-2xl font-bold">{stat.value}</div>
          </div>
        ))}
      </div>

      <section className="bg-gray-800 rounded-lg p-6 border border-gray-700 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold">{uiCopy.dashboard(lang, "freeProviders")}</h2>
          {board ? (
            <span className="text-xs text-gray-400 font-mono">
              image order: {(board.imageOrder || []).join(" → ") || "—"}
              {board.preferPollinations ? " · prefer Pollinations" : ""}
            </span>
          ) : null}
        </div>

        {boardError ? (
          <p className="text-red-400 text-sm mb-4">
            {uiCopy.dashboard(lang, "boardUnavailable", { err: boardError })}
          </p>
        ) : null}

        {ttsAlert ? (
          <div className="mb-4 rounded-lg border border-orange-700/70 bg-orange-950/40 px-4 py-3 text-sm text-orange-100">
            <div className="font-medium">{ttsAlert.title}</div>
            <div className="mt-1 text-xs text-orange-200/90">{ttsAlert.detail}</div>
          </div>
        ) : null}

        {board ? (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6 text-sm">
            <div className="bg-gray-700/80 rounded p-3">
              <div className="text-gray-400">{uiCopy.dashboard(lang, "costMode")}</div>
              <div className="font-bold">{board.costMode}</div>
            </div>
            <div className="bg-gray-700/80 rounded p-3">
              <div className="text-gray-400">{uiCopy.settings(lang, "dailyOutput")}</div>
              <div className="font-bold">
                {Number.isFinite(board.daily.produced) && Number.isFinite(board.daily.target)
                  ? `${board.daily.produced}/${board.daily.target}`
                  : "—"}
              </div>
            </div>
            <div className="bg-gray-700/80 rounded p-3">
              <div className="text-gray-400">{uiCopy.dashboard(lang, "dailyRemaining")}</div>
              <div className="font-bold text-emerald-300">{dailyRemaining ?? "—"}</div>
            </div>
            <div className="bg-gray-700/80 rounded p-3">
              <div className="text-gray-400">{uiCopy.dashboard(lang, "spending")}</div>
              <div className="font-bold">
                {spentCents != null ? `$${(spentCents / 100).toFixed(2)}` : "—"}
              </div>
            </div>
            <div className="bg-gray-700/80 rounded p-3">
              <div className="text-gray-400">{uiCopy.dashboard(lang, "paused")}</div>
              <div className="font-bold">
                {board.daily.paused ? uiCopy.settings(lang, "yes") : uiCopy.settings(lang, "no")}
              </div>
            </div>
          </div>
        ) : !boardError ? (
          <p className="text-gray-400 mb-4 text-sm">Loading free provider board…</p>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400">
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
                  <tr key={p.id} className="border-b border-gray-800 align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-gray-500 font-mono">{p.id}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-400">{p.capabilities.join(", ")}</td>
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
                      {imageQ?.cooldownUntil && Number.isFinite(Date.parse(imageQ.cooldownUntil)) && Date.parse(imageQ.cooldownUntil) > Date.now() ? (
                        <div className="text-orange-300 mt-1">
                          cooldown until {new Date(imageQ.cooldownUntil).toLocaleString("vi-VN")}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {p.lastSuccessAt && Number.isFinite(Date.parse(p.lastSuccessAt)) ? new Date(p.lastSuccessAt).toLocaleString("vi-VN") : "—"}
                      {p.lastError ? <div className="text-red-400 mt-1">{p.lastError}</div> : null}
                    </td>
                  </tr>
                );
              })}
              {!board && !boardError ? (
                <tr>
                  <td colSpan={5} className="py-4 text-gray-500">
                    —
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500 mt-4">
          free_only: không dùng paid. Ảnh mặc định: stock → Pollinations → SVG (FreeLLM image opt-in)
          still. Chi tiết key setup tại{" "}
          <a href="/settings" className="text-blue-400 hover:underline">
            Settings → Free Providers
          </a>
          .
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <a href="/create" className="bg-blue-600 hover:bg-blue-700 rounded-lg p-4 text-center font-medium">
          {uiCopy.dashboard(lang, "linkCreate")}
        </a>
        <a href="/jobs" className="bg-gray-700 hover:bg-gray-600 rounded-lg p-4 text-center font-medium">
          {uiCopy.dashboard(lang, "linkJobs")}
        </a>
      </div>
    </div>
  );
}
