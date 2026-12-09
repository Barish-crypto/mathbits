/**
 * M6.4 — Storage Adapters & Security Controls (Phases G & L).
 *
 * Provides:
 * - `LocalFilesystemStorageAdapter`: isolated content-addressed blob storage with
 *   atomic temp-write + rename, failed-write cleanup, disk-space check, safe path
 *   resolution, filename sanitization, and executable/oversized upload rejection.
 * - `ExistingProjectStorageAdapter`: safe read/reference adapter for verified files
 *   within explicitly allowed project roots (never modifies or deletes user files).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { assertPathWithinRoot } from "../m6/securityGuard.js";
import { computeSha256Buffer, computeSha256File } from "./integrityAndMedia.js";

export const DEFAULT_MAX_UPLOAD_BYTES = 512 * 1024 * 1024; // 512 MB
export const DEFAULT_MIN_FREE_DISK_BYTES = 128 * 1024 * 1024; // 128 MB

const DISALLOWED_EXECUTABLE_MIMES = new Set([
  "application/x-msdownload",
  "application/x-elf",
  "application/x-sh",
  "application/x-bat",
  "application/x-executable",
]);

const DISALLOWED_EXECUTABLE_EXTS = new Set([
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".ps1",
  ".sh",
  ".msi",
  ".com",
  ".scr",
  ".vbs",
]);

export function sanitizeArtifactFilename(rawName: string): string {
  const base = path.basename(String(rawName || "artifact"));
  const cleaned = base
    .replace(/[\0\x01-\x1f<>:"/\\|?*]+/g, "_")
    .replace(/\.{2,}/g, ".")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..") return "artifact";
  return cleaned.slice(0, 128);
}

export function assertUploadSecurity(opts: {
  filename: string;
  sizeBytes: number;
  detectedMime: string;
  maxUploadBytes?: number;
}): void {
  const maxBytes = opts.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  if (opts.sizeBytes > maxBytes) {
    const err = new Error(`Artifact exceeds max allowed size (${opts.sizeBytes} > ${maxBytes} bytes)`);
    (err as Error & { statusCode?: number }).statusCode = 413;
    throw err;
  }
  const ext = path.extname(opts.filename).toLowerCase();
  if (DISALLOWED_EXECUTABLE_EXTS.has(ext) || DISALLOWED_EXECUTABLE_MIMES.has(opts.detectedMime)) {
    const err = new Error(`Security policy rejected executable artifact (${ext || opts.detectedMime})`);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
}

export function getFreeDiskBytes(targetDir: string): number | null {
  try {
    const st = fs.statfsSync(targetDir);
    return Number(st.bavail) * Number(st.bsize);
  } catch {
    return null;
  }
}

export interface StorageWriteResult {
  adapter: "local_cas" | "existing_project_fs";
  content_hash: string;
  size_bytes: number;
  relative_key: string;
  absolute_path: string;
  already_existed: boolean;
  external_protected: boolean;
}

export interface ArtifactStorageAdapter {
  readonly name: "local_cas" | "existing_project_fs";
  readonly rootDir: string;
  exists(relativeKey: string): boolean;
  resolveSafePath(relativeKey: string): string;
  getFreeSpaceBytes(): number | null;
}

export class LocalFilesystemStorageAdapter implements ArtifactStorageAdapter {
  public readonly name = "local_cas" as const;
  public readonly rootDir: string;
  public readonly blobsDir: string;
  public readonly tmpDir: string;
  public readonly minFreeDiskBytes: number;

  constructor(registryRootDir: string, opts?: { minFreeDiskBytes?: number }) {
    this.rootDir = path.resolve(registryRootDir);
    this.blobsDir = path.join(this.rootDir, "blobs");
    this.tmpDir = path.join(this.rootDir, "tmp");
    this.minFreeDiskBytes = opts?.minFreeDiskBytes ?? DEFAULT_MIN_FREE_DISK_BYTES;
    fs.mkdirSync(this.blobsDir, { recursive: true });
    fs.mkdirSync(this.tmpDir, { recursive: true });
  }

  getFreeSpaceBytes(): number | null {
    return getFreeDiskBytes(this.blobsDir);
  }

  resolveSafePath(relativeKey: string): string {
    return assertPathWithinRoot(this.blobsDir, relativeKey);
  }

  exists(relativeKey: string): boolean {
    try {
      return fs.existsSync(this.resolveSafePath(relativeKey));
    } catch {
      return false;
    }
  }

  /**
   * Atomically write content into content-addressed shard `blobs/<aa>/<sha256>.blob`.
   * Uses temp write + atomic rename + cleanup on error + disk space pre-check.
   */
  writeBufferAtomic(buf: Buffer): StorageWriteResult {
    const freeBytes = this.getFreeSpaceBytes();
    if (freeBytes !== null && freeBytes - buf.length < this.minFreeDiskBytes) {
      throw new Error(
        `Insufficient disk space for artifact write: free=${freeBytes} bytes, required reserve=${this.minFreeDiskBytes} bytes`
      );
    }

    const hash = computeSha256Buffer(buf);
    const shard = hash.slice(0, 2);
    const relativeKey = path.posix.join(shard, `${hash}.blob`);
    const targetPath = this.resolveSafePath(relativeKey);
    const shardDir = path.dirname(targetPath);
    fs.mkdirSync(shardDir, { recursive: true });

    if (fs.existsSync(targetPath)) {
      const existingStat = fs.statSync(targetPath);
      if (existingStat.size === buf.length) {
        return {
          adapter: "local_cas",
          content_hash: hash,
          size_bytes: buf.length,
          relative_key: relativeKey,
          absolute_path: targetPath,
          already_existed: true,
          external_protected: false,
        };
      }
    }

    const tmpPath = path.join(this.tmpDir, `${hash}-${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`);
    try {
      fs.writeFileSync(tmpPath, buf, { mode: 0o600 });
      try {
        fs.renameSync(tmpPath, targetPath);
      } catch (renameErr) {
        // Concurrent writer may have already finalized the identical immutable blob
        if (fs.existsSync(targetPath) && fs.statSync(targetPath).size === buf.length) {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } else {
          throw renameErr;
        }
      }
    } catch (err) {
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
      }
      throw err;
    }

    return {
      adapter: "local_cas",
      content_hash: hash,
      size_bytes: buf.length,
      relative_key: relativeKey,
      absolute_path: targetPath,
      already_existed: false,
      external_protected: false,
    };
  }

  /**
   * Delete an unreferenced managed CAS blob safely (never touches files outside blobsDir).
   */
  deleteManagedBlob(relativeKey: string): boolean {
    const abs = this.resolveSafePath(relativeKey);
    if (!fs.existsSync(abs)) return false;
    fs.unlinkSync(abs);
    return true;
  }

  /**
   * Remove stale orphaned temp files older than `maxAgeMs`.
   */
  cleanupOrphanTempFiles(maxAgeMs = 3_600_000): number {
    if (!fs.existsSync(this.tmpDir)) return 0;
    const now = Date.now();
    let cleaned = 0;
    for (const entry of fs.readdirSync(this.tmpDir)) {
      const fp = path.join(this.tmpDir, entry);
      try {
        const st = fs.statSync(fp);
        if (st.isFile() && now - st.mtimeMs >= maxAgeMs) {
          fs.unlinkSync(fp);
          cleaned++;
        }
      } catch {
        // ignore race
      }
    }
    return cleaned;
  }
}

/**
 * Adapter for referencing existing project media outputs (e.g., rendered MP4s in `outputs/`)
 * without copying multi-megabyte files or permitting destructive automatic cleanup.
 */
export class ExistingProjectStorageAdapter implements ArtifactStorageAdapter {
  public readonly name = "existing_project_fs" as const;
  public readonly rootDir: string;

  constructor(allowedProjectRootDir: string) {
    this.rootDir = path.resolve(allowedProjectRootDir);
  }

  getFreeSpaceBytes(): number | null {
    return getFreeDiskBytes(this.rootDir);
  }

  resolveSafePath(candidatePath: string): string {
    const abs = path.isAbsolute(candidatePath) ? path.resolve(candidatePath) : path.resolve(this.rootDir, candidatePath);
    const rel = path.relative(this.rootDir, abs);
    return assertPathWithinRoot(this.rootDir, rel);
  }

  exists(candidatePath: string): boolean {
    try {
      return fs.existsSync(this.resolveSafePath(candidatePath));
    } catch {
      return false;
    }
  }

  inspectExistingFile(candidatePath: string): StorageWriteResult {
    const abs = this.resolveSafePath(candidatePath);
    if (!fs.existsSync(abs)) {
      const err = new Error(`Physical file does not exist: ${path.basename(abs)}`);
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    const stat = fs.statSync(abs);
    if (!stat.isFile()) {
      const err = new Error(`Target path is not a regular file`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const hash = computeSha256File(abs);
    const relKey = path.relative(this.rootDir, abs).replace(/\\/g, "/");
    return {
      adapter: "existing_project_fs",
      content_hash: hash,
      size_bytes: stat.size,
      relative_key: relKey,
      absolute_path: abs,
      already_existed: true,
      external_protected: true,
    };
  }
}
