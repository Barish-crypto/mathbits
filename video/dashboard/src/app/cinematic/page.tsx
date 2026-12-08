"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PackageSummary {
  id: string;
  createdAt: string;
  topic: string;
  preset: string;
  method: string;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  presets?: Array<{ id: string; width: number; height: number; fps: number; crf: number }>;
  hardware?: {
    cpuModel?: string;
    logicalCpus?: number;
    totalMemGb?: number;
    gpuName?: string | null;
    offlineRaster?: string;
    gpuOffline?: string;
    dualXeon120GbNarrative?: boolean;
  };
  features?: Record<string, unknown>;
  recentPackages?: PackageSummary[];
  effectHonesty?: Array<{ id: string; implemented: boolean }>;
  error?: string;
}

interface PackageDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  strategy: {
    preset: { id: string; width: number; height: number; fps: number; crf: number };
    method: string;
    camera: { move: string; supported: boolean };
    lighting: { look: string };
    rationale: string[];
  };
  hardware: {
    offlineRaster: string;
    gpuOffline: string;
    encodeClaim: string;
    dualXeon120GbNarrative: boolean;
  };
  render?: {
    outputPath: string;
    frameCount: number;
    durationSec: number | null;
    encodeClaim: string;
    offlineRaster: string;
    gatePassed: boolean;
    frameDiff?: { meanByteDelta: number; status: string; move: string };
  };
  quality?: {
    m20Integrated: boolean;
    cinematicInspectorStatus: string;
    honestyNote: string;
  };
  limitations: string[];
  spendCents: number;
}

const SCENARIOS = [
  { label: "Preview orbit", topic: "desk lamp product orbit", preset: "PREVIEW", method: "vp_true3d", move: "orbit" },
  { label: "Standard dolly", topic: "study habits cinematic intro", preset: "STANDARD", method: "vp_true3d", move: "dolly_in" },
  { label: "Hybrid plan", topic: "forest canopy hybrid plate", preset: "PREVIEW", method: "hybrid", move: "crane_up" },
  { label: "Cinematic pan", topic: "futuristic city pan", preset: "CINEMATIC", method: "vp_25d", move: "pan_right" },
];

export default function CinematicWorkspacePage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [topic, setTopic] = useState("desk lamp product orbit");
  const [preset, setPreset] = useState("PREVIEW");
  const [method, setMethod] = useState("vp_true3d");
  const [cameraMove, setCameraMove] = useState("orbit");
  const [executeRender, setExecuteRender] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const st = await fetch("/api/cinematic/status", { cache: "no-store" });
      const stParsed = await parseFetchJson<StatusPayload>(st);
      if (!stParsed.ok) throw new Error(stParsed.data?.error || `status ${stParsed.status}`);
      setStatus(stParsed.data);
      const list = await fetch("/api/cinematic/packages", { cache: "no-store" });
      const listParsed = await parseFetchJson<{ packages?: PackageSummary[]; error?: string }>(list);
      if (!listParsed.ok) throw new Error(listParsed.data?.error || `packages ${listParsed.status}`);
      setPackages(listParsed.data.packages || stParsed.data.recentPackages || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openPackage = async (id: string) => {
    try {
      const res = await fetch(`/api/cinematic/packages/${id}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package) {
        throw new Error(parsed.data?.error || `package ${parsed.status}`);
      }
      setSelected(parsed.data.package);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const compose = async () => {
    setComposing(true);
    try {
      const res = await fetch("/api/cinematic/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          preset,
          method,
          cameraMove,
          lightingLook: "warm_key",
          language: "en",
          executeRender,
          persist: true,
          runM20Quality: true,
        }),
      });
      const parsed = await parseFetchJson<{ package?: { id: string }; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package?.id) {
        throw new Error(parsed.data?.error || `compose ${parsed.status}`);
      }
      await refresh();
      await openPackage(parsed.data.package.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setComposing(false);
    }
  };

  const unimplemented = (status?.effectHonesty || []).filter((e) => !e.implemented).slice(0, 6);

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Intelligence · M24</p>
        <h1 className="text-3xl font-semibold text-white">Cinematic Rendering</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Presets PREVIEW→MAXIMUM, virtual camera into CPU software raster, hybrid compositing, and
          M20 QA — mapped onto the existing 9 pipeline agents. Offline GPU raster is unimplemented; encode
          defaults to libx264.
        </p>
      </header>

      {loading && <p className="text-sm text-slate-400">Loading cinematic status…</p>}
      {error && (
        <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {status && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Engine" value={status.engineVersion || "—"} />
          <Stat label="Agents" value={String(status.agentCount ?? "—")} />
          <Stat
            label="Offline raster"
            value={status.hardware?.offlineRaster || "cpu_software"}
          />
          <Stat
            label="GPU offline"
            value={status.hardware?.gpuOffline || "unimplemented"}
          />
        </section>
      )}

      {status?.hardware && (
        <p className="text-xs text-slate-400">
          Probed: {status.hardware.cpuModel} · {status.hardware.logicalCpus} logical ·{" "}
          {status.hardware.totalMemGb} GB · GPU {status.hardware.gpuName || "none"} · dual/120GB=
          {String(status.hardware.dualXeon120GbNarrative)}
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/50 p-4">
        <h2 className="text-lg font-medium text-white">Compose cinematic</h2>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:border-slate-400"
              onClick={() => {
                setTopic(s.topic);
                setPreset(s.preset);
                setMethod(s.method);
                setCameraMove(s.move);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className="block text-sm text-slate-300">
          Topic
          <input
            className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-3 py-2 text-white"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2 text-slate-300">
            Preset
            <select
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
            >
              <option value="PREVIEW">PREVIEW</option>
              <option value="STANDARD">STANDARD</option>
              <option value="CINEMATIC">CINEMATIC</option>
              <option value="MAXIMUM">MAXIMUM</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            Method
            <select
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="vp_true3d">vp_true3d</option>
              <option value="vp_25d">vp_25d</option>
              <option value="hybrid">hybrid</option>
              <option value="classic_2d_ffmpeg">classic_2d_ffmpeg</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            Camera
            <select
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={cameraMove}
              onChange={(e) => setCameraMove(e.target.value)}
            >
              <option value="orbit">orbit</option>
              <option value="dolly_in">dolly_in</option>
              <option value="dolly_out">dolly_out</option>
              <option value="pan_left">pan_left</option>
              <option value="pan_right">pan_right</option>
              <option value="crane_up">crane_up</option>
              <option value="static">static</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={executeRender}
              onChange={(e) => setExecuteRender(e.target.checked)}
            />
            Execute render (FFmpeg)
          </label>
          <button
            type="button"
            disabled={composing || !topic.trim()}
            onClick={() => void compose()}
            className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {composing ? "Composing…" : "Compose"}
          </button>
        </div>
        {unimplemented.length > 0 && (
          <p className="text-xs text-amber-200/80">
            Unimplemented (honest): {unimplemented.map((e) => e.id).join(", ")}
          </p>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-medium text-white">Recent packages</h2>
          {!packages.length && (
            <p className="text-sm text-slate-400">
              No packages yet. Compose above or POST /api/cinematic/compose.
            </p>
          )}
          <ul className="space-y-2">
            {packages.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => void openPackage(p.id)}
                  className="w-full rounded border border-slate-700 bg-slate-950/60 px-3 py-2 text-left text-sm hover:border-slate-500"
                >
                  <div className="font-medium text-white">{p.topic}</div>
                  <div className="text-xs text-slate-400">
                    {p.preset} · {p.method} · {p.createdAt}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/40 p-4">
          <h2 className="text-lg font-medium text-white">Package detail</h2>
          {!selected && <p className="text-sm text-slate-400">Select a package to inspect.</p>}
          {selected && (
            <div className="space-y-3 text-sm text-slate-200">
              <p>
                <span className="text-slate-400">Strategy:</span> {selected.strategy.preset.id} ·{" "}
                {selected.strategy.method} · cam {selected.strategy.camera.move} · light{" "}
                {selected.strategy.lighting.look}
              </p>
              <p>
                <span className="text-slate-400">Hardware claim:</span>{" "}
                {selected.hardware.offlineRaster} / {selected.hardware.encodeClaim} · gpuOffline=
                {selected.hardware.gpuOffline}
              </p>
              {selected.render && (
                <p className="text-xs text-teal-300">
                  Render: {selected.render.frameCount} frames · dur=
                  {selected.render.durationSec ?? "?"}s · gate=
                  {selected.render.gatePassed ? "pass" : "fail"} · frameDiff=
                  {selected.render.frameDiff?.meanByteDelta?.toFixed?.(3) ?? "n/a"} (
                  {selected.render.frameDiff?.status})
                </p>
              )}
              {selected.quality && (
                <p className="text-xs text-slate-400">
                  M20: {selected.quality.cinematicInspectorStatus} — {selected.quality.honestyNote}
                </p>
              )}
              <ul className="list-disc pl-5 text-xs text-slate-500">
                {selected.limitations.slice(0, 4).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-700 bg-slate-950/50 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="truncate text-sm text-white">{value}</div>
    </div>
  );
}
