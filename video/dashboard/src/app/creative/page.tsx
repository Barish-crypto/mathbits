"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PackageSummary {
  id: string;
  createdAt: string;
  topic: string;
  genre: string;
  method: string;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  maxReviewRounds?: number;
  supportedCameraMoves?: string[];
  features?: Record<string, unknown>;
  recentPackages?: PackageSummary[];
  agentMapping?: Record<string, string>;
  error?: string;
}

interface PackageDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  brief: {
    topic: string;
    genre: string;
    language: string;
    durationTargetSec: number;
    tone: string;
    goal: string;
  };
  concept: {
    title: string;
    logline: string;
    visualThesis: string;
    uniqueHook: string;
  };
  adaptivePlan: {
    method: string;
    rationale: string[];
    estimatedRisk: string;
    fallbackChain: string[];
    resourceSnapshot: {
      cpuLogical: number;
      totalMemGiB: number;
      gpuName: string | null;
      offlineGpuRender: string;
    };
  };
  cinematography: {
    shots: Array<{
      id: string;
      requestedMove: string;
      fallback: { resolved: string; reason: string; supported: boolean; path: string };
    }>;
    unsupportedRequested: string[];
    notes: string[];
  };
  audioDirection: {
    voiceStyle: string;
    musicMood: string;
    paceWpm: number;
    executableEngine: string;
  };
  feedback: {
    items: Array<{ code: string; severity: string; message: string; suggestedCreativeAction: string }>;
    reviewRounds: Array<{ round: number; status: string; critique: string[]; fromAgent: string; toAgent: string }>;
    engagementMetrics: null;
    honestyNote: string;
    overallFromQa?: string;
  };
  promptHints: { used: boolean; source: string };
  limitations: string[];
  spendCents: number;
  narrative?: { structure: string; beats: Array<{ role: string; emotion: string; targetSec: number }> };
  styleBible?: { palette: string[]; lightingMood: string; dontList: string[] };
}

const SCENARIOS = [
  { label: "Educational", topic: "study habits that actually stick", genreHint: "educational" },
  { label: "Futuristic", topic: "everyday AI agents in 2027", genreHint: "futuristic" },
  { label: "Nature", topic: "forest canopy after rain", genreHint: "nature" },
  { label: "Product", topic: "minimal desk lamp unboxing", genreHint: "product" },
  { label: "Low resources", topic: "quick tip under constraints", genreHint: "educational", lowResources: true },
];

export default function CreativeWorkspacePage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [topic, setTopic] = useState("study habits that actually stick");
  const [genreHint, setGenreHint] = useState("educational");
  const [lowResources, setLowResources] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const st = await fetch("/api/creative/status", { cache: "no-store" });
      const stParsed = await parseFetchJson<StatusPayload>(st);
      if (!stParsed.ok) throw new Error(stParsed.data?.error || `status ${stParsed.status}`);
      setStatus(stParsed.data);
      const list = await fetch("/api/creative/packages", { cache: "no-store" });
      const listParsed = await parseFetchJson<{ packages?: PackageSummary[]; error?: string }>(list);
      if (!listParsed.ok) throw new Error(listParsed.data?.error || `packages ${listParsed.status}`);
      setPackages(listParsed.data.packages || stParsed.data.recentPackages || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openPackage = async (id: string) => {
    try {
      const res = await fetch(`/api/creative/packages/${id}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package) {
        throw new Error(parsed.data?.error || `package ${parsed.status}`);
      }
      setSelected(parsed.data.package);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const compose = async () => {
    setComposing(true);
    try {
      const res = await fetch("/api/creative/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          genreHint,
          language: "en",
          durationTargetSec: 22,
          lowResources,
          usePromptIntelligence: true,
        }),
      });
      const parsed = await parseFetchJson<{ package?: { id: string }; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package?.id) {
        throw new Error(parsed.data?.error || `compose ${parsed.status}`);
      }
      await refresh();
      await openPackage(parsed.data.package.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setComposing(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Intelligence · M21</p>
        <h1 className="text-3xl font-semibold text-white">Creative Director</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Intelligent creative briefs, narrative/cinematography plans, adaptive 2D/VP method selection,
          and M20 QA feedback — mapped onto the existing 9 pipeline agents. No fake engagement metrics.
        </p>
      </header>

      {loading && <p className="text-sm text-slate-400">Loading creative status…</p>}
      {error && (
        <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {status && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Engine" value={status.engineVersion || "—"} />
          <Stat label="Agents" value={String(status.agentCount ?? "—")} />
          <Stat label="Review cap" value={String(status.maxReviewRounds ?? "—")} />
          <Stat
            label="Cameras"
            value={(status.supportedCameraMoves || []).slice(0, 3).join(", ") || "—"}
          />
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/50 p-4">
        <h2 className="text-lg font-medium text-white">Compose package</h2>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:border-slate-400"
              onClick={() => {
                setTopic(s.topic);
                setGenreHint(s.genreHint);
                setLowResources(!!s.lowResources);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className="block text-sm text-slate-300">
          Topic
          <input
            className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-3 py-2 text-white"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2 text-slate-300">
            Genre hint
            <input
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={genreHint}
              onChange={(e) => setGenreHint(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={lowResources}
              onChange={(e) => setLowResources(e.target.checked)}
            />
            Adaptive low-resources
          </label>
          <button
            type="button"
            disabled={composing || !topic.trim()}
            onClick={() => void compose()}
            className="rounded bg-sky-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {composing ? "Composing…" : "Compose"}
          </button>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-medium text-white">Recent packages</h2>
          {!packages.length && (
            <p className="text-sm text-slate-400">
              No packages yet. Compose above or POST /api/creative/compose.
            </p>
          )}
          <ul className="space-y-2">
            {packages.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => void openPackage(p.id)}
                  className="w-full rounded border border-slate-700 bg-slate-950/60 px-3 py-2 text-left text-sm hover:border-slate-500"
                >
                  <div className="font-medium text-white">{p.topic}</div>
                  <div className="text-xs text-slate-400">
                    {p.genre} · {p.method} · {p.createdAt}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/40 p-4">
          <h2 className="text-lg font-medium text-white">Package detail</h2>
          {!selected && <p className="text-sm text-slate-400">Select a package to inspect.</p>}
          {selected && (
            <div className="space-y-3 text-sm text-slate-200">
              <p>
                <span className="text-slate-400">Concept:</span> {selected.concept.title}
              </p>
              <p className="text-slate-300">{selected.concept.logline}</p>
              <p>
                <span className="text-slate-400">Method:</span> {selected.adaptivePlan.method} (
                {selected.adaptivePlan.estimatedRisk})
              </p>
              <ul className="list-disc pl-5 text-slate-400">
                {selected.adaptivePlan.rationale.slice(0, 4).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p>
                <span className="text-slate-400">Audio:</span> {selected.audioDirection.voiceStyle} /{" "}
                {selected.audioDirection.musicMood} → {selected.audioDirection.executableEngine}
              </p>
              <p>
                <span className="text-slate-400">Prompts:</span>{" "}
                {selected.promptHints.used ? selected.promptHints.source : "defaults"}
              </p>
              <div>
                <p className="text-slate-400">Camera fallbacks</p>
                <ul className="mt-1 space-y-1">
                  {selected.cinematography.shots.slice(0, 6).map((s) => (
                    <li key={s.id} className="text-xs">
                      {s.requestedMove} → {s.fallback.resolved}{" "}
                      <span className="text-slate-500">({s.fallback.path})</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-slate-400">Review rounds</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {selected.feedback.reviewRounds.map((r) => (
                    <li key={r.round}>
                      #{r.round} {r.fromAgent}→{r.toAgent} [{r.status}]
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-amber-200/80">{selected.feedback.honestyNote}</p>
                <p className="text-xs text-slate-500">
                  engagementMetrics: {String(selected.feedback.engagementMetrics)}
                </p>
              </div>
              {!!selected.limitations?.length && (
                <details className="text-xs text-slate-400">
                  <summary>Limitations</summary>
                  <ul className="mt-1 list-disc pl-5">
                    {selected.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-700 bg-slate-950/50 px-3 py-2">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="truncate text-sm text-white">{value}</div>
    </div>
  );
}
