"use client";

import { useEffect, useRef, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface SceneItem {
  sceneId: string;
  order: number;
  title: string;
  purpose: string;
  learningObjectiveId: string;
  conceptsCovered: string[];
  executionPolicy: string;
  durationSec: number;
  layout: string;
  visualComposition: {
    renderMode: string;
    visualizationType: string;
    primaryVisualElement: string;
    linkedToRealModel: boolean;
    spatial3DSummary?: { mode: string; rationale: string };
  };
  narrationSegments: Array<{ segmentId: string; text: string; audioStatus: string; providerName: string }>;
  subtitleCues: Array<{ cueId: string; text: string; startSec: number; endSec: number }>;
  interactionPoints: Array<{ interactionId: string; label: string; modelId: string; parameterIds: string[] }>;
}

interface ControllerSess {
  sessionId: string;
  modelId: string;
  parameters: Array<{
    id: string;
    displayName: string;
    dataType: string;
    currentValue: unknown;
    min?: number;
    max?: number;
    step?: number;
    unit: string;
    options?: string[];
  }>;
  currentValues: Record<string, unknown>;
  outputs: Record<string, unknown>;
  visualization: {
    points?: Array<{ x: number; y: number }>;
    nodes?: Array<{ id: string; label: string; value?: unknown }>;
    xLabel?: string;
    yLabel?: string;
  } | null;
}

interface ComposedExperience {
  experienceId: string;
  title: string;
  description: string;
  topic: string;
  domain: string;
  templateId: string;
  scenes: SceneItem[];
  timeline: {
    playbackState: string;
    currentSceneIndex: number;
    currentSceneId: string;
    currentTimeSec: number;
    totalEstimatedDurationSec: number;
    playbackSpeed: number;
    waitingForUserInteraction: boolean;
  };
  audioTracks: Array<{
    trackId: string;
    label: string;
    volume: number;
    muted: boolean;
    providerStatus: string;
  }>;
  controllerSessions: Record<string, ControllerSess>;
  activeControllerSessionId: string | null;
  failures: Array<{ failureId: string; subsystem: string; message: string; fallbackApplied: string }>;
  validation: {
    valid: boolean;
    conceptCoverageRatio: number;
    issues: Array<{ code: string; severity: string; message: string }>;
    subtitleChecks: { totalCues: number; overlappingCues: number; overflowingCues: number };
    masteryHonestyNotice: string;
  };
}

const DEMO_TOPICS = [
  "Bitcoin Proof of Work",
  "Neural Network Forward Propagation",
  "A* Pathfinding",
  "Physics Projectile Motion",
  "DNA Replication",
];

export function M87MultiModalExperienceComposer() {
  const [topic, setTopic] = useState("Bitcoin Proof of Work");
  const [exp, setExp] = useState<ComposedExperience | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expIdRef = useRef<string | null>(null);

  const composeTopic = async (targetTopic: string) => {
    setBusy(true);
    setError(null);
    try {
      if (expIdRef.current) {
        void fetch(`/api/v1/composer/experiences/${expIdRef.current}`, { method: "DELETE" });
      }
      const res = await fetch("/api/v1/composer/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: targetTopic, audienceLevel: "intermediate" }),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: ComposedExperience; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      expIdRef.current = parsed.data.data.experienceId;
      setExp(parsed.data.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void composeTopic("Bitcoin Proof of Work");
    return () => {
      if (expIdRef.current) {
        void fetch(`/api/v1/composer/experiences/${expIdRef.current}`, { method: "DELETE" });
      }
    };
  }, []);

  const sendTimeline = async (payload: Record<string, unknown>) => {
    if (!exp) return;
    setError(null);
    const res = await fetch(`/api/v1/composer/experiences/${exp.experienceId}/timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const parsed = await parseFetchJson<{ success?: boolean; data?: ComposedExperience; error?: { message?: string } }>(res);
    if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
      setError(parsed.data?.error?.message || "Timeline action failed");
      return;
    }
    setExp(parsed.data.data);
  };

  const sendInteract = async (payload: Record<string, unknown>) => {
    if (!exp) return;
    setError(null);
    const res = await fetch(`/api/v1/composer/experiences/${exp.experienceId}/interact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const parsed = await parseFetchJson<{ success?: boolean; data?: ComposedExperience; error?: { message?: string } }>(res);
    if (!parsed.ok || !parsed.data?.success || !parsed.data.data) {
      setError(parsed.data?.error?.message || "Interaction failed");
      return;
    }
    setExp(parsed.data.data);
  };

  const reorderScene = async (index: number, dir: -1 | 1) => {
    if (!exp) return;
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= exp.scenes.length) return;
    const ids = exp.scenes.map((s) => s.sceneId);
    const tmp = ids[index]!;
    ids[index] = ids[nextIdx]!;
    ids[nextIdx] = tmp;
    const res = await fetch(`/api/v1/composer/experiences/${exp.experienceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorderSceneIds: ids }),
    });
    const parsed = await parseFetchJson<{ success?: boolean; data?: ComposedExperience; error?: { message?: string } }>(res);
    if (parsed.ok && parsed.data?.data) setExp(parsed.data.data);
  };

  const activeScene = exp?.scenes[exp.timeline.currentSceneIndex] ?? null;
  const activeSession =
    exp && exp.activeControllerSessionId ? exp.controllerSessions[exp.activeControllerSessionId] ?? null : null;

  return (
    <section className="bg-gray-900/90 border border-cyan-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-wider text-cyan-400 font-semibold">
            M8.7 · Multi-Modal Experience Composer (Semantic + 2D/3D + M8.6 Live Models + Timeline + Subtitles)
          </span>
          <h2 className="text-2xl font-bold mt-1">One-Click Multi-Modal Experience Studio</h2>
        </div>
        {exp && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className={`px-2.5 py-1 rounded border ${exp.validation.valid ? "bg-emerald-950 border-emerald-700 text-emerald-300" : "bg-red-950 border-red-700 text-red-300"}`}>
              Validation: {exp.validation.valid ? "VALID" : "ISSUES"} · Coverage {Math.round(exp.validation.conceptCoverageRatio * 100)}%
            </span>
            <span className="px-2.5 py-1 rounded bg-gray-800 border border-gray-700 text-gray-300">
              Template: {exp.templateId}
            </span>
          </div>
        )}
      </div>

      {/* One-Click Topic Compose Bar */}
      <div className="flex flex-wrap gap-2 items-center">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Enter any educational topic (e.g. Bitcoin Proof of Work, Neural Network, Physics Projectile Motion)..."
          className="flex-1 min-w-[260px] bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || topic.trim().length < 2}
          onClick={() => composeTopic(topic)}
          className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold disabled:opacity-50"
        >
          {busy ? "Composing..." : "One-Click Compose"}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        {DEMO_TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTopic(t);
              void composeTopic(t);
            }}
            className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300"
          >
            {t}
          </button>
        ))}
      </div>

      {error && <div className="text-xs text-red-300 bg-red-950/50 border border-red-700 rounded px-3 py-2">{error}</div>}

      {exp && activeScene && (
        <>
          {/* Unified Multi-Modal Timeline Bar */}
          <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => sendTimeline({ action: "play" })} className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600">Play</button>
                <button type="button" onClick={() => sendTimeline({ action: "pause" })} className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-600">Pause</button>
                <button type="button" onClick={() => sendTimeline({ action: "resume" })} className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600">Resume</button>
                <button type="button" onClick={() => sendTimeline({ action: "stop" })} className="px-2.5 py-1 rounded bg-red-800 hover:bg-red-700">Stop</button>
                <button type="button" onClick={() => sendTimeline({ action: "prev_scene" })} className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700">Prev Scene</button>
                <button type="button" onClick={() => sendTimeline({ action: "next_scene" })} className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700">Next Scene</button>
                <button type="button" onClick={() => sendTimeline({ action: "restart_scene" })} className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700">Restart Scene</button>
              </div>
              <div className="text-cyan-300 font-mono">
                {exp.timeline.playbackState} · Scene {exp.timeline.currentSceneIndex + 1}/{exp.scenes.length} · {exp.timeline.currentTimeSec}s / {exp.timeline.totalEstimatedDurationSec}s
                {exp.timeline.waitingForUserInteraction && " · WAITING FOR USER INTERACTION"}
              </div>
            </div>
            <input
              type="range"
              aria-label="Timeline Scrub"
              min={0}
              max={exp.timeline.totalEstimatedDurationSec}
              step={0.5}
              value={exp.timeline.currentTimeSec}
              onChange={(e) => sendTimeline({ action: "seek", timeSec: Number(e.target.value) })}
              className="w-full accent-cyan-500"
            />
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            {/* Scene Navigator & Reorder Editor */}
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl p-3 space-y-2 text-xs">
              <div className="font-semibold text-cyan-300 uppercase">Scenes ({exp.scenes.length})</div>
              {exp.scenes.map((sc, idx) => (
                <div
                  key={sc.sceneId}
                  className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                    idx === exp.timeline.currentSceneIndex
                      ? "bg-cyan-950/60 border-cyan-600"
                      : "bg-gray-900 border-gray-800"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => sendTimeline({ action: "goto_scene", sceneIndex: idx })}
                    className="text-left flex-1"
                  >
                    <div className="font-semibold text-gray-100">{sc.title}</div>
                    <div className="text-[11px] text-gray-400">
                      {sc.executionPolicy} · {sc.durationSec}s · {sc.visualComposition.renderMode.toUpperCase()}
                    </div>
                  </button>
                  <div className="flex flex-col gap-0.5">
                    <button type="button" onClick={() => reorderScene(idx, -1)} className="px-1.5 bg-gray-800 rounded text-[10px]">↑</button>
                    <button type="button" onClick={() => reorderScene(idx, 1)} className="px-1.5 bg-gray-800 rounded text-[10px]">↓</button>
                  </div>
                </div>
              ))}
            </div>

            {/* Active Multi-Modal Scene Stage + Live Model Interaction */}
            <div className="lg:col-span-2 space-y-3 text-xs">
              <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-white">{activeScene.title}</h3>
                  <span className="px-2 py-0.5 rounded bg-gray-800 text-cyan-300">{activeScene.layout}</span>
                </div>
                <p className="text-gray-300">{activeScene.purpose}</p>
                <div className="text-[11px] text-purple-300">
                  Visual: {activeScene.visualComposition.primaryVisualElement} · Mode: {activeScene.visualComposition.renderMode}
                </div>

                {/* Synchronized Narration & Subtitle Cue Box */}
                {activeScene.narrationSegments[0] && (
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-2.5 space-y-1">
                    <div className="flex justify-between text-[11px] text-amber-300">
                      <span>Narration ({activeScene.narrationSegments[0].audioStatus})</span>
                      <span>Subtitles: {activeScene.subtitleCues.length} synced cues</span>
                    </div>
                    <p className="text-gray-200">{activeScene.narrationSegments[0].text}</p>
                  </div>
                )}

                {/* Audio Tracks Mute/Volume Controls */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {exp.audioTracks.map((tr) => (
                    <button
                      key={tr.trackId}
                      type="button"
                      onClick={() => sendInteract({ audioTrackId: tr.trackId, muted: !tr.muted })}
                      className={`px-2 py-1 rounded border text-[11px] ${
                        tr.muted ? "bg-gray-900 border-gray-700 text-gray-500" : "bg-cyan-950/60 border-cyan-700 text-cyan-200"
                      }`}
                    >
                      {tr.label}: {tr.muted ? "MUTED" : `${Math.round(tr.volume * 100)}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Real M8.6 Live Parameter Controls & Synced Outputs */}
              {activeSession && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-cyan-300">Live Model Controls ({activeSession.modelId})</span>
                      <button
                        type="button"
                        onClick={() => sendInteract({ controlAction: "step_forward" })}
                        className="px-2 py-0.5 rounded bg-emerald-800 hover:bg-emerald-700"
                      >
                        Step
                      </button>
                    </div>
                    {activeSession.parameters.slice(0, 5).map((p) => (
                      <div key={p.id} className="space-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-gray-300">{p.displayName}</span>
                          <span className="font-mono text-cyan-300">{String(activeSession.currentValues[p.id])} {p.unit}</span>
                        </div>
                        {p.dataType === "number" || p.dataType === "integer" ? (
                          <input
                            type="range"
                            min={p.min ?? 0}
                            max={p.max ?? 100}
                            step={p.step ?? 1}
                            value={Number(activeSession.currentValues[p.id] ?? 0)}
                            onChange={(e) => sendInteract({ parameters: { [p.id]: Number(e.target.value) } })}
                            className="w-full accent-cyan-500"
                          />
                        ) : (
                          <input
                            type="text"
                            value={String(activeSession.currentValues[p.id] ?? "")}
                            onChange={(e) => sendInteract({ parameters: { [p.id]: e.target.value } })}
                            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 font-mono"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-3 space-y-1.5">
                    <div className="font-semibold text-emerald-300">Real Computed Model State</div>
                    {Object.entries(activeSession.outputs).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-gray-400">{k}:</span>
                        <span className="font-mono text-emerald-200 truncate max-w-[180px]">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {exp.failures.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-700 rounded-lg p-2.5 text-[11px] text-amber-200">
                  Subsystem fallbacks active: {exp.failures.map((f) => `${f.subsystem}: ${f.message}`).join(" | ")}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
