"use client";

import { useCallback, useEffect, useState } from "react";

type VariantType = "scientific" | "cinematic" | "conceptual" | "technical" | "documentary";

interface M45JobSummary {
  directorJobId: string;
  status: string;
  topic: string;
  domainId: string | null;
  conceptId: string | null;
  executionMode: string;
  selectedVariantId: string | null;
  plan: {
    planId: string;
    targetDurationSec: number;
    decisions: Array<{
      decisionId: string;
      decisionType: string;
      selectedStrategy: string;
      alternativesConsidered: string[];
      rationale: string;
      confidence: number;
      uncertaintyNote: string;
    }>;
    narrative: {
      structureId: string;
      explanationStrategy: string;
      coreLearningObjective: string;
      mainQuestion: string;
      keyConcepts: string[];
      summary: string;
      furtherQuestions: string[];
      scenes: Array<{
        sceneId: string;
        stageLabel: string;
        title: string;
        explanationGoal: string;
        narrationDraft: string;
        visualFocus: string;
        targetDurationSec: number;
      }>;
    };
    visualStrategy: {
      primaryMethod: string;
      uses3D: boolean;
      decisions: Array<{
        decisionId: string;
        visualMethod: string;
        uses3D: boolean;
        simplicityJustification: string;
        sourceModel: string;
        animationMethod: string;
        cameraStrategy: string;
        scientificConstraints: string[];
        limitations: string[];
        capabilityStatus: string;
      }>;
    };
    cinematicPlan: {
      globalMotionConstraint: string;
      shots: Array<{
        sceneId: string;
        shotType: string;
        cameraMove: string;
        transitionIn: string;
        pacing: string;
        zoomRange: [number, number];
        rationale: string;
      }>;
    };
  } | null;
  variants: Array<{
    variantId: string;
    variantType: VariantType;
    m43JobId: string;
    status: string;
    config: {
      label: string;
      narrativeStructure: string;
      informationDensity: string;
      cameraIntensity: number;
      simplifyVisuals: boolean;
    };
    finalVideo: {
      mp4Path: string;
      sha256: string;
      sizeBytes: number;
      width: number;
      height: number;
      fps: number;
      durationSec: number;
    } | null;
    evaluation: {
      automatedScore: number;
      automatedVerdict: string;
      hasHardBlocker: boolean;
      humanReviewStatus: string;
      humanNotVerifiedItems: string[];
      dimensions: Array<{
        dimension: string;
        score: number | null;
        status: string;
        hardBlocker: boolean;
        evidenceSummary: string;
      }>;
      findings: Array<{
        findingId: string;
        dimension: string;
        severity: string;
        sceneId: string;
        evidence: string;
        recommendedCorrection: string;
        autoFixable: boolean;
      }>;
    } | null;
    refinement: {
      iterationsRun: number;
      maxIterations: number;
      stopReason: string;
      beforeEvaluation: { automatedScore: number; automatedVerdict: string };
      afterEvaluation: { automatedScore: number; automatedVerdict: string };
      iterations: Array<{
        iteration: number;
        weakSceneIds: string[];
        beforeScore: number;
        afterScore: number;
        beforeWarnings: number;
        afterWarnings: number;
        improved: boolean;
        durationMs: number;
        repairPlan: Array<{ repairKind: string; description: string }>;
      }>;
    } | null;
  }>;
  comparison: {
    recommendedVariantId: string | null;
    recommendedVariantType: string | null;
    rationale: string;
    uncertainty: string;
    entries: Array<{
      variantId: string;
      variantType: string;
      weightedScore: number;
      disqualifiedByHardBlocker: boolean;
      hardBlockerReasons: string[];
      renderDurationMs: number;
      renderCostUsd: number;
      tradeOffs: string[];
    }>;
  } | null;
  finalVideo: {
    mp4Path: string;
    sha256: string;
    sizeBytes: number;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
  } | null;
  resourceUsage: {
    cpuWallTimeMs: number;
    gpuUsed: boolean;
    peakMemoryMb: number;
    totalRenderDurationMs: number;
    renderedFrames: number;
    cachedFrames: number;
    cacheHitRate: number;
    refinementIterations: number;
    variantsRendered: number;
    paidProviderCalls: number;
  };
  error: string | null;
  createdAt: string;
}

const PRESET_TOPICS = [
  "Understanding derivatives geometrically",
  "Einstein's spacetime curvature",
  "How a cell produces proteins",
];

const ALL_VARIANTS: VariantType[] = ["scientific", "cinematic", "conceptual", "technical", "documentary"];

export default function M45DirectorPage() {
  const [topic, setTopic] = useState(PRESET_TOPICS[0]!);
  const [selectedVariants, setSelectedVariants] = useState<VariantType[]>(["scientific", "cinematic"]);
  const [jobs, setJobs] = useState<M45JobSummary[]>([]);
  const [activeJob, setActiveJob] = useState<M45JobSummary | null>(null);
  const [previewVariantId, setPreviewVariantId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/m45/jobs", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: M45JobSummary[] };
      const items = data.items ?? [];
      setJobs(items);
      if (items.length > 0 && !activeJob) {
        setActiveJob(items[0]!);
        setPreviewVariantId(items[0]!.selectedVariantId ?? items[0]!.variants[0]?.variantId ?? null);
      }
    } catch {
      /* ignore transient fetch */
    }
  }, [activeJob]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const toggleVariant = (vt: VariantType) => {
    setSelectedVariants((prev) =>
      prev.includes(vt) ? (prev.length > 1 ? prev.filter((x) => x !== vt) : prev) : [...prev, vt].slice(0, 3)
    );
  };

  const handlePlanOnly = async () => {
    setBusy(true);
    setStatusMsg("Generating Director Plan (no media render)...");
    try {
      const res = await fetch("/api/m45/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          variantTypes: selectedVariants,
          runMediaRender: false,
          enableRefinement: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(`Error: ${data.error || res.statusText}`);
      } else {
        setActiveJob(data as M45JobSummary);
        setPreviewVariantId(data.selectedVariantId ?? data.variants?.[0]?.variantId ?? null);
        setStatusMsg(`Director plan created: ${data.directorJobId}`);
        void loadJobs();
      }
    } catch (e) {
      setStatusMsg(`Request failed: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleFullProduction = async () => {
    setBusy(true);
    setStatusMsg("Starting real FREE/LOCAL-FIRST multi-variant render + evaluation + refinement...");
    try {
      const res = await fetch("/api/m45/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          variantTypes: selectedVariants,
          runMediaRender: true,
          enableRefinement: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(`Production error: ${data.error || res.statusText}`);
      } else {
        setActiveJob(data as M45JobSummary);
        setPreviewVariantId(data.selectedVariantId ?? data.variants?.[0]?.variantId ?? null);
        setStatusMsg(`Production ${data.status}: ${data.directorJobId}`);
        void loadJobs();
      }
    } catch (e) {
      setStatusMsg(`Production request failed: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRefineVariant = async (variantId: string) => {
    if (!activeJob) return;
    setBusy(true);
    setStatusMsg(`Running bounded refinement on ${variantId}...`);
    try {
      const res = await fetch(`/api/m45/jobs/${encodeURIComponent(activeJob.directorJobId)}/refine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId }),
      });
      const data = await res.json();
      if (res.ok) {
        setActiveJob(data as M45JobSummary);
        setStatusMsg(`Refinement complete for ${variantId}`);
        void loadJobs();
      } else {
        setStatusMsg(`Refinement failed: ${data.error || res.statusText}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const plan = activeJob?.plan ?? null;
  const activeVar =
    activeJob?.variants.find((v) => v.variantId === previewVariantId) ??
    activeJob?.variants.find((v) => v.variantId === activeJob.selectedVariantId) ??
    activeJob?.variants[0] ??
    null;

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6 text-slate-100">
      <header className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              M4.5 · AI Director &amp; Adaptive Video Intelligence Engine
            </p>
            <h1 className="text-2xl font-bold text-white">Autonomous Scientific Video Director</h1>
            <p className="mt-1 text-sm text-slate-400">
              FREE / LOCAL-FIRST · Deterministic M4.2 + M4.3 + M4.4 Engine · Evidence-backed evaluation (human checks stay NOT_VERIFIED)
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            Execution: {activeJob?.executionMode ?? "deterministic_rule_engine"}
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter educational topic..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="flex flex-wrap gap-2">
              {PRESET_TOPICS.map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setTopic(pt)}
                  className="rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-400"
                >
                  {pt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-400">Variants (max 3):</span>
              {ALL_VARIANTS.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => toggleVariant(vt)}
                  className={`rounded-md border px-2.5 py-1 capitalize ${
                    selectedVariants.includes(vt)
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  {vt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handlePlanOnly}
              className="rounded-lg border border-cyan-500/50 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
            >
              Generate Director Plan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleFullProduction}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              Render Multi-Variant + Refine
            </button>
          </div>
        </div>

        {statusMsg && (
          <p className="mt-3 rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-cyan-300">
            Status: {statusMsg}
          </p>
        )}
      </header>

      {/* Persisted Jobs Selector */}
      {jobs.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Recent Director Productions ({jobs.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {jobs.slice(0, 8).map((j) => (
              <button
                key={j.directorJobId}
                type="button"
                onClick={() => {
                  setActiveJob(j);
                  setPreviewVariantId(j.selectedVariantId ?? j.variants[0]?.variantId ?? null);
                }}
                className={`rounded-lg border px-3 py-1.5 text-left text-xs ${
                  activeJob?.directorJobId === j.directorJobId
                    ? "border-cyan-400 bg-cyan-500/15 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                }`}
              >
                <div className="font-semibold">{j.topic}</div>
                <div className="text-[11px] text-slate-400">
                  {j.status} · {j.variants.length} variants · {j.directorJobId}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {activeJob && plan && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. Director Plan */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">1. Director Plan &amp; Traceable Decisions</h2>
            <p className="mt-1 text-xs text-slate-400">
              Domain: <span className="text-white">{activeJob.domainId}/{activeJob.conceptId}</span> · Target: {plan.targetDurationSec}s
            </p>
            <div className="mt-3 space-y-2">
              {plan.decisions.map((d) => (
                <div key={d.decisionId} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span className="uppercase text-cyan-300">{d.decisionType}</span>
                    <span className="text-slate-400">conf {Math.round(d.confidence * 100)}%</span>
                  </div>
                  <div className="mt-1 text-slate-200">{d.selectedStrategy}</div>
                  <div className="mt-1 text-slate-400">Rationale: {d.rationale}</div>
                  <div className="mt-1 text-[11px] text-amber-300/90">Uncertainty: {d.uncertaintyNote}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Narrative Structure */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">2. Narrative Structure</h2>
            <p className="mt-1 text-xs text-slate-300">
              Strategy: <span className="font-semibold text-white">{plan.narrative.explanationStrategy}</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">Question: {plan.narrative.mainQuestion}</p>
            <div className="mt-3 space-y-2">
              {plan.narrative.scenes.map((sc) => (
                <div key={sc.sceneId} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div className="flex justify-between font-semibold text-white">
                    <span>{sc.title}</span>
                    <span className="text-cyan-400">{sc.targetDurationSec}s</span>
                  </div>
                  <p className="mt-1 text-slate-300">{sc.narrationDraft}</p>
                  <p className="mt-1 text-[11px] text-slate-400">Visual focus: {sc.visualFocus}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Visual Strategy */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">3. Visual Strategy</h2>
            {plan.visualStrategy.decisions.map((vd) => (
              <div key={vd.decisionId} className="mt-2 space-y-1.5 text-xs">
                <div>
                  Method: <span className="font-semibold text-white">{vd.visualMethod}</span> · 3D:{" "}
                  <span className="font-semibold text-cyan-300">{String(vd.uses3D)}</span> · Status:{" "}
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">{vd.capabilityStatus}</span>
                </div>
                <div className="text-slate-300">Simplicity rationale: {vd.simplicityJustification}</div>
                <div className="text-slate-400">Model: {vd.sourceModel} · Animation: {vd.animationMethod}</div>
                <div className="text-slate-400">Camera: {vd.cameraStrategy}</div>
                <div className="text-amber-300/90">Limitations: {vd.limitations.join(" | ")}</div>
              </div>
            ))}
          </section>

          {/* 4. Camera and Motion Plan */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">4. Camera &amp; Motion Plan</h2>
            <p className="mt-1 text-xs text-slate-400">{plan.cinematicPlan.globalMotionConstraint}</p>
            <div className="mt-2 space-y-2">
              {plan.cinematicPlan.shots.map((sh) => (
                <div key={sh.sceneId} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div className="flex flex-wrap gap-2 font-semibold text-white">
                    <span className="text-cyan-300">{sh.sceneId}</span>
                    <span>Shot: {sh.shotType}</span>
                    <span>Move: {sh.cameraMove}</span>
                    <span>Zoom: [{sh.zoomRange[0]}..{sh.zoomRange[1]}]</span>
                    <span>Pacing: {sh.pacing}</span>
                  </div>
                  <p className="mt-1 text-slate-400">{sh.rationale}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Video Variants & Comparison */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-2">
            <h2 className="text-base font-bold text-cyan-300">5. Video Variants &amp; Comparison</h2>
            {activeJob.comparison && (
              <div className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <div className="font-semibold">
                  Recommended: {activeJob.comparison.recommendedVariantId} ({activeJob.comparison.recommendedVariantType})
                </div>
                <div className="mt-1">{activeJob.comparison.rationale}</div>
                <div className="mt-1 text-[11px] text-amber-200/90">{activeJob.comparison.uncertainty}</div>
              </div>
            )}
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {activeJob.variants.map((v) => {
                const cmp = activeJob.comparison?.entries.find((e) => e.variantId === v.variantId);
                return (
                  <div
                    key={v.variantId}
                    className={`rounded-lg border p-3 text-xs ${
                      previewVariantId === v.variantId
                        ? "border-cyan-400 bg-slate-950"
                        : "border-slate-800 bg-slate-950/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-white">
                        {v.variantId} ({v.variantType})
                      </span>
                      <span className="font-semibold text-cyan-300">
                        Score: {cmp?.weightedScore ?? v.evaluation?.automatedScore ?? "N/A"}/100
                      </span>
                    </div>
                    <p className="mt-1 text-slate-400">{v.config.label}</p>
                    <div className="mt-1 text-slate-300">
                      Structure: {v.config.narrativeStructure} · Density: {v.config.informationDensity} · Camera:{" "}
                      {v.config.cameraIntensity}x
                    </div>
                    {v.finalVideo && (
                      <div className="mt-1 font-mono text-[11px] text-emerald-300">
                        {v.finalVideo.width}x{v.finalVideo.height}@{v.finalVideo.fps}fps · {v.finalVideo.durationSec}s ·{" "}
                        {Math.round(v.finalVideo.sizeBytes / 1024)} KB · SHA256: {v.finalVideo.sha256.slice(0, 12)}...
                      </div>
                    )}
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewVariantId(v.variantId)}
                        className="rounded border border-cyan-500/50 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                      >
                        Inspect / Preview
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRefineVariant(v.variantId)}
                        className="rounded border border-amber-500/50 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                      >
                        Run Refinement Pass
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6. Evaluation Results */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">
              6. Evaluation Results ({activeVar?.variantId ?? "—"})
            </h2>
            {activeVar?.evaluation ? (
              <div className="mt-2 space-y-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-white">
                    Automated Score: {activeVar.evaluation.automatedScore}/100 ({activeVar.evaluation.automatedVerdict})
                  </span>
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-200">
                    Human Review: {activeVar.evaluation.humanReviewStatus}
                  </span>
                </div>
                {activeVar.evaluation.dimensions.map((d) => (
                  <div key={d.dimension} className="rounded border border-slate-800 bg-slate-950/70 p-2">
                    <div className="flex justify-between font-semibold">
                      <span className="uppercase text-slate-200">{d.dimension}</span>
                      <span className={d.hardBlocker ? "text-rose-400" : "text-emerald-300"}>
                        {d.score !== null ? `${d.score}/100` : "NOT_VERIFIED"} ({d.status})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{d.evidenceSummary}</div>
                  </div>
                ))}
                <div className="rounded border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] text-amber-200">
                  NOT_VERIFIED human-only checks: {activeVar.evaluation.humanNotVerifiedItems.join(" · ")}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">No evaluation available.</p>
            )}
          </section>

          {/* 7. Refinement History */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-base font-bold text-cyan-300">7. Refinement History</h2>
            {activeVar?.refinement ? (
              <div className="mt-2 space-y-2 text-xs">
                <div className="text-slate-300">
                  Iterations: {activeVar.refinement.iterationsRun}/{activeVar.refinement.maxIterations} · Stop Reason:{" "}
                  <span className="font-semibold text-emerald-300">{activeVar.refinement.stopReason}</span>
                </div>
                <div className="text-slate-400">
                  Before: {activeVar.refinement.beforeEvaluation.automatedScore}/100 → After:{" "}
                  {activeVar.refinement.afterEvaluation.automatedScore}/100
                </div>
                {activeVar.refinement.iterations.map((it) => (
                  <div key={it.iteration} className="rounded border border-slate-800 bg-slate-950/70 p-2">
                    <div className="font-semibold text-white">
                      Iteration #{it.iteration} · Score {it.beforeScore} → {it.afterScore} · Warnings {it.beforeWarnings} →{" "}
                      {it.afterWarnings} · {it.durationMs}ms
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Actions: {it.repairPlan.map((r) => `${r.repairKind}: ${r.description}`).join(" | ")}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">No refinement iterations executed yet.</p>
            )}
          </section>

          {/* 8. Final Video & Resource Intelligence */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-2">
            <h2 className="text-base font-bold text-cyan-300">8. Final Video &amp; Resource Telemetry</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-[320px_1fr]">
              <div>
                {activeVar?.finalVideo ? (
                  <video
                    key={`${activeJob.directorJobId}-${activeVar.variantId}`}
                    controls
                    playsInline
                    className="aspect-[9/16] w-full max-w-[300px] rounded-xl border border-slate-700 bg-black"
                    src={`/api/m45/jobs/${encodeURIComponent(activeJob.directorJobId)}/video?variantId=${encodeURIComponent(activeVar.variantId)}`}
                  />
                ) : (
                  <div className="flex aspect-[9/16] w-full max-w-[300px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950 text-center text-xs text-slate-400 p-4">
                    Plan-only job (no MP4 rendered yet). Click &ldquo;Render Multi-Variant + Refine&rdquo; to produce real MP4s.
                  </div>
                )}
              </div>
              <div className="space-y-2 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                  <div className="font-semibold text-white">FREE / LOCAL-FIRST Resource Consumption</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-slate-300">
                    <div>CPU Wall Time: {activeJob.resourceUsage.cpuWallTimeMs} ms</div>
                    <div>Total Render Time: {activeJob.resourceUsage.totalRenderDurationMs} ms</div>
                    <div>Peak RAM: {activeJob.resourceUsage.peakMemoryMb} MB</div>
                    <div>GPU Used: {String(activeJob.resourceUsage.gpuUsed)} (CPU software)</div>
                    <div>Rendered Frames: {activeJob.resourceUsage.renderedFrames}</div>
                    <div>Cache Hit Rate: {Math.round(activeJob.resourceUsage.cacheHitRate * 100)}%</div>
                    <div>Variants Rendered: {activeJob.resourceUsage.variantsRendered}</div>
                    <div>Paid API Calls: {activeJob.resourceUsage.paidProviderCalls} ($0.00)</div>
                  </div>
                </div>
                {activeVar?.finalVideo && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 font-mono text-[11px] text-slate-300">
                    <div>MP4 Path: {activeVar.finalVideo.mp4Path}</div>
                    <div>SHA256: {activeVar.finalVideo.sha256}</div>
                    <div>
                      Spec: {activeVar.finalVideo.width}x{activeVar.finalVideo.height} · {activeVar.finalVideo.fps}fps ·{" "}
                      {activeVar.finalVideo.durationSec}s · {activeVar.finalVideo.sizeBytes} bytes
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
