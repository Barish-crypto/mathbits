"use client";

import { useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PlotPoint {
  x: number;
  y: number;
  y2?: number;
  label?: string;
}

interface ScienceRunResult {
  runId: string;
  modelId: string;
  name: string;
  domain: string;
  subdomain: string;
  equations: string[];
  parametersUsed: Record<string, number | string>;
  measurements: {
    origin: string;
    values: Record<string, number | string | boolean>;
    units: Record<string, string>;
    syntheticDataNotice: string;
  };
  uncertainty: {
    isIdealizedModel: boolean;
    numericalMethodError?: number;
    relativeErrorPct?: number;
    uncertaintyNote: string;
  };
  validation: {
    passed: boolean;
    checksPassed: string[];
    issues: string[];
  };
  visualization: {
    mode: string;
    chartType: string;
    xLabel?: string;
    yLabel?: string;
    points?: PlotPoint[];
  };
  explanation: string;
  assumptions: string[];
  durationMs: number;
}

const DEMO_PRESETS: Array<{ label: string; modelId: string; params: Record<string, number | string> }> = [
  { label: "1. Projectile Motion", modelId: "phys_projectile_motion", params: { v0: 20, angleDeg: 45, g: 9.81, y0: 0, mass: 1, dragCoeff: 0 } },
  { label: "2. Newton's 2nd Law", modelId: "phys_newton_second_law", params: { mass: 5, forceApplied: 30, frictionMu: 0.2, g: 9.81, duration: 5 } },
  { label: "3. Pendulum Motion", modelId: "phys_pendulum", params: { length: 2, angleDeg: 35, g: 9.81, mass: 1, damping: 0 } },
  { label: "4. Ideal Gas Law", modelId: "phys_ideal_gas", params: { moles: 1, temperatureK: 300, volumeL: 22.4 } },
  { label: "5. Electrical Circuit", modelId: "phys_electric_circuit", params: { voltage: 12, r1: 100, r2: 200, topology: "series" } },
  { label: "6. Chemical Equation", modelId: "chem_equation_balancer", params: { equation: "Fe + O2 -> Fe2O3" } },
  { label: "7. DNA Replication", modelId: "bio_dna_replication", params: { dnaSequence: "ATGGCTAGCTAA" } },
  { label: "8. Photosynthesis", modelId: "bio_photosynthesis", params: { lightIntensity: 600, co2Ppm: 420, temperatureC: 25 } },
  { label: "9. Planetary Orbit", modelId: "space_planetary_orbit", params: { semiMajorAU: 1.0, eccentricity: 0.2, starMassSolar: 1.0 } },
  { label: "10. Climate Balance", modelId: "space_climate_balance", params: { solarConstant: 1361, albedo: 0.3, greenhouseTau: 0.83 } },
];

export function M85InteractiveScienceLab() {
  const [topicInput, setTopicInput] = useState("Quá trình quang hợp");
  const [selectedModel, setSelectedModel] = useState(DEMO_PRESETS[0]!.modelId);
  const [paramJson, setParamJson] = useState(JSON.stringify(DEMO_PRESETS[0]!.params, null, 2));
  const [result, setResult] = useState<ScienceRunResult | null>(null);
  const [routingNote, setRoutingNote] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runModel = async (modelId: string, paramsObj: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/science/experiments/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, parameters: paramsObj }),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: ScienceRunResult; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      setResult(parsed.data.data as ScienceRunResult);
      setRoutingNote(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runFromTopic = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/science/experiments/from-topic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topicInput }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { routing: { domain: string; modelId: string; rationale: string }; experiment: ScienceRunResult };
        error?: { message?: string };
      }>(res);
      if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      const { routing, experiment } = parsed.data.data;
      setSelectedModel(routing.modelId);
      setParamJson(JSON.stringify(experiment.parametersUsed, null, 2));
      setResult(experiment);
      setRoutingNote(`${routing.domain.toUpperCase()} -> ${routing.modelId} (${routing.rationale})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const saveAndExport = async (format: "json" | "csv") => {
    if (!result) return;
    setBusy(true);
    setError(null);
    try {
      const saveRes = await fetch("/api/v1/science/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: result.name, modelId: result.modelId, parameters: result.parametersUsed }),
      });
      const saved = await parseFetchJson<{ data?: { saved?: { experimentId: string } } }>(saveRes);
      const id = saved.data?.data?.saved?.experimentId;
      if (!id) throw new Error("Failed to persist experiment");
      const expRes = await fetch(`/api/v1/science/experiments/${id}/export?format=${format}`);
      const exported = await parseFetchJson<{ data?: { filename?: string; body?: string } }>(expRes);
      setExportNote(`Saved & exported ${exported.data?.data?.filename ?? id} (${exported.data?.data?.body?.length ?? 0} bytes)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const renderSvg = (viz: ScienceRunResult["visualization"]) => {
    const pts = viz.points ?? [];
    if (!pts.length) return null;
    if (viz.chartType === "bar" || viz.chartType === "circuit" || viz.chartType === "molecule" || viz.chartType === "dna" || viz.chartType === "cell") {
      const maxY = Math.max(1, ...pts.map((p) => Math.max(Math.abs(p.y), Math.abs(p.y2 ?? 0))));
      return (
        <div className="flex items-end gap-2 h-44 bg-gray-950 rounded-lg p-3 border border-gray-800 overflow-x-auto">
          {pts.map((p, idx) => (
            <div key={idx} className="flex-1 min-w-[42px] flex flex-col items-center justify-end h-full">
              <div className="w-full flex gap-1 items-end justify-center h-full">
                <div className="w-5 bg-emerald-500 rounded-t" style={{ height: `${Math.max(12, (Math.abs(p.y) / maxY) * 100)}%` }} title={String(p.y)} />
                {p.y2 !== undefined && (
                  <div className="w-5 bg-sky-500 rounded-t" style={{ height: `${Math.max(12, (Math.abs(p.y2) / maxY) * 100)}%` }} title={String(p.y2)} />
                )}
              </div>
              <span className="text-[10px] text-gray-300 mt-1 truncate max-w-[64px]">{p.label ?? p.x}</span>
            </div>
          ))}
        </div>
      );
    }

    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const ys = pts.flatMap((p) => (p.y2 !== undefined ? [p.y, p.y2] : [p.y]));
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const sx = (x: number) => 36 + ((x - minX) / Math.max(1e-6, maxX - minX)) * 508;
    const sy = (y: number) => 195 - ((y - minY) / Math.max(1e-6, maxY - minY)) * 168;
    const line1 = pts.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
    const line2 = pts.some((p) => p.y2 !== undefined)
      ? pts.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y2 ?? p.y).toFixed(1)}`).join(" ")
      : null;

    return (
      <svg viewBox="0 0 580 220" className="w-full h-56 bg-gray-950 rounded-lg border border-gray-800">
        {viz.chartType === "orbit" && <circle cx={sx(0)} cy={sy(0)} r="7" fill="#facc15" />}
        <polyline fill="none" stroke="#10b981" strokeWidth="2.5" points={line1} />
        {line2 && <polyline fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 3" points={line2} />}
        <text x="290" y="214" textAnchor="middle" fill="#9ca3af" fontSize="10">{viz.xLabel ?? "x"}</text>
      </svg>
    );
  };

  return (
    <section className="bg-gray-900/90 border border-emerald-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
            M8.5 · Interactive Science Lab (Physics · Chemistry · Biology · Earth &amp; Space)
          </span>
          <h2 className="text-2xl font-bold mt-1">Universal Computational Science Laboratory</h2>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => saveAndExport("json")} disabled={busy || !result} className="text-xs bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-600 rounded px-3 py-1.5">
            Export JSON
          </button>
          <button type="button" onClick={() => saveAndExport("csv")} disabled={busy || !result} className="text-xs bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-600 rounded px-3 py-1.5">
            Export CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={topicInput}
          onChange={(e) => setTopicInput(e.target.value)}
          placeholder="Topic (e.g. Quá trình quang hợp, Định luật Newton, Phản ứng hóa học)"
          className="flex-1 min-w-[240px] bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm"
        />
        <button type="button" onClick={runFromTopic} disabled={busy} className="bg-emerald-600 hover:bg-emerald-500 rounded-lg px-4 py-2 text-sm font-medium">
          Auto-Route Topic (M7.9)
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {DEMO_PRESETS.map((p) => (
          <button
            key={p.modelId}
            type="button"
            onClick={() => {
              setSelectedModel(p.modelId);
              setParamJson(JSON.stringify(p.params, null, 2));
              void runModel(p.modelId, p.params);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              selectedModel === p.modelId ? "bg-emerald-600 text-white" : "bg-gray-800 text-gray-300 hover:bg-gray-700"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <div className="text-xs text-gray-400 font-medium">Parameters JSON ({selectedModel})</div>
          <textarea
            rows={7}
            value={paramJson}
            onChange={(e) => setParamJson(e.target.value)}
            className="w-full bg-gray-950 border border-gray-700 rounded-lg p-2.5 text-xs font-mono"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              try {
                const obj = JSON.parse(paramJson) as Record<string, unknown>;
                void runModel(selectedModel, obj);
              } catch {
                setError("Invalid JSON parameters");
              }
            }}
            className="w-full bg-sky-700 hover:bg-sky-600 rounded-lg py-2 text-sm font-medium"
          >
            Run Computational Experiment
          </button>
        </div>

        <div className="md:col-span-2 space-y-3">
          {routingNote && <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800 rounded px-3 py-1.5">M7.9 Semantic Route: {routingNote}</div>}
          {exportNote && <div className="text-xs text-sky-300 bg-sky-950/40 border border-sky-800 rounded px-3 py-1.5">{exportNote}</div>}
          {error && <div className="text-xs text-red-300 bg-red-950/50 border border-red-700 rounded px-3 py-1.5">{error}</div>}

          {result && (
            <div className="space-y-3 bg-gray-950/80 border border-gray-800 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">
                  {result.name} · <span className="text-emerald-400">{result.validation.passed ? "VERIFIED" : "BLOCKED"}</span>
                </span>
                <span className="text-gray-400">
                  Origin: {result.measurements.origin} · {result.durationMs}ms
                </span>
              </div>

              <div className="text-xs font-mono text-amber-300 bg-gray-900 rounded p-2">
                {result.equations.join("  |  ")}
              </div>

              {renderSvg(result.visualization)}

              <p className="text-xs text-gray-200">{result.explanation}</p>

              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                <div className="bg-gray-900 rounded p-2.5 border border-gray-800">
                  <div className="text-gray-400 font-semibold mb-1">Measurements &amp; Units</div>
                  {Object.entries(result.measurements.values).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-gray-400">{k}:</span>
                      <span className="font-mono text-emerald-300">
                        {String(v)} {result.measurements.units[k] ?? ""}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="bg-gray-900 rounded p-2.5 border border-gray-800 space-y-1">
                  <div className="text-gray-400 font-semibold">Uncertainty &amp; Assumptions</div>
                  <div className="text-amber-300/90">{result.uncertainty.uncertaintyNote}</div>
                  <div className="text-gray-400">{result.measurements.syntheticDataNotice}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
