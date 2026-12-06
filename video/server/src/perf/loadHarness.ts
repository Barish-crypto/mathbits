/**
 * M17 load harness — synthetic encode concurrency (not full FreeLLM pipeline).
 * Distinguishes queued vs completed; never claims videos/day success.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import { probeHardware } from "./hardwareProbe.js";
import { resolveAdaptiveConcurrency } from "./adaptiveConcurrency.js";

const execFileAsync = promisify(execFile);

export type LoadLevel = 1 | 5 | 10 | 20 | 50;

export type LoadJobResult = {
  id: number;
  queuedAtMs: number;
  startedAtMs: number;
  completedAtMs: number | null;
  status: "completed" | "failed";
  error?: string;
  wallMs: number | null;
};

export type LoadLevelReport = {
  level: number;
  /** Jobs accepted into the run (queued). */
  queued: number;
  /** Jobs that finished encode successfully. */
  completed: number;
  failed: number;
  wallMs: number;
  p50Ms: number | null;
  p95Ms: number | null;
  jobsPerHourCompleted: number | null;
  note: string;
};

export type LoadHarnessReport = {
  kind: "synthetic-encode-load";
  ffmpeg: string;
  levels: LoadLevelReport[];
  hardware: ReturnType<typeof probeHardware>;
  concurrencyPlan: ReturnType<typeof resolveAdaptiveConcurrency>;
  capturedAt: string;
};

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  if (typeof p !== "number" || !Number.isFinite(p)) return null;
  const finite = sorted.filter((n) => typeof n === "number" && Number.isFinite(n));
  if (!finite.length) return null;
  const idx = Math.min(finite.length - 1, Math.max(0, Math.ceil((p / 100) * finite.length) - 1));
  return finite[idx] ?? null;
}

/** Synthetic encode duration — NaN/≤0 → 2 (never pass Infinity to ffmpeg lavfi). */
export function clampLoadEncodeDurationSec(raw: unknown, fallback = 2): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 2;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : fb;
}

async function runOneEncode(
  ffmpeg: string,
  outPath: string,
  durationSec: number
): Promise<void> {
  const dur = clampLoadEncodeDurationSec(durationSec);
  await execFileAsync(
    ffmpeg,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `testsrc2=size=1080x1920:rate=30:duration=${dur}`,
      "-f",
      "lavfi",
      "-i",
      `sine=f=440:d=${dur}`,
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { timeout: 180_000, maxBuffer: 2 * 1024 * 1024 }
  );
}

/**
 * Run N concurrent synthetic 2s vertical encodes with a worker pool sized to `poolSize`.
 * Reports queued vs completed honestly.
 */
export async function runEncodeLoadLevel(opts: {
  level: number;
  poolSize: number;
  outDir: string;
  durationSec?: number;
}): Promise<LoadLevelReport> {
  const durationSec = clampLoadEncodeDurationSec(opts.durationSec ?? 2);
  const ffmpeg = getFFmpegCommand();
  fs.mkdirSync(opts.outDir, { recursive: true });
  const results: LoadJobResult[] = [];
  const t0 = Date.now();
  let next = 0;
  let inFlight = 0;

  await new Promise<void>((resolveAll) => {
    const pump = () => {
      while (inFlight < opts.poolSize && next < opts.level) {
        const id = next++;
        const queuedAtMs = Date.now() - t0;
        const startedAtMs = Date.now() - t0;
        inFlight += 1;
        const outPath = path.join(opts.outDir, `load_${opts.level}_${id}.mp4`);
        void runOneEncode(ffmpeg, outPath, durationSec)
          .then(() => {
            const completedAtMs = Date.now() - t0;
            results.push({
              id,
              queuedAtMs,
              startedAtMs,
              completedAtMs,
              status: "completed",
              wallMs: completedAtMs - startedAtMs,
            });
          })
          .catch((e) => {
            const completedAtMs = Date.now() - t0;
            results.push({
              id,
              queuedAtMs,
              startedAtMs,
              completedAtMs,
              status: "failed",
              error: e instanceof Error ? e.message : String(e),
              wallMs: completedAtMs - startedAtMs,
            });
          })
          .finally(() => {
            inFlight -= 1;
            if (results.length >= opts.level) resolveAll();
            else pump();
          });
      }
    };
    if (opts.level === 0) resolveAll();
    else pump();
  });

  const wallMs = Date.now() - t0;
  const completedWalls = results
    .filter((r) => r.status === "completed" && r.wallMs != null)
    .map((r) => r.wallMs!)
    .sort((a, b) => a - b);
  const completed = results.filter((r) => r.status === "completed").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const p50Ms = percentile(completedWalls, 50);
  const p95Ms = percentile(completedWalls, 95);
  const jobsPerHourCompleted =
    completed > 0 && wallMs > 0 ? Math.round((completed / wallMs) * 3_600_000) : null;

  return {
    level: opts.level,
    queued: opts.level,
    completed,
    failed,
    wallMs,
    p50Ms,
    p95Ms,
    jobsPerHourCompleted,
    note: "synthetic encode only — not end-to-end free-produce videos/hour",
  };
}

export async function runM17LoadMatrix(opts?: {
  outDir?: string;
  levels?: LoadLevel[];
}): Promise<LoadHarnessReport> {
  const plan = resolveAdaptiveConcurrency();
  const outDir =
    opts?.outDir ||
    path.join(process.cwd(), "data", "m17_baseline", `load_${Date.now()}`);
  const levels = opts?.levels || ([1, 5, 10, 20, 50] as LoadLevel[]);
  const reports: LoadLevelReport[] = [];
  for (const level of levels) {
    reports.push(
      await runEncodeLoadLevel({
        level,
        poolSize: plan.renderConcurrency,
        outDir,
        durationSec: level >= 20 ? 1 : 2,
      })
    );
  }
  return {
    kind: "synthetic-encode-load",
    ffmpeg: getFFmpegCommand(),
    levels: reports,
    hardware: probeHardware(),
    concurrencyPlan: plan,
    capturedAt: new Date().toISOString(),
  };
}

/** CLI helper — `npx tsx src/perf/runLoadMatrix.ts` */
export function formatLoadReport(report: LoadHarnessReport): string {
  const lines = [
    `M17 load harness @ ${report.capturedAt}`,
    `host cpus=${report.hardware.logicalCpus} memGb=${
      Number.isFinite(report.hardware.totalMemGb) ? report.hardware.totalMemGb.toFixed(1) : "?"
    } gpu=${report.hardware.gpu.name || "none"}`,
    `plan render=${report.concurrencyPlan.renderConcurrency} scene=${report.concurrencyPlan.sceneConcurrency} produce=${report.concurrencyPlan.produceConcurrency}`,
    "level | queued | completed | failed | wallMs | p50 | p95 | completed/hour",
  ];
  for (const L of report.levels) {
    lines.push(
      `${L.level} | ${L.queued} | ${L.completed} | ${L.failed} | ${L.wallMs} | ${L.p50Ms ?? "-"} | ${L.p95Ms ?? "-"} | ${L.jobsPerHourCompleted ?? "-"}`
    );
  }
  lines.push(`rssMB≈${(process.memoryUsage().rss / 1e6).toFixed(1)} freememGB=${(os.freemem() / 1e9).toFixed(2)}`);
  lines.push("NOTE: queued≠completed; synthetic encode ≠ 20 videos/day claim");
  return lines.join("\n");
}
