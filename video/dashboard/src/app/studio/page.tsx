"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface ProductionSummary {
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
  status: string;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  modes?: string[];
  spendCents?: number;
  tikTokAutoPublish?: boolean;
  fabricatedStatus?: boolean;
  features?: Record<string, unknown>;
  reliability?: {
    productionsCompleted: number;
    productionsFailed: number;
    productionsPartial: number;
    honestyNote: string;
    fabricated: false;
  };
  recentProductions?: ProductionSummary[];
  error?: string;
}

interface ProductionDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  mode: string;
  status: string;
  request: {
    normalizedTopic: string;
    niche: string;
    goal: string;
    episodeCount: number;
    durationTargetSec: number;
  };
  dag: {
    id: string;
    persistent: true;
    nodes: Array<{
      id: string;
      group: string;
      status: string;
      ownerAgent: string;
      packageId?: string;
    }>;
  };
  completion: {
    verifiedPipeline: boolean;
    fabricatedStatus: false;
    tikTokAutoPublish: false;
    packageIds: Record<string, string | undefined>;
  } | null;
  validation: {
    ok: boolean;
    evidenceCoverage: string;
    fabricatedStatus: false;
  } | null;
  limitations: string[];
  spendCents: 0;
  tikTokAutoPublish: false;
  fabricatedStatus: false;
}

const SCENARIOS = [
  { label: "Manual plan", topic: "desk lamp product intro", mode: "MANUAL" },
  { label: "Assisted", topic: "study habits that stick", mode: "ASSISTED" },
  { label: "Autonomous", topic: "forest canopy after rain", mode: "AUTONOMOUS" },
  { label: "Series x2", topic: "everyday AI agents", mode: "SERIES", count: 2 },
];

export default function AutonomousStudioPage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [productions, setProductions] = useState<ProductionSummary[]>([]);
  const [selected, setSelected] = useState<ProductionDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [topic, setTopic] = useState("study habits that stick");
  const [mode, setMode] = useState("MANUAL");
  const [count, setCount] = useState(1);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const st = await fetch("/api/studio/status", { cache: "no-store" });
      const stBody = await parseFetchJson<StatusPayload>(st);
      if (!st.ok) throw new Error(stBody.error || `status ${st.status}`);
      setStatus(stBody);
      const list = await fetch("/api/studio/productions", { cache: "no-store" });
      const listBody = await parseFetchJson<{ productions?: ProductionSummary[]; error?: string }>(
        list
      );
      if (!list.ok) throw new Error(listBody.error || `productions ${list.status}`);
      setProductions(listBody.productions || stBody.recentProductions || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadOne = async (id: string) => {
    setError("");
    const res = await fetch(`/api/studio/productions/${id}`, { cache: "no-store" });
    const body = await parseFetchJson<{ production?: ProductionDetail; error?: string }>(res);
    if (!res.ok || !body.production) {
      setError(body.error || "Failed to load production");
      return;
    }
    setSelected(body.production);
  };

  const runOrchestrate = async (opts?: {
    topic?: string;
    mode?: string;
    count?: number;
    approve?: boolean;
    productionId?: string;
  }) => {
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/studio/orchestrate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topic: opts?.topic ?? topic,
          mode: opts?.mode ?? mode,
          count: opts?.count ?? count,
          approve: opts?.approve,
          productionId: opts?.productionId,
          language: "en",
          goal: "produce_verified_short",
          niche: "general",
        }),
      });
      const body = await parseFetchJson<{
        production?: ProductionDetail;
        batch?: { id: string; productions: ProductionDetail[] };
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(body.error || `orchestrate ${res.status}`);
      if (body.production) setSelected(body.production);
      else if (body.batch?.productions?.[0]) setSelected(body.batch.productions[0]);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-wide text-teal-400/80">Produce · Control center</p>
        <h1 className="text-3xl font-semibold text-white">Autonomous Studio</h1>
        <p className="text-sm text-zinc-400 max-w-2xl">
          User brief → Master Orchestrator → responsibility groups on the existing 9 pipeline agents
          (Research M22, Creative M21, Continuity M23, Rendering M24, Learning M25, QA &amp;
          Recovery M20+M18). Jobs stays monitor; Virtual Studio stays separate. $0 · no fabricated
          status · no TikTok auto-publish.
        </p>
      </header>

      {loading && <p className="text-zinc-500">Loading studio status…</p>}
      {error && (
        <p className="rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {status && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="text-zinc-500">Engine</div>
            <div className="text-zinc-100">{status.engineVersion}</div>
          </div>
          <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="text-zinc-500">Agents</div>
            <div className="text-zinc-100">
              {status.agentCount ?? "—"} / 9 <span className="text-zinc-500 text-xs">catalog</span>
            </div>
          </div>
          <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="text-zinc-500">Completed / failed / partial</div>
            <div className="text-zinc-100">
              {status.reliability?.productionsCompleted ?? 0} /{" "}
              {status.reliability?.productionsFailed ?? 0} /{" "}
              {status.reliability?.productionsPartial ?? 0}
            </div>
          </div>
          <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="text-zinc-500">Honesty</div>
            <div className="text-zinc-100">
              spend={status.spendCents} · tikTokAutoPublish={String(status.tikTokAutoPublish)} ·
              fabricated={String(status.fabricatedStatus)}
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3 rounded border border-zinc-800 bg-zinc-950/40 p-4">
        <h2 className="text-lg text-white">Orchestrate</h2>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              disabled={running}
              className="rounded border border-teal-700/50 px-3 py-1.5 text-sm text-teal-200 hover:bg-teal-950/40 disabled:opacity-50"
              onClick={() => {
                setTopic(s.topic);
                setMode(s.mode);
                setCount(s.count || 1);
                void runOrchestrate({
                  topic: s.topic,
                  mode: s.mode,
                  count: s.count || 1,
                });
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] items-end">
          <label className="block text-sm text-zinc-400">
            Topic
            <input
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </label>
          <label className="block text-sm text-zinc-400">
            Mode
            <select
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="MANUAL">MANUAL</option>
              <option value="ASSISTED">ASSISTED</option>
              <option value="AUTONOMOUS">AUTONOMOUS</option>
              <option value="BATCH">BATCH</option>
              <option value="SERIES">SERIES</option>
            </select>
          </label>
          <label className="block text-sm text-zinc-400">
            Count
            <input
              type="number"
              min={1}
              max={20}
              className="mt-1 w-20 rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              value={count}
              onChange={(e) => setCount(Number(e.target.value) || 1)}
            />
          </label>
          <button
            type="button"
            disabled={running || !topic.trim()}
            className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-50"
            onClick={() => void runOrchestrate()}
          >
            {running ? "Running…" : "Run"}
          </button>
        </div>
        {selected?.status === "awaiting_approval" && (
          <button
            type="button"
            disabled={running}
            className="rounded border border-amber-600/60 px-3 py-1.5 text-sm text-amber-200 hover:bg-amber-950/30"
            onClick={() =>
              void runOrchestrate({
                productionId: selected.id,
                approve: true,
                mode: "ASSISTED",
                topic: selected.request.normalizedTopic,
              })
            }
          >
            Approve &amp; dispatch {selected.id}
          </button>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg text-white">Productions</h2>
          <ul className="space-y-1 text-sm">
            {productions.length === 0 && (
              <li className="text-zinc-500">No productions yet. Run above or POST /api/studio/orchestrate.</li>
            )}
            {productions.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full rounded border border-zinc-800 px-3 py-2 text-left hover:border-teal-700/50"
                  onClick={() => void loadOne(p.id)}
                >
                  <div className="text-zinc-100">{p.topic}</div>
                  <div className="text-zinc-500">
                    {p.mode} · {p.status} · {p.id}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg text-white">Detail</h2>
          {!selected && <p className="text-sm text-zinc-500">Select a production.</p>}
          {selected && (
            <div className="space-y-3 rounded border border-zinc-800 bg-zinc-950/50 p-4 text-sm text-zinc-300">
              <div>
                <div className="text-zinc-100 font-medium">{selected.request.normalizedTopic}</div>
                <div className="text-zinc-500">
                  {selected.mode} · {selected.status} · verified=
                  {String(selected.completion?.verifiedPipeline ?? false)}
                </div>
              </div>
              <div>
                <div className="mb-1 text-zinc-400">DAG nodes</div>
                <ul className="space-y-1">
                  {selected.dag.nodes.map((n) => (
                    <li key={n.id} className="flex justify-between gap-2 border-b border-zinc-900 py-1">
                      <span>
                        {n.group} → {n.ownerAgent}
                      </span>
                      <span className="text-zinc-500">
                        {n.status}
                        {n.packageId ? ` · ${n.packageId}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {selected.validation && (
                <div>
                  validation ok={String(selected.validation.ok)} · coverage=
                  {selected.validation.evidenceCoverage}
                </div>
              )}
              <ul className="list-disc pl-5 text-zinc-500">
                {selected.limitations.slice(0, 4).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
