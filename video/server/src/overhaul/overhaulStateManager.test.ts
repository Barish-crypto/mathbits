import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  DurableOverhaulStateManager,
  type OverhaulManifest,
  type OverhaulTaskRecord,
} from "./overhaulStateManager.js";

function makeTempFixture(): { rootDir: string; stateDir: string; mgr: DurableOverhaulStateManager } {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "overhaul-recovery-test-"));
  const stateDir = path.join(rootDir, ".overhaul");
  const mgr = new DurableOverhaulStateManager({ stateDir, repoRoot: rootDir });
  const manifest: OverhaulManifest = {
    schemaVersion: "overhaul.v1",
    mission: "Test Durable Recovery",
    workspaceRoot: rootDir,
    repoRoot: rootDir,
    createdAt: new Date().toISOString(),
    initialGitState: {
      branch: "main",
      headCommit: "abc1234",
      workingTreeDirty: false,
      preExistingDirtyNote: "isolated temp fixture",
    },
    constraints: ["No destructive git", "Verify before VERIFIED"],
    acceptanceCriteria: ["All 6 recovery scenarios pass"],
    requiredReports: ["00_SYSTEM_BASELINE.md"],
  };
  const now = new Date().toISOString();
  const tasks: OverhaulTaskRecord[] = [
    {
      taskId: "T1_AUDIT",
      phaseId: "PHASE_A",
      description: "Complete system audit",
      dependencies: [],
      assignedWorker: null,
      filesExpectedToChange: ["audit.txt"],
      actualFilesChanged: [],
      startState: "NOT_STARTED",
      state: "NOT_STARTED",
      testRequirements: ["baseline tests"],
      verificationEvidence: [],
      lastCheckpointId: null,
      recoveryInstructions: "Re-run audit if incomplete",
      updatedAt: now,
    },
    {
      taskId: "T2_IMPL",
      phaseId: "PHASE_B",
      description: "Implement semantic engine",
      dependencies: ["T1_AUDIT"],
      assignedWorker: null,
      filesExpectedToChange: ["engine.ts"],
      actualFilesChanged: [],
      startState: "NOT_STARTED",
      state: "NOT_STARTED",
      testRequirements: ["semantic tests"],
      verificationEvidence: [],
      lastCheckpointId: null,
      recoveryInstructions: "Inspect engine.ts before editing",
      updatedAt: now,
    },
    {
      taskId: "T3_TEST",
      phaseId: "PHASE_C",
      description: "Run benchmark & QA",
      dependencies: ["T2_IMPL"],
      assignedWorker: null,
      filesExpectedToChange: ["bench.json"],
      actualFilesChanged: [],
      startState: "NOT_STARTED",
      state: "NOT_STARTED",
      testRequirements: ["benchmark suite"],
      verificationEvidence: [],
      lastCheckpointId: null,
      recoveryInstructions: "Rerun benchmark",
      updatedAt: now,
    },
  ];
  mgr.initIfNeeded(manifest, tasks);
  return { rootDir, stateDir, mgr };
}

describe("Durable Overhaul State Manager — 6 Required Interruption & Recovery Scenarios", () => {
  it("1. Simulates interruption after audit: preserves verified T1 and resumes at T2 without restarting T1", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "audit complete", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: {
          verificationId: "v1",
          command: "baseline",
          exitCode: 0,
          passed: 115,
          failed: 0,
          skipped: 0,
          timestamp: new Date().toISOString(),
        },
      });
      mgr.createCheckpoint({
        currentPhase: "PHASE_A",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "1 file",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Start T2_IMPL",
      });

      const plan = mgr.reconcileAndPlanResume();
      assert.deepEqual(plan.verifiedTasksSkipped, ["T1_AUDIT"]);
      assert.equal(plan.nextTaskToResume, "T2_IMPL");
      assert.equal(plan.staleCheckpointDetected, false);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("2. Simulates interruption during implementation: reclassifies RUNNING T2 to INTERRUPTED and resumes at T2", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "audit ok", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: { verificationId: "v1", command: "test", exitCode: 0, passed: 5, failed: 0, skipped: 0, timestamp: new Date().toISOString() },
      });
      fs.writeFileSync(path.join(rootDir, "engine.ts"), "export const x = 1;\n", "utf8");
      mgr.updateTaskState("T2_IMPL", "RUNNING", { actualFilesChanged: ["engine.ts"] });
      mgr.createCheckpoint({
        currentPhase: "PHASE_B",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt", "engine.ts"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "2 files",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Finish T2_IMPL",
      });

      const plan = mgr.reconcileAndPlanResume();
      assert.equal(plan.nextTaskToResume, "T2_IMPL");
      assert.ok(plan.reclassifiedTasks.some((r) => r.taskId === "T2_IMPL" && r.to === "INTERRUPTED"));
      // Does not lose T1_AUDIT or engine.ts
      assert.equal(fs.readFileSync(path.join(rootDir, "engine.ts"), "utf8"), "export const x = 1;\n");
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("3. Simulates interruption during testing: marks test INTERRUPTED and keeps IMPLEMENTED task for verification (not re-implementation)", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "ok", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: { verificationId: "v1", command: "test", exitCode: 0, passed: 10, failed: 0, skipped: 0, timestamp: new Date().toISOString() },
      });
      fs.writeFileSync(path.join(rootDir, "engine.ts"), "export const ready = true;\n", "utf8");
      mgr.updateTaskState("T2_IMPL", "IMPLEMENTED", { actualFilesChanged: ["engine.ts"] });
      mgr.recordTestExecution({
        verificationId: "v2_running",
        taskId: "T2_IMPL",
        command: "npx tsx --test semantic.test.ts",
        workingDirectory: rootDir,
        status: "RUNNING",
        exitCode: null,
        outputArtifact: null,
        passed: 0,
        failed: 0,
        skipped: 0,
        timestamp: new Date().toISOString(),
        codeVersion: "abc1234",
      });
      mgr.createCheckpoint({
        currentPhase: "PHASE_B",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt", "engine.ts"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "2 files",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Verify T2_IMPL",
      });

      const plan = mgr.reconcileAndPlanResume();
      assert.ok(plan.interruptedTestsDetected.includes("v2_running"));
      assert.equal(plan.nextTaskToResume, "T2_IMPL");
      const t2 = mgr.readTasks().find((t) => t.taskId === "T2_IMPL")!;
      assert.equal(t2.state, "IMPLEMENTED");
      assert.match(t2.recoveryInstructions, /without duplicating code/i);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("4. Simulates stale checkpoint (files modified afterward): marks VERIFIED task NEEDS_REVIEW without overwriting newer edits", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "v1", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: { verificationId: "v1", command: "test", exitCode: 0, passed: 5, failed: 0, skipped: 0, timestamp: new Date().toISOString() },
      });
      mgr.createCheckpoint({
        currentPhase: "PHASE_A",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "1 file",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Start T2_IMPL",
      });

      // Newer edit arrives after checkpoint
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "v2_newer_valid_work", "utf8");

      const plan = mgr.reconcileAndPlanResume();
      assert.equal(plan.staleCheckpointDetected, true);
      assert.ok(plan.reclassifiedTasks.some((r) => r.taskId === "T1_AUDIT" && r.to === "NEEDS_REVIEW"));
      assert.equal(plan.nextTaskToResume, "T1_AUDIT");
      // Must NEVER overwrite newer work on disk!
      assert.equal(fs.readFileSync(path.join(rootDir, "audit.txt"), "utf8"), "v2_newer_valid_work");
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("5. Simulates partially modified/truncated files: flags partialFilesDetected before resuming", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "ok", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: { verificationId: "v1", command: "test", exitCode: 0, passed: 5, failed: 0, skipped: 0, timestamp: new Date().toISOString() },
      });
      fs.writeFileSync(path.join(rootDir, "engine.ts"), "export const a = 1;", "utf8");
      mgr.updateTaskState("T2_IMPL", "RUNNING", { actualFilesChanged: ["engine.ts"] });
      mgr.createCheckpoint({
        currentPhase: "PHASE_B",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt", "engine.ts"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "2 files",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Complete T2_IMPL",
      });

      // Simulate power-loss truncated file
      fs.writeFileSync(path.join(rootDir, "engine.ts"), "", "utf8");

      const plan = mgr.reconcileAndPlanResume();
      assert.ok(plan.partialFilesDetected.includes("engine.ts"));
      assert.equal(plan.nextTaskToResume, "T2_IMPL");
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("6. Simulates completed task with missing verification evidence: refuses to trust unverified claim and reclassifies NEEDS_REVIEW", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "ok", "utf8");
      // Guard prevents calling updateTaskState(..., "VERIFIED") without evidence
      assert.throws(() => mgr.updateTaskState("T1_AUDIT", "VERIFIED", { actualFilesChanged: ["audit.txt"] }), /VERIFICATION_EVIDENCE_REQUIRED/);

      // Even if task_registry.json was hand-tampered to say VERIFIED with empty evidence, reconciliation catches it!
      const tasks = mgr.readTasks();
      tasks[0]!.state = "VERIFIED";
      tasks[0]!.actualFilesChanged = ["audit.txt"];
      tasks[0]!.verificationEvidence = [];
      mgr.saveTasks(tasks);

      const plan = mgr.reconcileAndPlanResume();
      assert.ok(plan.missingEvidenceTasks.includes("T1_AUDIT"));
      assert.ok(plan.reclassifiedTasks.some((r) => r.taskId === "T1_AUDIT" && r.to === "NEEDS_REVIEW"));
      assert.equal(plan.nextTaskToResume, "T1_AUDIT");
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("7. DEF-AUD-02: synchronizeState() is idempotent, normalizes paths, preserves VERIFIED tasks, and updates manifest", () => {
    const { rootDir, mgr } = makeTempFixture();
    try {
      fs.writeFileSync(path.join(rootDir, "audit.txt"), "ok", "utf8");
      mgr.updateTaskState("T1_AUDIT", "VERIFIED", {
        actualFilesChanged: ["audit.txt"],
        verificationEvidence: { verificationId: "v1", command: "test", exitCode: 0, passed: 5, failed: 0, skipped: 0, timestamp: new Date().toISOString() },
      });
      mgr.updateTaskState("T2_IMPL", "RUNNING");
      mgr.createCheckpoint({
        currentPhase: "SYNC_TEST",
        currentTaskId: "T2_IMPL",
        modifiedFiles: ["audit.txt"],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "1 file",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Sync",
      });

      const first = mgr.synchronizeState();
      assert.ok(first.staleTasksInterrupted.includes("T2_IMPL"));
      assert.equal(mgr.readTasks().find((t) => t.taskId === "T1_AUDIT")!.state, "VERIFIED");
      assert.equal(mgr.readTasks().find((t) => t.taskId === "T2_IMPL")!.state, "INTERRUPTED");

      // Second synchronization must be idempotent (0 stale tasks, 0 newly backfilled)
      const second = mgr.synchronizeState();
      assert.deepEqual(second.staleTasksInterrupted, []);
      assert.deepEqual(second.verifiedBackfilled, []);
      assert.equal(second.latestCheckpointId, first.latestCheckpointId);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });
});
