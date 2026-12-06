"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type ContentStatus = {
  contentScorePass: number;
  disclaimer: string;
  features: Record<string, boolean>;
  qualityRepair?: {
    milestone: string;
    listCoverageGate: boolean;
    brokenHookTruncationGate: boolean;
    duplicatedCtaGate: boolean;
  };
  history: Array<{ jobId: string; topic?: string; contentPassed?: boolean; overall?: number }>;
};

type ContentReport = {
  selectedTopic: { title: string; niche: string; audience: string; rankScore: number; rationale: string };
  topicIdeas: Array<{ title: string; niche: string; rankScore: number; isDuplicate: boolean }>;
  scripts: Array<{ style: string; hook: string; body: string; cta: string; fullText: string }>;
  selectedScript: { style: string; hook: string; body: string; cta: string; fullText: string };
  hooks: Array<{ text: string; strengthScore: number; misleadingRisk: number; relevant: boolean }>;
  selectedHook: { text: string; strengthScore: number };
  story: Array<{ role: string; text: string }>;
  retentionIssues: Array<{ kind: string; detail: string; suggestion: string; severity: string }>;
  optimizedScript: string;
  claims: Array<{ text: string; kind: string; unsupported: boolean; note: string; confidence: number }>;
  scores: {
    hookStrength: number;
    clarity: number;
    storyStructure: number;
    informationValue: number;
    accuracy: number;
    originality: number;
    retentionPotential: number;
    ctaQuality: number;
    overall: number;
    explain: Record<string, string>;
    disclaimer: string;
  };
  contentPassed: boolean;
  failReasons: string[];
};

export default function ContentPage() {
  const [status, setStatus] = useState<ContentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topic, setTopic] = useState("Giải thích WebAssembly cho beginners");
  const [durationSec, setDurationSec] = useState(22);
  const [echoDuration, setEchoDuration] = useState<number | null>(null);
  const [report, setReport] = useState<ContentReport | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/content/status", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<ContentStatus & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) setStatus(data as ContentStatus);
      } catch (e) {
        if (!cancelled) {
          setStatus(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runPlan = async () => {
    setBusy(true);
    setError(null);
    setReport(null);
    setEchoDuration(null);
    try {
      const rawDur = Number(durationSec);
      const clamped = Math.min(
        120,
        Math.max(15, Math.round(Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 22))
      );
      const res = await fetch("/api/content/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          language: "vi",
          category: "technology",
          durationSec: clamped,
        }),
      });
      const { ok, status, data } = await parseFetchJson<{
        report?: ContentReport;
        durationTargetSec?: number;
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setEchoDuration(
        typeof data.durationTargetSec === "number" && Number.isFinite(data.durationTargetSec)
          ? data.durationTargetSec
          : clamped
      );
      setReport(data.report as ContentReport);
    } catch (e) {
      setReport(null);
      setEchoDuration(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Content Intelligence</h1>
        <p className="text-gray-400 mt-2">
          Topic library, A/B/C scripts, hooks, story beats, fact flags, and explainable quality scores —
          not TikTok view predictors.
        </p>
      </div>

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm">{error}</div>
      )}

      {status && (
        <>
          <section className="grid md:grid-cols-3 gap-4">
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Content pass threshold</div>
              <div className="text-2xl font-semibold mt-1">{status.contentScorePass}</div>
              <div className="text-xs text-gray-500 mt-2">Fail = not production success</div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Safety</div>
              <div className="text-2xl font-semibold mt-1 text-emerald-400">
                {status.features.noFabricatedTrends ? "No fake trends" : "Check"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                VN {status.features.vietnamese ? "on" : "off"} · scores ≠ views
              </div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">History</div>
              <div className="text-2xl font-semibold mt-1">{status.history.length}</div>
              <div className="text-xs text-gray-500 mt-2">Recent content_report.json files</div>
            </div>
          </section>
          <p className="text-xs text-gray-500">{status.disclaimer}</p>
          {status.qualityRepair && (
            <section className="grid md:grid-cols-3 gap-4">
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">M15.1 list coverage</div>
                <div className="text-lg font-semibold mt-1 text-emerald-400">
                  {status.qualityRepair.listCoverageGate ? "Gate on" : "Off"}
                </div>
              </div>
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">Hook truncation</div>
                <div className="text-lg font-semibold mt-1 text-emerald-400">
                  {status.qualityRepair.brokenHookTruncationGate ? "Gate on" : "Off"}
                </div>
              </div>
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">CTA dedupe</div>
                <div className="text-lg font-semibold mt-1 text-emerald-400">
                  {status.qualityRepair.duplicatedCtaGate ? "Gate on" : "Off"}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <h2 className="text-lg font-semibold">Plan a topic</h2>
        <input
          className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <label className="block text-sm text-gray-400">
          Duration (15–120s)
          <input
            type="number"
            min={15}
            max={120}
            className="mt-1 w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 font-mono"
            value={durationSec}
            onChange={(e) => {
              const n = Number(e.target.value);
              setDurationSec(Number.isFinite(n) && n > 0 ? n : 22);
            }}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={runPlan}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-medium"
        >
          {busy ? "Planning…" : "Generate content plan"}
        </button>
        {echoDuration != null && (
          <p className="text-xs text-gray-500 font-mono">
            BE durationTargetSec={echoDuration} (clamped free path)
          </p>
        )}
      </section>

      {report && (
        <>
          <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <h2 className="text-lg font-semibold mb-2">Topic library</h2>
            <p className="text-sm text-emerald-400 mb-3">
              Selected: {report.selectedTopic.title} · {report.selectedTopic.niche} · rank{" "}
              {report.selectedTopic.rankScore}
            </p>
            <ul className="space-y-1 text-sm text-gray-300">
              {report.topicIdeas.map((t) => (
                <li key={t.title}>
                  {t.title}{" "}
                  <span className="text-gray-500">
                    ({t.niche}, {t.rankScore}
                    {t.isDuplicate ? ", duplicate" : ""})
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-gray-500 mt-2">{report.selectedTopic.audience}</p>
          </section>

          <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <h2 className="text-lg font-semibold mb-2">Script alternatives (A/B/C)</h2>
            <div className="grid md:grid-cols-3 gap-3">
              {report.scripts.map((s) => (
                <div
                  key={s.style}
                  className={`rounded-lg border p-3 text-sm ${
                    s.style === report.selectedScript.style
                      ? "border-emerald-500 bg-emerald-950/30"
                      : "border-gray-700"
                  }`}
                >
                  <div className="font-medium capitalize mb-1">{s.style}</div>
                  <div className="text-gray-400 text-xs mb-1">Hook</div>
                  <p className="mb-2">{s.hook}</p>
                  <div className="text-gray-400 text-xs mb-1">Body</div>
                  <p className="mb-2 text-gray-300">{s.body}</p>
                  <div className="text-gray-400 text-xs mb-1">CTA</div>
                  <p>{s.cta}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <h2 className="text-lg font-semibold mb-2">Selected script</h2>
            <p className="text-sm text-gray-300 whitespace-pre-wrap">{report.optimizedScript}</p>
          </section>

          <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <h2 className="text-lg font-semibold mb-2">Hook comparison</h2>
            <ul className="space-y-2 text-sm">
              {report.hooks.map((h) => (
                <li
                  key={h.text}
                  className={
                    h.text === report.selectedHook.text ? "text-emerald-300" : "text-gray-300"
                  }
                >
                  {h.text}{" "}
                  <span className="text-gray-500">
                    strength {h.strengthScore} · risk {h.misleadingRisk}
                    {!h.relevant ? " · weak relevance" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="grid md:grid-cols-2 gap-4">
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <h2 className="text-lg font-semibold mb-2">Quality scores</h2>
              <div
                className={`text-3xl font-semibold mb-2 ${
                  report.contentPassed ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {typeof report.scores.overall === "number" && Number.isFinite(report.scores.overall)
                  ? report.scores.overall
                  : "—"}
                <span className="text-sm text-gray-400 ml-2">
                  {report.contentPassed ? "passed" : "rejected"}
                </span>
              </div>
              <ul className="text-sm space-y-1 text-gray-300">
                {(
                  [
                    ["hookStrength", report.scores.hookStrength],
                    ["clarity", report.scores.clarity],
                    ["storyStructure", report.scores.storyStructure],
                    ["informationValue", report.scores.informationValue],
                    ["accuracy", report.scores.accuracy],
                    ["originality", report.scores.originality],
                    ["retentionPotential", report.scores.retentionPotential],
                    ["ctaQuality", report.scores.ctaQuality],
                  ] as const
                ).map(([k, v]) => (
                  <li key={k}>
                    {k}: {typeof v === "number" && Number.isFinite(v) ? v : "—"}
                    <span className="block text-xs text-gray-500">{report.scores.explain[k]}</span>
                  </li>
                ))}
              </ul>
              {report.failReasons.length > 0 && (
                <p className="text-amber-400 text-sm mt-2">Fails: {report.failReasons.join(", ")}</p>
              )}
              <p className="text-xs text-gray-500 mt-3">{report.scores.disclaimer}</p>
            </div>

            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <h2 className="text-lg font-semibold mb-2">Fact-check warnings</h2>
              <ul className="space-y-2 text-sm max-h-80 overflow-auto">
                {report.claims
                  .filter((c) => c.unsupported || c.kind !== "fact")
                  .map((c) => (
                    <li key={c.text} className="border-b border-gray-700 pb-2">
                      <span
                        className={
                          c.unsupported ? "text-amber-300" : "text-gray-300"
                        }
                      >
                        [{c.kind}] {c.text}
                      </span>
                      <div className="text-xs text-gray-500">{c.note}</div>
                    </li>
                  ))}
                {report.claims.filter((c) => c.unsupported || c.kind !== "fact").length === 0 && (
                  <li className="text-gray-500">No unsupported or non-fact claims flagged.</li>
                )}
              </ul>
            </div>
          </section>

          <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <h2 className="text-lg font-semibold mb-2">Story beats</h2>
            <ol className="space-y-1 text-sm text-gray-300 list-decimal list-inside">
              {report.story.map((b, i) => (
                <li key={`${b.role}-${i}`}>
                  <span className="text-gray-500 uppercase text-xs mr-2">{b.role}</span>
                  {b.text}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {status && status.history.length > 0 && (
        <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
          <h2 className="text-lg font-semibold mb-2">Generation history</h2>
          <ul className="text-sm space-y-1 text-gray-300">
            {status.history.map((h) => (
              <li key={h.jobId}>
                {h.topic || h.jobId}{" "}
                <span className="text-gray-500">
                  score{" "}
                  {typeof h.overall === "number" && Number.isFinite(h.overall) ? h.overall : "—"} ·{" "}
                  {h.contentPassed ? "passed" : "fail/unknown"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
