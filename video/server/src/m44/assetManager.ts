/**
 * M4.4 Phase H — Asset & Resource Management.
 *
 * Provides deterministic asset IDs, SHA256 verification, version tracking
 * (never silently overwrites an existing version!), dependency graph tracking,
 * cache invalidation, missing-asset auditing, and safe resource cleanup.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M44AssetKind, M44AssetRecord } from "./types.js";

export function sha256Buffer(buf: Buffer | string): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function sha256File(filePath: string): { sha256: string; sizeBytes: number } {
  const buf = fs.readFileSync(filePath);
  return { sha256: sha256Buffer(buf), sizeBytes: buf.length };
}

export function stableAssetId(prefix: string, contentKey: string): string {
  const hash = crypto.createHash("sha256").update(contentKey).digest("hex").slice(0, 12);
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  return `${clean}_${hash}`;
}

export class M44AssetManager {
  readonly rootDir: string;
  readonly manifestPath: string;
  private records: M44AssetRecord[] = [];
  private tempFiles = new Set<string>();

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    fs.mkdirSync(this.rootDir, { recursive: true });
    this.manifestPath = path.join(this.rootDir, "asset_manifest.json");
    this.loadManifest();
  }

  private loadManifest(): void {
    if (!fs.existsSync(this.manifestPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.manifestPath, "utf-8")) as {
        records?: M44AssetRecord[];
      };
      if (Array.isArray(parsed.records)) {
        this.records = parsed.records;
      }
    } catch {
      this.records = [];
    }
  }

  private saveManifest(): void {
    fs.writeFileSync(
      this.manifestPath,
      JSON.stringify({ version: "m4.4", updatedAt: new Date().toISOString(), records: this.records }, null, 2),
      "utf-8"
    );
  }

  getLatest(assetId: string): M44AssetRecord | null {
    const matching = this.records.filter((r) => r.assetId === assetId);
    if (!matching.length) return null;
    matching.sort((a, b) => b.version - a.version);
    return matching[0]!;
  }

  listAll(): M44AssetRecord[] {
    return [...this.records];
  }

  /**
   * Write content to a versioned file under rootDir.
   * - If latest version exists with IDENTICAL SHA256 and intact file on disk → reuses existing record (cache hit).
   * - If content differs → creates a NEW versioned file (v2, v3, ...) and NEVER silently overwrites the previous version!
   */
  writeVersionedAsset(opts: {
    assetId: string;
    kind: M44AssetKind;
    ext: string;
    content: Buffer | string;
    dependencies?: string[];
    license?: M44AssetRecord["license"];
    metadata?: Record<string, unknown>;
  }): { record: M44AssetRecord; reused: boolean } {
    const newSha = sha256Buffer(opts.content);
    const existing = this.getLatest(opts.assetId);
    if (existing && existing.sha256 === newSha && fs.existsSync(existing.filePath)) {
      const disk = sha256File(existing.filePath);
      if (disk.sha256 === newSha) {
        return { record: existing, reused: true };
      }
    }

    const nextVersion = existing ? existing.version + 1 : 1;
    const subDir = path.join(this.rootDir, opts.kind);
    fs.mkdirSync(subDir, { recursive: true });
    const cleanExt = opts.ext.startsWith(".") ? opts.ext : `.${opts.ext}`;
    const filePath = path.join(subDir, `${opts.assetId}_v${nextVersion}${cleanExt}`);
    fs.writeFileSync(filePath, opts.content);

    const disk = sha256File(filePath);
    const record: M44AssetRecord = {
      assetId: opts.assetId,
      kind: opts.kind,
      version: nextVersion,
      filePath,
      sha256: disk.sha256,
      sizeBytes: disk.sizeBytes,
      dependencies: [...(opts.dependencies ?? [])],
      createdAt: new Date().toISOString(),
      license: opts.license ?? "generated_local",
      metadata: { ...(opts.metadata ?? {}) },
    };
    this.records.push(record);
    this.saveManifest();
    return { record, reused: false };
  }

  /** Register an externally created file (e.g. rendered MP4 or system font reference) without overwriting prior versions. */
  registerExistingFile(opts: {
    assetId: string;
    kind: M44AssetKind;
    filePath: string;
    dependencies?: string[];
    license?: M44AssetRecord["license"];
    metadata?: Record<string, unknown>;
  }): { record: M44AssetRecord; reused: boolean } {
    if (!fs.existsSync(opts.filePath)) {
      throw new Error(`Cannot register missing asset file: ${opts.filePath}`);
    }
    const disk = sha256File(opts.filePath);
    const existing = this.getLatest(opts.assetId);
    if (existing && existing.sha256 === disk.sha256 && existing.filePath === path.resolve(opts.filePath)) {
      return { record: existing, reused: true };
    }
    const nextVersion = existing ? existing.version + 1 : 1;
    const record: M44AssetRecord = {
      assetId: opts.assetId,
      kind: opts.kind,
      version: nextVersion,
      filePath: path.resolve(opts.filePath),
      sha256: disk.sha256,
      sizeBytes: disk.sizeBytes,
      dependencies: [...(opts.dependencies ?? [])],
      createdAt: new Date().toISOString(),
      license: opts.license ?? "generated_local",
      metadata: { ...(opts.metadata ?? {}) },
    };
    this.records.push(record);
    this.saveManifest();
    return { record, reused: false };
  }

  /** Find all transitive dependent asset IDs and invalidate them from the active cache registry. */
  invalidateWithDependents(assetId: string): string[] {
    const invalidated = new Set<string>([assetId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of this.records) {
        if (!invalidated.has(r.assetId) && r.dependencies.some((d) => invalidated.has(d))) {
          invalidated.add(r.assetId);
          changed = true;
        }
      }
    }
    this.records = this.records.filter((r) => !invalidated.has(r.assetId));
    this.saveManifest();
    return [...invalidated];
  }

  /** Verify every registered asset still exists on disk and matches its SHA256 digest. */
  auditIntegrity(): { ok: boolean; missing: string[]; corrupted: string[] } {
    const missing: string[] = [];
    const corrupted: string[] = [];
    for (const r of this.records) {
      if (!fs.existsSync(r.filePath)) {
        missing.push(`${r.assetId}@v${r.version}`);
        continue;
      }
      const disk = sha256File(r.filePath);
      if (disk.sha256 !== r.sha256) {
        corrupted.push(`${r.assetId}@v${r.version}`);
      }
    }
    return { ok: missing.length === 0 && corrupted.length === 0, missing, corrupted };
  }

  trackTempFile(filePath: string): void {
    this.tempFiles.add(path.resolve(filePath));
  }

  cleanupTempFiles(): number {
    let removed = 0;
    for (const f of this.tempFiles) {
      try {
        if (fs.existsSync(f)) {
          fs.rmSync(f, { recursive: true, force: true });
          removed++;
        }
      } catch {
        /* ignore locked temp */
      }
    }
    this.tempFiles.clear();
    return removed;
  }
}
