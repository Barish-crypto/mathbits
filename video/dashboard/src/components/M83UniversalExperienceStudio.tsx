"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { buildSafeSvgDataUrl } from "@/lib/svgSafeDataUrl";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface CameraPreset {
  id: string;
  label: string;
  description: string;
}

interface SpatialObject {
  id: string;
  objectType: string;
  domain: string;
  conceptId: string;
  label: string;
  subtitle?: string;
  highlighted?: boolean;
  properties: Record<string, string | number | boolean>;
  educationalExplanation: string;
}

interface UniversalScene {
  experienceId: string;
  topic: string;
  conceptId: string;
  primaryDomain: string;
  activeRenderer: "2d" | "3d";
  fallbackActive: boolean;
  fallbackReason?: string;
  modeDecision: {
    recommendedMode: string;
    defaultActiveRenderer: string;
    rationale: string[];
  };
  camera: {
    projection: "perspective" | "orthographic";
    orbitAzimuthDeg: number;
    orbitElevationDeg: number;
    orbitDistance: number;
    sectionClipY: number | null;
    presets: CameraPreset[];
  };
  playback: {
    playing: boolean;
    currentTimeMs: number;
    speed: number;
    explodedFactor: number;
    reducedMotion: boolean;
  };
  objects: SpatialObject[];
  annotations: Array<{ id: string; text: string; conceptId: string }>;
  simulationOutputs?: Record<string, string | number | boolean>;
  scaleDisclaimer?: string;
  validation: {
    passed: boolean;
    status: string;
    summary: string;
  };
  performance: {
    buildMs: number;
    objectCount: number;
    connectionCount: number;
  };
}

interface RenderedArtifact {
  format: "svg" | "png";
  svg?: string;
  pngBase64?: string;
  trianglesRasterized?: number;
  durationMs: number;
}

const EXPERIENCE_PRESETS = [
  { id: "btc", label: "A. Bitcoin Mining (2D Flow / 3D Chain)", topic: "Thuật toán Bitcoin", prefer3D: false },
  { id: "nn", label: "B. Neural Network (3D Layered)", topic: "Mạng nơ-ron nhân tạo", prefer3D: true },
  { id: "dna", label: "C. DNA Structure (3D Double Helix)", topic: "DNA Structure Double Helix", prefer3D: true },
  { id: "solar", label: "D. Solar System (3D Orbital)", topic: "Solar System Planetary Orbits", prefer3D: true },
];

function detectWebGlSupport(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function M83UniversalExperienceStudio() {
  const [activeTopic, setActiveTopic] = useState("DNA Structure Double Helix");
  const [scene, setScene] = useState<UniversalScene | null>(null);
  const [artifact, setArtifact] = useState<RenderedArtifact | null>(null);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [webglOk, setWebglOk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const latestExpIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchRender = useCallback(async (expId: string, renderer: "2d" | "3d") => {
    const fmt = renderer === "3d" ? "png" : "svg";
    const res = await fetch(`/api/v1/experiences/${expId}/render?format=${fmt}`, { cache: "no-store" });
    const { ok, data } = await parseFetchJson<{ data?: RenderedArtifact }>(res);
    if (ok && data?.data) {
      setArtifact(data.data);
    }
  }, []);

  const loadExperience = useCallback(
    async (topic: string, prefer3D: boolean, forceWebGl?: boolean) => {
      setBusy(true);
      setErr(null);
      try {
        if (latestExpIdRef.current) {
          void fetch(`/api/v1/experiences/${latestExpIdRef.current}`, { method: "DELETE" });
        }
        const reducedMotion =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

        const res = await fetch("/api/v1/experiences/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic,
            prefer3D,
            webglAvailable: forceWebGl ?? detectWebGlSupport(),
            reducedMotion,
            width: 720,
            height: 400,
          }),
        });
        const { ok, status, data } = await parseFetchJson<{
          data?: UniversalScene;
          error?: { message?: string };
        }>(res);
        if (!ok || !data?.data) {
          setErr(data?.error?.message || `HTTP ${status}`);
          return;
        }
        latestExpIdRef.current = data.data.experienceId;
        setScene(data.data);
        setSelectedObjId(data.data.objects[0]?.id ?? null);
        await fetchRender(data.data.experienceId, data.data.activeRenderer);
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [fetchRender]
  );

  const sendControl = useCallback(
    async (cmd: Record<string, unknown>) => {
      if (!scene) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/v1/experiences/${scene.experienceId}/control`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cmd),
        });
        const { ok, data } = await parseFetchJson<{ data?: UniversalScene }>(res);
        if (ok && data?.data) {
          setScene(data.data);
          await fetchRender(data.data.experienceId, data.data.activeRenderer);
        }
      } finally {
        setBusy(false);
      }
    },
    [scene, fetchRender]
  );

  useEffect(() => {
    const supported = detectWebGlSupport();
    setWebglOk(supported);
    void loadExperience("DNA Structure Double Helix", true, supported);
    return () => {
      if (latestExpIdRef.current) {
        void fetch(`/api/v1/experiences/${latestExpIdRef.current}`, { method: "DELETE" });
      }
    };
  }, [loadExperience]);

  useEffect(() => {
    if (!scene?.playback.playing || scene.playback.reducedMotion) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      void sendControl({ action: "step", stepMs: 450 });
    }, 650);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [scene?.playback.playing, scene?.playback.reducedMotion, sendControl]);

  const selectedObj = scene?.objects.find((o) => o.id === selectedObjId) ?? scene?.objects[0] ?? null;

  return (
    <section className="bg-slate-900/95 border border-cyan-500/40 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div>
          <span className="inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
            M8.3 · Universal 2D/3D Experience Engine
          </span>
          <h2 className="text-2xl font-bold text-white mt-1">
            Semantic-Driven Spatial 2D / 3D Explorer
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically selects 2D vs 3D from educational semantics, synchronizes live with M8.2 simulations, and supports orbit/pan/zoom/presets/section-clip/exploded views + graceful 2D fallback.
          </p>
        </div>
        {scene && (
          <div className="text-xs font-mono px-3 py-1.5 rounded-lg border bg-emerald-950/60 border-emerald-500/40 text-emerald-300">
            {scene.validation.status} · Mode: {scene.activeRenderer.toUpperCase()} · {artifact?.durationMs ?? 0}ms
            {artifact?.trianglesRasterized ? ` · ${artifact.trianglesRasterized} tris` : ""}
          </div>
        )}
      </div>

      {/* 4 Required Demonstrations */}
      <div className="flex flex-wrap gap-2">
        {EXPERIENCE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={busy}
            onClick={() => {
              setActiveTopic(p.topic);
              void loadExperience(p.topic, p.prefer3D, webglOk);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              activeTopic === p.topic
                ? "bg-cyan-600 border-cyan-400 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {err && <div className="bg-red-950/60 border border-red-600 rounded-lg p-3 text-xs text-red-200">{err}</div>}

      {scene && (
        <>
          {/* Mode Decision Rationale + Scale Disclaimer */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-cyan-300 font-semibold">
              <span>Auto Decision: {scene.modeDecision.recommendedMode.toUpperCase()}</span>
              <span>·</span>
              <span>Active Renderer: {scene.activeRenderer.toUpperCase()}</span>
              <span>·</span>
              <span>WebGL: {webglOk ? "Supported" : "Fallback to 2D"}</span>
              {scene.fallbackActive && <span className="text-amber-300">({scene.fallbackReason})</span>}
            </div>
            <div className="text-slate-400">{scene.modeDecision.rationale.join(" ")}</div>
            {scene.scaleDisclaimer && (
              <div className="text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded px-2 py-1 mt-1">
                <strong>Scale / Model Notice:</strong> {scene.scaleDisclaimer}
              </div>
            )}
          </div>

          {/* Camera, Renderer & Playback Toolbar */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs">
            <button
              type="button"
              onClick={() => void sendControl({ action: scene.playback.playing ? "pause" : "play" })}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              {scene.playback.playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => void sendControl({ action: "step", stepMs: 600 })}
              className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600 text-white"
            >
              Step Anim →
            </button>
            {scene.simulationOutputs && (
              <button
                type="button"
                onClick={() => void sendControl({ action: "sync_simulation_step", simSteps: 1 })}
                className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              >
                Step Live M8.2 Sim
              </button>
            )}
            <button
              type="button"
              onClick={() => void sendControl({ action: "orbit", deltaAzimuthDeg: 25 })}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            >
              Orbit +25°
            </button>
            <button
              type="button"
              onClick={() => void sendControl({ action: "zoom", zoomFactor: 0.85 })}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            >
              Zoom In
            </button>
            <button
              type="button"
              onClick={() => void sendControl({ action: "zoom", zoomFactor: 1.18 })}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            >
              Zoom Out
            </button>
            <button
              type="button"
              onClick={() =>
                void sendControl({
                  action: "set_projection",
                  projection: scene.camera.projection === "perspective" ? "orthographic" : "perspective",
                })
              }
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            >
              Proj: {scene.camera.projection}
            </button>
            <button
              type="button"
              onClick={() =>
                void sendControl({
                  action: "set_renderer",
                  renderer: scene.activeRenderer === "3d" ? "2d" : "3d",
                })
              }
              className="px-2.5 py-1 rounded bg-cyan-800 hover:bg-cyan-700 text-white"
            >
              Switch to {scene.activeRenderer === "3d" ? "2D" : "3D"}
            </button>
            <button
              type="button"
              onClick={() => void sendControl({ action: "trigger_2d_fallback" })}
              className="px-2.5 py-1 rounded bg-amber-900/70 hover:bg-amber-800 text-amber-100 border border-amber-600/40"
            >
              Test 2D Fallback
            </button>
            <button
              type="button"
              onClick={() => void sendControl({ action: "reset" })}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200"
            >
              Reset
            </button>
          </div>

          <div className="grid lg:grid-cols-12 gap-4">
            {/* Viewport */}
            <div className="lg:col-span-8 space-y-2">
              <div
                className="relative bg-slate-950 border border-slate-800 rounded-xl overflow-hidden cursor-grab active:cursor-grabbing select-none"
                onMouseDown={(e) => {
                  dragStartRef.current = { x: e.clientX, y: e.clientY };
                }}
                onMouseUp={(e) => {
                  if (!dragStartRef.current) return;
                  const dx = e.clientX - dragStartRef.current.x;
                  const dy = e.clientY - dragStartRef.current.y;
                  dragStartRef.current = null;
                  if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
                    void sendControl({
                      action: "orbit",
                      deltaAzimuthDeg: Math.round(dx * 0.45),
                      deltaElevationDeg: Math.round(-dy * 0.3),
                    });
                  }
                }}
              >
                {artifact?.format === "png" && artifact.pngBase64 ? (
                  <img
                    src={`data:image/png;base64,${artifact.pngBase64}`}
                    alt={scene.topic}
                    className="w-full h-[380px] object-contain bg-slate-950"
                    draggable={false}
                  />
                ) : artifact?.svg && buildSafeSvgDataUrl(artifact.svg) ? (
                  <img
                    src={buildSafeSvgDataUrl(artifact.svg) ?? undefined}
                    alt={scene.topic}
                    className="w-full h-[380px] object-contain bg-slate-950"
                    draggable={false}
                  />
                ) : (
                  <div className="h-[380px] flex items-center justify-center text-slate-500 text-xs">
                    Rendering spatial scene…
                  </div>
                )}
                <div className="absolute bottom-2 left-2 text-[10px] bg-slate-950/80 border border-slate-700 rounded px-2 py-0.5 text-slate-300">
                  Drag viewport to orbit · Az {scene.camera.orbitAzimuthDeg}° · El {scene.camera.orbitElevationDeg}° · Dist {scene.camera.orbitDistance}
                </div>
              </div>

              {/* Camera Presets + Exploded + Section Clip Sliders */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {scene.camera.presets.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => void sendControl({ action: "apply_preset", presetId: pr.id })}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
                    title={pr.description}
                  >
                    View: {pr.label}
                  </button>
                ))}
                <label className="flex items-center gap-1.5 text-slate-300 ml-auto">
                  <span>Explode:</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={scene.playback.explodedFactor}
                    onChange={(e) =>
                      void sendControl({ action: "set_exploded", explodedFactor: Number(e.target.value) })
                    }
                    className="w-20 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-300">
                  <span>Speed:</span>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.25}
                    value={scene.playback.speed}
                    onChange={(e) => void sendControl({ action: "set_speed", speed: Number(e.target.value) })}
                    className="w-16 accent-cyan-400"
                  />
                  <span className="font-mono">{scene.playback.speed}x</span>
                </label>
              </div>
            </div>

            {/* Spatial Object Inspector */}
            <div className="lg:col-span-4 space-y-3">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Spatial Objects ({scene.objects.length})
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {scene.objects.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setSelectedObjId(o.id);
                        void sendControl({ action: "focus_object", objectId: o.id });
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs border transition ${
                        selectedObj?.id === o.id
                          ? "bg-cyan-950/70 border-cyan-500 text-white"
                          : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      <div className="font-semibold">{o.label}</div>
                      <div className="text-[10px] text-slate-400">{o.conceptId} · {o.objectType}</div>
                    </button>
                  ))}
                </div>
              </div>

              {selectedObj && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-white">{selectedObj.label}</div>
                  <div className="text-[11px] text-cyan-300">Concept: {selectedObj.conceptId}</div>
                  <div className="text-slate-300">{selectedObj.educationalExplanation}</div>
                  <div className="pt-1 border-t border-slate-800 space-y-0.5 font-mono text-[10px] text-slate-400">
                    {Object.entries(selectedObj.properties).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span>{k}</span>
                        <span className="text-slate-200">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
