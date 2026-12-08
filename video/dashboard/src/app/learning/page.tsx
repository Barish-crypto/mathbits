"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PackageSummary {
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  modes?: string[];
  modelWeightTraining?: boolean;
  trainingClaim?: string;
  tikTokAnalyticsDefault?: string;
  memoryCount?: number;
  experimentCount?: number;
  features?: Record<string, unknown>;
  recentPackages?: PackageSummary[];
  promptVersions?: {
    activeVersion?: string;
    history?: string[];
    overriddenByLearning?: boolean;
    modelWeightTraining?: boolean;
  };
  error?: string;
}

interface PackageDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  mode: string;
  audience: {
    connectionStatus: string;
    tikTokAnalytics: string;
    engagementMetrics: null;
    predictedViews: null;
    honestyNote: string;
  };
  evaluation: {
    evidenceCoverage: string;
    actionableRecommendations: number;
    scoreHeuristic: number | null;
    honestyNote: string;
    modelWeightTraining: false;
  };
  optimization: {
    mode: string;
    actions: Array<{ kind: string; description: string; applied: boolean }>;
    modelWeightTraining: false;
  };
  promptVersions: {
    activeVersion: string;
    history: string[];
    overriddenByLearning: boolean;
    modelWeightTraining: false;
  };
  governance: {
    mode: string;
    reason: string;
    allowlist: string[];
    modelWeightTraining: false;
  };
  hooks: Array<{ milestone: string; ingested: boolean }>;
  limitations: string[];
  spendCents: 0;
  modelWeightTraining: false;
  trainingClaim: "none";
}

const SCENARIOS = [
  { label: "Observe gates", topic: "study habits that stick", mode: "OBSERVE" },
  { label: "Recommend QA", topic: "desk lamp product intro", mode: "RECOMMEND" },
  { label: "Guarded prompt", topic: "forest canopy after rain", mode: "GUARDED" },
  { label: "Audience honesty", topic: "everyday AI agents", mode: "RECOMMEND" },
];

export default function LearningWorkspacePage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [topic, setTopic] = useState("study habits that stick");
  const [mode, setMode] = useState("OBSERVE");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const st = await fetch("/api/learning/status", { cache: "no-store" });
      const stBody = await parseFetchJson<StatusPayload>(st);
      setStatus(stBody);
      const list = await fetch("/api/learning/packages", { cache: "no-store" });
      const listBody = await parseFetchJson<{ packages?: PackageSummary[] }>(list);
      setPackages(listBody.packages || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function openPackage(id: string) {
    setError("");
    const res = await fetch(`/api/learning/packages/${id}`, { cache: "no-store" });
    const body = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
    if (!res.ok || !body.package) {
      setError(body.error || "Package not found");
      return;
    }
    setSelected(body.package);
  }

  async function runLearn() {
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/learning/learn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          mode,
          createExperiment: true,
          applyGuardedPromptRollback: mode === "GUARDED",
          visualPassed: mode !== "OBSERVE" ? false : true,
          qaOverall: mode === "RECOMMEND" ? "WARN" : undefined,
          hooks: {
            cinematicPreset: "PREVIEW",
            strategyThesis: "local editorial hypothesis only",
          },
        }),
      });
      const body = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
      if (!res.ok || !body.package) {
        setError(body.error || "Learn failed");
        return;
      }
      setSelected(body.package);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem 1rem 3rem" }}>
      <h1 style={{ fontSize: "1.75rem", marginBottom: "0.25rem" }}>Adaptive Learning</h1>
      <p style={{ opacity: 0.8, marginBottom: "1.25rem" }}>
        M25 OBSERVE / RECOMMEND / GUARDED — real events only. No weight training. TikTok analytics stay
        NOT_CONNECTED unless imported.
      </p>

      {loading && <p>Loading status…</p>}
      {error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {error}
        </p>
      )}

      {status && (
        <section style={{ marginBottom: "1.5rem" }}>
          <p>
            Engine <code>{status.engineVersion}</code> · agents {status.agentCount ?? "—"} / 9 · memory{" "}
            {status.memoryCount ?? 0} · experiments {status.experimentCount ?? 0}
          </p>
          <p>
            Active prompt <code>{status.promptVersions?.activeVersion}</code> · trainingClaim=
            {status.trainingClaim} · TikTok default={status.tikTokAnalyticsDefault}
          </p>
          <p style={{ fontSize: "0.9rem", opacity: 0.75 }}>
            modelWeightTraining={String(status.modelWeightTraining)} · spendCents=0
          </p>
        </section>
      )}

      <section style={{ display: "grid", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <label>
          Topic{" "}
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            style={{ width: "100%", padding: "0.5rem" }}
          />
        </label>
        <label>
          Mode{" "}
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            {(status?.modes || ["OBSERVE", "RECOMMEND", "GUARDED"]).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setTopic(s.topic);
                setMode(s.mode);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void runLearn()} disabled={running || !topic.trim()}>
          {running ? "Learning…" : "Run learn cycle"}
        </button>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "1rem" }}>
        <div>
          <h2 style={{ fontSize: "1.1rem" }}>Packages</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {packages.map((p) => (
              <li key={p.id} style={{ marginBottom: "0.4rem" }}>
                <button type="button" onClick={() => void openPackage(p.id)}>
                  {p.mode} · {p.topic}
                </button>
              </li>
            ))}
          </ul>
          {!packages.length && (
            <p style={{ opacity: 0.7 }}>No packages yet. Run above or POST /api/learning/learn.</p>
          )}
        </div>
        <div>
          <h2 style={{ fontSize: "1.1rem" }}>Detail</h2>
          {!selected && <p style={{ opacity: 0.7 }}>Select a package.</p>}
          {selected && (
            <div style={{ fontSize: "0.95rem", lineHeight: 1.45 }}>
              <p>
                <code>{selected.id}</code> · {selected.mode} · spend={selected.spendCents}
              </p>
              <p>
                Audience {selected.audience.connectionStatus} / TikTok{" "}
                {selected.audience.tikTokAnalytics}
              </p>
              <p>
                Evidence {selected.evaluation.evidenceCoverage} · actions{" "}
                {selected.evaluation.actionableRecommendations} · scoreHeuristic=
                {selected.evaluation.scoreHeuristic ?? "null"}
              </p>
              <p>
                Prompt {selected.promptVersions.activeVersion}
                {selected.promptVersions.overriddenByLearning ? " (override)" : ""}
              </p>
              <p>Governance: {selected.governance.reason}</p>
              <ul>
                {selected.optimization.actions.slice(0, 6).map((a, i) => (
                  <li key={i}>
                    [{a.kind}] {a.description}
                    {a.applied ? " · applied" : ""}
                  </li>
                ))}
              </ul>
              <p style={{ opacity: 0.75 }}>{selected.audience.honestyNote}</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
