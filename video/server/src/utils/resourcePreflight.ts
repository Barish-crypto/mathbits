/**
 * M16 resource preflight — fail-closed on low disk before render.
 * Set RESOURCE_PREFLIGHT=0 to skip (tests / constrained CI).
 *
 * Env:
 * - MIN_FREE_DISK_MB (default 1024) — disk below this throws
 * - MAX_RSS_MB (default 0 = disabled) — when >0, warn or fail on high RSS
 * - MEMORY_FAIL_CLOSED=1 — promote RSS over MAX_RSS_MB to throw
 * - RESOURCE_PREFLIGHT=0|false|off|no — skip assert entirely
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { nonNegativeIntOr, positiveIntOr } from "./finiteNumber.js";
import { logger } from "./logger.js";

export type DiskCheck = {
  ok: boolean;
  path: string;
  freeMb: number | null;
  freeBytes: number | null;
  source: "statfs" | "powershell" | "wmic" | "skipped";
  reason?: string;
};

export type MemoryCheck = {
  ok: boolean;
  rssMb: number;
  rssBytes: number;
  freeMb: number;
  freeBytes: number;
  totalMb: number;
  totalBytes: number;
  reason?: string;
};

export type ResourceSnapshot = {
  freemem: number;
  totalmem: number;
  rss: number;
  diskFreeBytes: number | null;
  diskFreeMb: number | null;
  diskPath: string;
  diskSource: DiskCheck["source"];
  diskReason?: string;
  uptime: number;
  node: string;
  gpuClaim: "unproven" | "cpu-only";
  preflightEnabled: boolean;
  thresholds: {
    minFreeDiskMb: number;
    maxRssMb: number;
    memoryFailClosed: boolean;
  };
  disk: DiskCheck;
  memory: MemoryCheck;
};

export type PreflightDeps = {
  checkDisk?: (targetPath: string) => DiskCheck;
  checkMem?: () => MemoryCheck;
  env?: NodeJS.ProcessEnv;
  nowRssBytes?: () => number;
};

function envFlagDisabled(name: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env[name] || "").trim().toLowerCase();
  return v === "0" || v === "false" || v === "off" || v === "no";
}

function envFlagEnabled(name: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env[name] || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export function isResourcePreflightEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !envFlagDisabled("RESOURCE_PREFLIGHT", env);
}

function bytesToMb(bytes: number): number {
  return bytes / (1024 * 1024);
}

function windowsDriveRoot(targetPath: string): string | null {
  const resolved = path.resolve(targetPath);
  const m = /^([A-Za-z]:)([\\/]|$)/.exec(resolved);
  if (!m) return null;
  return `${m[1].toUpperCase()}\\`;
}

/** PowerShell free-space fallback (Windows). */
function checkDiskSpacePowershell(driveRoot: string): DiskCheck | null {
  const letter = driveRoot[0]!;
  try {
    const out = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `(Get-PSDrive -Name '${letter}').Free`,
      ],
      { encoding: "utf8", timeout: 8000, windowsHide: true }
    ).trim();
    const freeBytes = Number(out.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(freeBytes) || freeBytes < 0) return null;
    return {
      ok: true,
      path: driveRoot,
      freeBytes,
      freeMb: bytesToMb(freeBytes),
      source: "powershell",
    };
  } catch {
    return null;
  }
}

/** WMIC free-space fallback (older Windows). */
function checkDiskSpaceWmic(driveRoot: string): DiskCheck | null {
  const deviceId = `${driveRoot[0]!.toUpperCase()}:`;
  try {
    const out = execFileSync(
      "wmic",
      ["logicaldisk", `where=DeviceID='${deviceId}'`, "get", "FreeSpace", "/value"],
      { encoding: "utf8", timeout: 8000, windowsHide: true }
    );
    const m = /FreeSpace=(\d+)/i.exec(out);
    if (!m) return null;
    const freeBytes = Number(m[1]);
    if (!Number.isFinite(freeBytes) || freeBytes < 0) return null;
    return {
      ok: true,
      path: driveRoot,
      freeBytes,
      freeMb: bytesToMb(freeBytes),
      source: "wmic",
    };
  } catch {
    return null;
  }
}

/** Best-effort free disk for path — Node fs.statfs, then Windows fallbacks. */
export function checkDiskSpace(targetPath: string): DiskCheck {
  const resolved = path.resolve(targetPath);
  try {
    const statfs = (
      fs as typeof fs & {
        statfsSync?: (p: string) => { bavail: number | bigint; bsize: number | bigint };
      }
    ).statfsSync;
    if (typeof statfs === "function") {
      const s = statfs(resolved);
      const bavail = Number(s.bavail);
      const bsize = Number(s.bsize);
      if (Number.isFinite(bavail) && Number.isFinite(bsize) && bsize > 0) {
        const freeBytes = bavail * bsize;
        return {
          ok: true,
          path: resolved,
          freeBytes,
          freeMb: bytesToMb(freeBytes),
          source: "statfs",
        };
      }
    }
  } catch (e) {
    // Fall through to OS-specific probes before giving up
    logger.debug("statfs disk check failed; trying fallback", {
      path: resolved,
      error: e instanceof Error ? e.message : String(e),
    });
  }

  if (process.platform === "win32") {
    const drive = windowsDriveRoot(resolved);
    if (drive) {
      const viaPs = checkDiskSpacePowershell(drive);
      if (viaPs) return { ...viaPs, path: resolved };
      const viaWmic = checkDiskSpaceWmic(drive);
      if (viaWmic) return { ...viaWmic, path: resolved };
    }
    return {
      ok: true,
      path: resolved,
      freeMb: null,
      freeBytes: null,
      source: "skipped",
      reason: "Windows disk free-space probes unavailable — disk check skipped",
    };
  }

  return {
    ok: true,
    path: resolved,
    freeMb: null,
    freeBytes: null,
    source: "skipped",
    reason: "statfs unavailable — disk check skipped",
  };
}

export function checkMemory(): MemoryCheck {
  const rssBytes = process.memoryUsage().rss;
  const freeBytes = os.freemem();
  const totalBytes = os.totalmem();
  return {
    ok: true,
    rssMb: bytesToMb(rssBytes),
    rssBytes,
    freeMb: bytesToMb(freeBytes),
    freeBytes,
    totalMb: bytesToMb(totalBytes),
    totalBytes,
  };
}

/** Honest GPU claim — Native factory is CPU/FFmpeg; GPU remains unproven. */
export function resolveGpuClaim(): "unproven" | "cpu-only" {
  const forced = (process.env.GPU_CLAIM || "").trim().toLowerCase();
  if (forced === "cpu-only" || forced === "unproven") return forced;
  return "unproven";
}

export function getResourceThresholds(env: NodeJS.ProcessEnv = process.env): {
  minFreeDiskMb: number;
  maxRssMb: number;
  memoryFailClosed: boolean;
} {
  return {
    minFreeDiskMb: positiveIntOr(env.MIN_FREE_DISK_MB, 1024),
    maxRssMb: nonNegativeIntOr(env.MAX_RSS_MB, 0),
    memoryFailClosed: envFlagEnabled("MEMORY_FAIL_CLOSED", env),
  };
}

export function getResourceSnapshot(diskPath = process.cwd()): ResourceSnapshot {
  const disk = checkDiskSpace(diskPath);
  const memory = checkMemory();
  const thresholds = getResourceThresholds();
  return {
    freemem: memory.freeBytes,
    totalmem: memory.totalBytes,
    rss: memory.rssBytes,
    diskFreeBytes: disk.freeBytes,
    diskFreeMb: disk.freeMb,
    diskPath: disk.path,
    diskSource: disk.source,
    diskReason: disk.reason,
    uptime: process.uptime(),
    node: process.version,
    gpuClaim: resolveGpuClaim(),
    preflightEnabled: isResourcePreflightEnabled(),
    thresholds,
    disk,
    memory,
  };
}

/**
 * Throw if free disk below MIN_FREE_DISK_MB (default 1024) — fail-closed for disk.
 * Memory: warn by default when MAX_RSS_MB > 0 and RSS exceeds it;
 * throw when MEMORY_FAIL_CLOSED=1.
 * No-op when RESOURCE_PREFLIGHT=0.
 */
export function assertResourcesForRender(
  diskPath = process.cwd(),
  deps: PreflightDeps = {}
): void {
  const env = deps.env ?? process.env;
  if (!isResourcePreflightEnabled(env)) return;

  const thresholds = getResourceThresholds(env);
  const disk = (deps.checkDisk ?? checkDiskSpace)(diskPath);

  if (disk.freeMb != null && Number.isFinite(disk.freeMb) && disk.freeMb < thresholds.minFreeDiskMb) {
    throw new Error(
      `Insufficient disk space for render: ${disk.freeMb.toFixed(0)}MB free at ${disk.path} (min ${thresholds.minFreeDiskMb}MB)`
    );
  }

  const mem = deps.checkMem
    ? deps.checkMem()
    : deps.nowRssBytes
      ? (() => {
          const base = checkMemory();
          const rssBytes = deps.nowRssBytes!();
          return { ...base, rssBytes, rssMb: bytesToMb(rssBytes) };
        })()
      : checkMemory();

  if (thresholds.maxRssMb > 0 && mem.rssMb > thresholds.maxRssMb) {
    const msg = `Insufficient memory for render: RSS ${mem.rssMb.toFixed(0)}MB exceeds MAX_RSS_MB=${thresholds.maxRssMb}`;
    if (thresholds.memoryFailClosed) {
      throw new Error(msg);
    }
    logger.warn(msg, {
      freeMb: mem.freeMb,
      totalMb: mem.totalMb,
      rssMb: mem.rssMb,
    });
  }
}
