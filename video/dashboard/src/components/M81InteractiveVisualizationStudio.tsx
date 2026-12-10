"use client";

import React, { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface SceneObject {
  id: string;
  kind: string;
  label: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  highlighted?: boolean;
  properties: Record<string, string | number | boolean>;
  explanation: string;
  conceptRef: string;
}

interface SceneRel {
  id: string;
  fromObjectId: string;
  toObjectId: string;
  relationshipKind: string;
  label: string;
  mechanism: string;
  active?: boolean;
}

interface ParamSpec {
  key: string;
  label: string;
  type: "number" | "string" | "select" | "boolean";
  value: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  educationalPurpose: string;
}

interface AnimationStep {
  stepIndex: number;
  id: string;
  title: string;
  durationMs: number;
  highlightedObjectIds: string[];
  highlightedRelationshipIds: string[];
  explanation: string;
}

interface M81Experience {
  experienceId: string;
  semanticContext: {
    originalTopic: string;
    normalizedConceptId: string;
    primaryDomain: string;
    educationalObjective: string;
    knowledgeConcepts: string[];
    excludedConcepts: string[];
    semanticConfidence: number;
    visualizationType: string;
  };
  scene: {
    sceneId: string;
    title: string;
    summary: string;
    width: number;
    height: number;
    camera: { x: number; y: number; zoom: number };
    objects: SceneObject[];
    relationships: SceneRel[];
    animations: { currentStepIndex: number; playing: boolean; steps: AnimationStep[] };
    parameters: ParamSpec[];
    beforeSnapshot?: Record<string, string | number | boolean>;
    afterSnapshot?: Record<string, string | number | boolean>;
  };
  validation: {
    passed: boolean;
    status: string;
    summary: string;
    issues: Array<{ code: string; severity: string; message: string }>;
  };
  cacheHit: boolean;
  computeDurationMs: number;
}

const DEMO_PRESETS = [
  { label: "A. Thuật toán Bitcoin (SHA-256 & PoW)", topic: "Thuật toán Bitcoin" },
  { label: "B. Mạng nơ-ron nhân tạo", topic: "Mạng nơ-ron nhân tạo" },
  { label: "C. Thuật toán di truyền", topic: "Thuật toán di truyền" },
];

export function M81InteractiveVisualizationStudio() {
  const [topic, setTopic] = useState("Thuật toán Bitcoin");
  const [exp, setExp] = useState<M81Experience | null>(null);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [hoveredObj, setHoveredObj] = useState<SceneObject | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadTopic = useCallback(async (targetTopic: string) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/visualizations/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: targetTopic }),
      });
      const json = await parseFetchJson<{ success?: boolean; data?: M81Experience; error?: { message?: string } }>(res);
      if (!res.ok || !json.data) {
        setErr(json.error?.message || `HTTP ${res.status}`);
        return;
      }
      setExp(json.data);
      setSelectedObjId(json.data.scene.objects[0]?.id ?? null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load interactive visualization");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadTopic("Thuật toán Bitcoin");
  }, [loadTopic]);

  const sendCommand = useCallback(
    async (command: Record<string, unknown>) => {
      if (!exp) return;
      setBusy(true);
      setErr(null);
      try {
        const res = await fetch("/api/v1/visualizations/interact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ experience: exp, command }),
        });
        const json = await parseFetchJson<{ success?: boolean; data?: M81Experience; error?: { message?: string } }>(res);
        if (!res.ok || !json.data) {
          setErr(json.error?.message || `HTTP ${res.status}`);
          return;
        }
        setExp(json.data);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Interaction failed");
      } finally {
        setBusy(false);
      }
    },
    [exp]
  );

  // Controlled animation playback loop
  useEffect(() => {
    if (!exp?.scene.animations.playing) return;
    const timer = window.setInterval(() => {
      const cur = exp.scene.animations.currentStepIndex;
      const last = exp.scene.animations.steps.length - 1;
      if (cur >= last) {
        void sendCommand({ action: "pause" });
      } else {
        void sendCommand({ action: "step_next" });
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [exp, sendCommand]);

  const inspectedObj = exp?.scene.objects.find((o) => o.id === selectedObjId) ?? hoveredObj ?? null;
  const activeStep = exp?.scene.animations.steps[exp.scene.animations.currentStepIndex] ?? null;

  return (
    <section
      aria-label="M8.1 Interactive Visualization Engine"
      className="rounded-xl border border-slate-700 bg-slate-900/80 p-5 text-slate-100 shadow-lg space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            M8.1 — Interactive Visualization Engine (Semantic-Driven)
          </h2>
          <p className="text-xs text-slate-400">
            Consumes canonical M7.9/M7.10 semantic context · 15 Visualization Types · Real SHA-256 / Neural / Genetic Engines
          </p>
        </div>
        {exp && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              exp.validation.passed
                ? "bg-emerald-900/60 text-emerald-300 border border-emerald-600/50"
                : "bg-red-900/60 text-red-300 border border-red-600/50"
            }`}
          >
            Validation: {exp.validation.status} ({exp.computeDurationMs}ms{exp.cacheHit ? " · cached" : ""})
          </span>
        )}
      </div>

      {/* Topic Selector & Mandatory Demos */}
      <div className="flex flex-wrap items-center gap-2">
        {DEMO_PRESETS.map((p) => (
          <button
            key={p.topic}
            type="button"
            onClick={() => {
              setTopic(p.topic);
              void loadTopic(p.topic);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              topic === p.topic
                ? "bg-blue-600 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {p.label}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadTopic(topic);
          }}
          className="flex flex-1 min-w-[220px] gap-2"
        >
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Nhập chủ đề giáo dục..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy ? "Loading..." : "Visualize"}
          </button>
        </form>
      </div>

      {err && (
        <div className="rounded-lg border border-red-700 bg-red-950/60 px-3 py-2 text-xs text-red-200">
          {err}
        </div>
      )}

      {exp && (
        <>
          {/* Animation & Specialized Demo Controls */}
          <div className="flex flex-wrap items-center gap-2 border-y border-slate-800 py-2.5 text-xs">
            <button
              type="button"
              onClick={() => void sendCommand({ action: "step_prev" })}
              className="rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              Prev Step
            </button>
            <button
              type="button"
              onClick={() => void sendCommand({ action: exp.scene.animations.playing ? "pause" : "play" })}
              className="rounded bg-blue-700 px-3 py-1 font-medium hover:bg-blue-600"
            >
              {exp.scene.animations.playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => void sendCommand({ action: "step_next" })}
              className="rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              Next Step
            </button>
            <button
              type="button"
              onClick={() => void sendCommand({ action: "reset" })}
              className="rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() =>
                void sendCommand({ action: "zoom_pan", camera: { zoom: Number((exp.scene.camera.zoom + 0.15).toFixed(2)) } })
              }
              className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
            >
              Zoom +
            </button>
            <button
              type="button"
              onClick={() =>
                void sendCommand({ action: "zoom_pan", camera: { zoom: Number((exp.scene.camera.zoom - 0.15).toFixed(2)) } })
              }
              className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
            >
              Zoom -
            </button>

            {exp.semanticContext.normalizedConceptId === "bitcoin_proof_of_work" && (
              <button
                type="button"
                onClick={() => void sendCommand({ action: "mine_next_valid_nonce" })}
                className="ml-auto rounded bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-600"
              >
                Mine Next Valid Nonce (Real SHA-256)
              </button>
            )}
            {exp.semanticContext.normalizedConceptId === "genetic_algorithm" && (
              <button
                type="button"
                onClick={() => void sendCommand({ action: "run_next_generation" })}
                className="ml-auto rounded bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-600"
              >
                Evolve Next Generation
              </button>
            )}
          </div>

          {/* Interactive Parameters */}
          {exp.scene.parameters.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {exp.scene.parameters.map((p) => (
                <label
                  key={p.key}
                  className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                >
                  <span className="font-medium text-slate-200">
                    {p.label}: <strong className="text-blue-300">{String(p.value)}</strong>
                  </span>
                  {p.type === "select" && p.options ? (
                    <select
                      value={String(p.value)}
                      onChange={(e) =>
                        void sendCommand({ action: "update_parameter", parameterKey: p.key, parameterValue: e.target.value })
                      }
                      className="rounded bg-slate-800 px-2 py-1 text-white"
                    >
                      {p.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="range"
                      min={p.min ?? 0}
                      max={p.max ?? 100}
                      step={p.step ?? 1}
                      value={Number(p.value)}
                      onChange={(e) =>
                        void sendCommand({
                          action: "update_parameter",
                          parameterKey: p.key,
                          parameterValue: Number(e.target.value),
                        })
                      }
                      className="accent-blue-500"
                    />
                  )}
                  <span className="text-[11px] text-slate-400">{p.educationalPurpose}</span>
                </label>
              ))}
            </div>
          )}

          {/* Interactive SVG Scene Canvas */}
          <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2">
            <svg
              viewBox={`0 0 ${exp.scene.width} ${exp.scene.height}`}
              className="w-full max-h-[420px]"
              style={{ transform: `scale(${exp.scene.camera.zoom})`, transformOrigin: "top left" }}
            >
              <defs>
                <marker id="m81-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                  <path d="M0,0 L8,3 L0,6 Z" fill="#94a3b8" />
                </marker>
              </defs>

              {exp.scene.relationships.map((rel) => {
                const from = exp.scene.objects.find((o) => o.id === rel.fromObjectId);
                const to = exp.scene.objects.find((o) => o.id === rel.toObjectId);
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
                      markerEnd="url(#m81-arrow)"
                    />
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 6}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="11"
                    >
                      {rel.label}
                    </text>
                  </g>
                );
              })}

              {exp.scene.objects.map((obj) => (
                <g
                  key={obj.id}
                  onClick={() => {
                    setSelectedObjId(obj.id);
                    void sendCommand({ action: "inspect_object", objectId: obj.id });
                  }}
                  onMouseEnter={() => setHoveredObj(obj)}
                  onMouseLeave={() => setHoveredObj(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={obj.x}
                    y={obj.y}
                    width={obj.width}
                    height={obj.height}
                    rx={10}
                    fill={obj.color}
                    stroke={obj.highlighted || selectedObjId === obj.id ? "#facc15" : "#334155"}
                    strokeWidth={obj.highlighted || selectedObjId === obj.id ? 3 : 1.5}
                  />
                  <text x={obj.x + 12} y={obj.y + 30} fill="#ffffff" fontSize="14" fontWeight="600">
                    {obj.label}
                  </text>
                  {obj.subtitle && (
                    <text x={obj.x + 12} y={obj.y + 54} fill="#e2e8f0" fontSize="11">
                      {obj.subtitle}
                    </text>
                  )}
                  <text x={obj.x + 12} y={obj.y + obj.height - 14} fill="#bfdbfe" fontSize="10">
                    Concept: {obj.conceptRef}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {/* Step Explanation, Object Inspector & Before/After State */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-blue-300">
                Active Step ({exp.scene.animations.currentStepIndex + 1}/{exp.scene.animations.steps.length})
              </div>
              <div className="font-medium text-white">{activeStep?.title}</div>
              <p className="text-slate-300">{activeStep?.explanation}</p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-amber-300">Object Inspector (Click / Hover)</div>
              {inspectedObj ? (
                <>
                  <div className="font-medium text-white">{inspectedObj.label}</div>
                  <p className="text-slate-300">{inspectedObj.explanation}</p>
                  <pre className="mt-1 overflow-x-auto rounded bg-slate-900 p-1.5 text-[10px] text-slate-300">
                    {JSON.stringify(inspectedObj.properties, null, 2)}
                  </pre>
                </>
              ) : (
                <p className="text-slate-400">Click or hover any object to inspect its mechanism.</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-emerald-300">Semantic Validation & Before/After</div>
              <p className="text-slate-300">{exp.validation.summary}</p>
              <div className="text-[11px] text-slate-400">
                Domain: <strong>{exp.semanticContext.primaryDomain}</strong> · Type:{" "}
                <strong>{exp.semanticContext.visualizationType}</strong>
              </div>
              {exp.scene.beforeSnapshot && exp.scene.afterSnapshot && (
                <div className="mt-1 grid grid-cols-2 gap-1 text-[10px]">
                  <pre className="rounded bg-slate-900 p-1 text-slate-400">
                    Before: {JSON.stringify(exp.scene.beforeSnapshot)}
                  </pre>
                  <pre className="rounded bg-slate-900 p-1 text-emerald-300">
                    After: {JSON.stringify(exp.scene.afterSnapshot)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
