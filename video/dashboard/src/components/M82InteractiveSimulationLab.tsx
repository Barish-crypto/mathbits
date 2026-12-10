"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface ParamDef {
  key: string;
  name: string;
  description: string;
  dataType: "number" | "integer" | "string" | "boolean" | "select";
  defaultValue: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  effectOnSimulation: string;
  conceptId: string;
}

interface StateTransition {
  transitionIndex: number;
  stepIndex: number;
  phase: string;
  title: string;
  conceptId: string;
  description: string;
  changedObjectIds: string[];
  beforeSummary: Record<string, string | number | boolean>;
  afterSummary: Record<string, string | number | boolean>;
}

interface SceneObject {
  id: string;
  label: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  highlighted?: boolean;
  explanation: string;
  conceptRef: string;
}

interface SceneRel {
  id: string;
  fromObjectId: string;
  toObjectId: string;
  label: string;
  mechanism: string;
  active?: boolean;
}

interface AStarRuntimeState {
  gridSize: number;
  start: { x: number; y: number };
  goal: { x: number; y: number };
  obstacles: string[];
  openSet: string[];
  closedSet: string[];
  fScores: Record<string, number>;
  currentNode: string | null;
  reconstructedPath: string[];
  searchStatus: "searching" | "path_found" | "unreachable";
}

interface SimulationSession {
  sessionId: string;
  simulationId: string;
  simulationType: string;
  topic: string;
  status: string;
  stepIndex: number;
  maxSteps: number;
  speedMs: number;
  seed: number;
  parameters: Record<string, number | string | boolean>;
  parameterDefinitions: ParamDef[];
  currentState: Record<string, unknown>;
  nextStatePreview: string;
  observableOutputs: Record<string, string | number | boolean>;
  transitions: StateTransition[];
  visualScene: {
    title: string;
    summary: string;
    width: number;
    height: number;
    objects: SceneObject[];
    relationships: SceneRel[];
  };
  validation: {
    passed: boolean;
    status: string;
    summary: string;
    issues: Array<{ code: string; severity: string; message: string }>;
  };
  durationMs: number;
  simplifiedEducationalNotice?: string;
  errorMessage?: string;
}

interface ExperimentRecord {
  experimentId: string;
  name: string;
  topic: string;
  simulationId: string;
  simulationType: string;
  seed: number;
  stepsExecuted: number;
  parameters: Record<string, number | string | boolean>;
  observableOutputs: Record<string, string | number | boolean>;
  validationStatus: string;
  durationMs: number;
  summary: string;
}

interface ExperimentComparison {
  left: ExperimentRecord;
  right: ExperimentRecord;
  sameSimulationType: boolean;
  parameterDiffs: Array<{ key: string; leftValue?: unknown; rightValue?: unknown }>;
  outputDiffs: Array<{ key: string; leftValue?: unknown; rightValue?: unknown; numericDelta?: number }>;
  summary: string;
}

const SIM_PRESETS = [
  { id: "btc", label: "A. Bitcoin Proof of Work (Real SHA-256)", topic: "Thuật toán Bitcoin", batchSteps: 300 },
  { id: "nn", label: "B. Neural Network (Forward + Train)", topic: "Mạng nơ-ron nhân tạo", batchSteps: 10 },
  { id: "ga", label: "C. Genetic Algorithm (Evolution)", topic: "Thuật toán di truyền", batchSteps: 6 },
  { id: "astar", label: "D. A* Pathfinding (Interactive Grid)", topic: "Thuật toán A* Pathfinding", batchSteps: 25 },
];

export function M82InteractiveSimulationLab() {
  const [topic, setTopic] = useState("Thuật toán Bitcoin");
  const [session, setSession] = useState<SimulationSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [leftExpId, setLeftExpId] = useState<string>("");
  const [rightExpId, setRightExpId] = useState<string>("");
  const [comparison, setComparison] = useState<ExperimentComparison | null>(null);
  const [expName, setExpName] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchExperiments = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/simulations/experiments", { cache: "no-store" });
      const { ok, data } = await parseFetchJson<{ data?: { experiments?: ExperimentRecord[] } }>(res);
      if (ok && data?.data?.experiments) {
        setExperiments(data.data.experiments);
      }
    } catch {
      // ignore initial auth/network load error
    }
  }, []);

  const initSession = useCallback(async (targetTopic: string) => {
    setPlaying(false);
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/simulations/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: targetTopic }),
      });
      const { ok, status, data } = await parseFetchJson<{
        data?: SimulationSession;
        error?: { message?: string };
      }>(res);
      if (!ok || !data?.data) {
        setErr(data?.error?.message || `HTTP ${status}`);
        return;
      }
      setSession(data.data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const sendControl = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!session) return;
      setBusy(true);
      setErr(null);
      try {
        const res = await fetch(`/api/v1/simulations/sessions/${session.sessionId}/control`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const { ok, status, data } = await parseFetchJson<{
          data?: SimulationSession;
          error?: { message?: string };
        }>(res);
        if (!ok || !data?.data) {
          setErr(data?.error?.message || `HTTP ${status}`);
          setPlaying(false);
          return;
        }
        setSession(data.data);
        if (data.data.status === "COMPLETED" || data.data.status === "ERROR" || data.data.status === "CANCELLED") {
          setPlaying(false);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
        setPlaying(false);
      } finally {
        setBusy(false);
      }
    },
    [session]
  );

  useEffect(() => {
    void initSession("Thuật toán Bitcoin");
    void fetchExperiments();
  }, [initSession, fetchExperiments]);

  useEffect(() => {
    if (!playing || !session) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      void sendControl({ action: "step_forward" });
    }, Math.max(150, session.speedMs));
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [playing, session, sendControl]);

  const toggleAStarObstacle = async (x: number, y: number) => {
    if (!session || session.simulationId !== "sim_astar_pathfinding") return;
    const state = session.currentState as unknown as AStarRuntimeState;
    const key = `${x}:${y}`;
    if (key === `${state.start.x}:${state.start.y}` || key === `${state.goal.x}:${state.goal.y}`) return;
    const set = new Set(state.obstacles);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    await sendControl({
      action: "update_parameters",
      parameters: { obstacles: Array.from(set).sort().join(",") },
    });
  };

  const saveAndRunExperiment = async () => {
    if (!session) return;
    setBusy(true);
    setErr(null);
    try {
      const preset = SIM_PRESETS.find((p) => p.topic === topic);
      const res = await fetch("/api/v1/simulations/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: expName.trim() || `${session.simulationId} (seed=${session.seed})`,
          topic: session.topic,
          parameters: session.parameters,
          seed: session.seed,
          steps: preset?.batchSteps ?? 20,
        }),
      });
      const { ok, status, data } = await parseFetchJson<{ data?: ExperimentRecord; error?: { message?: string } }>(res);
      if (!ok || !data?.data) {
        setErr(data?.error?.message || `HTTP ${status}`);
        return;
      }
      setExpName("");
      await fetchExperiments();
      if (!leftExpId) setLeftExpId(data.data.experimentId);
      else setRightExpId(data.data.experimentId);
    } finally {
      setBusy(false);
    }
  };

  const runComparison = async () => {
    if (!leftExpId || !rightExpId) return;
    const res = await fetch("/api/v1/simulations/experiments/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leftId: leftExpId, rightId: rightExpId }),
    });
    const { ok, data } = await parseFetchJson<{ data?: ExperimentComparison }>(res);
    if (ok && data?.data) setComparison(data.data);
  };

  const downloadExport = async (experimentId: string, format: "json" | "csv") => {
    const res = await fetch(`/api/v1/simulations/experiments/${experimentId}/export?format=${format}`);
    const { ok, data } = await parseFetchJson<{
      data?: { contentType: string; filename: string; content: string };
    }>(res);
    if (!ok || !data?.data) return;
    const blob = new Blob([data.data.content], { type: data.data.contentType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = data.data.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const astarState =
    session?.simulationId === "sim_astar_pathfinding"
      ? (session.currentState as unknown as AStarRuntimeState)
      : null;

  return (
    <section className="bg-slate-900/90 border border-indigo-500/40 rounded-2xl p-5 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <span className="inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
            M8.2 · Interactive Simulation Engine (Real-Time Experimentation)
          </span>
          <h2 className="text-2xl font-bold text-white mt-1">
            Executable Mechanism Simulator &amp; Experiment Lab
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Built on M8.1 Visualization + M7.9 Semantic Validation. Real SHA-256 hashing, feed-forward/backprop neural net, deterministic seeded genetic evolution, and live clickable A* pathfinding.
          </p>
        </div>
        {session && (
          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              session.validation.passed
                ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300"
                : "bg-red-950/60 border-red-500/50 text-red-300"
            }`}
          >
            {session.validation.status} · Step {session.stepIndex} · {session.durationMs}ms
          </div>
        )}
      </div>

      {/* Simulation Selector */}
      <div className="flex flex-wrap gap-2">
        {SIM_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={busy}
            onClick={() => {
              setTopic(p.topic);
              void initSession(p.topic);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              topic === p.topic
                ? "bg-indigo-600 border-indigo-400 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {err && <div className="bg-red-950/60 border border-red-600 rounded-lg p-3 text-xs text-red-200">{err}</div>}

      {session && (
        <>
          {session.simplifiedEducationalNotice && (
            <div className="bg-amber-950/40 border border-amber-500/40 rounded-lg px-3 py-2 text-xs text-amber-200">
              <strong>Educational Scale Notice:</strong> {session.simplifiedEducationalNotice}
            </div>
          )}

          {/* Runtime Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendControl({ action: "step_forward" })}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-700 hover:bg-sky-600 text-white disabled:opacity-50"
            >
              Step Forward →
            </button>
            <button
              type="button"
              disabled={busy || session.stepIndex === 0}
              onClick={() => void sendControl({ action: "step_backward" })}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-white disabled:opacity-40"
            >
              ← Step Back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const preset = SIM_PRESETS.find((p) => p.topic === topic);
                void sendControl({ action: "run_steps", steps: preset?.batchSteps ?? 20 });
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
            >
              Run Auto-Batch
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPlaying(false);
                void sendControl({ action: "reset" });
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200"
            >
              Reset
            </button>
            <div className="ml-auto flex items-center gap-2 text-xs text-slate-400">
              <span>Status: <strong className="text-slate-200">{session.status}</strong></span>
              <span>·</span>
              <span>Speed:</span>
              <select
                value={session.speedMs}
                onChange={(e) => void sendControl({ action: "set_speed", speedMs: Number(e.target.value) })}
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
              >
                <option value={150}>Fast (150ms)</option>
                <option value={450}>Normal (450ms)</option>
                <option value={900}>Slow (900ms)</option>
              </select>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-4">
            {/* Visual Canvas (M8.1 Synchronized SVG + Interactive A* Grid when active) */}
            <div className="lg:col-span-8 space-y-3">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div className="text-sm font-semibold text-white">{session.visualScene.title}</div>
                <div className="text-xs text-slate-400 mt-0.5">{session.visualScene.summary}</div>
                <div className="text-[11px] text-indigo-300 mt-1">Next: {session.nextStatePreview}</div>

                {astarState ? (
                  <div className="mt-3 space-y-2">
                    <div className="text-xs text-slate-300">
                      Click any cell to toggle an obstacle (Green = Start, Rose = Goal, Amber = Wall, Cyan = Open Set, Indigo = Closed Set, Emerald Ring = Path):
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 max-w-md">
                      {Array.from({ length: astarState.gridSize * astarState.gridSize }).map((_, idx) => {
                        const x = idx % astarState.gridSize;
                        const y = Math.floor(idx / astarState.gridSize);
                        const k = `${x}:${y}`;
                        const isStart = x === astarState.start.x && y === astarState.start.y;
                        const isGoal = x === astarState.goal.x && y === astarState.goal.y;
                        const isWall = astarState.obstacles.includes(k);
                        const isPath = astarState.reconstructedPath.includes(k);
                        const isOpen = astarState.openSet.includes(k);
                        const isClosed = astarState.closedSet.includes(k);
                        const fVal = astarState.fScores[k];

                        let bg = "bg-slate-900 border-slate-700 text-slate-400";
                        if (isStart) bg = "bg-emerald-600 border-emerald-300 text-white font-bold";
                        else if (isGoal) bg = "bg-rose-600 border-rose-300 text-white font-bold";
                        else if (isWall) bg = "bg-amber-700/90 border-amber-400 text-amber-100";
                        else if (isPath) bg = "bg-emerald-800/80 border-emerald-400 text-emerald-100 font-semibold";
                        else if (isOpen) bg = "bg-sky-900/80 border-sky-400 text-sky-200";
                        else if (isClosed) bg = "bg-indigo-950/90 border-indigo-500/60 text-indigo-200";

                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => void toggleAStarObstacle(x, y)}
                            className={`h-11 rounded border text-[10px] flex flex-col items-center justify-center transition ${bg}`}
                            title={`Cell (${x},${y})${fVal !== undefined ? ` · f=${fVal}` : ""}`}
                          >
                            <span>{isStart ? "S" : isGoal ? "G" : isWall ? "■" : `${x},${y}`}</span>
                            {fVal !== undefined && !isWall && <span className="opacity-80">f:{fVal}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <svg
                    viewBox={`0 0 ${session.visualScene.width} ${session.visualScene.height}`}
                    className="w-full h-72 mt-3 rounded-lg bg-slate-900/90 border border-slate-800"
                  >
                    {session.visualScene.relationships.map((rel) => {
                      const from = session.visualScene.objects.find((o) => o.id === rel.fromObjectId);
                      const to = session.visualScene.objects.find((o) => o.id === rel.toObjectId);
                      if (!from || !to) return null;
                      const x1 = from.x + from.width / 2;
                      const y1 = from.y + from.height / 2;
                      const x2 = to.x + to.width / 2;
                      const y2 = to.y + to.height / 2;
                      return (
                        <g key={rel.id}>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={rel.active ? "#38bdf8" : "#475569"}
                            strokeWidth={rel.active ? 2.5 : 1.5}
                          />
                          <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 5} fill="#cbd5e1" fontSize="10" textAnchor="middle">
                            {rel.label}
                          </text>
                        </g>
                      );
                    })}
                    {session.visualScene.objects.map((obj) => (
                      <g key={obj.id}>
                        <rect
                          x={obj.x}
                          y={obj.y}
                          width={obj.width}
                          height={obj.height}
                          rx={10}
                          fill="#0f172a"
                          stroke={obj.highlighted ? "#38bdf8" : obj.color}
                          strokeWidth={obj.highlighted ? 3 : 1.8}
                        />
                        <text x={obj.x + obj.width / 2} y={obj.y + 26} fill="#f8fafc" fontSize="12" fontWeight="700" textAnchor="middle">
                          {obj.label}
                        </text>
                        {obj.subtitle && (
                          <text x={obj.x + obj.width / 2} y={obj.y + 46} fill="#94a3b8" fontSize="10" textAnchor="middle">
                            {obj.subtitle.slice(0, 32)}
                          </text>
                        )}
                      </g>
                    ))}
                  </svg>
                )}
              </div>

              {/* Observable Outputs */}
              <div className="grid sm:grid-cols-3 gap-2">
                {Object.entries(session.observableOutputs).map(([k, v]) => (
                  <div key={k} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                    <div className="text-[11px] text-slate-400">{k}</div>
                    <div className="text-xs font-mono font-semibold text-white truncate" title={String(v)}>
                      {String(v)}
                    </div>
                  </div>
                ))}
              </div>

              {/* State Transition Log */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Inspectable State Transitions ({session.transitions.length})
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {[...session.transitions].reverse().slice(0, 12).map((t) => (
                    <div key={t.transitionIndex} className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sky-300">
                          #{t.transitionIndex} · {t.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {t.conceptId}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{t.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Parameter Controller */}
            <div className="lg:col-span-4 space-y-3">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Parameter Controller
                </div>
                {session.parameterDefinitions.map((p) => {
                  const val = session.parameters[p.key];
                  return (
                    <div key={p.key} className="space-y-1 border-b border-slate-800/80 pb-2 last:border-none">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">{p.name}</span>
                        <span className="font-mono text-sky-300">{String(val)}</span>
                      </div>
                      {p.dataType === "select" && p.options ? (
                        <select
                          value={String(val)}
                          onChange={(e) =>
                            void sendControl({
                              action: "update_parameters",
                              parameters: { [p.key]: e.target.value },
                            })
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                        >
                          {p.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : p.dataType === "boolean" ? (
                        <label className="flex items-center gap-2 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              void sendControl({
                                action: "update_parameters",
                                parameters: { [p.key]: e.target.checked },
                              })
                            }
                          />
                          Enabled
                        </label>
                      ) : p.dataType === "string" ? (
                        <input
                          type="text"
                          value={String(val ?? "")}
                          onChange={(e) =>
                            void sendControl({
                              action: "update_parameters",
                              parameters: { [p.key]: e.target.value },
                            })
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                        />
                      ) : (
                        <input
                          type="range"
                          min={p.min ?? 0}
                          max={p.max ?? 100}
                          step={p.step ?? 1}
                          value={Number(val ?? p.defaultValue)}
                          onChange={(e) =>
                            void sendControl({
                              action: "update_parameters",
                              parameters: { [p.key]: Number(e.target.value) },
                            })
                          }
                          className="w-full accent-indigo-500"
                        />
                      )}
                      <div className="text-[10px] text-slate-500">{p.effectOnSimulation}</div>
                    </div>
                  );
                })}
              </div>

              {/* Experiment Manager */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Experiment Manager (Save, Compare, Export)
                </div>
                <div className="flex gap-2">
                  <input
                    value={expName}
                    onChange={(e) => setExpName(e.target.value)}
                    placeholder="Experiment label (optional)"
                    className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveAndRunExperiment()}
                    className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-xs font-medium text-white"
                  >
                    Save &amp; Run
                  </button>
                </div>

                {experiments.length > 0 && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={leftExpId}
                        onChange={(e) => setLeftExpId(e.target.value)}
                        className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200"
                      >
                        <option value="">Left Experiment…</option>
                        {experiments.map((e) => (
                          <option key={e.experimentId} value={e.experimentId}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={rightExpId}
                        onChange={(e) => setRightExpId(e.target.value)}
                        className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200"
                      >
                        <option value="">Right Experiment…</option>
                        {experiments.map((e) => (
                          <option key={e.experimentId} value={e.experimentId}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!leftExpId || !rightExpId}
                        onClick={() => void runComparison()}
                        className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-[11px] text-white"
                      >
                        Compare Side-by-Side
                      </button>
                      {leftExpId && (
                        <>
                          <button
                            type="button"
                            onClick={() => void downloadExport(leftExpId, "json")}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700"
                          >
                            Export JSON
                          </button>
                          <button
                            type="button"
                            onClick={() => void downloadExport(leftExpId, "csv")}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700"
                          >
                            Export CSV
                          </button>
                        </>
                      )}
                    </div>

                    {comparison && (
                      <div className="bg-slate-900 border border-sky-700/50 rounded-lg p-2 text-[11px] space-y-1">
                        <div className="font-semibold text-sky-300">{comparison.summary}</div>
                        {comparison.outputDiffs.slice(0, 6).map((d) => (
                          <div key={d.key} className="flex justify-between text-slate-300 font-mono">
                            <span>{d.key}</span>
                            <span>
                              {String(d.leftValue)} → {String(d.rightValue)}
                              {d.numericDelta !== undefined ? ` (${d.numericDelta >= 0 ? "+" : ""}${d.numericDelta})` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
