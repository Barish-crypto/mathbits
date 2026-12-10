"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { M81InteractiveVisualizationStudio } from "@/components/M81InteractiveVisualizationStudio";
import { M82InteractiveSimulationLab } from "@/components/M82InteractiveSimulationLab";
import { M83UniversalExperienceStudio } from "@/components/M83UniversalExperienceStudio";
import { M84AlgorithmMathLab } from "@/components/M84AlgorithmMathLab";
import { M85InteractiveScienceLab } from "@/components/M85InteractiveScienceLab";
import { M86RealtimeExperimentController } from "@/components/M86RealtimeExperimentController";
import { M87MultiModalExperienceComposer } from "@/components/M87MultiModalExperienceComposer";
import { M88ExperienceQualityEngine } from "@/components/M88ExperienceQualityEngine";
import { M89UniversalExperienceExporter } from "@/components/M89UniversalExperienceExporter";
import { M810OneClickExperienceCreator } from "@/components/M810OneClickExperienceCreator";

type VisualStatus = {
  visualScorePass: number;
  solidColorIsDefault: boolean;
  providers: Record<
    string,
    { configured: boolean; license: string; docs?: string }
  >;
  cache: { entries: number; bytes: number; byProvider: Record<string, number> };
  recentAssets: Array<{
    provider: string;
    kind: string;
    bytes: number;
    createdAt: string;
    attribution: { author?: string; license?: string; sourceUrl?: string } | null;
  }>;
  qualityRepair?: {
    milestone: string;
    stockConfigured: boolean;
    recentStockAssets: number;
    recentSvgAssets: number;
    stockPreferredOverSvg: boolean;
    allSvgFailsGate: boolean;
    transitionsSafe: string[];
    finalMp4Gate: boolean;
    englishStockQueries: boolean;
  };
  features: {
    kenBurns: boolean;
    transitions: string[];
    overlays: boolean;
    safeZones: boolean;
    voiceSubSync: boolean;
    finalMp4Gate?: boolean;
  };
};

type PlanRow = {
  sceneNumber: number;
  role: string;
  visualIntent: string;
  searchQueries: string[];
  motion: string;
  transitionIn: string;
  overlayText?: string;
  overlayStyle: string;
  colorMood: string;
  rejectSolidAsPrimary: boolean;
};

export default function VisualPage() {
  const [status, setStatus] = useState<VisualStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topic, setTopic] = useState("Giải thích WebAssembly cho beginners");
  const [plans, setPlans] = useState<PlanRow[] | null>(null);
  const [planBusy, setPlanBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/visual/status", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<VisualStatus & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) setStatus(data as VisualStatus);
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
    setPlanBusy(true);
    setError(null);
    setPlans(null);
    try {
      const res = await fetch("/api/visual/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, language: "vi" }),
      });
      const { ok, status, data } = await parseFetchJson<{ plans?: PlanRow[]; error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setPlans(data.plans as PlanRow[]);
    } catch (e) {
      setPlans(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPlanBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Visual Intelligence</h1>
        <p className="text-gray-400 mt-2">
          Asset providers, scene plans, Ken Burns / fade transitions / safe zones, visual + final MP4 gates.
          Solid color is never the default full-scene look — stock photos preferred over SVG bands.
        </p>
      </div>

      <M81InteractiveVisualizationStudio />
      <M82InteractiveSimulationLab />
      <M83UniversalExperienceStudio />
      <M84AlgorithmMathLab />
      <M810OneClickExperienceCreator />

      <M89UniversalExperienceExporter />

      <M88ExperienceQualityEngine />

      <M87MultiModalExperienceComposer />

      <M86RealtimeExperimentController />

      <M85InteractiveScienceLab />

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm">{error}</div>
      )}

      {status && (
        <>
          <section className="grid md:grid-cols-3 gap-4">
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Visual pass threshold</div>
              <div className="text-2xl font-semibold mt-1">
                {typeof status.visualScorePass === "number" && Number.isFinite(status.visualScorePass)
                  ? status.visualScorePass
                  : "—"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                Fail = job not counted as production success
              </div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Asset cache</div>
              <div className="text-2xl font-semibold mt-1">
                {typeof status.cache.entries === "number" && Number.isFinite(status.cache.entries)
                  ? status.cache.entries
                  : "—"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                {typeof status.cache.bytes === "number" && Number.isFinite(status.cache.bytes)
                  ? `${(status.cache.bytes / 1024).toFixed(1)} KB`
                  : "—"}{" "}
                · {JSON.stringify(status.cache.byProvider)}
              </div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Solid default?</div>
              <div className="text-2xl font-semibold mt-1 text-emerald-400">
                {status.solidColorIsDefault ? "YES (bad)" : "No"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                Ken Burns {status.features.kenBurns ? "on" : "off"} · safe zones{" "}
                {status.features.safeZones ? "on" : "off"}
              </div>
            </div>
          </section>

          {status.qualityRepair && (
            <section className="grid md:grid-cols-4 gap-4">
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">M15.1 stock ready</div>
                <div
                  className={`text-2xl font-semibold mt-1 ${
                    status.qualityRepair.stockConfigured ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {status.qualityRepair.stockConfigured ? "Yes" : "No key"}
                </div>
              </div>
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">Recent stock / SVG</div>
                <div className="text-2xl font-semibold mt-1">
                  {typeof status.qualityRepair.recentStockAssets === "number" &&
                  Number.isFinite(status.qualityRepair.recentStockAssets)
                    ? status.qualityRepair.recentStockAssets
                    : "—"}{" "}
                  /{" "}
                  {typeof status.qualityRepair.recentSvgAssets === "number" &&
                  Number.isFinite(status.qualityRepair.recentSvgAssets)
                    ? status.qualityRepair.recentSvgAssets
                    : "—"}
                </div>
              </div>
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">All-SVG gate</div>
                <div className="text-2xl font-semibold mt-1 text-emerald-400">
                  {status.qualityRepair.allSvgFailsGate ? "Fail" : "Off"}
                </div>
              </div>
              <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
                <div className="text-sm text-gray-400">Final MP4 gate</div>
                <div className="text-2xl font-semibold mt-1 text-emerald-400">
                  {status.qualityRepair.finalMp4Gate ? "On" : "Off"}
                </div>
              </div>
            </section>
          )}

          <section>
            <h2 className="text-xl font-semibold mb-3">Free visual providers</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-gray-400 border-b border-gray-700">
                  <tr>
                    <th className="py-2 pr-4">Provider</th>
                    <th className="py-2 pr-4">Key</th>
                    <th className="py-2 pr-4">License / notes</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(status.providers).map(([id, p]) => (
                    <tr key={id} className="border-b border-gray-800">
                      <td className="py-2 pr-4 font-medium">{id}</td>
                      <td className="py-2 pr-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            p.configured ? "bg-green-800" : "bg-yellow-800"
                          }`}
                        >
                          {p.configured ? "ready/local" : "needs key"}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-gray-300">
                        {p.license}
                        {p.docs ? (
                          <>
                            {" "}
                            ·{" "}
                            <a className="text-sky-400 hover:underline" href={p.docs} target="_blank" rel="noreferrer">
                              docs
                            </a>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Recent cached assets</h2>
            {status.recentAssets.length === 0 ? (
              <p className="text-gray-500 text-sm">Cache empty — produce a job to populate.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {status.recentAssets.map((a, i) => (
                  <li key={i} className="bg-gray-800/80 rounded-lg px-3 py-2 border border-gray-700">
                    <span className="font-medium">{a.provider}</span> · {a.kind} ·{" "}
                    {typeof a.bytes === "number" && Number.isFinite(a.bytes) ? a.bytes : "—"} B
                    {a.attribution?.author ? ` · © ${a.attribution.author}` : ""}
                    {a.attribution?.license ? ` · ${a.attribution.license}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <h2 className="text-xl font-semibold">Scene visual planner preview</h2>
        <div className="flex flex-col md:flex-row gap-3">
          <input
            className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-3 py-2"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic"
          />
          <button
            type="button"
            onClick={runPlan}
            disabled={planBusy}
            className="bg-sky-700 hover:bg-sky-600 disabled:opacity-50 rounded-lg px-4 py-2 font-medium"
          >
            {planBusy ? "Planning…" : "Plan scenes"}
          </button>
        </div>
        {plans && (
          <div className="space-y-3 mt-2">
            {plans.map((p) => (
              <div key={p.sceneNumber} className="bg-gray-900/70 rounded-lg p-3 border border-gray-700">
                <div className="font-medium">
                  Scene {p.sceneNumber} · {p.role} · {p.motion} → {p.transitionIn}
                </div>
                <div className="text-gray-400 text-sm mt-1">{p.visualIntent}</div>
                <div className="text-xs text-gray-500 mt-1">
                  queries: {p.searchQueries.join(" | ")} · mood: {p.colorMood}
                  {p.overlayText ? ` · overlay: ${p.overlayText}` : ""}
                  {p.rejectSolidAsPrimary ? " · reject solid primary" : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
