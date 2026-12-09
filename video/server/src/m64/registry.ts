/**
 * M6.4 — Universal Artifact Registry Core Engine (Phases C–L).
 *
 * Unifies:
 * - SQLite transactional metadata persistence (`dbAdapter.ts`)
 * - Atomic content-addressed local filesystem + read-only project file adapters (`storageAdapters.ts`)
 * - SHA256 integrity, magic-byte MIME detection & real FFprobe/image/subtitle probing (`integrityAndMedia.ts`)
 * - Immutable versioning, version comparison & rollback-as-new-version (Phase E)
 * - Dependency DAG validation, cycle guard & stale-downstream impact analysis (Phase F)
 * - Reference-counted content deduplication preserving owner/job isolation (Phase H)
 * - Enforced 8-state lifecycle state machine & safe deletion rules (Phase I)
 * - 5-condition verified cache reuse integrated with M6.0/M6.3 ResourceScheduler (Phase K)
 * - Ownership authorization, path isolation & sanitized API projections (Phase L)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import type { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { assertSafeId, authorizeM6JobAccess } from "../m6/securityGuard.js";
import { assertSafeContainedRealpath } from "../m610/securityGuards.js";
import type { AuthUser } from "../security/authMiddleware.js";
import { ensureM64Schema, runInTransaction } from "./dbAdapter.js";
import {
  computeStaleDownstreamImpact,
  validateArtifactDependencyGraph,
  wouldCreateCycle,
} from "./dependencyGraph.js";
import {
  computeSha256File,
  detectMimeFromBuffer,
  detectMimeFromFile,
  probeArtifactMedia,
} from "./integrityAndMedia.js";
import {
  assertUploadSecurity,
  DEFAULT_MAX_UPLOAD_BYTES,
  ExistingProjectStorageAdapter,
  LocalFilesystemStorageAdapter,
  sanitizeArtifactFilename,
} from "./storageAdapters.js";
import {
  UNIVERSAL_ARTIFACT_TYPES,
  type ArtifactApprovalStatus,
  type ArtifactAuditEvent,
  type ArtifactCacheLookupInput,
  type ArtifactCacheLookupResult,
  type ArtifactCacheStats,
  type ArtifactDependencyEdge,
  type ArtifactGraphValidationReport,
  type ArtifactIntegrityReport,
  type ArtifactIntegrityStatus,
  type ArtifactLifecycleStatus,
  type ArtifactMediaMetadata,
  type ArtifactStaleImpactReport,
  type ArtifactStorageClass,
  type ArtifactTypedMetadata,
  type ArtifactValidationStatus,
  type ArtifactVersionComparison,
  type ArtifactVersionRecord,
  type DependencyRelationshipType,
  type SanitizedUniversalArtifact,
  type StorageUsageSummary,
  type UniversalArtifact,
  type UniversalArtifactType,
} from "./types.js";

const VALID_LIFECYCLE_TRANSITIONS: Record<ArtifactLifecycleStatus, Set<ArtifactLifecycleStatus>> = {
  CREATED: new Set(["REGISTERED", "INVALID", "DELETED"]),
  REGISTERED: new Set(["VALIDATING", "VALID", "INVALID", "ARCHIVED", "DELETION_PENDING"]),
  VALIDATING: new Set(["VALID", "INVALID", "REGISTERED", "ARCHIVED"]),
  VALID: new Set(["ARCHIVED", "INVALID", "DELETION_PENDING"]),
  INVALID: new Set(["VALIDATING", "ARCHIVED", "DELETION_PENDING"]),
  ARCHIVED: new Set(["REGISTERED", "VALID", "DELETION_PENDING"]),
  DELETION_PENDING: new Set(["DELETED", "ARCHIVED", "REGISTERED"]),
  DELETED: new Set([]),
};

const ARTIFACT_TYPE_SET = new Set<string>(UNIVERSAL_ARTIFACT_TYPES);

export interface RegisterArtifactInput {
  type: UniversalArtifactType;
  name: string;
  description?: string;
  logical_key?: string;
  job_id: string;
  owner_id: string;
  tenant_id?: string;
  workflow_execution_id?: string | null;
  workflow_node_id?: string | null;
  producer: string;
  producer_version?: string;
  parent_artifact_ids?: string[];
  dependency_artifact_ids?: string[];
  storage_class?: ArtifactStorageClass;
  /** Provide either `content` (written atomically to CAS) OR `existing_file_path` (referenced safely). */
  content?: Buffer | string | object;
  existing_file_path?: string;
  declared_mime_type?: string;
  metadata?: Partial<ArtifactTypedMetadata>;
  probe_media?: boolean;
  actor?: string;
}

export interface ListArtifactsFilter {
  job_id?: string;
  owner_id?: string;
  tenant_id?: string;
  type?: UniversalArtifactType;
  lifecycle_status?: ArtifactLifecycleStatus;
  integrity_status?: ArtifactIntegrityStatus;
  validation_status?: ArtifactValidationStatus;
  approval_status?: ArtifactApprovalStatus;
  logical_key?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface UniversalArtifactRegistryOptions {
  db?: DatabaseSync;
  dbPath?: string;
  storageRootDir?: string;
  allowedProjectRootDir?: string;
  maxUploadBytes?: number;
  maxCacheBytes?: number;
  scheduler?: M6ResourceScheduler;
}

function validateTypedMetadata(raw?: Partial<ArtifactTypedMetadata>): ArtifactTypedMetadata {
  const meta: ArtifactTypedMetadata = {
    schema_version: "1.0",
  };
  if (!raw) return meta;
  if (raw.logical_key !== undefined) meta.logical_key = String(raw.logical_key).slice(0, 128);
  if (raw.domain !== undefined) meta.domain = String(raw.domain).slice(0, 64);
  if (raw.topic !== undefined) meta.topic = String(raw.topic).slice(0, 240);
  if (raw.language !== undefined) meta.language = String(raw.language).slice(0, 16);
  if (raw.config_hash !== undefined) meta.config_hash = String(raw.config_hash).slice(0, 128);
  if (raw.producer_version !== undefined) meta.producer_version = String(raw.producer_version).slice(0, 64);
  if (raw.change_description !== undefined) meta.change_description = String(raw.change_description).slice(0, 400);
  if (Array.isArray(raw.tags)) {
    meta.tags = raw.tags.map((t) => String(t).trim().slice(0, 48)).filter(Boolean).slice(0, 32);
  }
  if (raw.source_origin !== undefined) meta.source_origin = raw.source_origin;
  if (raw.cacheable !== undefined) meta.cacheable = Boolean(raw.cacheable);
  if (typeof raw.claim_count === "number" && Number.isFinite(raw.claim_count)) meta.claim_count = raw.claim_count;
  if (typeof raw.verified_claim_count === "number" && Number.isFinite(raw.verified_claim_count)) {
    meta.verified_claim_count = raw.verified_claim_count;
  }
  if (raw.qa_verdict !== undefined) meta.qa_verdict = String(raw.qa_verdict).slice(0, 64);
  if (raw.attributes && typeof raw.attributes === "object" && !Array.isArray(raw.attributes)) {
    const clean: Record<string, string | number | boolean | null> = {};
    let count = 0;
    for (const [k, v] of Object.entries(raw.attributes)) {
      if (count >= 32) break;
      if (k === "__proto__" || k === "prototype" || k === "constructor") continue;
      if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        clean[k.slice(0, 64)] = typeof v === "string" ? v.slice(0, 512) : v;
        count++;
      }
    }
    meta.attributes = clean;
  }
  return meta;
}

export class UniversalArtifactRegistry {
  public readonly db: DatabaseSync;
  public readonly localStorage: LocalFilesystemStorageAdapter;
  public readonly projectStorage: ExistingProjectStorageAdapter;
  public readonly maxUploadBytes: number;
  public readonly maxCacheBytes: number;
  private readonly scheduler?: M6ResourceScheduler;
  private cacheHits = 0;
  private cacheMisses = 0;
  private cacheInvalidations = 0;

  constructor(opts?: UniversalArtifactRegistryOptions) {
    this.db = opts?.db ?? getDb(opts?.dbPath);
    ensureM64Schema(this.db);
    const rootDir = opts?.storageRootDir ?? path.resolve(process.cwd(), "outputs", "m64_artifacts");
    const projectRoot = opts?.allowedProjectRootDir ?? path.resolve(process.cwd(), "outputs");
    this.localStorage = new LocalFilesystemStorageAdapter(rootDir);
    this.projectStorage = new ExistingProjectStorageAdapter(projectRoot);
    this.maxUploadBytes = opts?.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
    this.maxCacheBytes = opts?.maxCacheBytes ?? 2 * 1024 * 1024 * 1024; // 2 GB default
    this.scheduler = opts?.scheduler;
  }

  private mapRow(row: Record<string, unknown>): UniversalArtifact {
    const absPath = String(row.storage_absolute_path);
    const present = fs.existsSync(absPath);
    return {
      id: String(row.id),
      type: String(row.type) as UniversalArtifactType,
      name: String(row.name),
      description: String(row.description ?? ""),
      logical_key: String(row.logical_key),
      job_id: String(row.job_id),
      owner_id: String(row.owner_id),
      tenant_id: String(row.tenant_id ?? "default"),
      workflow_execution_id: row.workflow_execution_id ? String(row.workflow_execution_id) : null,
      workflow_node_id: row.workflow_node_id ? String(row.workflow_node_id) : null,
      producer: String(row.producer),
      producer_version: String(row.producer_version ?? "1.0.0"),
      version: Number(row.version),
      parent_version: row.parent_version !== null && row.parent_version !== undefined ? Number(row.parent_version) : null,
      parent_artifact_ids: JSON.parse(String(row.parent_artifact_ids_json || "[]")),
      dependency_artifact_ids: JSON.parse(String(row.dependency_artifact_ids_json || "[]")),
      storage_location: {
        adapter: String(row.storage_adapter) as "local_cas" | "existing_project_fs",
        relative_key: String(row.storage_relative_key),
        absolute_path: absPath,
        external_protected: Number(row.storage_external_protected) === 1,
        blob_hash: String(row.content_hash),
      },
      storage_class: String(row.storage_class ?? "production") as ArtifactStorageClass,
      content_hash: String(row.content_hash),
      hash_algorithm: "sha256",
      size_bytes: Number(row.size_bytes),
      mime_type: String(row.mime_type),
      detected_mime_type: String(row.detected_mime_type),
      media_metadata: row.media_metadata_json ? (JSON.parse(String(row.media_metadata_json)) as ArtifactMediaMetadata) : null,
      registration_status: "REGISTERED",
      physical_presence: present ? "PRESENT" : "MISSING",
      integrity_status: String(row.integrity_status) as ArtifactIntegrityStatus,
      integrity_verified_at: row.integrity_verified_at ? String(row.integrity_verified_at) : null,
      validation_status: String(row.validation_status) as ArtifactValidationStatus,
      approval_status: String(row.approval_status) as ArtifactApprovalStatus,
      lifecycle_status: String(row.lifecycle_status) as ArtifactLifecycleStatus,
      deduplicated_from_blob: Number(row.deduplicated_from_blob) === 1,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      metadata: JSON.parse(String(row.metadata_json || '{"schema_version":"1.0"}')) as ArtifactTypedMetadata,
    };
  }

  private appendAudit(artifactId: string, jobId: string, actor: string, action: string, details: Record<string, unknown>): void {
    const eventId = `aud64-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    this.db
      .prepare(
        `INSERT INTO m64_artifact_audit (event_id, artifact_id, job_id, actor, action, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(eventId, artifactId, jobId, actor, action, JSON.stringify(details), new Date().toISOString());
  }

  getAuditEvents(artifactId?: string, limit = 100): ArtifactAuditEvent[] {
    const rows = artifactId
      ? (this.db
          .prepare(`SELECT * FROM m64_artifact_audit WHERE artifact_id = ? ORDER BY created_at DESC LIMIT ?`)
          .all(artifactId, Math.max(1, Math.min(500, limit))) as Array<Record<string, unknown>>)
      : (this.db
          .prepare(`SELECT * FROM m64_artifact_audit ORDER BY created_at DESC LIMIT ?`)
          .all(Math.max(1, Math.min(500, limit))) as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      event_id: String(r.event_id),
      artifact_id: String(r.artifact_id),
      job_id: String(r.job_id),
      actor: String(r.actor),
      action: String(r.action),
      details: JSON.parse(String(r.details_json || "{}")),
      created_at: String(r.created_at),
    }));
  }

  /**
   * Register a new immutable artifact (or next sequential version if same `(job_id, logical_key)`).
   */
  registerArtifact(input: RegisterArtifactInput): UniversalArtifact {
    if (!ARTIFACT_TYPE_SET.has(input.type)) {
      const err = new Error(`Invalid artifact type: ${String(input.type)}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    assertSafeId(input.job_id, "job_id");
    if (!input.owner_id || !input.owner_id.trim()) {
      const err = new Error("owner_id is required");
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    if (input.content === undefined && !input.existing_file_path) {
      const err = new Error("Either content or existing_file_path must be supplied");
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const safeName = sanitizeArtifactFilename(input.name);
    const logicalKey = sanitizeArtifactFilename(input.logical_key ?? safeName);
    const typedMeta = validateTypedMetadata({
      ...input.metadata,
      logical_key: logicalKey,
      producer_version: input.producer_version ?? input.metadata?.producer_version ?? "1.0.0",
      source_origin: input.existing_file_path ? "existing_project_file" : input.metadata?.source_origin ?? "generated",
    });

    let writeRes: ReturnType<LocalFilesystemStorageAdapter["writeBufferAtomic"]>;
    let detectedMime: string;

    if (input.existing_file_path) {
      writeRes = this.projectStorage.inspectExistingFile(input.existing_file_path);
      detectedMime = detectMimeFromFile(writeRes.absolute_path);
      assertUploadSecurity({
        filename: safeName,
        sizeBytes: writeRes.size_bytes,
        detectedMime,
        maxUploadBytes: this.maxUploadBytes,
      });
    } else {
      const buf = Buffer.isBuffer(input.content)
        ? input.content
        : typeof input.content === "string"
          ? Buffer.from(input.content, "utf8")
          : Buffer.from(JSON.stringify(input.content, null, 2), "utf8");
      detectedMime = detectMimeFromBuffer(buf, safeName);
      assertUploadSecurity({
        filename: safeName,
        sizeBytes: buf.length,
        detectedMime,
        maxUploadBytes: this.maxUploadBytes,
      });
      writeRes = this.localStorage.writeBufferAtomic(buf);
    }

    const mediaMeta =
      input.probe_media === false
        ? null
        : probeArtifactMedia({
            filePath: writeRes.absolute_path,
            detectedMime,
            artifactType: input.type,
            language: typedMeta.language,
          });

    const now = new Date().toISOString();
    const artifactId = `uart-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const parentIds = Array.from(new Set((input.parent_artifact_ids ?? []).filter(Boolean)));
    const depIds = Array.from(new Set((input.dependency_artifact_ids ?? []).filter(Boolean)));
    const producerVersion = input.producer_version ?? typedMeta.producer_version ?? "1.0.0";
    const mimeType = detectedMime; // Magic-byte detected MIME is authoritative

    const registered = runInTransaction(this.db, () => {
      // Check existing version sequence atomically under BEGIN IMMEDIATE to prevent concurrent collisions
      const maxRow = this.db
        .prepare(`SELECT MAX(version) AS max_ver FROM m64_artifacts WHERE job_id = ? AND logical_key = ?`)
        .get(input.job_id, logicalKey) as { max_ver: number | null } | undefined;
      const parentVersion = maxRow?.max_ver ?? null;
      const nextVersion = parentVersion !== null ? parentVersion + 1 : 1;

      // Validate no cycle introduced by parent/dependency edges
      const existingEdges = this.listAllEdges();
      for (const srcId of [...parentIds, ...depIds]) {
        if (srcId === artifactId || wouldCreateCycle(existingEdges, srcId, artifactId)) {
          throw new Error(`Dependency cycle rejected for artifact ${artifactId} <- ${srcId}`);
        }
      }

      // Upsert shared deduplicated blob reference counter
      const existingBlob = this.db
        .prepare(`SELECT * FROM m64_artifact_blobs WHERE content_hash = ?`)
        .get(writeRes.content_hash) as Record<string, unknown> | undefined;

      let dedupFromBlob = false;
      let effectiveAdapter = writeRes.adapter;
      let effectiveRelKey = writeRes.relative_key;
      let effectiveAbsPath = writeRes.absolute_path;
      let effectiveExtProtected = writeRes.external_protected;

      if (existingBlob) {
        dedupFromBlob = true;
        // Reuse existing immutable physical blob reference if it still exists on disk
        if (fs.existsSync(String(existingBlob.absolute_path))) {
          effectiveAdapter = String(existingBlob.adapter) as "local_cas" | "existing_project_fs";
          effectiveRelKey = String(existingBlob.relative_key);
          effectiveAbsPath = String(existingBlob.absolute_path);
          effectiveExtProtected = Number(existingBlob.external_protected) === 1;
        }
        this.db
          .prepare(`UPDATE m64_artifact_blobs SET ref_count = ref_count + 1, last_referenced_at = ? WHERE content_hash = ?`)
          .run(now, writeRes.content_hash);
      } else {
        this.db
          .prepare(
            `INSERT INTO m64_artifact_blobs
             (content_hash, adapter, relative_key, absolute_path, size_bytes, mime_type, ref_count, external_protected, created_at, last_referenced_at)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
          )
          .run(
            writeRes.content_hash,
            writeRes.adapter,
            writeRes.relative_key,
            writeRes.absolute_path,
            writeRes.size_bytes,
            mimeType,
            writeRes.external_protected ? 1 : 0,
            now,
            now
          );
      }

      this.db
        .prepare(
          `INSERT INTO m64_artifacts (
             id, type, name, description, logical_key, job_id, owner_id, tenant_id,
             workflow_execution_id, workflow_node_id, producer, producer_version,
             version, parent_version, parent_artifact_ids_json, dependency_artifact_ids_json,
             storage_adapter, storage_relative_key, storage_absolute_path, storage_external_protected, storage_class,
             content_hash, hash_algorithm, size_bytes, mime_type, detected_mime_type, media_metadata_json,
             registration_status, physical_presence, integrity_status, integrity_verified_at,
             validation_status, approval_status, lifecycle_status, deduplicated_from_blob,
             metadata_json, created_at, updated_at
           ) VALUES (
             ?, ?, ?, ?, ?, ?, ?, ?,
             ?, ?, ?, ?,
             ?, ?, ?, ?,
             ?, ?, ?, ?, ?,
             ?, 'sha256', ?, ?, ?, ?,
             'REGISTERED', 'PRESENT', 'VERIFIED', ?,
             'UNVALIDATED', 'NOT_APPROVED', 'REGISTERED', ?,
             ?, ?, ?
           )`
        )
        .run(
          artifactId,
          input.type,
          safeName,
          input.description ?? "",
          logicalKey,
          input.job_id,
          input.owner_id,
          input.tenant_id ?? "default",
          input.workflow_execution_id ?? null,
          input.workflow_node_id ?? null,
          input.producer,
          producerVersion,
          nextVersion,
          parentVersion,
          JSON.stringify(parentIds),
          JSON.stringify(depIds),
          effectiveAdapter,
          effectiveRelKey,
          effectiveAbsPath,
          effectiveExtProtected ? 1 : 0,
          input.storage_class ?? (input.type === "FINAL_VIDEO" ? "final_deliverable" : "production"),
          writeRes.content_hash,
          writeRes.size_bytes,
          mimeType,
          detectedMime,
          mediaMeta ? JSON.stringify(mediaMeta) : null,
          now,
          dedupFromBlob ? 1 : 0,
          JSON.stringify(typedMeta),
          now,
          now
        );

      const versionId = `ver-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      this.db
        .prepare(
          `INSERT INTO m64_artifact_versions (
             version_id, artifact_id, logical_key, job_id, version, content_hash, size_bytes,
             parent_version, producer, producer_version, config_hash, change_description,
             validation_status, integrity_status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNVALIDATED', 'VERIFIED', ?)`
        )
        .run(
          versionId,
          artifactId,
          logicalKey,
          input.job_id,
          nextVersion,
          writeRes.content_hash,
          writeRes.size_bytes,
          parentVersion,
          input.producer,
          producerVersion,
          typedMeta.config_hash ?? null,
          typedMeta.change_description ?? (nextVersion === 1 ? "Initial version" : `Version ${nextVersion}`),
          now
        );

      // Persist explicit dependency edges
      const insertEdge = (sourceId: string, relType: DependencyRelationshipType) => {
        const srcRow = this.db.prepare(`SELECT version FROM m64_artifacts WHERE id = ?`).get(sourceId) as
          | { version: number }
          | undefined;
        const edgeId = `edge-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
        this.db
          .prepare(
            `INSERT OR IGNORE INTO m64_artifact_dependencies
             (edge_id, source_artifact_id, target_artifact_id, source_version, target_version, relationship_type, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(edgeId, sourceId, artifactId, srcRow?.version ?? 0, nextVersion, relType, now);
      };

      for (const pid of parentIds) insertEdge(pid, "PARENT_CHILD");
      for (const did of depIds) insertEdge(did, "INPUT_DEPENDENCY");

      this.appendAudit(artifactId, input.job_id, input.actor ?? input.owner_id, "register_artifact", {
        type: input.type,
        logical_key: logicalKey,
        version: nextVersion,
        content_hash: writeRes.content_hash,
        size_bytes: writeRes.size_bytes,
        deduplicated_from_blob: dedupFromBlob,
      });

      const createdRow = this.db.prepare(`SELECT * FROM m64_artifacts WHERE id = ?`).get(artifactId) as Record<string, unknown>;
      return this.mapRow(createdRow);
    });

    return registered;
  }

  getArtifact(artifactId: string): UniversalArtifact | null {
    if (!artifactId) return null;
    const row = this.db.prepare(`SELECT * FROM m64_artifacts WHERE id = ?`).get(artifactId) as Record<string, unknown> | undefined;
    return row ? this.mapRow(row) : null;
  }

  listArtifacts(filter?: ListArtifactsFilter): { artifacts: UniversalArtifact[]; total: number; limit: number; offset: number } {
    const where: string[] = [];
    const params: Array<string | number> = [];

    if (filter?.job_id) {
      where.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.owner_id) {
      where.push("owner_id = ?");
      params.push(filter.owner_id);
    }
    if (filter?.tenant_id) {
      where.push("tenant_id = ?");
      params.push(filter.tenant_id);
    }
    if (filter?.type) {
      where.push("type = ?");
      params.push(filter.type);
    }
    if (filter?.lifecycle_status) {
      where.push("lifecycle_status = ?");
      params.push(filter.lifecycle_status);
    }
    if (filter?.integrity_status) {
      where.push("integrity_status = ?");
      params.push(filter.integrity_status);
    }
    if (filter?.validation_status) {
      where.push("validation_status = ?");
      params.push(filter.validation_status);
    }
    if (filter?.approval_status) {
      where.push("approval_status = ?");
      params.push(filter.approval_status);
    }
    if (filter?.logical_key) {
      where.push("logical_key = ?");
      params.push(filter.logical_key);
    }
    if (filter?.search && filter.search.trim()) {
      const q = `%${filter.search.trim()}%`;
      where.push("(name LIKE ? OR description LIKE ? OR logical_key LIKE ? OR producer LIKE ? OR metadata_json LIKE ?)");
      params.push(q, q, q, q, q);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const countRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM m64_artifacts ${whereSql}`).get(...params) as { cnt: number };
    const limit = Math.max(1, Math.min(200, filter?.limit ?? 50));
    const offset = Math.max(0, filter?.offset ?? 0);

    const rows = this.db
      .prepare(`SELECT * FROM m64_artifacts ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as Array<Record<string, unknown>>;

    return {
      artifacts: rows.map((r) => this.mapRow(r)),
      total: Number(countRow?.cnt ?? 0),
      limit,
      offset,
    };
  }

  searchArtifacts(query: string, filter?: Omit<ListArtifactsFilter, "search">) {
    return this.listArtifacts({ ...filter, search: query });
  }

  updateArtifactMetadata(
    artifactId: string,
    patch: { description?: string; metadata?: Partial<ArtifactTypedMetadata> },
    actor = "system"
  ): UniversalArtifact {
    return runInTransaction(this.db, () => {
      const current = this.getArtifact(artifactId);
      if (!current) throw new Error(`Artifact not found: ${artifactId}`);
      if (current.lifecycle_status === "DELETED") {
        throw new Error(`Cannot update metadata on DELETED artifact: ${artifactId}`);
      }
      const nextMeta = validateTypedMetadata({ ...current.metadata, ...patch.metadata });
      const nextDesc = patch.description !== undefined ? String(patch.description).slice(0, 1000) : current.description;
      const now = new Date().toISOString();

      this.db
        .prepare(`UPDATE m64_artifacts SET description = ?, metadata_json = ?, updated_at = ? WHERE id = ?`)
        .run(nextDesc, JSON.stringify(nextMeta), now, artifactId);

      this.appendAudit(artifactId, current.job_id, actor, "update_metadata", {
        updated_keys: Object.keys(patch.metadata ?? {}),
        description_updated: patch.description !== undefined,
      });

      return this.getArtifact(artifactId)!;
    });
  }

  attachArtifactToJob(artifactId: string, targetJobId: string, actor = "system"): UniversalArtifact {
    assertSafeId(targetJobId, "targetJobId");
    return runInTransaction(this.db, () => {
      const current = this.getArtifact(artifactId);
      if (!current) throw new Error(`Artifact not found: ${artifactId}`);
      const now = new Date().toISOString();
      const maxRow = this.db
        .prepare(`SELECT MAX(version) AS max_ver FROM m64_artifacts WHERE job_id = ? AND logical_key = ?`)
        .get(targetJobId, current.logical_key) as { max_ver: number | null } | undefined;
      if (maxRow?.max_ver !== null && maxRow?.max_ver !== undefined && targetJobId !== current.job_id) {
        throw new Error(`Target job ${targetJobId} already has artifact logical_key=${current.logical_key}`);
      }
      this.db
        .prepare(`UPDATE m64_artifacts SET job_id = ?, updated_at = ? WHERE id = ?`)
        .run(targetJobId, now, artifactId);
      this.appendAudit(artifactId, targetJobId, actor, "attach_to_job", {
        from_job_id: current.job_id,
        to_job_id: targetJobId,
      });
      return this.getArtifact(artifactId)!;
    });
  }

  detachArtifactFromJob(artifactId: string, actor = "system", opts?: { allowReferenced?: boolean }): UniversalArtifact {
    return runInTransaction(this.db, () => {
      const current = this.getArtifact(artifactId);
      if (!current) throw new Error(`Artifact not found: ${artifactId}`);
      if (current.storage_class === "final_deliverable") {
        throw new Error(`Policy forbids detaching final_deliverable artifact ${artifactId} from job ${current.job_id}`);
      }
      const dependents = this.getArtifactDependents(artifactId);
      if (dependents.length > 0 && !opts?.allowReferenced) {
        throw new Error(`Policy forbids detaching referenced artifact ${artifactId} (${dependents.length} dependent(s))`);
      }
      const now = new Date().toISOString();
      this.db
        .prepare(`UPDATE m64_artifacts SET job_id = 'detached', updated_at = ? WHERE id = ?`)
        .run(now, artifactId);
      this.appendAudit(artifactId, current.job_id, actor, "detach_from_job", {
        previous_job_id: current.job_id,
      });
      return this.getArtifact(artifactId)!;
    });
  }

  // ── Phase D: Content Integrity Verification ───────────────────────────────

  verifyArtifact(artifactId: string, actor = "system"): ArtifactIntegrityReport {
    const art = this.getArtifact(artifactId);
    const checkedAt = new Date().toISOString();
    if (!art) {
      throw new Error(`Artifact not found: ${artifactId}`);
    }

    let presence: "PRESENT" | "MISSING" = "PRESENT";
    let status: ArtifactIntegrityStatus = "VERIFIED";
    let actualHash: string | null = null;
    let actualSize: number | null = null;
    let detectedMime: string | null = null;
    let reason = "SHA256 hash and file size matched registered record";

    if (!fs.existsSync(art.storage_location.absolute_path)) {
      presence = "MISSING";
      status = "MISSING";
      reason = "Physical artifact file is missing on disk";
    } else {
      try {
        const st = fs.statSync(art.storage_location.absolute_path);
        actualSize = st.size;
        actualHash = computeSha256File(art.storage_location.absolute_path);
        detectedMime = detectMimeFromFile(art.storage_location.absolute_path);

        if (actualSize === 0 && art.size_bytes > 0) {
          status = "CORRUPTED";
          reason = `File truncated to 0 bytes (expected ${art.size_bytes} bytes)`;
        } else if (actualHash !== art.content_hash) {
          status = "MISMATCH";
          reason = `SHA256 mismatch: expected ${art.content_hash.slice(0, 12)}, got ${actualHash.slice(0, 12)}`;
        } else if (actualSize !== art.size_bytes) {
          status = "CORRUPTED";
          reason = `Size mismatch: expected ${art.size_bytes}, got ${actualSize}`;
        }
      } catch (err) {
        status = "CORRUPTED";
        reason = `Unable to read physical file: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    this.db
      .prepare(
        `UPDATE m64_artifacts
         SET physical_presence = ?, integrity_status = ?, integrity_verified_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(presence, status, checkedAt, checkedAt, artifactId);

    this.db
      .prepare(`UPDATE m64_artifact_versions SET integrity_status = ? WHERE artifact_id = ?`)
      .run(status, artifactId);

    this.appendAudit(artifactId, art.job_id, actor, "verify_integrity", {
      physical_presence: presence,
      integrity_status: status,
      expected_hash: art.content_hash,
      actual_hash: actualHash,
      reason,
    });

    return {
      artifact_id: artifactId,
      checked_at: checkedAt,
      physical_presence: presence,
      integrity_status: status,
      expected_hash: art.content_hash,
      actual_hash: actualHash,
      expected_size_bytes: art.size_bytes,
      actual_size_bytes: actualSize,
      detected_mime_type: detectedMime,
      reason,
    };
  }

  // ── Phase E: Immutable Versioning, Comparison & Rollback ──────────────────

  getArtifactVersions(artifactIdOrKey: { artifactId?: string; jobId?: string; logicalKey?: string }): ArtifactVersionRecord[] {
    let jobId = artifactIdOrKey.jobId;
    let logicalKey = artifactIdOrKey.logicalKey;
    if (artifactIdOrKey.artifactId) {
      const art = this.getArtifact(artifactIdOrKey.artifactId);
      if (!art) return [];
      jobId = art.job_id;
      logicalKey = art.logical_key;
    }
    if (!jobId || !logicalKey) return [];
    const rows = this.db
      .prepare(
        `SELECT * FROM m64_artifact_versions WHERE job_id = ? AND logical_key = ? ORDER BY version ASC`
      )
      .all(jobId, logicalKey) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      version_id: String(r.version_id),
      artifact_id: String(r.artifact_id),
      logical_key: String(r.logical_key),
      job_id: String(r.job_id),
      version: Number(r.version),
      content_hash: String(r.content_hash),
      size_bytes: Number(r.size_bytes),
      parent_version: r.parent_version !== null && r.parent_version !== undefined ? Number(r.parent_version) : null,
      producer: String(r.producer),
      producer_version: String(r.producer_version),
      config_hash: r.config_hash ? String(r.config_hash) : null,
      change_description: String(r.change_description ?? ""),
      validation_status: String(r.validation_status) as ArtifactValidationStatus,
      integrity_status: String(r.integrity_status) as ArtifactIntegrityStatus,
      created_at: String(r.created_at),
    }));
  }

  compareArtifactVersions(jobId: string, logicalKey: string, fromVersion: number, toVersion: number): ArtifactVersionComparison {
    const rowA = this.db
      .prepare(`SELECT * FROM m64_artifacts WHERE job_id = ? AND logical_key = ? AND version = ?`)
      .get(jobId, logicalKey, fromVersion) as Record<string, unknown> | undefined;
    const rowB = this.db
      .prepare(`SELECT * FROM m64_artifacts WHERE job_id = ? AND logical_key = ? AND version = ?`)
      .get(jobId, logicalKey, toVersion) as Record<string, unknown> | undefined;
    if (!rowA || !rowB) {
      throw new Error(`Versions v${fromVersion} and/or v${toVersion} not found for ${jobId}/${logicalKey}`);
    }
    const a = this.mapRow(rowA);
    const b = this.mapRow(rowB);
    const keys = new Set([...Object.keys(a.metadata), ...Object.keys(b.metadata)]);
    const diffKeys: string[] = [];
    for (const k of keys) {
      if (JSON.stringify((a.metadata as unknown as Record<string, unknown>)[k]) !== JSON.stringify((b.metadata as unknown as Record<string, unknown>)[k])) {
        diffKeys.push(k);
      }
    }
    return {
      logical_key: logicalKey,
      job_id: jobId,
      from_version: fromVersion,
      to_version: toVersion,
      from_artifact_id: a.id,
      to_artifact_id: b.id,
      content_changed: a.content_hash !== b.content_hash,
      from_hash: a.content_hash,
      to_hash: b.content_hash,
      size_delta_bytes: b.size_bytes - a.size_bytes,
      metadata_diff_keys: diffKeys,
    };
  }

  /**
   * Immutable rollback: creates an explicit new version referencing the verified
   * immutable bytes of `targetVersion` without mutating any prior version.
   */
  rollbackArtifactVersion(
    jobId: string,
    logicalKey: string,
    targetVersion: number,
    actor = "system",
    reason?: string
  ): UniversalArtifact {
    const targetRow = this.db
      .prepare(`SELECT * FROM m64_artifacts WHERE job_id = ? AND logical_key = ? AND version = ?`)
      .get(jobId, logicalKey, targetVersion) as Record<string, unknown> | undefined;
    if (!targetRow) {
      throw new Error(`Cannot rollback: version v${targetVersion} not found for ${jobId}/${logicalKey}`);
    }
    const target = this.mapRow(targetRow);
    const integrity = this.verifyArtifact(target.id, actor);
    if (integrity.integrity_status !== "VERIFIED") {
      throw new Error(`Cannot rollback to v${targetVersion}: target integrity is ${integrity.integrity_status}`);
    }
    const contentBuf = fs.readFileSync(target.storage_location.absolute_path);
    return this.registerArtifact({
      type: target.type,
      name: target.name,
      description: target.description,
      logical_key: target.logical_key,
      job_id: target.job_id,
      owner_id: target.owner_id,
      tenant_id: target.tenant_id,
      workflow_execution_id: target.workflow_execution_id,
      workflow_node_id: target.workflow_node_id,
      producer: target.producer,
      producer_version: target.producer_version,
      parent_artifact_ids: [target.id],
      dependency_artifact_ids: target.dependency_artifact_ids,
      storage_class: target.storage_class,
      content: contentBuf,
      metadata: {
        ...target.metadata,
        change_description: reason ?? `Explicit rollback to immutable v${targetVersion} (${target.id})`,
      },
      actor,
    });
  }

  // ── Phase F: Dependency Graph & Stale Impact Analysis ─────────────────────

  listAllEdges(): ArtifactDependencyEdge[] {
    const rows = this.db.prepare(`SELECT * FROM m64_artifact_dependencies`).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      edge_id: String(r.edge_id),
      source_artifact_id: String(r.source_artifact_id),
      target_artifact_id: String(r.target_artifact_id),
      source_version: Number(r.source_version),
      target_version: Number(r.target_version),
      relationship_type: String(r.relationship_type) as DependencyRelationshipType,
      created_at: String(r.created_at),
    }));
  }

  addDependencyEdge(
    sourceArtifactId: string,
    targetArtifactId: string,
    relationshipType: DependencyRelationshipType = "INPUT_DEPENDENCY",
    actor = "system"
  ): ArtifactDependencyEdge {
    return runInTransaction(this.db, () => {
      const src = this.getArtifact(sourceArtifactId);
      const tgt = this.getArtifact(targetArtifactId);
      if (!src) throw new Error(`Upstream dependency artifact not found: ${sourceArtifactId}`);
      if (!tgt) throw new Error(`Target artifact not found: ${targetArtifactId}`);

      const edges = this.listAllEdges();
      if (wouldCreateCycle(edges, sourceArtifactId, targetArtifactId)) {
        throw new Error(`Dependency cycle rejected: ${sourceArtifactId} -> ${targetArtifactId}`);
      }

      const now = new Date().toISOString();
      const edgeId = `edge-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      this.db
        .prepare(
          `INSERT OR IGNORE INTO m64_artifact_dependencies
           (edge_id, source_artifact_id, target_artifact_id, source_version, target_version, relationship_type, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(edgeId, sourceArtifactId, targetArtifactId, src.version, tgt.version, relationshipType, now);

      this.appendAudit(targetArtifactId, tgt.job_id, actor, "add_dependency", {
        source_artifact_id: sourceArtifactId,
        relationship_type: relationshipType,
      });

      return {
        edge_id: edgeId,
        source_artifact_id: sourceArtifactId,
        target_artifact_id: targetArtifactId,
        source_version: src.version,
        target_version: tgt.version,
        relationship_type: relationshipType,
        created_at: now,
      };
    });
  }

  getArtifactDependencies(artifactId: string): { direct: UniversalArtifact[]; edges: ArtifactDependencyEdge[] } {
    const rows = this.db
      .prepare(`SELECT * FROM m64_artifact_dependencies WHERE target_artifact_id = ?`)
      .all(artifactId) as Array<Record<string, unknown>>;
    const edges = rows.map((r) => ({
      edge_id: String(r.edge_id),
      source_artifact_id: String(r.source_artifact_id),
      target_artifact_id: String(r.target_artifact_id),
      source_version: Number(r.source_version),
      target_version: Number(r.target_version),
      relationship_type: String(r.relationship_type) as DependencyRelationshipType,
      created_at: String(r.created_at),
    }));
    const direct = edges
      .map((e) => this.getArtifact(e.source_artifact_id))
      .filter((a): a is UniversalArtifact => a !== null);
    return { direct, edges };
  }

  getArtifactDependents(artifactId: string): UniversalArtifact[] {
    const rows = this.db
      .prepare(`SELECT target_artifact_id FROM m64_artifact_dependencies WHERE source_artifact_id = ?`)
      .all(artifactId) as Array<{ target_artifact_id: string }>;
    return rows
      .map((r) => this.getArtifact(r.target_artifact_id))
      .filter((a): a is UniversalArtifact => a !== null);
  }

  validateDependencyGraph(jobId?: string): ArtifactGraphValidationReport {
    const all = this.listArtifacts({ job_id: jobId, limit: 200 }).artifacts;
    const ids = new Set(all.map((a) => a.id));
    const edges = this.listAllEdges().filter((e) => !jobId || ids.has(e.target_artifact_id) || ids.has(e.source_artifact_id));
    return validateArtifactDependencyGraph(all, edges);
  }

  analyzeStaleDownstream(changedArtifactId: string): ArtifactStaleImpactReport {
    const changed = this.getArtifact(changedArtifactId);
    if (!changed) throw new Error(`Artifact not found: ${changedArtifactId}`);
    const all = this.listArtifacts({ limit: 200 }).artifacts;
    const edges = this.listAllEdges();
    return computeStaleDownstreamImpact(changed, all, edges);
  }

  // ── Phase I: Multi-Axis Validation, Approval & Lifecycle State Machine ────

  setSemanticValidation(
    artifactId: string,
    validationStatus: ArtifactValidationStatus,
    actor = "system",
    note?: string
  ): UniversalArtifact {
    return runInTransaction(this.db, () => {
      const art = this.getArtifact(artifactId);
      if (!art) throw new Error(`Artifact not found: ${artifactId}`);
      const now = new Date().toISOString();
      this.db
        .prepare(`UPDATE m64_artifacts SET validation_status = ?, updated_at = ? WHERE id = ?`)
        .run(validationStatus, now, artifactId);
      this.db
        .prepare(`UPDATE m64_artifact_versions SET validation_status = ? WHERE artifact_id = ?`)
        .run(validationStatus, artifactId);
      this.appendAudit(artifactId, art.job_id, actor, "set_validation_status", {
        from: art.validation_status,
        to: validationStatus,
        note,
      });
      return this.getArtifact(artifactId)!;
    });
  }

  setApprovalStatus(
    artifactId: string,
    approvalStatus: ArtifactApprovalStatus,
    actor = "system",
    note?: string
  ): UniversalArtifact {
    return runInTransaction(this.db, () => {
      const art = this.getArtifact(artifactId);
      if (!art) throw new Error(`Artifact not found: ${artifactId}`);
      const now = new Date().toISOString();
      this.db
        .prepare(`UPDATE m64_artifacts SET approval_status = ?, updated_at = ? WHERE id = ?`)
        .run(approvalStatus, now, artifactId);
      this.appendAudit(artifactId, art.job_id, actor, "set_approval_status", {
        from: art.approval_status,
        to: approvalStatus,
        note,
      });
      return this.getArtifact(artifactId)!;
    });
  }

  transitionLifecycle(
    artifactId: string,
    toStatus: ArtifactLifecycleStatus,
    actor = "system",
    reason?: string
  ): UniversalArtifact {
    return runInTransaction(this.db, () => {
      const art = this.getArtifact(artifactId);
      if (!art) throw new Error(`Artifact not found: ${artifactId}`);
      if (art.lifecycle_status === toStatus) return art;
      const allowed = VALID_LIFECYCLE_TRANSITIONS[art.lifecycle_status];
      if (!allowed || !allowed.has(toStatus)) {
        throw new Error(`Illegal lifecycle transition for ${artifactId}: ${art.lifecycle_status} -> ${toStatus}`);
      }
      const now = new Date().toISOString();
      const nextStorageClass = toStatus === "ARCHIVED" ? "archived" : art.storage_class;
      this.db
        .prepare(`UPDATE m64_artifacts SET lifecycle_status = ?, storage_class = ?, updated_at = ? WHERE id = ?`)
        .run(toStatus, nextStorageClass, now, artifactId);
      this.appendAudit(artifactId, art.job_id, actor, "lifecycle_transition", {
        from: art.lifecycle_status,
        to: toStatus,
        reason,
      });
      return this.getArtifact(artifactId)!;
    });
  }

  markArtifactInvalid(artifactId: string, reason: string, actor = "system"): UniversalArtifact {
    this.setSemanticValidation(artifactId, "INVALID", actor, reason);
    return this.transitionLifecycle(artifactId, "INVALID", actor, reason);
  }

  archiveArtifact(artifactId: string, actor = "system", reason = "Archived by operator"): UniversalArtifact {
    return this.transitionLifecycle(artifactId, "ARCHIVED", actor, reason);
  }

  /**
   * Safe deletion honoring:
   * - Preserve immutable history (row retained in DELETED state + audit trail)
   * - Prevent deletion of referenced artifacts unless dependency policy permits
   * - Never delete user-created external_protected files
   * - Decrement blob ref_count and physically remove managed CAS blob ONLY when ref_count === 0
   */
  deleteArtifactSafely(
    artifactId: string,
    actor: string,
    opts?: { allowReferenced?: boolean; reason?: string }
  ): { deleted: boolean; blob_removed: boolean; remaining_blob_refs: number } {
    return runInTransaction(this.db, () => {
      const art = this.getArtifact(artifactId);
      if (!art) throw new Error(`Artifact not found: ${artifactId}`);
      if (art.lifecycle_status === "DELETED") {
        return { deleted: true, blob_removed: false, remaining_blob_refs: this.getBlobRefCount(art.content_hash) };
      }

      const activeDependents = this.getArtifactDependents(artifactId).filter((d) => d.lifecycle_status !== "DELETED");
      if (activeDependents.length > 0 && !opts?.allowReferenced) {
        const err = new Error(
          `Cannot delete artifact ${artifactId}: still referenced by ${activeDependents.length} active dependent artifact(s)`
        );
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }

      if (art.lifecycle_status !== "DELETION_PENDING") {
        this.transitionLifecycle(artifactId, "DELETION_PENDING", actor, opts?.reason ?? "Deletion requested");
      }
      this.transitionLifecycle(artifactId, "DELETED", actor, opts?.reason ?? "Deletion executed");

      // Invalidate any cache entries pointing to this artifact
      this.db.prepare(`UPDATE m64_artifact_cache SET valid = 0 WHERE artifact_id = ?`).run(artifactId);

      // Decrement blob reference count safely
      this.db
        .prepare(`UPDATE m64_artifact_blobs SET ref_count = MAX(0, ref_count - 1) WHERE content_hash = ?`)
        .run(art.content_hash);

      const blobRow = this.db
        .prepare(`SELECT * FROM m64_artifact_blobs WHERE content_hash = ?`)
        .get(art.content_hash) as Record<string, unknown> | undefined;

      const remainingRefs = Number(blobRow?.ref_count ?? 0);
      let blobRemoved = false;

      if (
        blobRow &&
        remainingRefs === 0 &&
        String(blobRow.adapter) === "local_cas" &&
        Number(blobRow.external_protected) === 0
      ) {
        blobRemoved = this.localStorage.deleteManagedBlob(String(blobRow.relative_key));
        this.db.prepare(`DELETE FROM m64_artifact_blobs WHERE content_hash = ?`).run(art.content_hash);
      }

      this.appendAudit(artifactId, art.job_id, actor, "safe_delete", {
        blob_removed: blobRemoved,
        remaining_blob_refs: remainingRefs,
        external_protected: art.storage_location.external_protected,
      });

      return { deleted: true, blob_removed: blobRemoved, remaining_blob_refs: remainingRefs };
    });
  }

  getBlobRefCount(contentHash: string): number {
    const row = this.db.prepare(`SELECT ref_count FROM m64_artifact_blobs WHERE content_hash = ?`).get(contentHash) as
      | { ref_count: number }
      | undefined;
    return Number(row?.ref_count ?? 0);
  }

  // ── Phase K: Verified Cache & Reuse (with M6.0/M6.3 Scheduler Awareness) ──

  putCache(opts: {
    cache_key: string;
    artifact_id: string;
    config_hash: string;
    input_dependency_hashes: Record<string, string>;
    producer: string;
    producer_version: string;
  }): void {
    const art = this.getArtifact(opts.artifact_id);
    if (!art) throw new Error(`Cannot cache missing artifact: ${opts.artifact_id}`);
    if (art.lifecycle_status === "INVALID" || art.lifecycle_status === "DELETED") {
      throw new Error(`Cannot cache artifact in lifecycle state ${art.lifecycle_status}`);
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO m64_artifact_cache
         (cache_key, artifact_id, config_hash, input_hashes_json, producer, producer_version, size_bytes, valid, hit_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           artifact_id = excluded.artifact_id,
           config_hash = excluded.config_hash,
           input_hashes_json = excluded.input_hashes_json,
           producer = excluded.producer,
           producer_version = excluded.producer_version,
           size_bytes = excluded.size_bytes,
           valid = 1,
           created_at = excluded.created_at`
      )
      .run(
        opts.cache_key,
        opts.artifact_id,
        opts.config_hash,
        JSON.stringify(opts.input_dependency_hashes),
        opts.producer,
        opts.producer_version,
        art.size_bytes,
        now
      );
  }

  /**
   * 5-condition strict cache hit check:
   * 1. Input dependencies match
   * 2. Config hash matches
   * 3. Live SHA256 artifact integrity passes
   * 4. Producer & producer version match
   * 5. Validation requirements satisfied
   */
  checkCache(input: ArtifactCacheLookupInput): ArtifactCacheLookupResult {
    const row = this.db.prepare(`SELECT * FROM m64_artifact_cache WHERE cache_key = ?`).get(input.cache_key) as
      | Record<string, unknown>
      | undefined;
    if (!row || Number(row.valid) !== 1) {
      this.cacheMisses++;
      return { hit: false, reason: "Cache entry absent or invalidated", artifact: null, integrity_verified: false, cache_key: input.cache_key };
    }

    if (String(row.config_hash) !== input.config_hash) {
      this.cacheMisses++;
      return { hit: false, reason: "Configuration hash mismatch", artifact: null, integrity_verified: false, cache_key: input.cache_key };
    }

    const storedHashes = JSON.parse(String(row.input_hashes_json || "{}")) as Record<string, string>;
    const reqKeys = Object.keys(input.input_dependency_hashes).sort();
    const storedKeys = Object.keys(storedHashes).sort();
    if (
      reqKeys.length !== storedKeys.length ||
      reqKeys.some((k, idx) => k !== storedKeys[idx] || storedHashes[k] !== input.input_dependency_hashes[k])
    ) {
      this.cacheMisses++;
      return { hit: false, reason: "Input dependency hashes changed (stale cache)", artifact: null, integrity_verified: false, cache_key: input.cache_key };
    }

    if (String(row.producer) !== input.producer || String(row.producer_version) !== input.producer_version) {
      this.cacheMisses++;
      return { hit: false, reason: "Producer version incompatible", artifact: null, integrity_verified: false, cache_key: input.cache_key };
    }

    const artifact = this.getArtifact(String(row.artifact_id));
    if (!artifact || artifact.lifecycle_status === "INVALID" || artifact.lifecycle_status === "DELETED") {
      this.cacheMisses++;
      this.invalidateCache(input.cache_key);
      return { hit: false, reason: "Referenced artifact missing or invalid", artifact: null, integrity_verified: false, cache_key: input.cache_key };
    }

    if (input.require_validation && input.require_validation.length > 0 && !input.require_validation.includes(artifact.validation_status)) {
      this.cacheMisses++;
      return {
        hit: false,
        reason: `Validation requirement unsatisfied (got ${artifact.validation_status})`,
        artifact: null,
        integrity_verified: false,
        cache_key: input.cache_key,
      };
    }

    const integrity = this.verifyArtifact(artifact.id, "cache_verifier");
    if (integrity.integrity_status !== "VERIFIED") {
      this.cacheMisses++;
      this.invalidateCache(input.cache_key);
      return {
        hit: false,
        reason: `Integrity verification failed (${integrity.integrity_status}): refusing corrupted cache reuse`,
        artifact: null,
        integrity_verified: false,
        cache_key: input.cache_key,
      };
    }

    this.cacheHits++;
    this.db
      .prepare(`UPDATE m64_artifact_cache SET hit_count = hit_count + 1, last_hit_at = ? WHERE cache_key = ?`)
      .run(new Date().toISOString(), input.cache_key);

    return {
      hit: true,
      reason: "All 5 cache invariants verified (inputs, config, SHA256, producer, validation)",
      artifact: this.getArtifact(artifact.id),
      integrity_verified: true,
      cache_key: input.cache_key,
    };
  }

  invalidateCache(cacheKey: string): void {
    this.db.prepare(`UPDATE m64_artifact_cache SET valid = 0 WHERE cache_key = ?`).run(cacheKey);
    this.cacheInvalidations++;
  }

  getCacheStats(): ArtifactCacheStats {
    const totals = this.db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN valid = 1 THEN 1 ELSE 0 END) AS valid_cnt,
                COALESCE(SUM(CASE WHEN valid = 1 THEN size_bytes ELSE 0 END), 0) AS total_bytes
         FROM m64_artifact_cache`
      )
      .get() as { total: number; valid_cnt: number | null; total_bytes: number };

    return {
      total_entries: Number(totals?.total ?? 0),
      valid_entries: Number(totals?.valid_cnt ?? 0),
      hits: this.cacheHits,
      misses: this.cacheMisses,
      invalidations: this.cacheInvalidations,
      total_cached_bytes: Number(totals?.total_bytes ?? 0),
      max_cache_bytes: this.maxCacheBytes,
      scheduler_free_ram_mb: this.scheduler ? this.scheduler.getSnapshot().host.freeRamMb : null,
    };
  }

  // ── Phase L: Authorization, Safe Download & Storage Usage ─────────────────

  authorizeAccess(user: AuthUser | undefined, artifact: UniversalArtifact): { allowed: boolean; reason: string } {
    return authorizeM6JobAccess(user, artifact.owner_id);
  }

  getAuthorizedDownloadInfo(
    artifactId: string,
    user: AuthUser | undefined
  ): { allowed: boolean; statusCode: number; reason: string; filePath?: string; mimeType?: string; filename?: string } {
    const art = this.getArtifact(artifactId);
    if (!art) return { allowed: false, statusCode: 404, reason: "Artifact not found" };
    const auth = this.authorizeAccess(user, art);
    if (!auth.allowed) return { allowed: false, statusCode: 403, reason: auth.reason };
    if (art.lifecycle_status === "DELETED") {
      return { allowed: false, statusCode: 410, reason: "Artifact has been deleted" };
    }
    const safePath =
      art.storage_location.adapter === "local_cas"
        ? this.localStorage.resolveSafePath(art.storage_location.relative_key)
        : this.projectStorage.resolveSafePath(art.storage_location.relative_key);
    if (!fs.existsSync(safePath)) {
      return { allowed: false, statusCode: 404, reason: "Physical artifact file missing on disk" };
    }
    const realCheck = assertSafeContainedRealpath(safePath, [
      this.localStorage.rootDir,
      this.projectStorage.rootDir,
    ]);
    if (!realCheck.safe) {
      return { allowed: false, statusCode: 403, reason: realCheck.reason };
    }
    return {
      allowed: true,
      statusCode: 200,
      reason: "Authorized",
      filePath: realCheck.resolvedRealpath ?? safePath,
      mimeType: art.detected_mime_type || art.mime_type,
      filename: sanitizeArtifactFilename(art.name),
    };
  }

  sanitizeArtifactForApi(art: UniversalArtifact): SanitizedUniversalArtifact {
    const { absolute_path: _stripped, ...safeLoc } = art.storage_location;
    return {
      ...art,
      storage_location: safeLoc,
    };
  }

  getStorageUsage(ownerId?: string): StorageUsageSummary {
    const list = this.listArtifacts({ owner_id: ownerId, limit: 200 }).artifacts;
    const byType: Record<string, number> = {};
    const byIntegrity: Record<string, number> = {};
    const byLifecycle: Record<string, number> = {};
    const uniqueHashes = new Map<string, number>();

    let logicalBytes = 0;
    let active = 0;
    let archived = 0;
    let deleted = 0;

    for (const a of list) {
      byType[a.type] = (byType[a.type] ?? 0) + 1;
      byIntegrity[a.integrity_status] = (byIntegrity[a.integrity_status] ?? 0) + 1;
      byLifecycle[a.lifecycle_status] = (byLifecycle[a.lifecycle_status] ?? 0) + 1;

      if (a.lifecycle_status === "DELETED") {
        deleted++;
      } else {
        if (a.lifecycle_status === "ARCHIVED") archived++;
        else active++;
        logicalBytes += a.size_bytes;
        if (!uniqueHashes.has(a.content_hash)) uniqueHashes.set(a.content_hash, a.size_bytes);
      }
    }

    let physicalDedupBytes = 0;
    for (const sz of uniqueHashes.values()) physicalDedupBytes += sz;

    return {
      total_artifacts: list.length,
      active_artifacts: active,
      archived_artifacts: archived,
      deleted_artifacts: deleted,
      unique_blobs: uniqueHashes.size,
      logical_bytes: logicalBytes,
      physical_dedup_bytes: physicalDedupBytes,
      dedup_savings_bytes: Math.max(0, logicalBytes - physicalDedupBytes),
      by_type: byType,
      by_integrity: byIntegrity,
      by_lifecycle: byLifecycle,
      disk_free_bytes: this.localStorage.getFreeSpaceBytes(),
    };
  }
}
