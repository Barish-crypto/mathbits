"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PackageSummary {
  id: string;
  createdAt: string;
  topic: string;
  depth: string;
  ideaCount: number;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  researchDepths?: string[];
  evidenceStatuses?: string[];
  features?: Record<string, unknown>;
  recentPackages?: PackageSummary[];
  agentMapping?: Record<string, string>;
  error?: string;
}

interface PackageDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  depth: string;
  audience: {
    niche: string;
    audience: string;
    interests: string[];
    status: string;
  };
  trends: Array<{
    id: string;
    angle: string;
    hookStyle: string;
    status: string;
    confidence: number;
    engagementMetrics: null;
  }>;
  scoredTrends: Array<{
    topic: string;
    overall: number;
    status: string;
    predictedViews: null;
    predictedEngagement: null;
  }>;
  opportunities: Array<{ title: string; description: string; status: string; priority: number }>;
  strategy: { thesis: string; pillars: string[]; cadenceNote: string; status: string };
  ideas: Array<{
    title: string;
    hook: string;
    audience: string;
    goal: string;
    tone: string;
    status: string;
  }>;
  memory: { priorCount: number; status: string; note: string };
  feedback: {
    items: Array<{ code: string; severity: string; message: string; status: string }>;
    engagementMetrics: null;
    honestyNote: string;
  };
  creativeBriefFeed: {
    topic: string;
    audience: string;
    goal: string;
    tone: string;
    genreHint?: string;
    strategyPackageId?: string;
  };
  promptHints: { used: boolean; source: string };
  limitations: string[];
  spendCents: number;
}

const SCENARIOS = [
  { label: "Educational", topic: "study habits that actually stick", depth: "STANDARD" },
  { label: "Futuristic", topic: "everyday AI agents in 2027", depth: "STANDARD" },
  { label: "Nature", topic: "forest canopy after rain", depth: "QUICK" },
  { label: "Product", topic: "minimal desk lamp unboxing", depth: "DEEP" },
];

export default function StrategyWorkspacePage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [bridging, setBridging] = useState(false);
  const [topic, setTopic] = useState("study habits that actually stick");
  const [depth, setDepth] = useState("STANDARD");
  const [bridgeNote, setBridgeNote] = useState("");

  const refresh = useCallback(async () => {
    try {
      const st = await fetch("/api/strategy/status", { cache: "no-store" });
      const stParsed = await parseFetchJson<StatusPayload>(st);
      if (!stParsed.ok) throw new Error(stParsed.data?.error || `status ${stParsed.status}`);
      setStatus(stParsed.data);
      const list = await fetch("/api/strategy/packages", { cache: "no-store" });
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
      const res = await fetch(`/api/strategy/packages/${id}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package) {
        throw new Error(parsed.data?.error || `package ${parsed.status}`);
      }
      setSelected(parsed.data.package);
      setBridgeNote("");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const analyze = async () => {
    setAnalyzing(true);
    try {
      const res = await fetch("/api/strategy/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          depth,
          language: "en",
          allowFreeLlm: false,
          usePromptIntelligence: true,
        }),
      });
      const parsed = await parseFetchJson<{ package?: { id: string }; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package?.id) {
        throw new Error(parsed.data?.error || `analyze ${parsed.status}`);
      }
      await refresh();
      await openPackage(parsed.data.package.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAnalyzing(false);
    }
  };

  const toCreative = async () => {
    if (!selected?.id) return;
    setBridging(true);
    try {
      const res = await fetch("/api/strategy/to-creative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strategyPackageId: selected.id, durationTargetSec: 22 }),
      });
      const parsed = await parseFetchJson<{
        creativePackageId?: string;
        brief?: { topic: string };
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data.creativePackageId) {
        throw new Error(parsed.data?.error || `to-creative ${parsed.status}`);
      }
      setBridgeNote(
        `M21 creative package ${parsed.data.creativePackageId} · brief “${parsed.data.brief?.topic || ""}”`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBridging(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Intelligence · M22</p>
        <h1 className="text-3xl font-semibold text-white">Content & Trend Strategy</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Editorial trend discovery, audience/competitor hypotheses, opportunity scoring, and ideas that
          feed M21 creative briefs — mapped onto the existing 9 pipeline agents. No fabricated views or
          engagement.
        </p>
      </header>

      {loading && <p className="text-sm text-slate-400">Loading strategy status…</p>}
      {error && (
        <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {status && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Engine" value={status.engineVersion || "—"} />
          <Stat label="Agents" value={String(status.agentCount ?? "—")} />
          <Stat label="Depths" value={(status.researchDepths || []).join(" · ") || "—"} />
          <Stat
            label="Evidence"
            value={(status.evidenceStatuses || []).slice(0, 3).join(", ") || "—"}
          />
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/50 p-4">
        <h2 className="text-lg font-medium text-white">Analyze strategy</h2>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:border-slate-400"
              onClick={() => {
                setTopic(s.topic);
                setDepth(s.depth);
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
            Research depth
            <select
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
            >
              <option value="QUICK">QUICK</option>
              <option value="STANDARD">STANDARD</option>
              <option value="DEEP">DEEP</option>
            </select>
          </label>
          <button
            type="button"
            disabled={analyzing || !topic.trim()}
            onClick={() => void analyze()}
            className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {analyzing ? "Analyzing…" : "Analyze"}
          </button>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-medium text-white">Recent packages</h2>
          {!packages.length && (
            <p className="text-sm text-slate-400">
              No packages yet. Analyze above or POST /api/strategy/analyze.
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
                    {p.depth} · {p.ideaCount} ideas · {p.createdAt}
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
                <span className="text-slate-400">Thesis:</span> {selected.strategy.thesis}
              </p>
              <p>
                <span className="text-slate-400">Audience:</span> {selected.audience.audience} (
                {selected.audience.status})
              </p>
              <p>
                <span className="text-slate-400">Primary idea:</span> {selected.ideas[0]?.title}
              </p>
              <ul className="list-disc pl-5 text-slate-400">
                {(selected.strategy.pillars || []).slice(0, 4).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <div>
                <p className="text-slate-400">Scored trends (no view forecasts)</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {selected.scoredTrends.slice(0, 5).map((s) => (
                    <li key={s.topic}>
                      {s.topic} · {s.overall}/100 · {s.status} · views=null
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-slate-500">{selected.feedback.honestyNote}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={bridging}
                  onClick={() => void toCreative()}
                  className="rounded bg-sky-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  {bridging ? "Feeding M21…" : "Feed → M21 Creative"}
                </button>
              </div>
              {bridgeNote && <p className="text-xs text-teal-300">{bridgeNote}</p>}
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
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="truncate text-sm text-white">{value}</div>
    </div>
  );
}
