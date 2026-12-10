"use client";

import { useEffect, useRef, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface ParamDef {
  id: string;
  displayName: string;
  description: string;
  dataType: string;
  defaultValue: unknown;
  currentValue: unknown;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  options?: string[];
  dependencies: string[];
}

interface TimelineEv {
  eventId: string;
  sequence: number;
  revisionId: number;
  type: string;
  executionState: string;
  summary: string;
}

interface SnapshotRec {
  snapshotId: string;
  label: string;
  revisionId: number;
  stepIndex: number;
  canExactRollback: boolean;
  rollbackLimitationNote: string;
}

interface ControllerSession {
  sessionId: string;
  modelId: string;
  modelVersion: string;
  displayName: string;
  domain: string;
  executionState: string;
  updateMode: "live" | "apply_to_run";
  activeRevision: number;
  lastComputedRevision: number;
  staleResultsRejected: number;
  speedMultiplier: number;
  seed: number;
  stepIndex: number;
  supportsStepBackward: boolean;
  parameters: ParamDef[];
  currentValues: Record<string, unknown>;
  pendingValues: Record<string, unknown> | null;
  outputs: Record<string, unknown>;
  visualization: {
    points?: Array<{ x: number; y: number }>;
    nodes?: Array<{ id: string; label: string; value?: unknown }>;
    xLabel?: string;
    yLabel?: string;
  } | null;
  assumptions: string[];
  limitations: string[];
  validationErrors: string[];
  lastComputeDurationMs: number;
  canUndo: boolean;
  canRedo: boolean;
  timeline: TimelineEv[];
  snapshots: SnapshotRec[];
}

interface PresetItem {
  presetId: string;
  name: string;
  modelId: string;
  parameters: Record<string, unknown>;
}

const FEATURED_MODELS: Array<{ id: string; label: string }> = [
  { id: "sim_bitcoin_pow", label: "Bitcoin Proof of Work (SHA-256)" },
  { id: "sim_neural_network_ff", label: "Neural Network (Weights & Biases)" },
  { id: "sim_genetic_algorithm", label: "Genetic Algorithm (Mutation & Pop)" },
  { id: "sim_astar_pathfinding", label: "A* Pathfinding (Obstacles & Heuristic)" },
  { id: "phys_projectile_motion", label: "Physics: Projectile Motion (RK4)" },
  { id: "phys_ideal_gas", label: "Physics: Ideal Gas Law (PV=nRT)" },
  { id: "bio_photosynthesis", label: "Biology: Photosynthesis" },
  { id: "alg_gradient_descent", label: "Optimization: Gradient Descent" },
];

export function M86RealtimeExperimentController() {
  const [selectedModel, setSelectedModel] = useState("sim_bitcoin_pow");
  const [session, setSession] = useState<ControllerSession | null>(null);
  const [draftValues, setDraftValues] = useState<Record<string, unknown>>({});
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [presetName, setPresetName] = useState("");
  const [comparison, setComparison] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const sessionIdRef = useRef<string | null>(null);

  const initModelSession = async (modelId: string) => {
    setBusy(true);
    setError(null);
    setComparison(null);
    try {
      const prevId = sessionIdRef.current;
      if (prevId) {
        void fetch(`/api/v1/controller/sessions/${prevId}`, { method: "DELETE" });
      }
      const res = await fetch("/api/v1/controller/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, updateMode: "live" }),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: ControllerSession; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      const sess = parsed.data.data;
      sessionIdRef.current = sess.sessionId;
      setSession(sess);
      setDraftValues(sess.currentValues);

      const pRes = await fetch(`/api/v1/controller/presets?modelId=${encodeURIComponent(modelId)}`);
      const pJson = await parseFetchJson<{ data?: { presets?: PresetItem[] } }>(pRes);
      setPresets(pJson.data?.data?.presets ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void initModelSession(selectedModel);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (sessionIdRef.current) {
        void fetch(`/api/v1/controller/sessions/${sessionIdRef.current}`, { method: "DELETE" });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModel]);

  const sendParameterPatch = (patch: Record<string, unknown>, immediate = false) => {
    if (!session) return;
    setDraftValues((cur) => ({ ...cur, ...patch }));
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const delay = immediate ? 0 : 120;
    debounceRef.current = setTimeout(async () => {
      const mySeq = ++requestSeqRef.current;
      setError(null);
      try {
        const res = await fetch(`/api/v1/controller/sessions/${session.sessionId}/parameters`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parameters: patch }),
        });
        const parsed = await parseFetchJson<{ success?: boolean; data?: ControllerSession; error?: { message?: string } }>(res);
        // Client-side stale response rejection guard
        if (mySeq < requestSeqRef.current) return;
        if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
          throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        }
        setSession(parsed.data.data);
        setDraftValues(parsed.data.data.pendingValues ?? parsed.data.data.currentValues);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }, delay);
  };

  const sendControl = async (payload: Record<string, unknown>) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/controller/sessions/${session.sessionId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: ControllerSession; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      setSession(parsed.data.data);
      setDraftValues(parsed.data.data.pendingValues ?? parsed.data.data.currentValues);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const saveCurrentPreset = async () => {
    if (!session || !presetName.trim()) return;
    setError(null);
    const res = await fetch("/api/v1/controller/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: presetName.trim(),
        modelId: session.modelId,
        modelVersion: session.modelVersion,
        parameters: session.currentValues,
        seed: session.seed,
        confirmOverwrite: true,
      }),
    });
    const parsed = await parseFetchJson<{ success?: boolean; data?: PresetItem; error?: { message?: string } }>(res);
    if (!parsed.ok || !parsed.data?.success) {
      setError(parsed.data?.error?.message || "Preset save failed");
      return;
    }
    setPresetName("");
    const pRes = await fetch(`/api/v1/controller/presets?modelId=${encodeURIComponent(session.modelId)}`);
    const pJson = await parseFetchJson<{ data?: { presets?: PresetItem[] } }>(pRes);
    setPresets(pJson.data?.data?.presets ?? []);
  };

  const runQuickComparison = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const defaults: Record<string, unknown> = {};
      for (const p of session.parameters) defaults[p.id] = p.defaultValue;
      const res = await fetch("/api/v1/controller/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: session.modelId,
          modelVersion: session.modelVersion,
          configurations: [
            { label: "Defaults", parameters: defaults, seed: session.seed },
            { label: "Current", parameters: session.currentValues, seed: session.seed },
          ],
        }),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: Record<string, unknown>; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success) throw new Error(parsed.data?.error?.message || "Comparison failed");
      setComparison(parsed.data.data ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const renderVisualization = () => {
    const pts = session?.visualization?.points;
    if (pts && pts.length > 1) {
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const sx = (x: number) => 30 + ((x - minX) / Math.max(1e-6, maxX - minX)) * 520;
      const sy = (y: number) => 170 - ((y - minY) / Math.max(1e-6, maxY - minY)) * 145;
      const poly = pts.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
      return (
        <svg viewBox="0 0 580 190" className="w-full h-44 bg-gray-950 rounded-lg border border-gray-800">
          <polyline fill="none" stroke="#a855f7" strokeWidth="2.5" points={poly} />
          <text x="290" y="185" textAnchor="middle" fill="#9ca3af" fontSize="10">
            {session.visualization?.xLabel ?? "x"} vs {session.visualization?.yLabel ?? "y"}
          </text>
        </svg>
      );
    }
    const nodes = session?.visualization?.nodes;
    if (nodes && nodes.length > 0) {
      return (
        <div className="grid sm:grid-cols-3 gap-2">
          {nodes.slice(0, 6).map((n) => (
            <div key={n.id} className="bg-gray-950 border border-purple-800/50 rounded-lg p-2.5 text-xs">
              <div className="text-purple-300 font-semibold">{n.label}</div>
              <div className="text-gray-300 font-mono truncate mt-1">{String(n.value ?? "")}</div>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <section className="bg-gray-900/90 border border-purple-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-wider text-purple-400 font-semibold">
            M8.6 · Real-Time Parameter &amp; Experiment Controller (Live Revision Guard + 8-State Machine)
          </span>
          <h2 className="text-2xl font-bold mt-1">Real-Time Experiment Control Console</h2>
        </div>
        {session && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded bg-purple-950 border border-purple-700 text-purple-200 font-semibold">
              State: {session.executionState}
            </span>
            <span className="px-2.5 py-1 rounded bg-gray-800 border border-gray-700 text-gray-300">
              Rev {session.activeRevision} · {session.lastComputeDurationMs}ms · Stale Rejected: {session.staleResultsRejected}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <select
          aria-label="Select Controllable Model"
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm"
        >
          {FEATURED_MODELS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>

        {session && (
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => sendControl({ action: "set_update_mode", updateMode: "live" })}
              className={`px-2.5 py-1.5 rounded ${session.updateMode === "live" ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-300"}`}
            >
              Live Mode
            </button>
            <button
              type="button"
              onClick={() => sendControl({ action: "set_update_mode", updateMode: "apply_to_run" })}
              className={`px-2.5 py-1.5 rounded ${session.updateMode === "apply_to_run" ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-300"}`}
            >
              Apply-to-Run
            </button>
          </div>
        )}
      </div>

      {error && <div className="text-xs text-red-300 bg-red-950/50 border border-red-700 rounded px-3 py-2">{error}</div>}

      {session && (
        <>
          {/* Execution Controls Bar */}
          <div className="flex flex-wrap gap-2 bg-gray-950/70 p-3 rounded-xl border border-gray-800 text-xs">
            <button type="button" disabled={busy} onClick={() => sendControl({ action: "start", steps: 8 })} className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 font-medium">Start</button>
            <button type="button" disabled={busy || session.executionState !== "RUNNING"} onClick={() => sendControl({ action: "pause" })} className="px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-600 disabled:opacity-40">Pause</button>
            <button type="button" disabled={busy || session.executionState !== "PAUSED"} onClick={() => sendControl({ action: "resume" })} className="px-3 py-1.5 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-40">Resume</button>
            <button type="button" disabled={busy || (session.executionState !== "RUNNING" && session.executionState !== "PAUSED")} onClick={() => sendControl({ action: "stop" })} className="px-3 py-1.5 rounded bg-red-800 hover:bg-red-700 disabled:opacity-40">Stop</button>
            <button type="button" disabled={busy} onClick={() => sendControl({ action: "reset" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700">Reset</button>
            <button type="button" disabled={busy || !session.supportsStepBackward} onClick={() => sendControl({ action: "step_backward" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40">Step Back</button>
            <button type="button" disabled={busy} onClick={() => sendControl({ action: "step_forward" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700">Step Forward</button>
            <button type="button" disabled={busy || !session.canUndo} onClick={() => sendControl({ action: "undo" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40">Undo</button>
            <button type="button" disabled={busy || !session.canRedo} onClick={() => sendControl({ action: "redo" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40">Redo</button>
            <button type="button" disabled={busy} onClick={() => sendControl({ action: "restore_defaults" })} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700">Restore Defaults</button>
            <button type="button" disabled={busy} onClick={() => sendControl({ action: "capture_snapshot" })} className="px-3 py-1.5 rounded bg-indigo-800 hover:bg-indigo-700">Snapshot</button>
            <button type="button" disabled={busy} onClick={runQuickComparison} className="px-3 py-1.5 rounded bg-purple-800 hover:bg-purple-700">Compare vs Defaults</button>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            {/* Schema-Driven Parameter Panel */}
            <div className="space-y-3 bg-gray-950/70 rounded-xl p-4 border border-gray-800 max-h-[420px] overflow-y-auto">
              <div className="text-xs font-semibold text-purple-300 uppercase">Schema-Driven Parameters</div>
              {session.parameters.map((p) => {
                const val = draftValues[p.id] ?? p.currentValue;
                return (
                  <div key={p.id} className="space-y-1 text-xs border-b border-gray-800/80 pb-2.5">
                    <div className="flex justify-between">
                      <label htmlFor={`m86-${p.id}`} className="font-medium text-gray-200">{p.displayName}</label>
                      <span className="font-mono text-purple-300">{String(val)} {p.unit}</span>
                    </div>
                    {p.dataType === "number" || p.dataType === "integer" ? (
                      <input
                        id={`m86-${p.id}`}
                        type="range"
                        min={p.min ?? 0}
                        max={p.max ?? 100}
                        step={p.step ?? (p.dataType === "integer" ? 1 : 0.1)}
                        value={Number(val)}
                        onChange={(e) => sendParameterPatch({ [p.id]: Number(e.target.value) })}
                        className="w-full accent-purple-500"
                      />
                    ) : p.dataType === "boolean" ? (
                      <input
                        id={`m86-${p.id}`}
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => sendParameterPatch({ [p.id]: e.target.checked }, true)}
                      />
                    ) : p.dataType === "enum" && p.options ? (
                      <select
                        id={`m86-${p.id}`}
                        value={String(val)}
                        onChange={(e) => sendParameterPatch({ [p.id]: e.target.value }, true)}
                        className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1"
                      >
                        {p.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    ) : (
                      <input
                        id={`m86-${p.id}`}
                        type="text"
                        value={String(val ?? "")}
                        onChange={(e) => sendParameterPatch({ [p.id]: e.target.value })}
                        className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 font-mono"
                      />
                    )}
                    <div className="text-[11px] text-gray-500">{p.description}</div>
                  </div>
                );
              })}
            </div>

            {/* Live Outputs, Synced Visualization, Presets & Timeline */}
            <div className="lg:col-span-2 space-y-3">
              {renderVisualization()}

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-gray-950/70 rounded-xl p-3 border border-gray-800">
                  <div className="font-semibold text-gray-300 mb-1.5">Live Computed Outputs (Step {session.stepIndex})</div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {Object.entries(session.outputs).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-gray-400">{k}:</span>
                        <span className="font-mono text-emerald-300 truncate max-w-[200px]">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-gray-950/70 rounded-xl p-3 border border-gray-800 space-y-2">
                  <div className="font-semibold text-gray-300">Presets &amp; Assumptions</div>
                  <div className="flex gap-1.5">
                    <input
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="Preset name"
                      className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1"
                    />
                    <button type="button" onClick={saveCurrentPreset} className="px-2.5 py-1 bg-purple-700 rounded">Save</button>
                  </div>
                  {presets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {presets.slice(0, 4).map((pr) => (
                        <button
                          key={pr.presetId}
                          type="button"
                          onClick={() => sendParameterPatch(pr.parameters, true)}
                          className="px-2 py-0.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-[11px]"
                        >
                          Load: {pr.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="text-[11px] text-amber-300/90">{session.assumptions[0]}</div>
                </div>
              </div>

              <div className="bg-gray-950/70 rounded-xl p-3 border border-gray-800 text-xs">
                <div className="font-semibold text-gray-300 mb-1">Experiment Timeline (last 5 events) &amp; Snapshots ({session.snapshots.length})</div>
                <ul className="space-y-0.5 text-[11px] text-gray-400">
                  {session.timeline.slice(-5).map((ev) => (
                    <li key={ev.eventId}>#{ev.sequence} [{ev.type}] {ev.summary}</li>
                  ))}
                </ul>
              </div>

              {comparison && (
                <pre className="text-[11px] bg-gray-950 p-3 rounded-xl border border-purple-800/50 overflow-x-auto max-h-48">
                  {JSON.stringify(comparison, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
