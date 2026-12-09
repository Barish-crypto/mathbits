/**
 * M6.8 — Phase O: Seven Live Failure & Autonomous Recovery Experiments (A–G)
 *
 * Uses isolated temporary workspaces for Experiments A–F (zero damage to production data),
 * and submits a genuine live educational video job through http://127.0.0.1:3002/api/create/jobs
 * for Experiment G with controlled one-shot recoverable RENDER failure injection.
 *
 * Saves complete verifiable evidence (including real MP4 paths, SHA256 hashes, FFprobe metadata,
 * incident IDs, diagnosis IDs, recovery IDs, and trace IDs) to:
 *   C:/Project/video/server/data/m68_live_experiments_evidence.json
 */
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb } from "../src/db/index.js";
import { createM62WorkflowRuntime } from "../src/m62/index.js";
import { UniversalArtifactRegistry } from "../src/m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../src/m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "../src/m66/multiJobEngine.js";
import { UniversalTemplateEngine } from "../src/m67/templateEngine.js";
import { M68ObservabilityRecoveryService } from "../src/m68/index.js";

function sha256File(filePath: string): string {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function ffprobeJson(mp4Path: string): Record<string, any> {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_format", "-show_streams", "-of", "json", mp4Path],
    { encoding: "utf8", timeout: 15_000 }
  );
  return JSON.parse(out);
}

function makeIsolatedM68(tag: string) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), `m68-exp-${tag}-`));
  const db = getDb(path.join(rootDir, "exp.db"));
  const m62 = createM62WorkflowRuntime({ m6RootDir: path.join(rootDir, "m6") });
  const artifactRegistry = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(rootDir, "m64_artifacts"),
  });
  const traceabilityEngine = new UniversalKnowledgeTraceabilityEngine({ db });
  const multiJobEngine = new MultiJobAutonomousEngine({
    db,
    controlPlane: m62.controlPlane,
    scheduler: m62.scheduler,
  });
  const templateEngine = new UniversalTemplateEngine({ db });
  const m68 = new M68ObservabilityRecoveryService({
    db,
    logDir: path.join(rootDir, "logs"),
    storageRootDir: rootDir,
    controlPlane: m62.controlPlane,
    workflowEngine: m62.engine,
    scheduler: m62.scheduler,
    artifactRegistry,
    traceabilityEngine,
    multiJobEngine,
    templateEngine,
    recoveryPolicy: {
      maxAttemptsPerNode: 3,
      baseBackoffMs: 50,
      maxBackoffMs: 300,
      cooldownMs: 50,
    },
  });
  return { rootDir, db, m62, artifactRegistry, traceabilityEngine, m68 };
}

function advanceJobToRendering(m62: ReturnType<typeof createM62WorkflowRuntime>, jobId: string) {
  m62.controlPlane.transition(jobId, "VALIDATING", "exp", "Validating");
  m62.controlPlane.transition(jobId, "PLANNING", "exp", "Planning");
  m62.controlPlane.transition(jobId, "RESEARCHING", "exp", "Researching");
  m62.controlPlane.transition(jobId, "KNOWLEDGE_VALIDATION", "exp", "Knowledge validation");
  m62.controlPlane.transition(jobId, "PRODUCTION_PLANNING", "exp", "Production planning");
  m62.controlPlane.transition(jobId, "PRODUCING", "exp", "Producing");
  m62.controlPlane.transition(jobId, "RENDERING", "exp", "Rendering");
}

async function runExperimentA() {
  const env = makeIsolatedM68("A-worker-crash");
  const { job } = env.m62.controlPlane.createJob({
    ownerId: "exp_a",
    topic: "Worker Crash Isolation Test",
    priority: "normal",
  });
  advanceJobToRendering(env.m62, job.jobId);

  const workerId = `worker-expA-${Date.now()}`;
  // Spawn a REAL child Node worker process that reports READY, then crashes unexpectedly with exit code 42
  const crashExitCode: { code: number | null; pid: number | null } = await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["-e", "console.log('HEARTBEAT_OK'); setTimeout(() => process.exit(42), 120);"],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    const pid = child.pid ?? null;
    env.m68.telemetry.upsertWorker({
      worker_id: workerId,
      worker_type: "test_isolated",
      pid,
      status: "ALIVE",
      current_job_id: job.jobId,
    });
    child.on("exit", (code) => resolve({ code, pid }));
  });

  // Mark heartbeat stale and detect loss + unexpected crash exit
  env.db
    .prepare(`UPDATE m68_worker_registry SET last_heartbeat_at = ? WHERE worker_id = ?`)
    .run(new Date(Date.now() - 60_000).toISOString(), workerId);
  const stale = env.m68.telemetry.detectStaleWorkers(10_000);
  env.m68.telemetry.upsertWorker({
    worker_id: workerId,
    worker_type: "test_isolated",
    pid: crashExitCode.pid,
    status: "CRASHED",
    current_job_id: job.jobId,
  });

  const { incident, diagnosis } = env.m68.reportFailureIncident({
    severity: "P1",
    title: `Isolated test worker ${workerId} crashed unexpectedly`,
    error_message: `Worker ${workerId} (pid=${crashExitCode.pid}) exited unexpectedly with code ${crashExitCode.code}; heartbeat lost`,
    stage: "RENDER",
    job_id: job.jobId,
    worker_id: workerId,
    direct_evidence: {
      worker_exit_code: crashExitCode.code ?? 1,
      heartbeat_age_ms: 60_000,
    },
  });

  let replacementPid: number | null = null;
  let replacementAlive = false;
  const recovery = await env.m68.recovery.executeBoundedRecovery({
    jobId: job.jobId,
    m6JobId: job.jobId,
    nodeId: "RENDER",
    incidentId: incident.incident_id,
    diagnosis,
    resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    performAction: async () => {
      // Spawn a healthy replacement worker and verify live stdout heartbeat
      const ok: { pid: number | null; alive: boolean } = await new Promise((resolve) => {
        const rep = spawn(
          process.execPath,
          ["-e", "console.log('REPLACEMENT_HEARTBEAT_OK'); process.exit(0);"],
          { stdio: ["ignore", "pipe", "pipe"] }
        );
        let out = "";
        rep.stdout.on("data", (d) => (out += d.toString()));
        rep.on("exit", (code) =>
          resolve({ pid: rep.pid ?? null, alive: code === 0 && out.includes("REPLACEMENT_HEARTBEAT_OK") })
        );
      });
      replacementPid = ok.pid;
      replacementAlive = ok.alive;
      env.m68.telemetry.upsertWorker({
        worker_id: workerId,
        worker_type: "test_isolated",
        pid: replacementPid,
        status: replacementAlive ? "RESTARTED" : "CRASHED",
        current_job_id: job.jobId,
        increment_restart: true,
      });
      return {
        executed: true,
        verified: replacementAlive,
        regeneratedStages: ["RENDER"],
        verificationDetail: `Replacement worker pid=${replacementPid} emitted verified REPLACEMENT_HEARTBEAT_OK`,
      };
    },
  });

  const finalIncident = env.m68.incidentRca.getIncident(incident.incident_id);
  const finalWorker = env.m68.telemetry.getWorker(workerId);

  return {
    experiment: "A_WORKER_CRASH",
    passed:
      crashExitCode.code === 42 &&
      stale.some((w) => w.worker_id === workerId) &&
      diagnosis.category === "WORKER_CRASH" &&
      diagnosis.status === "CONFIRMED" &&
      recovery.status === "VERIFIED_RECOVERED" &&
      replacementAlive &&
      finalIncident?.status === "RESOLVED" &&
      finalWorker?.status === "RESTARTED",
    crashed_pid: crashExitCode.pid,
    crashed_exit_code: crashExitCode.code,
    stale_workers_detected: stale.map((w) => w.worker_id),
    incident_id: incident.incident_id,
    incident_final_status: finalIncident?.status,
    diagnosis_id: diagnosis.diagnosis_id,
    diagnosis_category: diagnosis.category,
    diagnosis_status: diagnosis.status,
    recovery_id: recovery.recovery_id,
    recovery_action: recovery.action_type,
    recovery_status: recovery.status,
    replacement_pid: replacementPid,
    worker_final_status: finalWorker?.status,
    worker_restart_count: finalWorker?.restart_count,
  };
}

async function runExperimentB() {
  const env = makeIsolatedM68("B-transient-render");
  const { job } = env.m62.controlPlane.createJob({
    ownerId: "exp_b",
    topic: "Transient FFmpeg Render Recovery Test",
    priority: "normal",
  });
  advanceJobToRendering(env.m62, job.jobId);

  const mp4Dir = path.resolve(process.cwd(), "outputs", "m68_experiments", "exp_b");
  fs.mkdirSync(mp4Dir, { recursive: true });
  const outMp4 = path.join(mp4Dir, `exp_b_recovered_${Date.now()}.mp4`);

  // Attempt 1: acquire real M6.3 render lease and trigger a REAL non-zero FFmpeg failure (bad filter)
  const lease1 = await env.m62.scheduler.acquire(job.jobId, "render", "normal");
  let firstExitCode = 0;
  let firstErr = "";
  try {
    execFileSync(
      "ffmpeg",
      ["-y", "-f", "lavfi", "-i", "color=c=blue:s=640x360:d=1", "-vf", "nonexistent_m68_transient_filter", outMp4],
      { stdio: ["ignore", "pipe", "pipe"], timeout: 10_000 }
    );
  } catch (e: any) {
    firstExitCode = typeof e?.status === "number" ? e.status : 1;
    firstErr = String(e?.stderr?.toString?.() ?? e?.message ?? "ffmpeg error").slice(0, 300);
  } finally {
    env.m62.scheduler.release(lease1);
  }
  const activeRendersAfterFail = env.m62.scheduler.getSnapshot().activeRenderLeases.length;

  const { incident, diagnosis } = env.m68.reportFailureIncident({
    severity: "P1",
    title: "Transient FFmpeg render failure (Exp B)",
    error_message: `ffmpeg exited with code ${firstExitCode}: ${firstErr}`,
    stage: "RENDER",
    job_id: job.jobId,
    direct_evidence: { ffmpeg_exit_code: firstExitCode },
  });

  let artifactId: string | null = null;
  let mp4Sha256: string | null = null;
  let probeInfo: Record<string, any> | null = null;

  const recovery = await env.m68.recovery.executeBoundedRecovery({
    jobId: job.jobId,
    m6JobId: job.jobId,
    nodeId: "RENDER",
    incidentId: incident.incident_id,
    diagnosis,
    resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    performAction: async () => {
      const lease2 = await env.m62.scheduler.acquire(job.jobId, "render", "normal");
      try {
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
            outMp4,
          ],
          { stdio: ["ignore", "pipe", "pipe"], timeout: 25_000 }
        );
      } finally {
        env.m62.scheduler.release(lease2);
      }
      mp4Sha256 = sha256File(outMp4);
      probeInfo = ffprobeJson(outMp4);
      const reg = env.artifactRegistry.registerArtifact({
        logical_key: `exp_b:${job.jobId}:final_video`,
        type: "FINAL_VIDEO",
        name: path.basename(outMp4),
        owner_id: "exp_b",
        job_id: job.jobId,
        producer: "RENDER",
        existing_file_path: outMp4,
      });
      artifactId = reg.id;
      const verify = env.artifactRegistry.verifyArtifact(artifactId, "exp_b_post_recovery");
      return {
        executed: true,
        verified: verify.integrity_status === "VERIFIED" && verify.actual_hash === mp4Sha256,
        regeneratedStages: ["RENDER"],
        verificationDetail: `Fresh MP4 encoded & verified SHA256=${mp4Sha256} (size=${fs.statSync(outMp4).size}B)`,
      };
    },
  });

  const jobArtifacts = env.artifactRegistry.listArtifacts({ job_id: job.jobId }).artifacts;
  const activeRendersAfterRecovery = env.m62.scheduler.getSnapshot().activeRenderLeases.length;

  return {
    experiment: "B_TRANSIENT_RENDER_FAILURE",
    passed:
      firstExitCode !== 0 &&
      activeRendersAfterFail === 0 &&
      activeRendersAfterRecovery === 0 &&
      diagnosis.category === "FFMPEG_FAILURE" &&
      diagnosis.status === "CONFIRMED" &&
      recovery.status === "VERIFIED_RECOVERED" &&
      jobArtifacts.length === 1 &&
      Boolean(mp4Sha256),
    ffmpeg_first_exit_code: firstExitCode,
    active_renders_after_fail: activeRendersAfterFail,
    active_renders_after_recovery: activeRendersAfterRecovery,
    incident_id: incident.incident_id,
    diagnosis_category: diagnosis.category,
    diagnosis_status: diagnosis.status,
    recovery_id: recovery.recovery_id,
    recovery_status: recovery.status,
    duplicate_final_artifacts: jobArtifacts.length > 1,
    artifact_count: jobArtifacts.length,
    artifact_id: artifactId,
    mp4_path: outMp4,
    mp4_sha256: mp4Sha256,
    mp4_duration_sec: Number(probeInfo?.format?.duration ?? 0),
  };
}

async function runExperimentC() {
  const env = makeIsolatedM68("C-checkpoint-resume");
  const { job } = env.m62.controlPlane.createJob({
    ownerId: "exp_c",
    topic: "Checkpoint Resume Visualization Preservation Test",
    priority: "normal",
  });
  advanceJobToRendering(env.m62, job.jobId);

  // Persist a real SHA256-verified VISUALIZATION checkpoint artifact inside isolated CAS
  const vizContent = JSON.stringify({
    stage: "VISUALIZATION",
    frames: 90,
    verified: true,
    generated_at: new Date().toISOString(),
  });
  const vizArt = env.artifactRegistry.registerArtifact({
    logical_key: `exp_c:${job.jobId}:visualization_checkpoint`,
    type: "VISUALIZATION",
    name: "viz_checkpoint_frames.json",
    owner_id: "exp_c",
    job_id: job.jobId,
    producer: "VISUALIZATION",
    content: vizContent,
  });
  const vizHashBefore = vizArt.content_hash;
  env.m62.controlPlane.addCheckpoint(job.jobId, {
    nodeId: "VISUALIZATION",
    completedAt: new Date().toISOString(),
    artifactIds: [vizArt.id],
    summary: "Verified visualization checkpoint persisted",
  });

  // Interrupt downstream AUDIO stage
  const { incident, diagnosis } = env.m68.reportFailureIncident({
    severity: "P2",
    title: "Audio generation interrupted after verified visualization checkpoint",
    error_message: "Audio TTS worker timeout during narration synthesis after VISUALIZATION completed",
    stage: "AUDIO",
    job_id: job.jobId,
    direct_evidence: { audio_decode_failed: true },
  });

  let upstreamVizRegenerated = false;
  const recovery = await env.m68.recovery.executeBoundedRecovery({
    jobId: job.jobId,
    m6JobId: job.jobId,
    nodeId: "AUDIO",
    incidentId: incident.incident_id,
    diagnosis,
    resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    completedStageIds: ["RESEARCH", "SCIENTIFIC_VALIDATION", "SCRIPT", "STORYBOARD", "VISUALIZATION"],
    performAction: async ({ checkpoint }) => {
      if (!checkpoint.verified_upstream_nodes.includes("VISUALIZATION")) {
        upstreamVizRegenerated = true;
      }
      env.artifactRegistry.registerArtifact({
        logical_key: `exp_c:${job.jobId}:audio_track`,
        type: "AUDIO",
        name: "audio_resumed.txt",
        owner_id: "exp_c",
        job_id: job.jobId,
        producer: "AUDIO",
        content: "verified resumed audio track metadata",
      });
      return {
        executed: true,
        verified: !upstreamVizRegenerated && checkpoint.artifact_hashes_ok,
        preservedCheckpoints: checkpoint.verified_upstream_nodes,
        regeneratedStages: ["AUDIO", "TIMELINE", "RENDER", "QUALITY_CONTROL"],
        verificationDetail:
          "Resumed safely from verified VISUALIZATION checkpoint without regenerating upstream artifacts",
      };
    },
  });

  const vizCheckAfter = env.artifactRegistry.verifyArtifact(vizArt.id, "exp_c_after_resume");

  return {
    experiment: "C_CHECKPOINT_RESUME",
    passed:
      recovery.status === "VERIFIED_RECOVERED" &&
      !upstreamVizRegenerated &&
      recovery.preserved_checkpoints.includes("VISUALIZATION") &&
      !recovery.regenerated_stages.includes("VISUALIZATION") &&
      vizCheckAfter.integrity_status === "VERIFIED" &&
      vizCheckAfter.actual_hash === vizHashBefore,
    checkpoint_artifact_id: vizArt.id,
    checkpoint_sha256: vizHashBefore,
    upstream_regenerated: upstreamVizRegenerated,
    preserved_checkpoints: recovery.preserved_checkpoints,
    regenerated_stages: recovery.regenerated_stages,
    recovery_id: recovery.recovery_id,
    recovery_status: recovery.status,
  };
}

async function runExperimentD() {
  const env = makeIsolatedM68("D-resource-pressure");

  const baseline = env.m68.evaluatePressureNow().pressure;

  // Bounded non-destructive synthetic CPU + RAM pressure
  env.m68.resourceProtector.setSyntheticPressure({ cpu_pct: 96, ram_used_pct: 95 });
  const underPressure = env.m68.evaluatePressureNow().pressure;

  // Clear pressure -> verify hysteresis cooldown holds before dropping straight back to NORMAL
  env.m68.resourceProtector.setSyntheticPressure(null);
  const duringCooldown = env.m68.resourceProtector.evaluate(
    env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    { nowMs: Date.now() }
  );

  // Advance virtual clock past cooldown window -> recovers to NORMAL and re-opens admission
  const afterRecovery = env.m68.resourceProtector.evaluate(
    env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    { nowMs: Date.now() + 60_000 }
  );

  return {
    experiment: "D_RESOURCE_PRESSURE",
    passed:
      underPressure.level === "CRITICAL" &&
      underPressure.admit_new_jobs === false &&
      underPressure.effective_max_concurrent_renders === 1 &&
      underPressure.pause_low_priority_jobs === true &&
      Boolean(duringCooldown.cooldown_active_until) &&
      afterRecovery.level === "NORMAL" &&
      afterRecovery.admit_new_jobs === true,
    baseline_level: baseline.level,
    under_pressure_level: underPressure.level,
    under_pressure_admit_new_jobs: underPressure.admit_new_jobs,
    under_pressure_effective_renders: underPressure.effective_max_concurrent_renders,
    under_pressure_actions: underPressure.active_actions,
    cooldown_held: Boolean(duringCooldown.cooldown_active_until),
    recovered_level: afterRecovery.level,
    recovered_admit_new_jobs: afterRecovery.admit_new_jobs,
  };
}

async function runExperimentE() {
  const env = makeIsolatedM68("E-artifact-corruption");
  const { job } = env.m62.controlPlane.createJob({
    ownerId: "exp_e",
    topic: "Artifact Corruption Detection & Safe Regeneration Test",
    priority: "normal",
  });
  advanceJobToRendering(env.m62, job.jobId);

  // Register upstream temp artifact + downstream dependent artifact
  const upstreamFile = path.join(env.rootDir, "scene_spec_v1.json");
  fs.writeFileSync(upstreamFile, JSON.stringify({ scene: 1, title: "Clean Scene" }), "utf8");
  const upstreamReg = env.artifactRegistry.registerArtifact({
    logical_key: `exp_e:${job.jobId}:scene_spec`,
    type: "STORYBOARD",
    name: "scene_spec_v1.json",
    owner_id: "exp_e",
    job_id: job.jobId,
    producer: "STORYBOARD",
    content: JSON.stringify({ scene: 1, title: "Clean Scene" }),
  });

  const downstreamReg = env.artifactRegistry.registerArtifact({
    logical_key: `exp_e:${job.jobId}:timeline`,
    type: "SCENE_GRAPH",
    name: "timeline_v1.json",
    owner_id: "exp_e",
    job_id: job.jobId,
    producer: "TIMELINE",
    content: JSON.stringify({ timeline: 1, from: upstreamReg.id }),
    dependency_artifact_ids: [upstreamReg.id],
  });

  // Deliberately corrupt the isolated stored blob on disk
  fs.writeFileSync(upstreamReg.storage_location.absolute_path, "CORRUPTED_BYTES_BY_EXP_E", "utf8");

  // Run M6.8 integrity audit -> must detect SHA256 mismatch, open P1 incident, and list stale downstream
  const audit = env.m68.auditJobArtifactIntegrity(job.jobId);
  const corruptEntry = audit.corrupted[0];
  const incident = corruptEntry ? env.m68.incidentRca.getIncident(corruptEntry.incident_id) : null;
  const diagnosis = incident?.diagnosis_id ? env.m68.incidentRca.getDiagnosis(incident.diagnosis_id) : null;

  let rebuiltArtifactId: string | null = null;
  let rebuiltVersion = 0;
  let rebuiltVerified = false;
  const recovery =
    incident && diagnosis
      ? await env.m68.recovery.executeBoundedRecovery({
          jobId: job.jobId,
          m6JobId: job.jobId,
          nodeId: "STORYBOARD",
          incidentId: incident.incident_id,
          diagnosis,
          resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
          performAction: async () => {
            // Safe regeneration as new immutable version (v2), NEVER deleting historical v1 record
            const v2 = env.artifactRegistry.registerArtifact({
              logical_key: `exp_e:${job.jobId}:scene_spec`,
              type: "STORYBOARD",
              name: "scene_spec_v2.json",
              owner_id: "exp_e",
              job_id: job.jobId,
              producer: "STORYBOARD",
              content: JSON.stringify({ scene: 1, title: "Clean Scene Regenerated Safely", v: 2 }),
            });
            rebuiltArtifactId = v2.id;
            rebuiltVersion = v2.version;
            const check = env.artifactRegistry.verifyArtifact(v2.id, "exp_e_rebuilt_verify");
            rebuiltVerified = check.integrity_status === "VERIFIED";
            return {
              executed: true,
              verified: rebuiltVerified,
              regeneratedStages: ["STORYBOARD", "TIMELINE"],
              verificationDetail: `Safely regenerated immutable v${rebuiltVersion} (${v2.id}) SHA256=${v2.content_hash}`,
            };
          },
        })
      : null;

  // Verify historical v1 artifact record was NOT deleted
  const v1StillExists = Boolean(env.artifactRegistry.getArtifact(upstreamReg.id));

  return {
    experiment: "E_ARTIFACT_CORRUPTION",
    passed:
      audit.corrupted.length === 1 &&
      corruptEntry!.expected_hash !== corruptEntry!.actual_hash &&
      corruptEntry!.stale_downstream_ids.includes(downstreamReg.id) &&
      diagnosis?.category === "ARTIFACT_CORRUPTION" &&
      diagnosis?.status === "CONFIRMED" &&
      recovery?.status === "VERIFIED_RECOVERED" &&
      rebuiltVersion >= 2 &&
      rebuiltVerified &&
      v1StillExists,
    corrupted_artifact_id: upstreamReg.id,
    expected_sha256: corruptEntry?.expected_hash,
    actual_sha256: corruptEntry?.actual_hash,
    stale_downstream_ids: corruptEntry?.stale_downstream_ids ?? [],
    incident_id: incident?.incident_id,
    diagnosis_category: diagnosis?.category,
    diagnosis_status: diagnosis?.status,
    recovery_status: recovery?.status,
    rebuilt_artifact_id: rebuiltArtifactId,
    rebuilt_version: rebuiltVersion,
    historical_v1_preserved: v1StillExists,
  };
}

async function runExperimentF() {
  const env = makeIsolatedM68("F-scientific-blocker");
  const { job } = env.m62.controlPlane.createJob({
    ownerId: "exp_f",
    topic: "Contradicted Perpetual Motion Claim Test",
    priority: "normal",
  });
  advanceJobToRendering(env.m62, job.jobId);

  // Register a real M6.5 source, evidence & CONTRADICTED claim tied to this job
  const src = env.traceabilityEngine.registerSource({
    title: "Thermodynamics First & Second Law Reference",
    location_ref: "local://physics/thermodynamics_first_law",
    source_type: "TEXTBOOK",
    reliability_assessment: "HIGH",
    consulted: true,
  });
  const ev = env.traceabilityEngine.registerEvidence({
    source_id: src.id,
    source_location: "Chapter 1, First Law of Thermodynamics",
    finding: "Energy conservation strictly forbids perpetual motion of the first kind.",
    evidence_type: "THEORETICAL_PROOF",
    verification_status: "CONTRADICTED",
    actor: "exp_f",
  });
  const claim = env.traceabilityEngine.registerClaim({
    claim_text: "A closed mechanical system can continuously output net work with zero energy input.",
    canonical_concept: "energy_conservation",
    claim_type: "SCIENTIFIC_LAW",
    domain: "physics",
    critical: true,
    verification_status: "CONTRADICTED",
    evidence_references: [ev.id],
    source_references: [src.id],
    actor: "exp_f",
  });
  env.traceabilityEngine.addTraceMapping({
    job_id: job.jobId,
    owner_id: "exp_f",
    source_entity_id: claim.id,
    source_stage: "SCIENTIFIC_CLAIM",
    target_entity_id: job.jobId,
    target_stage: "FINAL_VIDEO",
    mapping_type: "CLAIM_USED_IN_JOB",
    verification_status: "CONTRADICTED",
  });

  const { incident, diagnosis } = env.m68.reportFailureIncident({
    severity: "P1",
    title: "Scientific contradiction blocker (Exp F)",
    error_message: `Scientific contradiction: claim ${claim.id} is CONTRADICTED by thermodynamics evidence ${ev.id}`,
    stage: "SCIENTIFIC_VALIDATION",
    job_id: job.jobId,
    direct_evidence: { scientific_contradiction: true },
  });

  let executorCalled = false;
  const recovery = await env.m68.recovery.executeBoundedRecovery({
    jobId: job.jobId,
    m6JobId: job.jobId,
    nodeId: "SCIENTIFIC_VALIDATION",
    incidentId: incident.incident_id,
    diagnosis,
    resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
    performAction: async () => {
      executorCalled = true;
      return { executed: true, verified: true, verificationDetail: "MUST NEVER RUN" };
    },
  });

  const cpCheck = env.m68.recovery.validateCheckpointForResume({
    jobId: job.jobId,
    m6JobId: job.jobId,
    resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
  });

  env.m62.controlPlane.transition(job.jobId, "BLOCKED", "exp_f", "Scientifically blocked by contradicted claim");
  const finalJob = env.m62.controlPlane.getJob(job.jobId);
  const finalIncident = env.m68.incidentRca.getIncident(incident.incident_id);

  return {
    experiment: "F_SCIENTIFIC_BLOCKER",
    passed:
      diagnosis.category === "SCIENTIFIC_CONTRADICTION" &&
      diagnosis.status === "CONFIRMED" &&
      diagnosis.auto_recovery_eligible === false &&
      recovery.status === "REFUSED" &&
      executorCalled === false &&
      cpCheck.knowledge_fresh_ok === false &&
      finalJob?.status === "BLOCKED" &&
      finalIncident?.status === "DETECTED",
    claim_id: claim.id,
    incident_id: incident.incident_id,
    incident_status: finalIncident?.status,
    diagnosis_category: diagnosis.category,
    diagnosis_status: diagnosis.status,
    recovery_status: recovery.status,
    executor_called: executorCalled,
    checkpoint_knowledge_fresh_ok: cpCheck.knowledge_fresh_ok,
    final_job_status: finalJob?.status,
  };
}

async function runExperimentG() {
  const dashboardBase = "http://127.0.0.1:3002";
  const submitRes = await fetch(`${dashboardBase}/api/create/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic: "Fourier series harmonics and wave synthesis",
      domain: "mathematics",
      language: "en",
      duration: 20,
      aspect_ratio: "landscape_16x9",
      resolution: "720p",
      visual_style: "scientific_precision",
      production_mode: "full_video",
      narration_preferences: { enabled: true, audio_mode: "voice_and_music" },
      subtitle_preferences: { enabled: true, format: "both", burn_in: true },
      quality_requirements: {
        tier: "high",
        require_scientific_verification: true,
        require_source_traceability: true,
        min_resolution: "720p",
      },
      resource_preferences: {
        priority: "high",
        allow_cpu_fallback: true,
        execution_mode: "parallel_safe",
      },
      metadata: {
        m68_experiment: "G_CREATE_E2E_RECOVERY",
        m68_inject_recoverable_failure_once: "RENDER",
      },
    }),
  });
  const submitBody: any = await submitRes.json();
  if (!submitRes.ok || !submitBody?.job?.create_job_id) {
    throw new Error(`Exp G submit failed HTTP ${submitRes.status}: ${JSON.stringify(submitBody)}`);
  }
  const createJobId: string = submitBody.job.create_job_id;

  // Poll live Create endpoint until terminal
  let latestJob: any = submitBody.job;
  const deadline = Date.now() + 180_000;
  const terminal = new Set(["COMPLETED", "FAILED", "BLOCKED", "PARTIAL", "CANCELLED"]);
  while (!terminal.has(latestJob.status) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    const pollRes = await fetch(`${dashboardBase}/api/create/jobs/${encodeURIComponent(createJobId)}`, {
      cache: "no-store",
    });
    const pollBody: any = await pollRes.json();
    if (pollRes.ok && pollBody?.job) {
      latestJob = pollBody.job;
    }
  }

  // Stream MP4 via both /video and /download proxies and verify 5-way bit-exact SHA256!
  const videoRes = await fetch(`${dashboardBase}/api/create/jobs/${encodeURIComponent(createJobId)}/video`);
  const videoBuf = Buffer.from(await videoRes.arrayBuffer());
  const videoStreamSha = sha256Buffer(videoBuf);

  const dlRes = await fetch(`${dashboardBase}/api/create/jobs/${encodeURIComponent(createJobId)}/download`);
  const dlBuf = Buffer.from(await dlRes.arrayBuffer());
  const dlStreamSha = sha256Buffer(dlBuf);

  const mp4Art = (latestJob.artifacts ?? []).find((a: any) => a.type === "FINAL_VIDEO");
  // Public Create API sanitizes internal server disk paths; look up authoritative disk path in M6.4 registry for 5-way SHA256 + FFprobe verification
  const prodDb = getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
  const prodRegistry = new UniversalArtifactRegistry({
    db: prodDb,
    storageRootDir: path.resolve(process.cwd(), "outputs", "m64_artifacts"),
  });
  let diskMp4Path: string | null = latestJob.video?.mp4_path ?? null;
  if (!diskMp4Path && mp4Art?.artifact_id) {
    const fullArt = prodRegistry.getArtifact(mp4Art.artifact_id);
    if (fullArt?.storage_location?.absolute_path) {
      diskMp4Path = fullArt.storage_location.absolute_path;
    }
  }
  const diskSha = diskMp4Path && fs.existsSync(diskMp4Path) ? sha256File(diskMp4Path) : null;
  const probe = diskMp4Path && fs.existsSync(diskMp4Path) ? ffprobeJson(diskMp4Path) : null;

  // Also query live M6.8 Operations Overview proxy on :3002
  const obsRes = await fetch(`${dashboardBase}/api/m6/observability/overview`);
  const obsOverview: any = await obsRes.json();

  const obs = latestJob.observability;
  const allShaMatch =
    Boolean(diskSha) &&
    diskSha === latestJob.video?.sha256 &&
    diskSha === mp4Art?.content_hash &&
    diskSha === videoStreamSha &&
    diskSha === dlStreamSha;

  const passed =
    latestJob.status === "COMPLETED" &&
    Boolean(latestJob.m6_job_id) &&
    obs?.recovery_status === "VERIFIED_RECOVERED" &&
    (obs?.active_incidents?.length ?? 0) >= 1 &&
    (obs?.recovery_history?.length ?? 0) >= 1 &&
    obs.recovery_history[0]?.status === "VERIFIED_RECOVERED" &&
    latestJob.video?.integrity_verified === true &&
    allShaMatch &&
    (latestJob.technical_qc?.status === "PASSED" || latestJob.technical_qc?.status === "PARTIAL") &&
    obsRes.ok &&
    obsOverview?.version === "M6.8";

  return {
    experiment: "G_CREATE_E2E_RECOVERY",
    passed,
    create_job_id: createJobId,
    m6_job_id: latestJob.m6_job_id,
    workflow_execution_id: latestJob.workflow_execution_id,
    final_status: latestJob.status,
    recovery_status: obs?.recovery_status ?? null,
    trace_id: obs?.trace_id ?? null,
    correlation_id: obs?.correlation_id ?? null,
    queue_wait_ms: obs?.queue_wait_ms ?? null,
    execution_duration_ms: obs?.execution_duration_ms ?? null,
    incidents: (obs?.active_incidents ?? []).map((i: any) => ({
      incident_id: i.incident_id,
      severity: i.severity,
      status: i.status,
      category: i.category,
      title: i.title,
    })),
    recovery_runs: (obs?.recovery_history ?? []).map((r: any) => ({
      recovery_id: r.recovery_id,
      action_type: r.action_type,
      attempt: r.attempt,
      status: r.status,
      preserved_checkpoints: r.preserved_checkpoints,
      regenerated_stages: r.regenerated_stages,
      verification_detail: r.verification_detail,
    })),
    scientific_qc_status: latestJob.scientific_qc?.status,
    technical_qc_status: latestJob.technical_qc?.status,
    mp4_path: diskMp4Path,
    mp4_size_bytes: latestJob.video?.size_bytes ?? null,
    mp4_duration_sec: Number(probe?.format?.duration ?? latestJob.video?.duration_sec ?? 0),
    mp4_resolution: `${latestJob.video?.width ?? 0}x${latestJob.video?.height ?? 0}`,
    sha256_5way_match: allShaMatch,
    sha256_disk: diskSha,
    sha256_job: latestJob.video?.sha256 ?? null,
    sha256_m64: mp4Art?.content_hash ?? null,
    sha256_video_proxy: videoStreamSha,
    sha256_download_proxy: dlStreamSha,
    ops_overview_http_ok: obsRes.ok,
    ops_overview_health: obsOverview?.health?.overall_status ?? null,
    ops_overview_health_counts: obsOverview?.health
      ? {
          m6: obsOverview.health.m6?.length,
          m4: obsOverview.health.m4?.length,
          infra: obsOverview.health.infrastructure?.length,
        }
      : null,
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  console.log("[M6.8 Live Experiments] Starting Experiments A–G...");
  const a = await runExperimentA();
  console.log("[Exp A]", a.passed ? "PASS" : "FAIL", a.recovery_status);
  const b = await runExperimentB();
  console.log("[Exp B]", b.passed ? "PASS" : "FAIL", b.mp4_path);
  const c = await runExperimentC();
  console.log("[Exp C]", c.passed ? "PASS" : "FAIL", c.preserved_checkpoints);
  const d = await runExperimentD();
  console.log("[Exp D]", d.passed ? "PASS" : "FAIL", d.under_pressure_level, "->", d.recovered_level);
  const e = await runExperimentE();
  console.log("[Exp E]", e.passed ? "PASS" : "FAIL", e.rebuilt_artifact_id);
  const f = await runExperimentF();
  console.log("[Exp F]", f.passed ? "PASS" : "FAIL", f.recovery_status, f.final_job_status);
  const g = await runExperimentG();
  console.log("[Exp G]", g.passed ? "PASS" : "FAIL", g.create_job_id, g.recovery_status, g.mp4_path);

  const summary = {
    version: "M6.8",
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    all_passed: [a, b, c, d, e, f, g].every((x) => x.passed),
    experiments: { A: a, B: b, C: c, D: d, E: e, F: f, G: g },
  };

  const outPath = path.resolve(process.cwd(), "data", "m68_live_experiments_evidence.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`[M6.8 Live Experiments] Saved evidence to ${outPath}`);
  console.log(`[M6.8 Live Experiments] ALL PASSED = ${summary.all_passed}`);
  if (!summary.all_passed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[M6.8 Live Experiments] FATAL:", err);
  process.exit(1);
});
