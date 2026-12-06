"use client";

import { useCallback, useEffect, useState } from "react";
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
  error?: string;
  ok?: boolean;
  status?: string;
  failReasons?: string[];
};

type StatusBoard = {
  milestone: string;
  modules: string[];
  agentCount: number;
  agentMap: Record<string, string>;
  outputs: Array<{ jobId: string; outputPath: string; mtimeMs: number }>;
};

export default function VirtualStudioPage() {
  const [topic, setTopic] = useState("AI virtual production demo");
  const [mode, setMode] = useState<"2.5d" | "true3d">("2.5d");
  const [durationSec, setDurationSec] = useState(4);
  const [plan, setPlan] = useState<CameraPlan | null>(null);
  const [result, setResult] = useState<ProduceResult | null>(null);
  const [honesty, setHonesty] = useState<VirtualStudioHonestyView | null>(null);
  const [status, setStatus] = useState<StatusBoard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);

  const videoSrc = previewJobId
    ? `/api/virtual-studio/video/${encodeURIComponent(previewJobId)}`
    : null;

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/virtual-studio/status", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<StatusBoard & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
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
      const { ok, status, data } = await parseFetchJson<{ plan?: CameraPlan; error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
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

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.2em] text-teal-400/80">M15.6V</p>
        <h1 className="text-3xl font-semibold text-white">Virtual Studio</h1>
        <p className="text-gray-400 max-w-2xl">
          AI CameraPlan → 2.5D parallax or true3D raster → FFmpeg frames→MP4. Mapped onto the
          existing 12 agents (VideoGenerator compose) — no 13th agent. Cost $0.
        </p>
      </header>

      {honesty && (
        <div
          className={`rounded-lg border px-4 py-3 ${
            honesty.ok
              ? "border-teal-700/60 bg-teal-950/30 text-teal-100"
              : "border-red-700 bg-red-950/40 text-red-100"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-block rounded px-2 py-0.5 text-xs font-semibold tracking-wide ${honestyBadgeClass(
                honesty.tone
              )}`}
            >
              {honesty.label}
            </span>
            <span className="text-sm">{honesty.summary}</span>
          </div>
          {honesty.failReasons.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-red-200/90">
              {honesty.failReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && !honesty && (
        <div className="rounded-lg border border-red-700 bg-red-950/40 px-4 py-3 text-red-200">
          {error}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-gray-700 bg-gray-800/60 p-6">
          <h2 className="text-lg font-medium">Produce</h2>
          <label className="block text-sm text-gray-400">
            Topic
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
                <option value="2.5d">2.5D parallax</option>
                <option value="true3d">True 3D</option>
              </select>
            </label>
            <label className="text-sm text-gray-400">
              Duration (sec)
              <input
                type="number"
                min={2}
                max={12}
                className="ml-2 w-20 rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white"
                value={durationSec}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  const clamped = Number.isFinite(n) ? Math.min(12, Math.max(2, n)) : 4;
                  setDurationSec(clamped);
                }}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={runPlan}
              className="rounded-lg bg-gray-700 px-4 py-2 text-sm font-medium hover:bg-gray-600 disabled:opacity-50"
            >
              Preview CameraPlan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={runProduce}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium hover:bg-teal-600 disabled:opacity-50"
            >
              {busy ? "Rendering…" : "Produce MP4"}
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-gray-700 bg-gray-800/60 p-6">
          <h2 className="text-lg font-medium">Agent map (12 only)</h2>
          {status ? (
            <ul className="space-y-1 text-sm text-gray-300">
              {Object.entries(status.agentMap).map(([k, v]) => (
                <li key={k} className="flex justify-between gap-4 border-b border-gray-700/60 py-1">
                  <span className="text-gray-500">{k}</span>
                  <span className="font-mono text-teal-300">{v}</span>
                </li>
              ))}
              <li className="pt-2 text-gray-400">Catalog count: {status.agentCount}</li>
            </ul>
          ) : (
            <p className="text-gray-500">Loading status…</p>
          )}
        </div>
      </section>

      {plan && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6">
          <h2 className="mb-3 text-lg font-medium">CameraPlan</h2>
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
          <h2 className="mb-2 text-lg font-medium text-teal-200">Output</h2>
          <dl className="grid gap-2 text-sm text-gray-300 sm:grid-cols-2">
            <div>
              <dt className="text-gray-500">Job</dt>
              <dd className="font-mono">{result.jobId}</dd>
            </div>
            <div>
              <dt className="text-gray-500">ffprobe</dt>
              <dd>{formatFfprobeDuration(result.ffprobeDurationSec)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-gray-500">Path</dt>
              <dd className="break-all font-mono text-xs">{result.outputPath}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Mapped agent</dt>
              <dd>{result.mappedAgent}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Spend</dt>
              <dd>{formatSpendUsd(result.spentCents)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-gray-500">Playback</dt>
              <dd>
                <a
                  className="text-teal-300 underline hover:text-teal-200"
                  href={`/api/virtual-studio/video/${encodeURIComponent(result.jobId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open MP4 deep-link
                </a>
              </dd>
            </div>
          </dl>
        </section>
      )}

      {videoSrc && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium">Preview</h2>
            <span className="font-mono text-xs text-gray-500">{previewJobId}</span>
          </div>
          <video
            key={videoSrc}
            className="w-full max-w-md rounded-lg bg-black"
            controls
            playsInline
            preload="metadata"
            src={videoSrc}
          />
        </section>
      )}

      {status && status.outputs.length > 0 && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-6">
          <h2 className="mb-3 text-lg font-medium">Recent outputs</h2>
          <ul className="space-y-2 text-sm text-gray-300">
            {status.outputs.slice(0, 8).map((o) => (
              <li key={o.jobId} className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  className="rounded bg-gray-700 px-2 py-1 font-mono hover:bg-gray-600"
                  onClick={() => setPreviewJobId(o.jobId)}
                >
                  Play
                </button>
                <a
                  className="text-teal-300 underline hover:text-teal-200"
                  href={`/api/virtual-studio/video/${encodeURIComponent(o.jobId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {o.jobId}
                </a>
                <span className="break-all text-gray-500">{o.outputPath}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
