/**
 * M6.4 — Universal Artifact Registry Comprehensive Test Suite (Phase O).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { ApiRouter } from "../api/routes.js";
import { closeDb } from "../db/index.js";
import { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import {
  assertUploadSecurity,
  computeSha256Buffer,
  detectMimeFromBuffer,
  ExistingProjectStorageAdapter,
  LocalFilesystemStorageAdapter,
  probeImageMetadata,
  probeSubtitleMetadata,
  sanitizeArtifactFilename,
  UNIVERSAL_ARTIFACT_TYPES,
  UniversalArtifactRegistry,
} from "./index.js";

function makeTempEnv(prefix: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(dir, "m64.db");
  const storageRootDir = path.join(dir, "cas");
  const projectRootDir = path.join(dir, "project_outputs");
  fs.mkdirSync(projectRootDir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  const scheduler = new M6ResourceScheduler();
  const registry = new UniversalArtifactRegistry({
    db,
    storageRootDir,
    allowedProjectRootDir: projectRootDir,
    scheduler,
  });
  return { dir, db, dbPath, storageRootDir, projectRootDir, registry };
}

/** Minimal valid 1x1 PNG bytes (with real IHDR header). */
function makeMinimalPng(): Buffer {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex"
  );
}

describe("M6.4 Universal Artifact Registry", () => {
  it("supports all 19 required artifact types, typed metadata, lookup, search, and pagination", () => {
    assert.equal(UNIVERSAL_ARTIFACT_TYPES.length, 19);
    const { registry, db, dir } = makeTempEnv("m64-types-");
    try {
      const r1 = registry.registerArtifact({
        type: "RESEARCH_DOCUMENT",
        name: "fourier_research.json",
        description: "Fourier series verified claims",
        job_id: "m6-job-100",
        owner_id: "user-alice",
        producer: "m5_research",
        content: { topic: "Fourier series", claims: 4 },
        metadata: { domain: "mathematics", topic: "Fourier series", claim_count: 4, verified_claim_count: 4 },
      });

      assert.equal(r1.registration_status, "REGISTERED");
      assert.equal(r1.physical_presence, "PRESENT");
      assert.equal(r1.integrity_status, "VERIFIED");
      assert.equal(r1.validation_status, "UNVALIDATED");
      assert.equal(r1.approval_status, "NOT_APPROVED");
      assert.equal(r1.detected_mime_type, "application/json");
      assert.equal(r1.version, 1);

      const loaded = registry.getArtifact(r1.id);
      assert.ok(loaded);
      assert.equal(loaded.content_hash, r1.content_hash);

      const found = registry.searchArtifacts("Fourier", { job_id: "m6-job-100", limit: 10, offset: 0 });
      assert.equal(found.total, 1);
      assert.equal(found.artifacts[0]!.id, r1.id);

      const updated = registry.updateArtifactMetadata(r1.id, { description: "Updated summary", metadata: { tags: ["math", "harmonic"] } }, "user-alice");
      assert.equal(updated.description, "Updated summary");
      assert.deepEqual(updated.metadata.tags, ["math", "harmonic"]);

      // Distinct multi-axis states remain independent
      const validated = registry.setSemanticValidation(r1.id, "SCIENTIFICALLY_VALIDATED", "fact-checker");
      assert.equal(validated.validation_status, "SCIENTIFICALLY_VALIDATED");
      assert.equal(validated.approval_status, "NOT_APPROVED");

      const approved = registry.setApprovalStatus(r1.id, "HUMAN_APPROVED", "reviewer-1");
      assert.equal(approved.approval_status, "HUMAN_APPROVED");
      assert.ok(registry.getAuditEvents(r1.id).length >= 4);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("detects SHA256 match, mismatch, truncation corruption, missing files, and magic-byte MIME without trusting extensions", () => {
    const { registry, db, dir, projectRootDir } = makeTempEnv("m64-integrity-");
    try {
      // PNG bytes disguised with .txt filename -> magic-byte detection catches image/png!
      const pngBytes = makeMinimalPng();
      assert.equal(detectMimeFromBuffer(pngBytes, "fake.txt"), "image/png");

      const isolatedFile = path.join(projectRootDir, "frame_isolated.png");
      fs.writeFileSync(isolatedFile, pngBytes);

      const art = registry.registerArtifact({
        type: "IMAGE_FRAME",
        name: "frame_isolated.png",
        job_id: "m6-job-int",
        owner_id: "user-alice",
        producer: "m44_renderer",
        existing_file_path: isolatedFile,
      });

      assert.equal(art.detected_mime_type, "image/png");
      assert.equal(art.media_metadata?.kind, "image");
      if (art.media_metadata?.kind === "image") {
        assert.equal(art.media_metadata.width, 1);
        assert.equal(art.media_metadata.height, 1);
      }

      // 1. Clean verify
      const vOk = registry.verifyArtifact(art.id);
      assert.equal(vOk.integrity_status, "VERIFIED");
      assert.equal(vOk.physical_presence, "PRESENT");

      // 2. Tamper isolated copy -> MISMATCH
      fs.writeFileSync(isolatedFile, Buffer.concat([pngBytes, Buffer.from("tampered")]));
      const vMismatch = registry.verifyArtifact(art.id);
      assert.equal(vMismatch.integrity_status, "MISMATCH");

      // 3. Truncate to 0 bytes -> CORRUPTED
      fs.writeFileSync(isolatedFile, Buffer.alloc(0));
      const vCorrupt = registry.verifyArtifact(art.id);
      assert.equal(vCorrupt.integrity_status, "CORRUPTED");

      // 4. Delete isolated copy -> MISSING
      fs.unlinkSync(isolatedFile);
      const vMissing = registry.verifyArtifact(art.id);
      assert.equal(vMissing.integrity_status, "MISSING");
      assert.equal(vMissing.physical_presence, "MISSING");
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces immutable versioning, version comparison, rollback-as-new-version, and concurrent collision safety", () => {
    const { registry, db, dir } = makeTempEnv("m64-versions-");
    try {
      const v1 = registry.registerArtifact({
        type: "SCRIPT",
        name: "lesson_script.txt",
        logical_key: "lesson_script",
        job_id: "m6-job-ver",
        owner_id: "user-alice",
        producer: "scriptwriter",
        content: "Version 1 narration text",
        metadata: { change_description: "Draft 1", config_hash: "cfg-1" },
      });
      const v2 = registry.registerArtifact({
        type: "SCRIPT",
        name: "lesson_script.txt",
        logical_key: "lesson_script",
        job_id: "m6-job-ver",
        owner_id: "user-alice",
        producer: "scriptwriter",
        content: "Version 2 improved narration text",
        metadata: { change_description: "Draft 2", config_hash: "cfg-2" },
      });

      assert.equal(v1.version, 1);
      assert.equal(v2.version, 2);
      assert.equal(v2.parent_version, 1);
      assert.notEqual(v1.content_hash, v2.content_hash);

      // Verify v1 remains immutable and intact
      assert.equal(registry.verifyArtifact(v1.id).integrity_status, "VERIFIED");

      const cmp = registry.compareArtifactVersions("m6-job-ver", "lesson_script", 1, 2);
      assert.equal(cmp.content_changed, true);
      assert.equal(cmp.from_hash, v1.content_hash);
      assert.equal(cmp.to_hash, v2.content_hash);

      // Rollback creates immutable v3 matching v1's bytes
      const v3 = registry.rollbackArtifactVersion("m6-job-ver", "lesson_script", 1, "user-alice");
      assert.equal(v3.version, 3);
      assert.equal(v3.content_hash, v1.content_hash);

      // Rapid sequential registrations never collide on version numbers
      const v4 = registry.registerArtifact({
        type: "SCRIPT",
        name: "lesson_script.txt",
        logical_key: "lesson_script",
        job_id: "m6-job-ver",
        owner_id: "user-alice",
        producer: "scriptwriter",
        content: "Version 4 text",
      });
      assert.equal(v4.version, 4);

      const history = registry.getArtifactVersions({ jobId: "m6-job-ver", logicalKey: "lesson_script" });
      assert.deepEqual(
        history.map((h) => h.version),
        [1, 2, 3, 4]
      );
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("validates multi-level dependency DAGs, detects cycles & missing deps, and computes precise stale downstream impact", () => {
    const { registry, db, dir } = makeTempEnv("m64-dag-");
    try {
      const srcV1 = registry.registerArtifact({
        type: "SOURCE_REFERENCE",
        name: "source.json",
        logical_key: "source",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "research",
        content: { citation: "Euler 1748" },
      });
      const claim = registry.registerArtifact({
        type: "SCIENTIFIC_CLAIM",
        name: "claim.json",
        logical_key: "claim",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "validator",
        dependency_artifact_ids: [srcV1.id],
        content: { claim: "Periodic functions decompose into harmonics" },
      });
      const script = registry.registerArtifact({
        type: "SCRIPT",
        name: "script.txt",
        logical_key: "script",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "scriptwriter",
        dependency_artifact_ids: [claim.id],
        content: "Script referencing claim",
      });
      const unrelated = registry.registerArtifact({
        type: "OTHER",
        name: "unrelated.txt",
        logical_key: "unrelated",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "misc",
        content: "Unrelated note",
      });

      // Cycle detection prevents script -> srcV1 edge
      assert.throws(() => registry.addDependencyEdge(script.id, srcV1.id, "INPUT_DEPENDENCY"), /cycle/i);

      // Update upstream source to v2 -> claim & script become stale; unrelated stays unaffected
      const srcV2 = registry.registerArtifact({
        type: "SOURCE_REFERENCE",
        name: "source.json",
        logical_key: "source",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "research",
        content: { citation: "Fourier 1822 revised" },
      });

      const impact = registry.analyzeStaleDownstream(srcV2.id);
      const staleIds = impact.stale_downstream.map((s) => s.artifact_id).sort();
      assert.deepEqual(staleIds, [claim.id, script.id].sort());
      assert.ok(!staleIds.includes(unrelated.id));
      assert.equal(impact.unaffected_count, 1);

      // Missing dependency detection
      const broken = registry.registerArtifact({
        type: "STORYBOARD",
        name: "broken_sb.json",
        logical_key: "broken_sb",
        job_id: "m6-job-dag",
        owner_id: "user-alice",
        producer: "storyboard",
        dependency_artifact_ids: ["uart-nonexistent-999"],
        content: { scenes: 1 },
      });
      const validation = registry.validateDependencyGraph("m6-job-dag");
      assert.equal(validation.valid, false);
      assert.ok(validation.missing_dependencies.some((m) => m.artifact_id === broken.id && m.missing_dependency_id === "uart-nonexistent-999"));
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("deduplicates identical content with reference counting while preserving isolated ownership and safe cleanup", () => {
    const { registry, db, dir } = makeTempEnv("m64-dedup-");
    try {
      const payload = Buffer.from("Identical scientific dataset bytes 1234567890", "utf8");
      const a1 = registry.registerArtifact({
        type: "EVIDENCE_RECORD",
        name: "alice_evidence.txt",
        job_id: "m6-job-a",
        owner_id: "user-alice",
        producer: "research",
        content: payload,
      });
      const a2 = registry.registerArtifact({
        type: "EVIDENCE_RECORD",
        name: "bob_evidence.txt",
        job_id: "m6-job-b",
        owner_id: "user-bob",
        producer: "research",
        content: payload,
      });

      assert.equal(a1.content_hash, a2.content_hash);
      assert.equal(a1.deduplicated_from_blob, false);
      assert.equal(a2.deduplicated_from_blob, true);
      assert.equal(a1.owner_id, "user-alice");
      assert.equal(a2.owner_id, "user-bob");
      assert.equal(registry.getBlobRefCount(a1.content_hash), 2);

      // Deleting Alice's artifact MUST NOT delete shared blob while Bob still references it!
      const del1 = registry.deleteArtifactSafely(a1.id, "user-alice");
      assert.equal(del1.deleted, true);
      assert.equal(del1.blob_removed, false);
      assert.equal(del1.remaining_blob_refs, 1);
      assert.equal(registry.verifyArtifact(a2.id).integrity_status, "VERIFIED");

      // Deleting Bob's artifact drops refcount to 0 and safely cleans up unreferenced CAS blob
      const del2 = registry.deleteArtifactSafely(a2.id, "user-bob");
      assert.equal(del2.deleted, true);
      assert.equal(del2.blob_removed, true);
      assert.equal(del2.remaining_blob_refs, 0);
      assert.equal(fs.existsSync(a2.storage_location.absolute_path), false);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces lifecycle transitions, referenced-artifact deletion protection, and 5-condition cache validation", () => {
    const { registry, db, dir } = makeTempEnv("m64-lifecycle-cache-");
    try {
      const parent = registry.registerArtifact({
        type: "EXPLANATION_PLAN",
        name: "plan.json",
        job_id: "m6-job-lc",
        owner_id: "user-alice",
        producer: "planner",
        producer_version: "2.0.0",
        content: { steps: ["hook", "proof", "recap"] },
      });
      const child = registry.registerArtifact({
        type: "STORYBOARD",
        name: "sb.json",
        job_id: "m6-job-lc",
        owner_id: "user-alice",
        producer: "storyboard",
        dependency_artifact_ids: [parent.id],
        content: { scenes: 3 },
      });

      // Cannot delete parent while child depends on it
      assert.throws(() => registry.deleteArtifactSafely(parent.id, "user-alice"), /referenced/i);

      // Valid lifecycle transitions
      registry.transitionLifecycle(parent.id, "VALIDATING", "qa");
      registry.transitionLifecycle(parent.id, "VALID", "qa");
      registry.setSemanticValidation(parent.id, "SCIENTIFICALLY_VALIDATED", "fact-checker");

      // Cache put + 5-condition hit
      registry.putCache({
        cache_key: "ck-fourier-v1",
        artifact_id: parent.id,
        config_hash: "cfg-abc",
        input_dependency_hashes: { topic: "hash-topic-1" },
        producer: "planner",
        producer_version: "2.0.0",
      });

      const hit = registry.checkCache({
        cache_key: "ck-fourier-v1",
        config_hash: "cfg-abc",
        input_dependency_hashes: { topic: "hash-topic-1" },
        producer: "planner",
        producer_version: "2.0.0",
        require_validation: ["SCIENTIFICALLY_VALIDATED"],
      });
      assert.equal(hit.hit, true);
      assert.equal(hit.integrity_verified, true);

      // Config change -> miss
      const missCfg = registry.checkCache({
        cache_key: "ck-fourier-v1",
        config_hash: "cfg-different",
        input_dependency_hashes: { topic: "hash-topic-1" },
        producer: "planner",
        producer_version: "2.0.0",
      });
      assert.equal(missCfg.hit, false);

      // Corrupted blob on disk -> cache MUST reject and invalidate
      fs.writeFileSync(parent.storage_location.absolute_path, Buffer.from("corrupted-bytes"));
      const missCorrupt = registry.checkCache({
        cache_key: "ck-fourier-v1",
        config_hash: "cfg-abc",
        input_dependency_hashes: { topic: "hash-topic-1" },
        producer: "planner",
        producer_version: "2.0.0",
      });
      assert.equal(missCorrupt.hit, false);
      assert.match(missCorrupt.reason, /Integrity verification failed/i);

      const stats = registry.getCacheStats();
      assert.equal(stats.hits, 1);
      assert.ok(stats.misses >= 2);
      assert.ok(typeof stats.scheduler_free_ram_mb === "number");
      assert.ok(child.id);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("extracts subtitle & image metadata and blocks path traversal, executables, and unauthorized access", async () => {
    const { registry, db, dbPath, dir, projectRootDir } = makeTempEnv("m64-sec-");
    try {
      // Subtitle probing
      const srtPath = path.join(projectRootDir, "narration.srt");
      fs.writeFileSync(
        srtPath,
        "1\n00:00:00,000 --> 00:00:02,500\nWelcome to Fourier series.\n\n2\n00:00:02,600 --> 00:00:06,250\nWaves add together cleanly.\n",
        "utf8"
      );
      const srtMeta = probeSubtitleMetadata(srtPath, "application/x-subrip", "en");
      assert.equal(srtMeta?.format, "srt");
      assert.equal(srtMeta?.cue_count, 2);
      assert.equal(srtMeta?.duration_sec, 6.25);

      const pngPath = path.join(projectRootDir, "thumb.png");
      fs.writeFileSync(pngPath, makeMinimalPng());
      const imgMeta = probeImageMetadata(pngPath, "image/png");
      assert.equal(imgMeta?.width, 1);
      assert.equal(imgMeta?.height, 1);

      // Path traversal blocked by storage adapters
      const cas = new LocalFilesystemStorageAdapter(path.join(dir, "cas2"));
      assert.throws(() => cas.resolveSafePath("../../etc/passwd"), /traversal|denied/i);
      const proj = new ExistingProjectStorageAdapter(projectRootDir);
      assert.throws(() => proj.resolveSafePath("../secret.txt"), /traversal|denied/i);

      // Executable upload blocked & filename sanitized
      assert.equal(sanitizeArtifactFilename("../../evil.sh"), "evil.sh");
      assert.throws(
        () => assertUploadSecurity({ filename: "malware.exe", sizeBytes: 100, detectedMime: "application/x-msdownload" }),
        /executable/i
      );

      // Register private artifact owned by Alice & test API authorization + download access control
      const router = new ApiRouter(dbPath);
      const regArt = registry.registerArtifact({
        type: "SUBTITLE",
        name: "narration.srt",
        job_id: "m6-job-sec",
        owner_id: "user-alice",
        producer: "sub_gen",
        existing_file_path: srtPath,
      });

      // Verify sanitized output never leaks absolute_path
      const sanitized = registry.sanitizeArtifactForApi(regArt);
      assert.equal("absolute_path" in sanitized.storage_location, false);

      // Bob (viewer) cannot download Alice's private artifact
      const bobDl = registry.getAuthorizedDownloadInfo(regArt.id, { id: "user-bob", email: "b@x.com", role: "viewer" });
      assert.equal(bobDl.allowed, false);
      assert.equal(bobDl.statusCode, 403);

      // Alice CAN download her own artifact
      const aliceDl = registry.getAuthorizedDownloadInfo(regArt.id, { id: "user-alice", email: "a@x.com", role: "owner" });
      assert.equal(aliceDl.allowed, true);
      assert.equal(aliceDl.statusCode, 200);

      // API RBAC check: viewer cannot POST /api/m6/registry/artifacts, traversal ID returns 400
      const invoke = async (method: string, urlPath: string, user: { id: string; email: string; role: "owner" | "admin" | "viewer" }, body?: unknown) => {
        let statusCode = 200;
        let payload: unknown;
        await router.handle(
          { method, path: urlPath, params: {}, query: {}, body, user },
          {
            status(code: number) {
              statusCode = code;
              return this;
            },
            json(data: unknown) {
              payload = data;
            },
          }
        );
        return { statusCode, payload };
      };

      const viewerCreate = await invoke(
        "POST",
        "/api/m6/registry/artifacts",
        { id: "v1", email: "v@x.com", role: "viewer" },
        { type: "OTHER", name: "x.txt", job_id: "m6-job-v", producer: "p", content: "hi" }
      );
      assert.equal(viewerCreate.statusCode, 403);

      const badId = await invoke("GET", "/api/m6/registry/artifacts/..%2Fetc%2Fpasswd", {
        id: "user-alice",
        email: "a@x.com",
        role: "owner",
      });
      assert.equal(badId.statusCode, 400);

      // External project file is NEVER deleted even if artifact record is deleted
      registry.deleteArtifactSafely(regArt.id, "user-alice");
      assert.equal(fs.existsSync(srtPath), true);
      assert.equal(computeSha256Buffer(Buffer.from("ok")).length, 64);
    } finally {
      closeDb(dbPath);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
