"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface Labeled<T> {
  value: T;
  provenance?: string;
  note?: string;
}

interface WorkspacePayload {
  milestone?: string;
  jobStats?: {
    total?: Labeled<number>;
    completed?: Labeled<number>;
    failed?: Labeled<number>;
  };
  revenue?: {
    connected?: boolean;
    message?: string;
    revenueUsd?: Labeled<null>;
    forecastNext30dUsd?: Labeled<null>;
  };
  strategy?: {
    packageId?: string | null;
    topic?: string | null;
    predictedViews?: null;
    status?: string;
    honestyNote?: string;
  };
  productionEfficiency?: {
    reportCount?: Labeled<number>;
    qaPassRate?: Labeled<number | null>;
    honestyNote?: string;
  };
  advisor?: {
    items?: Array<{ code: string; message: string; impact: string; confidence: number }>;
    revenueMessage?: string;
  };
  campaigns?: Array<{ campaignId: string; title: string; linkedJobCount?: Labeled<number> }>;
  series?: Array<{ seriesId: string; title: string; episodeCount?: Labeled<number> }>;
  experiments?: Array<{ experimentId: string; name: string; significance: string; provenance: string }>;
  packages?: Array<{ id: string; createdAt: string; topic?: string; fixture?: boolean }>;
  freeProduceEntry?: string;
  fabricatedMetrics?: boolean;
  spendCents?: number;
  autoAds?: boolean;
  autoPublish?: boolean;
  agentCount?: number;
  error?: string;
}

interface StatusPayload {
  milestone?: string;
  agentCount?: number;
  revenueMessage?: string;
  fabricatedMetrics?: boolean;
  spendCents?: number;
  autoAds?: boolean;
  autoPublish?: boolean;
  features?: Record<string, boolean>;
  provenanceLabels?: string[];
  error?: string;
}

function fmtLabeled(v?: Labeled<number | null> | null): string {
  if (!v) return "—";
  const val = v.value === null || v.value === undefined ? "null" : String(v.value);
  return `${val} [${v.provenance || "?"}]`;
}

export default function BusinessIntelligencePage() {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [topic, setTopic] = useState("m29 bi refresh");

  const refresh = useCallback(async () => {
    try {
      const [wsRes, stRes] = await Promise.all([
        fetch("/api/business-intelligence/workspace", { cache: "no-store" }),
        fetch("/api/business-intelligence/status", { cache: "no-store" }),
      ]);
      const ws = await parseFetchJson<WorkspacePayload>(wsRes);
      const st = await parseFetchJson<StatusPayload>(stRes);
      if (!ws.ok) throw new Error(ws.data?.error || `workspace ${ws.status}`);
      if (!st.ok) throw new Error(st.data?.error || `status ${st.status}`);
      setWorkspace(ws.data);
      setStatus(st.data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const analyze = async () => {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/business-intelligence/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, runM25Feedback: true }),
      });
      const parsed = await parseFetchJson<{ error?: string; package?: { id: string } }>(res);
      if (!parsed.ok || parsed.data.error) {
        throw new Error(parsed.data.error || `analyze failed (${parsed.status})`);
      }
      setMessage(`Saved BI package ${parsed.data.package?.id} (local only — $0, no ads/publish)`);
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6 text-zinc-100">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.2em] text-zinc-400">M29 · Intelligence</p>
        <h1 className="font-serif text-4xl tracking-tight">Business Intelligence</h1>
        <p className="max-w-2xl text-zinc-300">
          Revenue optimization control plane with labeled provenance. Missing metrics stay null — never
          zeroed. No auto ads, no auto publish, no fictional forecasts.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="underline decoration-zinc-500 hover:decoration-zinc-200" href="/creator-studio">
            Creator Studio
          </Link>
          <Link className="underline decoration-zinc-500 hover:decoration-zinc-200" href="/analytics">
            Analytics
          </Link>
          <Link className="underline decoration-zinc-500 hover:decoration-zinc-200" href="/create">
            Free produce
          </Link>
        </div>
      </header>

      {error ? (
        <p className="rounded border border-red-700/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Safety</h2>
        <ul className="grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
          <li>Agents: {status?.agentCount ?? workspace?.agentCount ?? "—"} (must match catalog)</li>
          <li>Fabricated metrics: {String(status?.fabricatedMetrics ?? workspace?.fabricatedMetrics ?? false)}</li>
          <li>Spend: {status?.spendCents ?? workspace?.spendCents ?? 0}¢</li>
          <li>Auto ads: {String(status?.autoAds ?? workspace?.autoAds ?? false)}</li>
          <li>Auto publish: {String(status?.autoPublish ?? workspace?.autoPublish ?? false)}</li>
          <li>Milestone: {status?.milestone || workspace?.milestone || "M29"}</li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Revenue</h2>
        <p className="text-sm text-amber-200/90">
          {workspace?.revenue?.message || status?.revenueMessage || "REVENUE DATA NOT CONNECTED"}
        </p>
        <ul className="grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
          <li>revenueUsd: {fmtLabeled(workspace?.revenue?.revenueUsd)}</li>
          <li>forecastNext30dUsd: {fmtLabeled(workspace?.revenue?.forecastNext30dUsd)}</li>
          <li>connected: {String(workspace?.revenue?.connected ?? false)}</li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Production pulse</h2>
        <ul className="grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
          <li>Jobs total: {fmtLabeled(workspace?.jobStats?.total)}</li>
          <li>Completed: {fmtLabeled(workspace?.jobStats?.completed)}</li>
          <li>Failed: {fmtLabeled(workspace?.jobStats?.failed)}</li>
          <li>QA reports: {fmtLabeled(workspace?.productionEfficiency?.reportCount)}</li>
          <li>QA pass rate: {fmtLabeled(workspace?.productionEfficiency?.qaPassRate)}</li>
          <li>
            Strategy: {workspace?.strategy?.topic || "—"} · {workspace?.strategy?.status || "—"} ·
            predictedViews={String(workspace?.strategy?.predictedViews)}
          </li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Advisor (RECOMMEND only)</h2>
        <ul className="space-y-2 text-sm">
          {(workspace?.advisor?.items || []).length === 0 ? (
            <li className="text-zinc-500">No advice yet.</li>
          ) : (
            (workspace?.advisor?.items || []).map((item) => (
              <li key={item.code} className="border-t border-zinc-800/80 py-2">
                <span className="font-medium">{item.code}</span>
                <span className="text-zinc-500">
                  {" "}
                  · {item.impact} · conf {item.confidence}
                </span>
                <div className="text-zinc-300">{item.message}</div>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Campaigns / series / experiments</h2>
        <div className="grid gap-4 sm:grid-cols-3 text-sm">
          <ul className="space-y-1">
            <li className="text-zinc-400">Campaigns</li>
            {(workspace?.campaigns || []).length === 0 ? (
              <li className="text-zinc-500">None</li>
            ) : (
              (workspace?.campaigns || []).map((c) => (
                <li key={c.campaignId}>
                  {c.title} · jobs {fmtLabeled(c.linkedJobCount)}
                </li>
              ))
            )}
          </ul>
          <ul className="space-y-1">
            <li className="text-zinc-400">Series</li>
            {(workspace?.series || []).length === 0 ? (
              <li className="text-zinc-500">None</li>
            ) : (
              (workspace?.series || []).map((s) => (
                <li key={s.seriesId}>
                  {s.title} · eps {fmtLabeled(s.episodeCount)}
                </li>
              ))
            )}
          </ul>
          <ul className="space-y-1">
            <li className="text-zinc-400">Experiments (M25)</li>
            {(workspace?.experiments || []).length === 0 ? (
              <li className="text-zinc-500">None</li>
            ) : (
              (workspace?.experiments || []).map((e) => (
                <li key={e.experimentId}>
                  {e.name} · {e.significance} [{e.provenance}]
                </li>
              ))
            )}
          </ul>
        </div>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Refresh BI package</h2>
        <p className="text-sm text-zinc-400">
          Persists a labeled workspace snapshot and optionally forwards observations to M25 (no weight
          training).
        </p>
        <label className="block text-sm">
          Topic
          <input
            className="mt-1 w-full border border-zinc-700 bg-zinc-950 px-3 py-2"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void analyze()}
          className="border border-zinc-500 px-4 py-2 text-sm disabled:opacity-40"
        >
          {busy ? "Analyzing…" : "Analyze & persist"}
        </button>
        {message ? <p className="text-sm text-zinc-300">{message}</p> : null}
        <ul className="space-y-1 text-sm text-zinc-400">
          {(workspace?.packages || []).length === 0 ? (
            <li>No BI packages yet.</li>
          ) : (
            (workspace?.packages || []).map((p) => (
              <li key={p.id}>
                {p.id} · {p.topic || "—"} · {p.createdAt}
                {p.fixture ? " · fixture" : ""}
              </li>
            ))
          )}
        </ul>
      </section>
    </main>
  );
}
