/**
 * M17 hardware probe — measure host resources at runtime.
 * Never hardcode dual-Xeon / 120GB / fixed VRAM; always probe.
 */
import { execFileSync } from "node:child_process";
import os from "node:os";
import { positiveIntOr } from "../utils/finiteNumber.js";

export type GpuProbe = {
  available: boolean;
  name: string | null;
  memoryTotalMiB: number | null;
  memoryUsedMiB: number | null;
  utilizationPct: number | null;
  nvencLikely: boolean;
  source: "nvidia-smi" | "none" | "error";
  detail?: string;
};

export type HardwareProbe = {
  logicalCpus: number;
  /** Distinct Win32/OS cpu model strings counted loosely; Node exposes one entry per logical CPU. */
  cpuModel: string;
  totalMemBytes: number;
  freeMemBytes: number;
  totalMemGb: number;
  freeMemGb: number;
  platform: NodeJS.Platform;
  arch: string;
  loadAvg: number[];
  gpu: GpuProbe;
  probedAt: string;
};

function parseCsvLine(line: string): string[] {
  return line.split(",").map((s) => s.trim());
}

/** Probe NVIDIA via nvidia-smi when present. Fail soft — never invent GPU wins. */
export function probeGpu(env: NodeJS.ProcessEnv = process.env): GpuProbe {
  if ((env.M17_SKIP_GPU_PROBE || "").trim() === "1") {
    return {
      available: false,
      name: null,
      memoryTotalMiB: null,
      memoryUsedMiB: null,
      utilizationPct: null,
      nvencLikely: false,
      source: "none",
      detail: "M17_SKIP_GPU_PROBE=1",
    };
  }
  try {
    const out = execFileSync(
      "nvidia-smi",
      [
        "--query-gpu=name,memory.total,memory.used,utilization.gpu",
        "--format=csv,noheader,nounits",
      ],
      { encoding: "utf8", timeout: 8_000, windowsHide: true }
    ).trim();
    if (!out) {
      return {
        available: false,
        name: null,
        memoryTotalMiB: null,
        memoryUsedMiB: null,
        utilizationPct: null,
        nvencLikely: false,
        source: "none",
        detail: "nvidia-smi empty",
      };
    }
    const first = out.split(/\r?\n/)[0] || "";
    const cols = parseCsvLine(first);
    const name = cols[0] || null;
    // Optional metrics — missing/non-finite must stay null (not coerce via NaN fallback→0).
    const parseOptionalMiB = (raw: unknown): number | null => {
      if (raw == null || raw === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    };
    const totalOk = parseOptionalMiB(cols[1]);
    const usedOk = parseOptionalMiB(cols[2]);
    const utilOk = parseOptionalMiB(cols[3]);
    return {
      available: true,
      name,
      memoryTotalMiB: totalOk,
      memoryUsedMiB: usedOk,
      utilizationPct: utilOk,
      // Presence of nvidia-smi GPU implies NVENC-capable consumer/pro cards in this factory's target set;
      // product path still requires RENDER_VIDEO_ENCODER + encode proof.
      nvencLikely: true,
      source: "nvidia-smi",
    };
  } catch (e) {
    return {
      available: false,
      name: null,
      memoryTotalMiB: null,
      memoryUsedMiB: null,
      utilizationPct: null,
      nvencLikely: false,
      source: "error",
      detail: e instanceof Error ? e.message : String(e),
    };
  }
}

export function probeHardware(env: NodeJS.ProcessEnv = process.env): HardwareProbe {
  const cpus = os.cpus();
  const logicalCpus = positiveIntOr(cpus.length, 1);
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  return {
    logicalCpus,
    cpuModel: cpus[0]?.model?.trim() || "unknown",
    totalMemBytes,
    freeMemBytes,
    totalMemGb: totalMemBytes / 1e9,
    freeMemGb: freeMemBytes / 1e9,
    platform: os.platform(),
    arch: os.arch(),
    loadAvg: typeof os.loadavg === "function" ? os.loadavg() : [0, 0, 0],
    gpu: probeGpu(env),
    probedAt: new Date().toISOString(),
  };
}
