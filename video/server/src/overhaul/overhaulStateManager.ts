/**
 * Durable Overhaul State Manager — Atomic Checkpointing, Interruption Recovery & Safe Resume.
 *
 * Manages persistent state under `C:/Project/video/.overhaul/` (or any isolated test dir):
 *  - overhaul_manifest.json
 *  - current_state.json
 *  - task_registry.json
 *  - checkpoint_history.json
 *  - resume_instructions.md
 *  - file_ownership.json
 *  - verification_registry.json
 *  - recovery_log.md
 *
 * Guarantees:
 *  - Atomic write (tmp file -> JSON parse/schema validation -> rename -> backup snapshot)
 *  - Never treats IMPLEMENTED as VERIFIED without stored verification evidence
 *  - Repository reality is authoritative: detects stale checkpoints, partial edits, and
 *    unverified claims before resuming from the earliest incomplete dependency.
 *  - Zero secrets stored; never executes destructive git commands.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type OverhaulTaskState =
  | "NOT_STARTED"
  | "READY"
  | "RUNNING"
  | "INTERRUPTED"
  | "IMPLEMENTED"
  | "TESTING"
  | "VERIFIED"
  | "FAILED"
  | "BLOCKED"
  | "NEEDS_REVIEW"
  | "SUPERSEDED";

export interface OverhaulTaskRecord {
  taskId: string;
  phaseId: string;
  description: string;
  dependencies: string[];
  assignedWorker: string | null;
  filesExpectedToChange: string[];
  actualFilesChanged: string[];
  startState: OverhaulTaskState;
  state: OverhaulTaskState;
  testRequirements: string[];
  verificationEvidence: Array<{
    verificationId: string;
    command: string;
    exitCode: number;
    passed: number;
    failed: number;
    skipped: number;
    artifactPath?: string;
    timestamp: string;
  }>;
  lastCheckpointId: string | null;
  recoveryInstructions: string;
  updatedAt: string;
}

export interface OverhaulTestExecutionRecord {
  verificationId: string;
  taskId: string;
  command: string;
  workingDirectory: string;
  status: "RUNNING" | "COMPLETED" | "FAILED" | "INTERRUPTED";
  exitCode: number | null;
  outputArtifact: string | null;
  passed: number;
  failed: number;
  skipped: number;
  timestamp: string;
  codeVersion: string;
}

export interface OverhaulCheckpointRecord {
  checkpointId: string;
  sequence: number;
  createdAt: string;
  currentPhase: string;
  currentTaskId: string | null;
  completedTasks: string[];
  remainingTasks: string[];
  modifiedFiles: string[];
  fileHashes: Record<string, string | null>;
  gitBranch: string;
  gitHeadCommit: string;
  gitDiffSummary: string;
  testsExecuted: string[];
  testSummary: {
    passed: number;
    failed: number;
    skipped: number;
    interrupted: number;
  };
  knownDefects: string[];
  unresolvedQuestions: string[];
  currentBlockers: string[];
  exactNextAction: string;
}

export interface OverhaulManifest {
  schemaVersion: "overhaul.v1";
  mission: string;
  workspaceRoot: string;
  repoRoot: string;
  createdAt: string;
  initialGitState: {
    branch: string;
    headCommit: string;
    workingTreeDirty: boolean;
    preExistingDirtyNote: string;
  };
  constraints: string[];
  acceptanceCriteria: string[];
  requiredReports: string[];
}

export interface FileOwnershipEntry {
  filePath: string;
  ownerTaskId: string;
  purpose: string;
  lastModifiedByTask: string | null;
  sha256: string | null;
  updatedAt: string;
}

export interface RecoveryPlanResult {
  authoritativeRepoChecked: boolean;
  latestValidCheckpointId: string | null;
  reclassifiedTasks: Array<{ taskId: string; from: OverhaulTaskState; to: OverhaulTaskState; reason: string }>;
  staleCheckpointDetected: boolean;
  partialFilesDetected: string[];
  missingEvidenceTasks: string[];
  interruptedTestsDetected: string[];
  verifiedTasksSkipped: string[];
  nextTaskToResume: string | null;
  recoverySteps: string[];
}

export function sha256FileSafe(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
    const h = crypto.createHash("sha256");
    h.update(fs.readFileSync(filePath));
    return h.digest("hex");
  } catch {
    return null;
  }
}

/**
 * Atomic JSON writer:
 * 1. Write to `.tmp` in same directory
 * 2. Read back & parse/validate JSON
 * 3. Backup existing valid file to `.bak` (preserving prior valid checkpoint)
 * 4. Atomic rename `.tmp` -> target
 */
export function atomicWriteJsonFile(targetPath: string, payload: unknown, validator?: (parsed: unknown) => boolean): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const serialized = JSON.stringify(payload, null, 2);
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, serialized, "utf8");
  const parsed = JSON.parse(fs.readFileSync(tmpPath, "utf8"));
  if (validator && !validator(parsed)) {
    fs.unlinkSync(tmpPath);
    throw new Error(`ATOMIC_WRITE_VALIDATION_FAILED: ${targetPath}`);
  }
  if (fs.existsSync(targetPath)) {
    try {
      // Preserve last known good copy before swap
      fs.copyFileSync(targetPath, `${targetPath}.bak`);
    } catch {
      /* non-fatal backup error */
    }
  }
  fs.renameSync(tmpPath, targetPath);
}

export function atomicWriteTextFile(targetPath: string, content: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, content, "utf8");
  if (fs.existsSync(targetPath)) {
    try {
      fs.copyFileSync(targetPath, `${targetPath}.bak`);
    } catch {
      /* non-fatal */
    }
  }
  fs.renameSync(tmpPath, targetPath);
}

function readJsonWithBackupFallback<T>(filePath: string): T | null {
  for (const candidate of [filePath, `${filePath}.bak`]) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, "utf8")) as T;
      }
    } catch {
      /* try backup */
    }
  }
  return null;
}

export class DurableOverhaulStateManager {
  public readonly stateDir: string;
  public readonly repoRoot: string;

  constructor(opts: { stateDir: string; repoRoot: string }) {
    this.stateDir = path.resolve(opts.stateDir);
    this.repoRoot = path.resolve(opts.repoRoot);
    fs.mkdirSync(this.stateDir, { recursive: true });
    fs.mkdirSync(path.join(this.stateDir, "checkpoints"), { recursive: true });
  }

  private p(name: string): string {
    return path.join(this.stateDir, name);
  }

  public initIfNeeded(manifest: OverhaulManifest, initialTasks: OverhaulTaskRecord[]): void {
    if (!fs.existsSync(this.p("overhaul_manifest.json"))) {
      atomicWriteJsonFile(this.p("overhaul_manifest.json"), manifest, (x) => Boolean((x as OverhaulManifest)?.mission));
    }
    if (!fs.existsSync(this.p("task_registry.json"))) {
      atomicWriteJsonFile(this.p("task_registry.json"), initialTasks, (x) => Array.isArray(x));
    }
    if (!fs.existsSync(this.p("checkpoint_history.json"))) {
      atomicWriteJsonFile(this.p("checkpoint_history.json"), [], (x) => Array.isArray(x));
    }
    if (!fs.existsSync(this.p("verification_registry.json"))) {
      atomicWriteJsonFile(this.p("verification_registry.json"), [], (x) => Array.isArray(x));
    }
    if (!fs.existsSync(this.p("file_ownership.json"))) {
      atomicWriteJsonFile(this.p("file_ownership.json"), [], (x) => Array.isArray(x));
    }
    if (!fs.existsSync(this.p("recovery_log.md"))) {
      atomicWriteTextFile(
        this.p("recovery_log.md"),
        `# Overhaul Recovery Log\n\n- ${new Date().toISOString()} — Initialized Durable Overhaul State Manager on branch \`${manifest.initialGitState.branch}\` at HEAD \`${manifest.initialGitState.headCommit}\` (workingTreeDirty=${manifest.initialGitState.workingTreeDirty}).\n`
      );
    }
  }

  public readManifest(): OverhaulManifest | null {
    return readJsonWithBackupFallback<OverhaulManifest>(this.p("overhaul_manifest.json"));
  }

  public readTasks(): OverhaulTaskRecord[] {
    return readJsonWithBackupFallback<OverhaulTaskRecord[]>(this.p("task_registry.json")) ?? [];
  }

  public saveTasks(tasks: OverhaulTaskRecord[]): void {
    atomicWriteJsonFile(this.p("task_registry.json"), tasks, (x) => Array.isArray(x));
  }

  public readCheckpoints(): OverhaulCheckpointRecord[] {
    return readJsonWithBackupFallback<OverhaulCheckpointRecord[]>(this.p("checkpoint_history.json")) ?? [];
  }

  public readVerifications(): OverhaulTestExecutionRecord[] {
    return readJsonWithBackupFallback<OverhaulTestExecutionRecord[]>(this.p("verification_registry.json")) ?? [];
  }

  public readFileOwnership(): FileOwnershipEntry[] {
    return readJsonWithBackupFallback<FileOwnershipEntry[]>(this.p("file_ownership.json")) ?? [];
  }

  public appendRecoveryLog(entry: string): void {
    const logPath = this.p("recovery_log.md");
    const existing = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "# Overhaul Recovery Log\n\n";
    atomicWriteTextFile(logPath, `${existing.trimEnd()}\n- ${new Date().toISOString()} — ${entry}\n`);
  }

  public recordTestExecution(record: OverhaulTestExecutionRecord): void {
    const all = this.readVerifications();
    const idx = all.findIndex((r) => r.verificationId === record.verificationId);
    if (idx >= 0) all[idx] = record;
    else all.push(record);
    atomicWriteJsonFile(this.p("verification_registry.json"), all, (x) => Array.isArray(x));
  }

  /**
   * Transitions a task safely. Enforces the hard rule:
   * a task CANNOT transition to VERIFIED unless it has at least one passing verification evidence record.
   */
  public updateTaskState(
    taskId: string,
    nextState: OverhaulTaskState,
    patch?: {
      actualFilesChanged?: string[];
      verificationEvidence?: OverhaulTaskRecord["verificationEvidence"][number];
      lastCheckpointId?: string;
      recoveryInstructions?: string;
    }
  ): OverhaulTaskRecord {
    const tasks = this.readTasks();
    const task = tasks.find((t) => t.taskId === taskId);
    if (!task) throw new Error(`TASK_NOT_FOUND: ${taskId}`);
    if (patch?.actualFilesChanged) {
      const merged = new Set([...task.actualFilesChanged, ...patch.actualFilesChanged]);
      task.actualFilesChanged = [...merged];
    }
    if (patch?.verificationEvidence) {
      task.verificationEvidence.push(patch.verificationEvidence);
    }
    if (patch?.lastCheckpointId) task.lastCheckpointId = patch.lastCheckpointId;
    if (patch?.recoveryInstructions) task.recoveryInstructions = patch.recoveryInstructions;

    if (nextState === "VERIFIED") {
      const hasPassingEvidence = task.verificationEvidence.some((v) => v.exitCode === 0 && v.failed === 0 && v.passed > 0);
      if (!hasPassingEvidence) {
        throw new Error(`VERIFICATION_EVIDENCE_REQUIRED: Task "${taskId}" cannot become VERIFIED without passing verification evidence.`);
      }
    }

    task.state = nextState;
    task.updatedAt = new Date().toISOString();
    this.saveTasks(tasks);

    // Update file ownership hashes for modified files
    if (patch?.actualFilesChanged?.length) {
      const ownership = this.readFileOwnership();
      for (const relPath of patch.actualFilesChanged) {
        const abs = path.isAbsolute(relPath) ? relPath : path.join(this.repoRoot, relPath);
        const hash = sha256FileSafe(abs);
        const existing = ownership.find((o) => o.filePath === relPath);
        if (existing) {
          existing.lastModifiedByTask = taskId;
          existing.sha256 = hash;
          existing.updatedAt = task.updatedAt;
        } else {
          ownership.push({
            filePath: relPath,
            ownerTaskId: taskId,
            purpose: task.description,
            lastModifiedByTask: taskId,
            sha256: hash,
            updatedAt: task.updatedAt,
          });
        }
      }
      atomicWriteJsonFile(this.p("file_ownership.json"), ownership, (x) => Array.isArray(x));
    }

    return task;
  }

  public createCheckpoint(input: {
    currentPhase: string;
    currentTaskId: string | null;
    modifiedFiles: string[];
    gitBranch: string;
    gitHeadCommit: string;
    gitDiffSummary: string;
    knownDefects: string[];
    unresolvedQuestions: string[];
    currentBlockers: string[];
    exactNextAction: string;
  }): OverhaulCheckpointRecord {
    const history = this.readCheckpoints();
    const tasks = this.readTasks();
    const verifications = this.readVerifications();
    const seq = history.length + 1;
    const checkpointId = `ckpt_${String(seq).padStart(4, "0")}_${crypto.randomBytes(3).toString("hex")}`;

    const fileHashes: Record<string, string | null> = {};
    for (const rel of input.modifiedFiles) {
      const abs = path.isAbsolute(rel) ? rel : path.join(this.repoRoot, rel);
      fileHashes[rel] = sha256FileSafe(abs);
    }

    const completedTasks = tasks.filter((t) => t.state === "VERIFIED").map((t) => t.taskId);
    const remainingTasks = tasks
      .filter((t) => t.state !== "VERIFIED" && t.state !== "SUPERSEDED")
      .map((t) => t.taskId);

    const testSummary = verifications.reduce(
      (acc, v) => {
        if (v.status === "INTERRUPTED") acc.interrupted += 1;
        acc.passed += v.passed;
        acc.failed += v.failed;
        acc.skipped += v.skipped;
        return acc;
      },
      { passed: 0, failed: 0, skipped: 0, interrupted: 0 }
    );

    const ckpt: OverhaulCheckpointRecord = {
      checkpointId,
      sequence: seq,
      createdAt: new Date().toISOString(),
      currentPhase: input.currentPhase,
      currentTaskId: input.currentTaskId,
      completedTasks,
      remainingTasks,
      modifiedFiles: [...input.modifiedFiles],
      fileHashes,
      gitBranch: input.gitBranch,
      gitHeadCommit: input.gitHeadCommit,
      gitDiffSummary: input.gitDiffSummary,
      testsExecuted: verifications.map((v) => `${v.verificationId}:${v.status}(exit=${v.exitCode})`),
      testSummary,
      knownDefects: [...input.knownDefects],
      unresolvedQuestions: [...input.unresolvedQuestions],
      currentBlockers: [...input.currentBlockers],
      exactNextAction: input.exactNextAction,
    };

    // Preserve immutable individual checkpoint snapshot + update history & current_state atomically
    atomicWriteJsonFile(path.join(this.stateDir, "checkpoints", `${checkpointId}.json`), ckpt, (x) =>
      Boolean((x as OverhaulCheckpointRecord)?.checkpointId)
    );
    history.push(ckpt);
    atomicWriteJsonFile(this.p("checkpoint_history.json"), history, (x) => Array.isArray(x));
    atomicWriteJsonFile(this.p("current_state.json"), ckpt, (x) => Boolean((x as OverhaulCheckpointRecord)?.checkpointId));

    // Refresh resume_instructions.md after every checkpoint
    this.writeResumeInstructions(ckpt, tasks);
    this.appendRecoveryLog(
      `Checkpoint ${checkpointId} (${ckpt.currentPhase}): verified=${completedTasks.length}/${tasks.length}, next="${ckpt.exactNextAction}".`
    );
    return ckpt;
  }

  public writeResumeInstructions(ckpt: OverhaulCheckpointRecord, tasks: OverhaulTaskRecord[]): void {
    const manifest = this.readManifest();
    const verifiedLines = tasks
      .filter((t) => t.state === "VERIFIED")
      .map((t) => `- [VERIFIED] \`${t.taskId}\` (${t.phaseId}): ${t.description}`);
    const remainingLines = tasks
      .filter((t) => t.state !== "VERIFIED" && t.state !== "SUPERSEDED")
      .map((t) => `- [${t.state}] \`${t.taskId}\` (${t.phaseId}): ${t.description} (deps: ${t.dependencies.join(", ") || "none"})`);

    const md = `# Durable Overhaul Resume Instructions

> **Short Resume Command for Any New Cursor Session:**
> \`Read C:/Project/video/.overhaul/resume_instructions.md, inspect the actual repository state, verify the latest checkpoint, and safely resume the FULL SYSTEM QUALITY OVERHAUL from the earliest incomplete task. Do not restart completed work.\`

## 1. Authoritative Mission & Constraints
- **Mission:** ${manifest?.mission ?? "FULL SYSTEM QUALITY OVERHAUL (Universal Education AI M1-M8.11)"}
- **Workspace:** \`${manifest?.workspaceRoot ?? "C:/Project/video"}\` (Git repo: \`${manifest?.repoRoot ?? "C:/Project"}\`)
- **Initial Git State:** branch \`${manifest?.initialGitState.branch ?? ckpt.gitBranch}\`, HEAD \`${manifest?.initialGitState.headCommit ?? ckpt.gitHeadCommit}\`
- **Hard Rules:**
  - Do NOT create M9 or a duplicate pipeline; improve existing M1–M8.11 modules in place.
  - Do NOT weaken tests, lower quality thresholds, or fabricate evidence/scores/receipts.
  - Preserve all pre-existing user changes; never run destructive git commands (\`reset\`, \`checkout --\`, \`push\`, \`force\`).
  - Do NOT commit automatically unless explicitly authorized.
  - Never edit \`trade/\`.

## 2. Latest Valid Checkpoint (\`${ckpt.checkpointId}\` — ${ckpt.createdAt})
- **Current Phase:** ${ckpt.currentPhase}
- **Current Task:** \`${ckpt.currentTaskId ?? "none"}\`
- **Verified Tasks (${ckpt.completedTasks.length}):**
${verifiedLines.length > 0 ? verifiedLines.join("\n") : "- (none yet)"}
- **Remaining Tasks (${ckpt.remainingTasks.length}):**
${remainingLines.length > 0 ? remainingLines.join("\n") : "- (all tasks verified!)"}
- **Exact Next Action:** ${ckpt.exactNextAction}
- **Current Blockers:** ${ckpt.currentBlockers.length > 0 ? ckpt.currentBlockers.join("; ") : "None"}

## 3. Mandatory Resume Procedure
1. Read \`C:/Project/video/.overhaul/overhaul_manifest.json\`, \`current_state.json\`, \`task_registry.json\`, \`verification_registry.json\`, and \`recovery_log.md\`.
2. Inspect actual Git branch & working tree (\`git status --short\`) and verify modified files match \`file_ownership.json\` / \`current_state.json\`.
3. Never trust stale checkpoint claims: if any \`VERIFIED\` task's files changed after its checkpoint, or if verification evidence is missing, reclassify to \`NEEDS_REVIEW\` and re-verify.
4. Skip tasks that remain authentically \`VERIFIED\` with intact files & evidence; do NOT duplicate already implemented work.
5. Continue from the earliest incomplete dependency, writing a new atomic checkpoint after every verified work unit.
`;
    atomicWriteTextFile(this.p("resume_instructions.md"), md);
  }

  /**
   * Authoritative Resume Reconciliation:
   * Compares checkpoint claims against actual files on disk, test verification evidence,
   * and task dependency ordering. NEVER trusts stale/unverified checkpoint claims, and
   * NEVER overwrites newer valid work on disk.
   */
  public reconcileAndPlanResume(): RecoveryPlanResult {
    const history = this.readCheckpoints();
    const latest = history.length > 0 ? history[history.length - 1]! : readJsonWithBackupFallback<OverhaulCheckpointRecord>(this.p("current_state.json"));
    const tasks = this.readTasks();
    const verifications = this.readVerifications();
    const ownership = this.readFileOwnership();

    const reclassified: RecoveryPlanResult["reclassifiedTasks"] = [];
    const partialFilesDetected: string[] = [];
    const missingEvidenceTasks: string[] = [];
    const interruptedTestsDetected: string[] = [];
    let staleCheckpointDetected = false;

    // 1. Check interrupted or running tests in verification_registry
    for (const v of verifications) {
      if (v.status === "RUNNING" || v.status === "INTERRUPTED") {
        v.status = "INTERRUPTED";
        interruptedTestsDetected.push(v.verificationId);
      }
    }
    if (interruptedTestsDetected.length > 0) {
      atomicWriteJsonFile(this.p("verification_registry.json"), verifications, (x) => Array.isArray(x));
    }

    // 2. Compare file hashes on disk against latest checkpoint & file ownership
    const changedSinceCheckpoint = new Set<string>();
    const hashRef: Record<string, string | null> = { ...(latest?.fileHashes ?? {}) };
    for (const o of ownership) {
      if (!(o.filePath in hashRef)) hashRef[o.filePath] = o.sha256;
    }

    for (const [relPath, recordedHash] of Object.entries(hashRef)) {
      const abs = path.isAbsolute(relPath) ? relPath : path.join(this.repoRoot, relPath);
      const actualHash = sha256FileSafe(abs);
      if (recordedHash !== actualHash) {
        staleCheckpointDetected = true;
        changedSinceCheckpoint.add(relPath);
        if (actualHash !== null) {
          // Check for obvious partial/truncated markers or syntax corruption
          const content = fs.readFileSync(abs, "utf8");
          if (content.includes("<<<PARTIAL") || content.trim().length === 0) {
            partialFilesDetected.push(relPath);
          }
        } else if (recordedHash !== null) {
          partialFilesDetected.push(relPath);
        }
      }
    }

    // 3. Audit every task against repository reality & verification evidence
    for (const task of tasks) {
      const prev = task.state;

      // Running or Testing at crash time -> INTERRUPTED
      if (task.state === "RUNNING" || task.state === "TESTING") {
        task.state = "INTERRUPTED";
        reclassified.push({
          taskId: task.taskId,
          from: prev,
          to: "INTERRUPTED",
          reason: `Task was in-flight (${prev}) when previous session ended.`,
        });
        continue;
      }

      // Claimed VERIFIED -> must have real passing evidence AND intact file hashes
      if (task.state === "VERIFIED") {
        const hasValidEvidence = task.verificationEvidence.some(
          (e) => e.exitCode === 0 && e.failed === 0 && e.passed > 0
        );
        const taskFilesChanged = task.actualFilesChanged.some((f) => changedSinceCheckpoint.has(f));
        if (!hasValidEvidence) {
          missingEvidenceTasks.push(task.taskId);
          task.state = "NEEDS_REVIEW";
          reclassified.push({
            taskId: task.taskId,
            from: "VERIFIED",
            to: "NEEDS_REVIEW",
            reason: "Claimed VERIFIED but missing passing verification evidence record.",
          });
        } else if (taskFilesChanged) {
          task.state = "NEEDS_REVIEW";
          reclassified.push({
            taskId: task.taskId,
            from: "VERIFIED",
            to: "NEEDS_REVIEW",
            reason: "Tracked files modified on disk after checkpoint; must revalidate without overwriting newer changes.",
          });
        }
      }

      // IMPLEMENTED but has interrupted test -> keep IMPLEMENTED (verify, do not re-implement)
      if (task.state === "IMPLEMENTED") {
        const hadInterruptedTest = verifications.some(
          (v) => v.taskId === task.taskId && v.status === "INTERRUPTED"
        );
        if (hadInterruptedTest) {
          task.recoveryInstructions = "Implementation already exists on disk; inspect files and re-run interrupted verification tests without duplicating code.";
        }
      }
    }

    if (reclassified.length > 0 || interruptedTestsDetected.length > 0) {
      this.saveTasks(tasks);
      this.appendRecoveryLog(
        `Resume reconciliation: reclassified=${reclassified.length}, interruptedTests=${interruptedTestsDetected.length}.`
      );
    }

    const verifiedTasksSkipped = tasks.filter((t) => t.state === "VERIFIED").map((t) => t.taskId);
    const verifiedSet = new Set(verifiedTasksSkipped);

    // 4. Find earliest incomplete dependency-satisfied task
    let nextTaskToResume: string | null = null;
    for (const task of tasks) {
      if (task.state === "VERIFIED" || task.state === "SUPERSEDED") continue;
      const depsMet = task.dependencies.every((d) => verifiedSet.has(d));
      if (depsMet) {
        nextTaskToResume = task.taskId;
        break;
      }
    }
    // Fallback if a dependency itself needs review
    if (!nextTaskToResume) {
      const firstIncomplete = tasks.find((t) => t.state !== "VERIFIED" && t.state !== "SUPERSEDED");
      nextTaskToResume = firstIncomplete?.taskId ?? null;
    }

    const recoverySteps: string[] = [
      `Loaded latest checkpoint: ${latest?.checkpointId ?? "none"} (stale=${staleCheckpointDetected}).`,
      `Verified tasks preserved & skipped: ${verifiedTasksSkipped.join(", ") || "none"}.`,
      ...(reclassified.length > 0
        ? [`Reclassified tasks based on repo reality: ${reclassified.map((r) => `${r.taskId} (${r.from}->${r.to})`).join(", ")}.`]
        : []),
      ...(partialFilesDetected.length > 0
        ? [`Inspect partially modified/missing files before editing: ${partialFilesDetected.join(", ")}.`]
        : []),
      ...(interruptedTestsDetected.length > 0
        ? [`Rerun interrupted tests only: ${interruptedTestsDetected.join(", ")}.`]
        : []),
      `Resume from earliest incomplete task: ${nextTaskToResume ?? "ALL_VERIFIED"}.`,
    ];

    return {
      authoritativeRepoChecked: true,
      latestValidCheckpointId: latest?.checkpointId ?? null,
      reclassifiedTasks: reclassified,
      staleCheckpointDetected,
      partialFilesDetected,
      missingEvidenceTasks,
      interruptedTestsDetected,
      verifiedTasksSkipped,
      nextTaskToResume,
      recoverySteps,
    };
  }

  /**
   * DEF-AUD-02: Idempotent, atomic synchronization across `.overhaul/` files:
   * - Normalizes mixed relative paths (`video/server/...` -> `server/...`) in `file_ownership.json`
   *   and merges any tracked files from `integration_registry.json` with live SHA-256 hashes.
   * - Transitions any stale `RUNNING`/`TESTING` tasks to `INTERRUPTED` without ever resetting `VERIFIED` tasks,
   *   and backfills missing `lastCheckpointId` on `VERIFIED` tasks.
   * - Updates `overhaul_manifest.json` metadata (`updatedAt`, `latestCheckpointId`, counts) atomically.
   * - Refreshes `RESUME_INSTRUCTIONS.md` against the latest checkpoint.
   */
  public synchronizeState(): {
    normalizedOwnershipCount: number;
    integratedFilesAdded: number;
    staleTasksInterrupted: string[];
    verifiedBackfilled: string[];
    latestCheckpointId: string | null;
  } {
    const now = new Date().toISOString();
    const repoBaseName = path.basename(this.repoRoot).toLowerCase();
    const normalizeRel = (p: string): string => {
      let clean = p.replace(/\\/g, "/").replace(/^\.\//, "");
      if (repoBaseName === "video" && clean.startsWith("video/")) {
        clean = clean.slice("video/".length);
      }
      return clean;
    };

    const checkpoints = this.readCheckpoints();
    const latest = checkpoints.length > 0 ? checkpoints[checkpoints.length - 1]! : null;
    const latestCheckpointId = latest?.checkpointId ?? null;

    // 1. Reconcile task_registry.json (preserve all VERIFIED tasks)
    const tasks = this.readTasks();
    const staleTasksInterrupted: string[] = [];
    const verifiedBackfilled: string[] = [];
    let tasksDirty = false;
    for (const t of tasks) {
      if (t.state === "RUNNING" || t.state === "TESTING") {
        t.state = "INTERRUPTED";
        t.updatedAt = now;
        staleTasksInterrupted.push(t.taskId);
        tasksDirty = true;
      } else if (t.state === "VERIFIED" && !t.lastCheckpointId && latestCheckpointId) {
        t.lastCheckpointId = latestCheckpointId;
        t.updatedAt = now;
        verifiedBackfilled.push(t.taskId);
        tasksDirty = true;
      }
    }
    if (tasksDirty) {
      this.saveTasks(tasks);
    }

    // 2. Normalize file_ownership.json & merge integration_registry.json files
    const existingOwnership = this.readFileOwnership();
    const byPath = new Map<string, FileOwnershipEntry>();
    for (const entry of existingOwnership) {
      const norm = normalizeRel(entry.filePath);
      const abs = path.isAbsolute(norm) ? norm : path.join(this.repoRoot, norm);
      const liveHash = sha256FileSafe(abs);
      byPath.set(norm, {
        ...entry,
        filePath: norm,
        sha256: liveHash ?? entry.sha256,
      });
    }

    let integratedFilesAdded = 0;
    const integPath = this.p("integration_registry.json");
    if (fs.existsSync(integPath)) {
      try {
        const integ = JSON.parse(fs.readFileSync(integPath, "utf8")) as {
          modifiedFiles?: string[];
          waves?: Array<{ files?: string[] }>;
        };
        const candidates = new Set<string>();
        for (const f of integ.modifiedFiles ?? []) candidates.add(f);
        for (const w of integ.waves ?? []) {
          for (const f of w.files ?? []) candidates.add(f);
        }
        for (const raw of candidates) {
          const norm = normalizeRel(raw);
          if (!norm || byPath.has(norm)) continue;
          const abs = path.isAbsolute(norm) ? norm : path.join(this.repoRoot, norm);
          byPath.set(norm, {
            filePath: norm,
            ownerTaskId: "INTEGRATION_REGISTRY",
            purpose: "Synchronized from integration_registry.json (DEF-AUD-02)",
            lastModifiedByTask: "INTEGRATION_REGISTRY",
            sha256: sha256FileSafe(abs),
            updatedAt: now,
          });
          integratedFilesAdded++;
        }
      } catch {
        /* ignore malformed integration_registry.json */
      }
    }

    const normalizedOwnership = [...byPath.values()].sort((a, b) => a.filePath.localeCompare(b.filePath));
    atomicWriteJsonFile(this.p("file_ownership.json"), normalizedOwnership, (x) => Array.isArray(x));

    // 3. Synchronize overhaul_manifest.json metadata
    const manifest = this.readManifest();
    if (manifest) {
      const updatedManifest = {
        ...manifest,
        updatedAt: now,
        latestCheckpointId,
        verifiedTaskCount: tasks.filter((t) => t.state === "VERIFIED").length,
        totalTaskCount: tasks.length,
      };
      atomicWriteJsonFile(
        this.p("overhaul_manifest.json"),
        updatedManifest,
        (x) => Boolean((x as OverhaulManifest)?.mission)
      );
    }

    // 4. Refresh RESUME_INSTRUCTIONS.md against latest checkpoint
    if (latest) {
      this.writeResumeInstructions(latest, tasks);
    }

    return {
      normalizedOwnershipCount: normalizedOwnership.length,
      integratedFilesAdded,
      staleTasksInterrupted,
      verifiedBackfilled,
      latestCheckpointId,
    };
  }
}
