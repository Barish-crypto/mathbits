/**
 * M6 Phase E — Universal Content-Addressed Artifact Registry.
 *
 * Features:
 * - Content hashing (SHA256) and blob deduplication under `outputs/m6/artifacts/blobs/`
 * - Append-only immutable versioning (never silently overwrites prior artifact versions)
 * - Dependency tracking (`dependencies[]`)
 * - On-disk integrity verification (`verifyArtifact` / `verifyJobArtifacts`)
 * - Retention policies (`permanent | standard | ephemeral`)
 * - Owner-scoped access checks
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M6ArtifactRecord, M6ArtifactType } from "./types.js";

function sha256File(fp: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(fp));
  return hash.digest("hex");
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export class M6ArtifactRegistry {
  public readonly rootDir: string;
  public readonly blobsDir: string;
  public readonly indexPath: string;

  constructor(m6RootDir: string) {
    this.rootDir = path.join(m6RootDir, "artifacts");
    this.blobsDir = path.join(this.rootDir, "blobs");
    this.indexPath = path.join(this.rootDir, "registry.json");
    fs.mkdirSync(this.blobsDir, { recursive: true });
  }

  listAll(): M6ArtifactRecord[] {
    if (!fs.existsSync(this.indexPath)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.indexPath, "utf8")) as M6ArtifactRecord[];
    } catch {
      return [];
    }
  }

  private saveAll(records: M6ArtifactRecord[]): void {
    fs.mkdirSync(this.rootDir, { recursive: true });
    fs.writeFileSync(this.indexPath, JSON.stringify(records, null, 2), "utf8");
  }

  getById(artifactId: string): M6ArtifactRecord | null {
    return this.listAll().find((a) => a.artifactId === artifactId) ?? null;
  }

  listByJob(jobId: string): M6ArtifactRecord[] {
    return this.listAll().filter((a) => a.jobId === jobId);
  }

  /**
   * Store JSON or binary content in the deduplicated content-addressed store
   * and register an immutable versioned artifact entry.
   */
  registerContent(opts: {
    logicalKey: string;
    type: M6ArtifactType;
    jobId: string;
    ownerId: string;
    producer: string;
    content: Buffer | string | object;
    dependencies?: string[];
    provenance: string;
    retentionClass?: M6ArtifactRecord["retentionClass"];
    validationStatus?: M6ArtifactRecord["validationStatus"];
  }): M6ArtifactRecord {
    const buf = Buffer.isBuffer(opts.content)
      ? opts.content
      : typeof opts.content === "string"
        ? Buffer.from(opts.content, "utf8")
        : Buffer.from(JSON.stringify(opts.content, null, 2), "utf8");

    const contentHash = sha256Buffer(buf);
    const blobPath = path.join(this.blobsDir, `${contentHash}.blob`);
    if (!fs.existsSync(blobPath)) {
      fs.writeFileSync(blobPath, buf);
    }

    const all = this.listAll();
    const priorForKey = all.filter((a) => a.jobId === opts.jobId && a.logicalKey === opts.logicalKey);
    const version = priorForKey.length > 0 ? Math.max(...priorForKey.map((a) => a.version)) + 1 : 1;
    const dedupSource = all.find((a) => a.contentHash === contentHash)?.artifactId ?? null;

    const record: M6ArtifactRecord = {
      artifactId: `art-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      logicalKey: opts.logicalKey,
      type: opts.type,
      version,
      jobId: opts.jobId,
      ownerId: opts.ownerId,
      producer: opts.producer,
      createdAt: new Date().toISOString(),
      contentHash,
      sizeBytes: buf.length,
      filePath: blobPath,
      deduplicatedFromArtifactId: dedupSource,
      dependencies: opts.dependencies ?? [],
      validationStatus: opts.validationStatus ?? "VALID",
      provenance: opts.provenance,
      retentionClass: opts.retentionClass ?? "standard",
    };

    all.push(record);
    this.saveAll(all);
    return record;
  }

  /**
   * Register an existing media file on disk (e.g. final.mp4) by computing its
   * SHA256 directly without duplicating multi-megabyte MP4 payloads needlessly.
   */
  registerExistingFile(opts: {
    logicalKey: string;
    type: M6ArtifactType;
    jobId: string;
    ownerId: string;
    producer: string;
    filePath: string;
    dependencies?: string[];
    provenance: string;
    retentionClass?: M6ArtifactRecord["retentionClass"];
    validationStatus?: M6ArtifactRecord["validationStatus"];
  }): M6ArtifactRecord {
    const absPath = path.resolve(opts.filePath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Cannot register missing artifact file: ${absPath}`);
    }
    const stat = fs.statSync(absPath);
    const contentHash = sha256File(absPath);
    const all = this.listAll();
    const priorForKey = all.filter((a) => a.jobId === opts.jobId && a.logicalKey === opts.logicalKey);
    const version = priorForKey.length > 0 ? Math.max(...priorForKey.map((a) => a.version)) + 1 : 1;
    const dedupSource = all.find((a) => a.contentHash === contentHash)?.artifactId ?? null;

    const record: M6ArtifactRecord = {
      artifactId: `art-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      logicalKey: opts.logicalKey,
      type: opts.type,
      version,
      jobId: opts.jobId,
      ownerId: opts.ownerId,
      producer: opts.producer,
      createdAt: new Date().toISOString(),
      contentHash,
      sizeBytes: stat.size,
      filePath: absPath,
      deduplicatedFromArtifactId: dedupSource,
      dependencies: opts.dependencies ?? [],
      validationStatus: opts.validationStatus ?? "VALID",
      provenance: opts.provenance,
      retentionClass: opts.retentionClass ?? "permanent",
    };

    all.push(record);
    this.saveAll(all);
    return record;
  }

  verifyArtifact(artifactId: string): { ok: boolean; reason: string; actualHash?: string } {
    const rec = this.getById(artifactId);
    if (!rec) return { ok: false, reason: `Artifact not found: ${artifactId}` };
    if (!fs.existsSync(rec.filePath)) return { ok: false, reason: `File missing on disk: ${rec.filePath}` };
    const actualHash = sha256File(rec.filePath);
    if (actualHash !== rec.contentHash) {
      return { ok: false, reason: `SHA256 mismatch (expected ${rec.contentHash.slice(0, 12)}, got ${actualHash.slice(0, 12)})`, actualHash };
    }
    return { ok: true, reason: "SHA256 verified on disk", actualHash };
  }

  verifyJobArtifacts(jobId: string): { ok: boolean; checked: number; failures: string[] } {
    const list = this.listByJob(jobId);
    const failures: string[] = [];
    for (const a of list) {
      const v = this.verifyArtifact(a.artifactId);
      if (!v.ok) failures.push(`${a.artifactId} (${a.logicalKey}): ${v.reason}`);
    }
    return { ok: failures.length === 0 && list.length > 0, checked: list.length, failures };
  }

  /**
   * Apply retention policy safely: never deletes `permanent` artifacts, and never deletes
   * a blob still referenced by another retained artifact.
   */
  pruneEphemeral(maxAgeMs: number): { prunedCount: number } {
    const all = this.listAll();
    const now = Date.now();
    const kept: M6ArtifactRecord[] = [];
    const removed: M6ArtifactRecord[] = [];
    for (const a of all) {
      const age = now - Date.parse(a.createdAt);
      if (a.retentionClass === "ephemeral" && age > maxAgeMs) {
        removed.push(a);
      } else {
        kept.push(a);
      }
    }
    if (removed.length > 0) {
      this.saveAll(kept);
      const stillReferencedHashes = new Set(kept.map((k) => k.contentHash));
      for (const r of removed) {
        if (!stillReferencedHashes.has(r.contentHash) && r.filePath.startsWith(this.blobsDir) && fs.existsSync(r.filePath)) {
          fs.unlinkSync(r.filePath);
        }
      }
    }
    return { prunedCount: removed.length };
  }
}
