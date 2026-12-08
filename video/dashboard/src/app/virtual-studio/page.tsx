"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatFfprobeDuration,
  formatFovDeg,
  formatShotTimeRange,
  formatSpendUsd,
  honestyBadgeClass,
  parseProduceHonesty,
  type VirtualStudioHonestyView,
} from "@/lib/virtualStudioHonesty";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { drawSceneViewport, type CameraState } from "@/lib/vpMath";

type CameraPlan = {
  version: string;
  mode: string;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  source?: string;
  shots: Array<{
    id: string;
    startSec: number;
    endSec: number;
    subject?: string;
    mood?: string;
    camera: { move: string; fovDeg: number };
  }>;
};

type ProduceResult = {
  jobId: string;
  outputPath: string;
  mode: string;
  durationSec: number;
  ffprobeDurationSec?: number;
  frameCount: number;
  plan: CameraPlan;
  providerHints: string[];
  mappedAgent: string;
  spentCents: number;
};

type SceneObject = {
  id: string;
  name: string;
  kind: string;
  visible: boolean;
  color: [number, number, number];
  transform: {
    position: { x: number; y: number; z: number };
    rotationDeg: { x: number; y: number; z: number };
    scale: { x: number; y: number; z: number };
  };
  size: { x: number; y: number; z: number };
};

type SceneLight = {
  id: string;
  name: string;
  kind: string;
  intensity: number;
  enabled: boolean;
  color: [number, number, number];
};

type VirtualScene = {
  version: string;
  id: string;
  name: string;
  mode: "2.5d" | "true3d";
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  ambient: [number, number, number];
  objects: SceneObject[];
  lights: SceneLight[];
  cameras: Array<{ id: string; name: string; active: boolean; state: CameraState }>;
  meta?: { honesty?: { notes?: string[]; offlineRender?: string; gpuOffline?: string }; source?: string };
};

type StatusBoard = {
  milestone: string;
  modules: string[];
  engines?: string[];
  agentCount: number;
  agentMap: Record<string, string>;
  outputs: Array<{ jobId: string; outputPath: string; mtimeMs: number }>;
  scenes?: Array<{ id: string; name: string; mode: string; updatedAt: string }>;
  hardware?: {
    cpuModel: string;
    totalMemGiB: number;
    gpu: { name: string | null; vramMiB: number | null; provenForOfflineRender: boolean };
    caps: Record<string, unknown>;
  };
  honesty?: Record<string, string>;
};

export default function VirtualStudioPage() {
  const [topic, setTopic] = useState("AI cinematic world demo");
  const [mode, setMode] = useState<"2.5d" | "true3d">("true3d");
  const [durationSec, setDurationSec] = useState(4);
  const [plan, setPlan] = useState<CameraPlan | null>(null);
  const [result, setResult] = useState<ProduceResult | null>(null);
  const [honesty, setHonesty] = useState<VirtualStudioHonestyView | null>(null);
  const [status, setStatus] = useState<StatusBoard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);
  const [scene, setScene] = useState<VirtualScene | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scrub, setScrub] = useState(0);
  const [panelNote, setPanelNote] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const videoSrc = previewJobId
    ? `/api/virtual-studio/video/${encodeURIComponent(previewJobId)}`
    : null;

  const activeCam: CameraState = scene?.cameras.find((c) => c.active)?.state || {
    position: { x: 0, y: 1.2, z: 4 },
    lookAt: { x: 0, y: 1, z: 0 },
    fovDeg: 45,
  };

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/virtual-studio/status", { cache: "no-store" });
      const { ok, status: httpStatus, data } = await parseFetchJson<StatusBoard & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${httpStatus}`);
      setStatus(data as StatusBoard);
      setError("");
    } catch (e) {
      setStatus(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawSceneViewport(ctx, canvas.width, canvas.height, activeCam, scene.objects, scene.ambient);
  }, [scene, activeCam, scrub]);

  const patchScene = (next: VirtualScene) => {
    setScene(next);
  };

  const persistScene = async (next: VirtualScene) => {
    const res = await fetch("/api/virtual-studio/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scene: next }),
    });
    const { ok, data } = await parseFetchJson<{ scene?: VirtualScene; error?: string }>(res);
    if (!ok || !data.scene) throw new Error(data.error || "save failed");
    setScene(data.scene);
    await refreshStatus();
    return data.scene;
  };

  const createScene = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/virtual-studio/scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, mode, durationSec }),
      });
      const { ok, data } = await parseFetchJson<{ scene?: VirtualScene; error?: string }>(res);
      if (!ok || !data.scene) throw new Error(data.error || "create failed");
      setScene(data.scene);
      setSelectedId(data.scene.objects[0]?.id || null);
      setPanelNote("Scene created + saved (reopen via list).");
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const loadScene = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/virtual-studio/scene/${encodeURIComponent(id)}`);
      const { ok, data } = await parseFetchJson<{ scene?: VirtualScene; error?: string }>(res);
      if (!ok || !data.scene) throw new Error(data.error || "load failed");
      setScene(data.scene);
      setSelectedId(data.scene.objects[0]?.id || null);
      setPanelNote(`Reopened scene ${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runPromptToWorld = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/virtual-studio/prompt-to-world", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: topic, mode, durationSec, mock: true }),
      });
      const { ok, data } = await parseFetchJson<{ scene?: VirtualScene; error?: string; hints?: string[] }>(
        res
      );
      if (!ok || !data.scene) throw new Error(data.error || "prompt-to-world failed");
      setScene(data.scene);
      setPanelNote(`Prompt→world via M17.1 · hints=${(data.hints || []).length}`);
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runStoryboard = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/virtual-studio/storyboard-to-scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          mode,
          beats: [
            { title: "Hook", description: "dolly in", durationSec: 2 },
            { title: "Value", description: "orbit", durationSec: 2 },
            { title: "CTA", description: "crane up", durationSec: 2 },
          ],
        }),
      });
      const { ok, data } = await parseFetchJson<{ scenes?: VirtualScene[]; error?: string }>(res);
      if (!ok || !data.scenes?.length) throw new Error(data.error || "storyboard failed");
      setScene(data.scenes[0]);
      setPanelNote(`Storyboard→${data.scenes.length} scenes (showing first)`);
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const renderSceneOffline = async () => {
    if (!scene) return;
    setBusy(true);
    setError("");
    setHonesty(null);
    try {
      const saved = await persistScene(scene);
      const res = await fetch(`/api/virtual-studio/scene/${encodeURIComponent(saved.id)}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene: saved }),
      });
      const { ok, data } = await parseFetchJson<Record<string, unknown>>(res);
      const view = parseProduceHonesty(data, ok);
      setHonesty(view);
      if (!view.ok) {
        setError(view.summary);
        return;
      }
      if (typeof data.jobId === "string") setPreviewJobId(data.jobId);
      setPanelNote(
        `Offline CPU render · frames=${String(data.frameCount)} · gpu=${String(data.gpuOffline || "unimplemented")}`
      );
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runPlan = async () => {
    setBusy(true);
    setError("");
    setPlan(null);
    try {
      const res = await fetch("/api/virtual-studio/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, mode, durationSec, useFreeLlm: true }),
      });
      const { ok, status: httpStatus, data } = await parseFetchJson<{ plan?: CameraPlan; error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${httpStatus}`);
      setPlan(data.plan as CameraPlan);
    } catch (e) {
      setPlan(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runProduce = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    setHonesty(null);
    setPreviewJobId(null);
    try {
      const res = await fetch("/api/virtual-studio/produce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, mode, durationSec, useFreeLlm: true }),
      });
      const { ok, data } = await parseFetchJson<Record<string, unknown>>(res);
      const view = parseProduceHonesty(data, ok);
      setHonesty(view);
      if (!view.ok) {
        setError(view.summary);
        setResult(null);
        setPreviewJobId(null);
        return;
      }
      setResult(data as unknown as ProduceResult);
      if (typeof data.jobId === "string" && data.jobId) setPreviewJobId(data.jobId);
      if (data.plan) setPlan(data.plan as CameraPlan);
      await refreshStatus();
    } catch (e) {
      setPreviewJobId(null);
      setHonesty(
        parseProduceHonesty(
          { ok: false, status: "failed", error: e instanceof Error ? e.message : String(e) },
          false
        )
      );
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const setFov = (fovDeg: number) => {
    if (!scene) return;
    const cameras = scene.cameras.map((c) =>
      c.active ? { ...c, state: { ...c.state, fovDeg } } : c
    );
    patchScene({ ...scene, cameras });
  };

  const setLightIntensity = (id: string, intensity: number) => {
    if (!scene) return;
    const lights = scene.lights.map((l) => (l.id === id ? { ...l, intensity } : l));
    patchScene({ ...scene, lights });
  };

  const nudgeSelected = (axis: "x" | "y" | "z", delta: number) => {
    if (!scene || !selectedId) return;
    const objects = scene.objects.map((o) => {
      if (o.id !== selectedId) return o;
      return {
        ...o,
        transform: {
          ...o.transform,
          position: { ...o.transform.position, [axis]: o.transform.position[axis] + delta },
        },
      };
    });
    patchScene({ ...scene, objects });
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.2em] text-teal-400/80">M19</p>
        <h1 className="text-3xl font-semibold text-white">Virtual Studio</h1>
        <p className="text-gray-400 max-w-3xl">
          Cinematic world engine: structured scene save/reopen, real camera projection viewport,
          lighting + transforms that affect offline CPU raster. GPU offline ={" "}
          <span className="text-amber-300">UNIMPLEMENTED</span> unless proven. 9 pipeline agents · $0.
        </p>
      </header>

      {status?.hardware && (
        <div className="rounded-lg border border-gray-700 bg-gray-900/60 px-4 py-3 text-xs text-gray-300">
          Host: {status.hardware.cpuModel} · ~{status.hardware.totalMemGiB} GiB · GPU{" "}
          {status.hardware.gpu.name || "?"} ({status.hardware.gpu.vramMiB ?? "?"} MiB) · offline=
          {String(status.honesty?.offlineRenderer || "cpu_software")} · gpuOffline=
          {String(status.honesty?.gpuOffline || "unimplemented")}
        </div>
      )}

      {honesty && (
        <div
          className={`rounded-lg border px-4 py-3 ${
            honesty.ok
              ? "border-teal-700/60 bg-teal-950/30 text-teal-100"
              : "border-red-700 bg-red-950/40 text-red-100"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${honestyBadgeClass(honesty.tone)}`}>
              {honesty.label}
            </span>
            <span className="text-sm">{honesty.summary}</span>
          </div>
          {honesty.failReasons.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs opacity-90">
              {honesty.failReasons.map((reason) => (
                <li key={reason} className="font-mono">
                  {reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-700 bg-red-950/40 px-4 py-3 text-red-200">{error}</div>
      )}
      {panelNote && <p className="text-sm text-teal-300/90">{panelNote}</p>}

      <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-3 rounded-xl border border-gray-700 bg-gray-800/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium">Viewport (interactive · real projection)</h2>
            <span className="text-xs text-gray-500">≠ offline encode path · shared camera math</span>
          </div>
          <canvas
            ref={canvasRef}
            width={360}
            height={640}
            className="mx-auto max-w-full rounded-lg border border-gray-700 bg-black"
          />
          <label className="block text-xs text-gray-400">
            Timeline scrub (animation eval client-side pose uses saved keys after reopen/render)
            <input
              type="range"
              min={0}
              max={scene?.durationSec || 4}
              step={0.05}
              value={scrub}
              onChange={(e) => setScrub(Number(e.target.value))}
              className="mt-1 w-full"
            />
          </label>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
            <h2 className="text-lg font-medium">Outliner</h2>
            {!scene && <p className="text-sm text-gray-500">Create or prompt-to-world a scene first.</p>}
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {scene?.objects.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className={`w-full rounded px-2 py-1 text-left font-mono text-xs ${
                      selectedId === o.id ? "bg-teal-900/50 text-teal-100" : "hover:bg-gray-700 text-gray-300"
                    }`}
                    onClick={() => setSelectedId(o.id)}
                  >
                    {o.name} · {o.kind}
                  </button>
                </li>
              ))}
            </ul>
            {selectedId && (
              <div className="flex flex-wrap gap-2 text-xs">
                <button type="button" className="rounded bg-gray-700 px-2 py-1" onClick={() => nudgeSelected("x", 0.2)}>
                  +X
                </button>
                <button type="button" className="rounded bg-gray-700 px-2 py-1" onClick={() => nudgeSelected("x", -0.2)}>
                  −X
                </button>
                <button type="button" className="rounded bg-gray-700 px-2 py-1" onClick={() => nudgeSelected("y", 0.15)}>
                  +Y
                </button>
                <button type="button" className="rounded bg-gray-700 px-2 py-1" onClick={() => nudgeSelected("z", 0.2)}>
                  +Z
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
            <h2 className="text-lg font-medium">Camera</h2>
            <label className="block text-sm text-gray-400">
              FOV {formatFovDeg(activeCam.fovDeg)}
              <input
                type="range"
                min={20}
                max={90}
                value={activeCam.fovDeg}
                disabled={!scene}
                onChange={(e) => setFov(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </label>
            <p className="text-xs text-gray-500">
              Changing FOV updates viewport projection immediately and offline render after save.
            </p>
          </div>

          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
            <h2 className="text-lg font-medium">Lighting</h2>
            {scene?.lights.map((l) => (
              <label key={l.id} className="block text-sm text-gray-400">
                {l.name} ({l.kind}) · {l.intensity.toFixed(2)}
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.05}
                  value={l.intensity}
                  disabled={!l.enabled || l.kind === "ambient"}
                  onChange={(e) => setLightIntensity(l.id, Number(e.target.value))}
                  className="mt-1 w-full"
                />
              </label>
            ))}
            <p className="text-xs text-amber-200/80">
              Note: interactive canvas is unlit wire/fill preview; lighting is proven on offline CPU frames.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-gray-700 bg-gray-800/60 p-6">
          <h2 className="text-lg font-medium">World / Produce</h2>
          <label className="block text-sm text-gray-400">
            Topic / prompt
            <input
              className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="text-sm text-gray-400">
              Mode
              <select
                className="ml-2 rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                value={mode}
                onChange={(e) => setMode(e.target.value as "2.5d" | "true3d")}
              >
                <option value="true3d">True 3D (mesh perspective)</option>
                <option value="2.5d">2.5D parallax (not mesh 3D)</option>
              </select>
            </label>
            <label className="text-sm text-gray-400">
              Duration
              <input
                type="number"
                min={2}
                max={12}
                className="ml-2 w-20 rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                value={durationSec}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setDurationSec(Number.isFinite(n) ? Math.min(12, Math.max(2, n)) : 4);
                }}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={createScene} className="rounded-lg bg-gray-700 px-3 py-2 text-sm disabled:opacity-50">
              New scene
            </button>
            <button type="button" disabled={busy} onClick={runPromptToWorld} className="rounded-lg bg-indigo-800 px-3 py-2 text-sm disabled:opacity-50">
              Prompt→world
            </button>
            <button type="button" disabled={busy} onClick={runStoryboard} className="rounded-lg bg-indigo-900 px-3 py-2 text-sm disabled:opacity-50">
              Storyboard→scenes
            </button>
            <button type="button" disabled={busy || !scene} onClick={() => scene && persistScene(scene)} className="rounded-lg bg-gray-700 px-3 py-2 text-sm disabled:opacity-50">
              Save scene
            </button>
            <button type="button" disabled={busy || !scene} onClick={renderSceneOffline} className="rounded-lg bg-teal-700 px-3 py-2 text-sm disabled:opacity-50">
              {busy ? "Working…" : "Offline render"}
            </button>
            <button type="button" disabled={busy} onClick={runPlan} className="rounded-lg bg-gray-700 px-3 py-2 text-sm disabled:opacity-50">
              Legacy CameraPlan
            </button>
            <button type="button" disabled={busy} onClick={runProduce} className="rounded-lg bg-teal-900 px-3 py-2 text-sm disabled:opacity-50">
              Legacy produce
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-gray-700 bg-gray-800/60 p-6">
          <h2 className="text-lg font-medium">Agent map (catalog only)</h2>
          {status ? (
            <ul className="space-y-1 text-sm text-gray-300">
              {Object.entries(status.agentMap).map(([k, v]) => (
                <li key={k} className="flex justify-between gap-4 border-b border-gray-700/60 py-1">
                  <span className="text-gray-500">{k}</span>
                  <span className="font-mono text-teal-300">{v}</span>
                </li>
              ))}
              <li className="pt-2 text-gray-400">
                Catalog: {status.agentCount} / 9 (no CharacterDesigner / VoiceEditor / Publisher)
              </li>
              {status.engines && (
                <li className="pt-2 text-xs text-gray-500">Engines: {status.engines.join(", ")}</li>
              )}
            </ul>
          ) : (
            <p className="text-gray-500">Loading status…</p>
          )}
        </div>
      </section>

      {status?.scenes && status.scenes.length > 0 && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6">
          <h2 className="mb-3 text-lg font-medium">Saved scenes (reopen)</h2>
          <ul className="space-y-2 text-sm">
            {status.scenes.slice(0, 10).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 text-xs text-gray-300">
                <button type="button" className="rounded bg-gray-700 px-2 py-1 font-mono" onClick={() => loadScene(s.id)}>
                  Open
                </button>
                <span className="font-mono text-teal-300">{s.id}</span>
                <span>{s.name}</span>
                <span className="text-gray-500">{s.mode}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {plan && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6">
          <h2 className="mb-3 text-lg font-medium">CameraPlan (legacy path)</h2>
          <p className="mb-3 text-sm text-gray-400">
            {plan.mode} ·{" "}
            {typeof plan.durationSec === "number" && Number.isFinite(plan.durationSec)
              ? `${plan.durationSec}s`
              : "—"}{" "}
            ·{" "}
            {typeof plan.fps === "number" && Number.isFinite(plan.fps) ? `${plan.fps}fps` : "—"} ·
            source={plan.source || "?"} ·{" "}
            {Array.isArray(plan.shots) ? plan.shots.length : "—"} shots
          </p>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Shot</th>
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">Move</th>
                  <th className="py-2 pr-4">FOV</th>
                  <th className="py-2">Subject</th>
                </tr>
              </thead>
              <tbody>
                {plan.shots.map((s) => (
                  <tr key={s.id} className="border-t border-gray-700/80 text-gray-200">
                    <td className="py-2 pr-4 font-mono">{s.id}</td>
                    <td className="py-2 pr-4">{formatShotTimeRange(s.startSec, s.endSec)}</td>
                    <td className="py-2 pr-4">{s.camera.move}</td>
                    <td className="py-2 pr-4">{formatFovDeg(s.camera.fovDeg)}</td>
                    <td className="py-2">{s.subject || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {result && (
        <section className="rounded-xl border border-teal-800/60 bg-teal-950/20 p-6">
          <h2 className="mb-2 text-lg font-medium text-teal-200">Legacy output</h2>
          <dl className="grid gap-2 text-sm text-gray-300 sm:grid-cols-2">
            <div>
              <dt className="text-gray-500">Job</dt>
              <dd className="font-mono">{result.jobId}</dd>
            </div>
            <div>
              <dt className="text-gray-500">ffprobe</dt>
              <dd>{formatFfprobeDuration(result.ffprobeDurationSec)}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Spend</dt>
              <dd>{formatSpendUsd(result.spentCents)}</dd>
            </div>
          </dl>
        </section>
      )}

      {videoSrc && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium">Render preview</h2>
            <a
              className="text-sm text-teal-300 underline"
              href={videoSrc}
              target="_blank"
              rel="noreferrer"
            >
              Open MP4 deep-link
            </a>
            <span className="font-mono text-xs text-gray-500">{previewJobId}</span>
          </div>
          <video key={videoSrc} className="w-full max-w-md rounded-lg bg-black" controls playsInline preload="metadata" src={videoSrc} />
        </section>
      )}

      {status && status.outputs.length > 0 && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6">
          <h2 className="mb-3 text-lg font-medium">Recent outputs</h2>
          <ul className="space-y-2 text-sm text-gray-300">
            {status.outputs.slice(0, 8).map((o) => (
              <li key={o.jobId} className="flex flex-wrap items-center gap-3 text-xs">
                <button type="button" className="rounded bg-gray-700 px-2 py-1 font-mono hover:bg-gray-600" onClick={() => setPreviewJobId(o.jobId)}>
                  Play
                </button>
                <a className="text-teal-300 underline" href={`/api/virtual-studio/video/${encodeURIComponent(o.jobId)}`} target="_blank" rel="noreferrer">
                  {o.jobId}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
