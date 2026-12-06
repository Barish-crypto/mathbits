/**
 * M19 — Host hardware caps for Virtual Production (probed, not assumed).
 * Do not hardcode dual-CPU / 120GB narratives.
 */
import os from "node:os";

export type VpHardwareProfile = {
  probedAt: string;
  cpuModel: string;
  cpuCount: number;
  logicalProcessors: number;
  totalMemBytes: number;
  totalMemGiB: number;
  platform: string;
  gpu: {
    name: string | null;
    vramMiB: number | null;
    provenForOfflineRender: false;
    note: string;
  };
  caps: {
    maxOfflineWidth: number;
    maxOfflineHeight: number;
    maxOfflineDurationSec: number;
    maxOfflineFps: number;
    maxMeshes: number;
    maxLights: number;
    maxPreviewWidth: number;
    maxPreviewHeight: number;
    offlineRenderer: "cpu_software";
    gpuOffline: "unimplemented";
  };
};

let cached: VpHardwareProfile | null = null;

function parseGpuFromEnv(): { name: string | null; vramMiB: number | null } {
  const name = process.env.VP_GPU_NAME?.trim() || null;
  const vram = Number(process.env.VP_GPU_VRAM_MIB);
  return {
    name,
    vramMiB: Number.isFinite(vram) && vram > 0 ? Math.round(vram) : null,
  };
}

/** Probe host once per process; override GPU via env when nvidia-smi not available in-process. */
export function probeVpHardware(opts?: {
  gpuName?: string | null;
  gpuVramMiB?: number | null;
}): VpHardwareProfile {
  if (cached && !opts) return cached;
  const cpus = os.cpus();
  const totalMemBytes = os.totalmem();
  const totalMemGiB = Math.round((totalMemBytes / (1024 ** 3)) * 10) / 10;
  const envGpu = parseGpuFromEnv();
  const gpuName = opts?.gpuName ?? envGpu.name;
  const gpuVram = opts?.gpuVramMiB ?? envGpu.vramMiB;

  // Conservative caps for ~1× Xeon / 64GB / GTX 1660 class hosts.
  // High-end assumptions (dual socket / 120GB) are forbidden without probe proof.
  const highMem = totalMemGiB >= 48;
  const manyCores = cpus.length >= 16;

  const profile: VpHardwareProfile = {
    probedAt: new Date().toISOString(),
    cpuModel: cpus[0]?.model?.trim() || "unknown",
    cpuCount: cpus.length,
    logicalProcessors: cpus.length,
    totalMemBytes,
    totalMemGiB,
    platform: `${os.platform()}-${os.arch()}`,
    gpu: {
      name: gpuName,
      vramMiB: gpuVram,
      provenForOfflineRender: false,
      note:
        "Interactive browser viewport may use client GPU for Canvas; offline final render is CPU software unless a measured GPU demo proves otherwise.",
    },
    caps: {
      maxOfflineWidth: highMem ? 720 : 540,
      maxOfflineHeight: highMem ? 1280 : 960,
      maxOfflineDurationSec: manyCores ? 8 : 6,
      maxOfflineFps: 24,
      maxMeshes: 24,
      maxLights: 6,
      maxPreviewWidth: 360,
      maxPreviewHeight: 640,
      offlineRenderer: "cpu_software",
      gpuOffline: "unimplemented",
    },
  };
  if (!opts) cached = profile;
  return profile;
}

export function applyHardwareCapsToGeometry(input: {
  width?: number;
  height?: number;
  durationSec?: number;
  fps?: number;
}): { width: number; height: number; durationSec: number; fps: number } {
  const h = probeVpHardware();
  const width = Math.min(
    h.caps.maxOfflineWidth,
    Math.max(160, Math.round(Number(input.width) || h.caps.maxOfflineWidth))
  );
  const height = Math.min(
    h.caps.maxOfflineHeight,
    Math.max(280, Math.round(Number(input.height) || h.caps.maxOfflineHeight))
  );
  const durationSec = Math.min(
    h.caps.maxOfflineDurationSec,
    Math.max(2, Number(input.durationSec) || 4)
  );
  const fps = Math.min(h.caps.maxOfflineFps, Math.max(12, Math.round(Number(input.fps) || 24)));
  return { width, height, durationSec, fps };
}
