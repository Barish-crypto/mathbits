/**
 * M6.4 Phase N — Live Isolated Artifact Registry Experiments (Experiments A–F).
 *
 * Uses strictly isolated directories under `outputs/m64_live/` — NEVER modifies or
 * deletes any existing user or production files.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { M6ResourceScheduler } from "../src/m6/resourceScheduler.js";
import { UniversalArtifactRegistry } from "../src/m64/index.js";
import { getFFmpegCommand } from "../src/utils/platform.js";

const LIVE_ROOT = path.resolve(process.cwd(), "outputs", "m64_live");
fs.rmSync(LIVE_ROOT, { recursive: true, force: true });
fs.mkdirSync(LIVE_ROOT, { recursive: true });

const PROJECT_ISOLATED = path.join(LIVE_ROOT, "isolated_media");
fs.mkdirSync(PROJECT_ISOLATED, { recursive: true });

const db = new DatabaseSync(path.join(LIVE_ROOT, "m64_live.db"));
db.exec("PRAGMA foreign_keys = ON;");

const registry = new UniversalArtifactRegistry({
  db,
  storageRootDir: path.join(LIVE_ROOT, "cas"),
  allowedProjectRootDir: PROJECT_ISOLATED,
  scheduler: new M6ResourceScheduler(),
});

// Source an actual freshly rendered M6.2 MP4 (read-only copy into isolated dir)
const M62_SAMPLE_MP4 = path.resolve(
  process.cwd(),
  "outputs",
  "m62_live",
  "jobs",
  "m6-1796825891885-7b212a",
  "work",
  "m45",
  "m43_jobs",
  "m43-1796825892209-fd40c0",
  "final.mp4"
);

const isolatedMp4 = path.join(PROJECT_ISOLATED, "fourier_isolated_copy.mp4");
fs.copyFileSync(M62_SAMPLE_MP4, isolatedMp4);

// Extract isolated real WAV audio clip from the isolated MP4 copy using local free FFmpeg
const isolatedAudio = path.join(PROJECT_ISOLATED, "fourier_isolated_audio.wav");
execFileSync(
  getFFmpegCommand(),
  ["-y", "-i", isolatedMp4, "-t", "5", "-vn", "-acodec", "pcm_s16le", "-ar", "48000", "-ac", "1", isolatedAudio],
  { stdio: "ignore", windowsHide: true }
);

// Minimal valid 1x1 PNG
const isolatedPng = path.join(PROJECT_ISOLATED, "fourier_frame.png");
fs.writeFileSync(
  isolatedPng,
  Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex"
  )
);

const isolatedSrt = path.join(PROJECT_ISOLATED, "fourier_subtitles.srt");
fs.writeFileSync(
  isolatedSrt,
  "1\n00:00:00,000 --> 00:00:04,500\nFourier series decomposes periodic signals into sines and cosines.\n\n2\n00:00:04,600 --> 00:00:09,000\nEach harmonic refines the square wave approximation.\n",
  "utf8"
);

// ── EXPERIMENT A: REGISTRATION (8 artifact types) ───────────────────────────
const expA_research = registry.registerArtifact({
  type: "RESEARCH_DOCUMENT",
  name: "fourier_research.json",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "m5_research",
  content: { topic: "Fourier series", verified_claims: 5 },
  metadata: { domain: "mathematics", topic: "Fourier series", claim_count: 5, verified_claim_count: 5 },
});
const expA_script = registry.registerArtifact({
  type: "SCRIPT",
  name: "fourier_script.txt",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "scriptwriter",
  dependency_artifact_ids: [expA_research.id],
  content: "Hook: How can smooth sine waves build a sharp square wave?",
});
const expA_storyboard = registry.registerArtifact({
  type: "STORYBOARD",
  name: "fourier_storyboard.json",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "ai_director",
  dependency_artifact_ids: [expA_script.id],
  content: { scenes: 6, durationSec: 52 },
});
const expA_image = registry.registerArtifact({
  type: "IMAGE_FRAME",
  name: "fourier_frame.png",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "m44_renderer",
  dependency_artifact_ids: [expA_storyboard.id],
  existing_file_path: isolatedPng,
});
const expA_audio = registry.registerArtifact({
  type: "AUDIO",
  name: "fourier_isolated_audio.wav",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "edge_tts_free",
  dependency_artifact_ids: [expA_script.id],
  existing_file_path: isolatedAudio,
});
const expA_subtitle = registry.registerArtifact({
  type: "SUBTITLE",
  name: "fourier_subtitles.srt",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "subtitle_sync",
  dependency_artifact_ids: [expA_audio.id],
  existing_file_path: isolatedSrt,
  metadata: { language: "en" },
});
const expA_mp4 = registry.registerArtifact({
  type: "FINAL_VIDEO",
  name: "fourier_isolated_copy.mp4",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "ffmpeg_cpu",
  dependency_artifact_ids: [expA_storyboard.id, expA_audio.id, expA_subtitle.id],
  existing_file_path: isolatedMp4,
});
const expA_qc = registry.registerArtifact({
  type: "QC_REPORT",
  name: "fourier_qc.json",
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "independent_qa",
  dependency_artifact_ids: [expA_mp4.id],
  content: { automated_verdict: "PASS", human_review: "NOT_VERIFIED" },
  metadata: { qa_verdict: "PASS" },
});

// ── EXPERIMENT B: INTEGRITY (match, mismatch, missing on isolated copy) ─────
const integrityTarget = path.join(PROJECT_ISOLATED, "integrity_probe_copy.txt");
fs.writeFileSync(integrityTarget, "Original verified scientific claim payload", "utf8");
const expB_art = registry.registerArtifact({
  type: "SCIENTIFIC_CLAIM",
  name: "integrity_probe_copy.txt",
  job_id: "m64-exp-b",
  owner_id: "owner-live",
  producer: "fact_checker",
  existing_file_path: integrityTarget,
});
const expB_match = registry.verifyArtifact(expB_art.id, "exp_b");
fs.writeFileSync(integrityTarget, "Tampered isolated copy bytes!", "utf8");
const expB_mismatch = registry.verifyArtifact(expB_art.id, "exp_b");
fs.unlinkSync(integrityTarget);
const expB_missing = registry.verifyArtifact(expB_art.id, "exp_b");

// ── EXPERIMENT C: VERSIONING (v1 -> v2 -> compare -> rollback v3) ───────────
const expC_v1 = registry.registerArtifact({
  type: "EXPLANATION_PLAN",
  name: "induction_plan.json",
  logical_key: "induction_plan",
  job_id: "m64-exp-c",
  owner_id: "owner-live",
  producer: "planner",
  content: { version: 1, law: "Faraday's law of induction" },
  metadata: { change_description: "Initial explanation plan" },
});
const expC_v2 = registry.registerArtifact({
  type: "EXPLANATION_PLAN",
  name: "induction_plan.json",
  logical_key: "induction_plan",
  job_id: "m64-exp-c",
  owner_id: "owner-live",
  producer: "planner",
  content: { version: 2, law: "Faraday-Lenz law with magnetic flux derivative" },
  metadata: { change_description: "Added Lenz sign explanation" },
});
const expC_v1Intact = registry.verifyArtifact(expC_v1.id, "exp_c");
const expC_compare = registry.compareArtifactVersions("m64-exp-c", "induction_plan", 1, 2);
const expC_rollback = registry.rollbackArtifactVersion("m64-exp-c", "induction_plan", 1, "exp_c");

// ── EXPERIMENT D: DEPENDENCY GRAPH (missing dep, cycle rejection, stale) ────
let expD_cycleRejected = false;
try {
  registry.addDependencyEdge(expA_qc.id, expA_research.id, "INPUT_DEPENDENCY", "exp_d");
} catch {
  expD_cycleRejected = true;
}
const expD_broken = registry.registerArtifact({
  type: "ANIMATION",
  name: "orphan_anim.json",
  job_id: "m64-exp-d",
  owner_id: "owner-live",
  producer: "animator",
  dependency_artifact_ids: ["uart-missing-dep-404"],
  content: { frames: 30 },
});
const expD_graphCheck = registry.validateDependencyGraph("m64-exp-d");
// Publish v2 of fourier_research in m64-exp-a -> verify downstream stale detection
const expD_researchV2 = registry.registerArtifact({
  type: "RESEARCH_DOCUMENT",
  name: "fourier_research.json",
  logical_key: expA_research.logical_key,
  job_id: "m64-exp-a",
  owner_id: "owner-live",
  producer: "m5_research",
  content: { topic: "Fourier series", verified_claims: 6, revised: true },
});
const expD_staleImpact = registry.analyzeStaleDownstream(expD_researchV2.id);

// ── EXPERIMENT E: DEDUPLICATION (identical files, owner isolation, refcount) ─
const sharedBytes = Buffer.from("Shared immutable educational corpus bytes for deduplication test", "utf8");
const expE_alice = registry.registerArtifact({
  type: "EVIDENCE_RECORD",
  name: "alice_doc.txt",
  job_id: "m64-exp-e1",
  owner_id: "tenant-alice",
  producer: "research",
  content: sharedBytes,
});
const expE_bob = registry.registerArtifact({
  type: "EVIDENCE_RECORD",
  name: "bob_doc.txt",
  job_id: "m64-exp-e2",
  owner_id: "tenant-bob",
  producer: "research",
  content: sharedBytes,
});
const expE_refCountBoth = registry.getBlobRefCount(expE_alice.content_hash);
const expE_delAlice = registry.deleteArtifactSafely(expE_alice.id, "tenant-alice");
const expE_bobStillVerified = registry.verifyArtifact(expE_bob.id, "exp_e");
const expE_delBob = registry.deleteArtifactSafely(expE_bob.id, "tenant-bob");

// ── EXPERIMENT F: MEDIA PROBING SUMMARY (real MP4 + WAV + PNG + SRT) ────────
const summary = {
  generatedAt: new Date().toISOString(),
  liveRoot: LIVE_ROOT,
  experimentA_registration: {
    registeredCount: 8,
    artifacts: [expA_research, expA_script, expA_storyboard, expA_image, expA_audio, expA_subtitle, expA_mp4, expA_qc].map((a) => ({
      id: a.id,
      type: a.type,
      name: a.name,
      mime: a.detected_mime_type,
      size_bytes: a.size_bytes,
      sha256: a.content_hash,
      integrity_status: a.integrity_status,
    })),
  },
  experimentB_integrity: {
    artifactId: expB_art.id,
    match: { status: expB_match.integrity_status, presence: expB_match.physical_presence, sha256: expB_match.actual_hash },
    mismatch: { status: expB_mismatch.integrity_status, reason: expB_mismatch.reason },
    missing: { status: expB_missing.integrity_status, presence: expB_missing.physical_presence },
  },
  experimentC_versioning: {
    v1Id: expC_v1.id,
    v2Id: expC_v2.id,
    v1RemainedVerified: expC_v1Intact.integrity_status === "VERIFIED",
    compare: expC_compare,
    rollbackV3: { id: expC_rollback.id, version: expC_rollback.version, sha256: expC_rollback.content_hash, matchesV1Hash: expC_rollback.content_hash === expC_v1.content_hash },
  },
  experimentD_dependencyGraph: {
    cycleRejected: expD_cycleRejected,
    missingDepDetected: expD_graphCheck.missing_dependencies.length > 0,
    brokenArtifactId: expD_broken.id,
    staleDownstreamCount: expD_staleImpact.stale_downstream.length,
    staleDownstreamTypes: expD_staleImpact.stale_downstream.map((s) => s.type),
  },
  experimentE_deduplication: {
    sharedHash: expE_alice.content_hash,
    bobDeduplicated: expE_bob.deduplicated_from_blob,
    ownersIsolated: expE_alice.owner_id !== expE_bob.owner_id,
    refCountWithBoth: expE_refCountBoth,
    afterAliceDelete: expE_delAlice,
    bobStillVerifiedAfterAliceDelete: expE_bobStillVerified.integrity_status === "VERIFIED",
    afterBobDelete: expE_delBob,
  },
  experimentF_mediaProbing: {
    mp4: {
      artifactId: expA_mp4.id,
      sha256: expA_mp4.content_hash,
      size_bytes: expA_mp4.size_bytes,
      integrity: registry.verifyArtifact(expA_mp4.id, "exp_f").integrity_status,
      media_metadata: expA_mp4.media_metadata,
    },
    audio: {
      artifactId: expA_audio.id,
      sha256: expA_audio.content_hash,
      size_bytes: expA_audio.size_bytes,
      integrity: registry.verifyArtifact(expA_audio.id, "exp_f").integrity_status,
      media_metadata: expA_audio.media_metadata,
    },
    image: {
      artifactId: expA_image.id,
      media_metadata: expA_image.media_metadata,
    },
    subtitle: {
      artifactId: expA_subtitle.id,
      media_metadata: expA_subtitle.media_metadata,
    },
  },
  storageUsage: registry.getStorageUsage(),
};

const summaryPath = path.join(LIVE_ROOT, "m64_live_experiments_summary.json");
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), "utf8");
db.close();
console.log(JSON.stringify(summary, null, 2));
