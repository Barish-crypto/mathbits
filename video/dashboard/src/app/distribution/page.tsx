"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PlatformRow {
  platform: string;
  connection: string;
  profiles?: string[];
  analytics?: string;
  oauthConfigured?: boolean;
}

interface WorkspacePayload {
  milestone?: string;
  packages?: Array<{ id: string; createdAt: string; topic: string; variantCount: number }>;
  calendar?: Array<{
    id: string;
    platform: string;
    scheduledAt: string;
    status: string;
    title: string;
  }>;
  platforms?: PlatformRow[];
  publishingDisabledByDefault?: boolean;
  freeProduceEntry?: string;
  creatorStudioPath?: string;
  fabricatedMetrics?: boolean;
  spendCents?: number;
  error?: string;
}

interface StatusPayload {
  milestone?: string;
  agentCount?: number;
  publishingDisabledByDefault?: boolean;
  publishingGloballyEnabled?: boolean;
  platforms?: PlatformRow[];
  features?: Record<string, boolean>;
  fabricatedMetrics?: boolean;
  spendCents?: number;
  error?: string;
}

interface AnalyticsPayload {
  snapshots?: Array<{
    platform: string;
    connection: string;
    views: number | null;
    likes: number | null;
    note: string;
  }>;
  fabricatedMetrics?: boolean;
  scrapedRemote?: boolean;
  error?: string;
}

export default function DistributionPage() {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [sourcePath, setSourcePath] = useState("");
  const [topic, setTopic] = useState("Distribution export");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [wsRes, stRes, anRes] = await Promise.all([
        fetch("/api/distribution/workspace", { cache: "no-store" }),
        fetch("/api/distribution/status", { cache: "no-store" }),
        fetch("/api/distribution/analytics", { cache: "no-store" }),
      ]);
      const ws = await parseFetchJson<WorkspacePayload>(wsRes);
      const st = await parseFetchJson<StatusPayload>(stRes);
      const an = await parseFetchJson<AnalyticsPayload>(anRes);
      if (!ws.ok) throw new Error(ws.data?.error || `workspace ${ws.status}`);
      if (!st.ok) throw new Error(st.data?.error || `status ${st.status}`);
      setWorkspace(ws.data);
      setStatus(st.data);
      setAnalytics(an.ok ? an.data : { snapshots: [], fabricatedMetrics: false });
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const adapt = async () => {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/distribution/variants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourcePath,
          topic,
          platforms: ["tiktok", "instagram", "youtube"],
          metadata: { topic, hook: topic },
        }),
      });
      const parsed = await parseFetchJson<{ error?: string; package?: { id: string; variants: unknown[] } }>(
        res
      );
      if (!parsed.ok || parsed.data.error) {
        throw new Error(parsed.data.error || `adapt failed (${parsed.status})`);
      }
      setMessage(
        `Exported package ${parsed.data.package?.id} with ${parsed.data.package?.variants?.length || 0} variants (local FFmpeg only — not published)`
      );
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
        <p className="text-sm uppercase tracking-[0.2em] text-zinc-400">M28 · Produce</p>
        <h1 className="font-serif text-4xl tracking-tight">Distribution</h1>
        <p className="max-w-2xl text-zinc-300">
          Multi-platform adaptation engine. Publishing stays disabled by default. Connection labels are
          honest — AUTH_REQUIRED / NOT_CONNECTED — and analytics are never fabricated.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="underline decoration-zinc-500 hover:decoration-zinc-200" href="/creator-studio">
            Creator Studio
          </Link>
          <Link className="underline decoration-zinc-500 hover:decoration-zinc-200" href="/publishing">
            Legacy Publish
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
          <li>Publishing disabled by default: {String(status?.publishingDisabledByDefault ?? true)}</li>
          <li>Globally enabled: {String(status?.publishingGloballyEnabled ?? false)}</li>
          <li>Agents: {status?.agentCount ?? "—"} (must match catalog)</li>
          <li>Fabricated metrics: {String(status?.fabricatedMetrics ?? false)}</li>
          <li>Spend: {status?.spendCents ?? 0}¢</li>
          <li>Milestone: {status?.milestone || workspace?.milestone || "M28"}</li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Platform capabilities</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className="py-2 pr-3">Platform</th>
                <th className="py-2 pr-3">Connection</th>
                <th className="py-2 pr-3">Analytics</th>
                <th className="py-2">Profiles</th>
              </tr>
            </thead>
            <tbody>
              {(workspace?.platforms || status?.platforms || []).map((p) => (
                <tr key={p.platform} className="border-t border-zinc-800/80">
                  <td className="py-2 pr-3">{p.platform}</td>
                  <td className="py-2 pr-3">{p.connection}</td>
                  <td className="py-2 pr-3">{p.analytics || "—"}</td>
                  <td className="py-2">{(p.profiles || []).join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Adapt source MP4</h2>
        <p className="text-sm text-zinc-400">
          Runs local FFmpeg variants (9:16 / 1:1 / 16:9). Does not publish.
        </p>
        <label className="block text-sm">
          Source path
          <input
            className="mt-1 w-full border border-zinc-700 bg-zinc-950 px-3 py-2"
            value={sourcePath}
            onChange={(e) => setSourcePath(e.target.value)}
            placeholder="C:\\Project\\video\\server\\data\\...\\final.mp4"
          />
        </label>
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
          disabled={busy || !sourcePath.trim()}
          onClick={() => void adapt()}
          className="border border-zinc-500 px-4 py-2 text-sm disabled:opacity-40"
        >
          {busy ? "Exporting…" : "Export platform variants"}
        </button>
        {message ? <p className="text-sm text-zinc-300">{message}</p> : null}
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Variant packages</h2>
        <ul className="space-y-2 text-sm">
          {(workspace?.packages || []).length === 0 ? (
            <li className="text-zinc-500">No packages yet.</li>
          ) : (
            (workspace?.packages || []).map((p) => (
              <li key={p.id} className="border-t border-zinc-800/80 py-2">
                <span className="font-medium">{p.topic}</span>
                <span className="text-zinc-500"> · {p.variantCount} variants · {p.id.slice(0, 8)}</span>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Calendar</h2>
        <p className="text-sm text-zinc-400">Local schedule only — never implies a live social post.</p>
        <ul className="space-y-2 text-sm">
          {(workspace?.calendar || []).length === 0 ? (
            <li className="text-zinc-500">No scheduled entries.</li>
          ) : (
            (workspace?.calendar || []).map((c) => (
              <li key={c.id} className="border-t border-zinc-800/80 py-2">
                {c.scheduledAt} · {c.platform} · {c.status} · {c.title}
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="space-y-3 border-t border-zinc-800 pt-6">
        <h2 className="text-xl font-medium">Analytics (honest)</h2>
        <p className="text-sm text-zinc-400">
          Scraped remote: {String(analytics?.scrapedRemote ?? false)}. Null counters mean NOT_CONNECTED —
          not zero engagement.
        </p>
        <ul className="space-y-2 text-sm">
          {(analytics?.snapshots || []).map((s) => (
            <li key={s.platform} className="border-t border-zinc-800/80 py-2">
              {s.platform}: {s.connection} · views={String(s.views)} · likes={String(s.likes)}
              <div className="text-zinc-500">{s.note}</div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
