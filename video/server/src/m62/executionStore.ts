/**
 * M6.2 Phase D, I & L — Persistent Workflow Execution Store.
 *
 * Persists every workflow definition, execution state, attempt log, checkpoint,
 * and append-only event stream under `<m6RootDir>/workflows/` so workflow state
 * is NEVER kept only in process memory and survives restarts cleanly.
 *
 * Does NOT duplicate M6.1 Job Control Plane storage (`jobs/<jobId>/job.json`).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { assertSafeId, redactSecrets } from "../m6/securityGuard.js";
import type {
  WorkflowCheckpointRecord,
  WorkflowDefinition,
  WorkflowEventRecord,
  WorkflowExecutionRecord,
} from "./types.js";

export function computeWorkflowConfigHash(def: WorkflowDefinition): string {
  const canonical = JSON.stringify({
    id: def.id,
    version: def.version,
    nodes: def.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      dependencies: [...n.dependencies].sort(),
      execution_mode: n.execution_mode,
      failure_policy: n.failure_policy,
      condition: n.condition ?? null,
      subworkflow: n.subworkflow ?? null,
    })),
    edges: def.edges.map((e) => ({ from: e.from, to: e.to, dependency_type: e.dependency_type, condition: e.condition ?? null })),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export class M62WorkflowExecutionStore {
  public readonly rootDir: string;
  public readonly executionsDir: string;
  public readonly definitionsDir: string;

  constructor(m6RootDir: string) {
    this.rootDir = path.join(m6RootDir, "workflows");
    this.executionsDir = path.join(this.rootDir, "executions");
    this.definitionsDir = path.join(this.rootDir, "definitions");
    fs.mkdirSync(this.executionsDir, { recursive: true });
    fs.mkdirSync(this.definitionsDir, { recursive: true });
  }

  private execDir(executionId: string): string {
    assertSafeId(executionId, "executionId");
    return path.join(this.executionsDir, executionId);
  }

  private execFile(executionId: string): string {
    return path.join(this.execDir(executionId), "execution.json");
  }

  private eventsFile(executionId: string): string {
    return path.join(this.execDir(executionId), "events.jsonl");
  }

  private checkpointsFile(executionId: string): string {
    return path.join(this.execDir(executionId), "checkpoints.json");
  }

  saveDefinition(def: WorkflowDefinition): void {
    assertSafeId(def.id, "workflowId");
    assertSafeId(def.version, "workflowVersion");
    const fp = path.join(this.definitionsDir, `${def.id}@${def.version}.json`);
    fs.writeFileSync(fp, JSON.stringify(def, null, 2), "utf8");
  }

  getDefinition(workflowId: string, version: string): WorkflowDefinition | null {
    try {
      assertSafeId(workflowId, "workflowId");
      assertSafeId(version, "workflowVersion");
      const fp = path.join(this.definitionsDir, `${workflowId}@${version}.json`);
      if (!fs.existsSync(fp)) return null;
      return JSON.parse(fs.readFileSync(fp, "utf8")) as WorkflowDefinition;
    } catch {
      return null;
    }
  }

  saveExecution(record: WorkflowExecutionRecord): void {
    record.updated_at = new Date().toISOString();
    const dir = this.execDir(record.execution_id);
    fs.mkdirSync(dir, { recursive: true });
    const fp = this.execFile(record.execution_id);
    const tmp = `${fp}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2), "utf8");
    fs.renameSync(tmp, fp);
  }

  getExecution(executionId: string): WorkflowExecutionRecord | null {
    try {
      const fp = this.execFile(executionId);
      if (!fs.existsSync(fp)) return null;
      return JSON.parse(fs.readFileSync(fp, "utf8")) as WorkflowExecutionRecord;
    } catch {
      return null;
    }
  }

  listExecutions(filter?: { jobId?: string; ownerId?: string }): WorkflowExecutionRecord[] {
    if (!fs.existsSync(this.executionsDir)) return [];
    const results: WorkflowExecutionRecord[] = [];
    for (const ent of fs.readdirSync(this.executionsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const rec = this.getExecution(ent.name);
      if (!rec) continue;
      if (filter?.jobId && rec.job_id !== filter.jobId) continue;
      if (filter?.ownerId && rec.owner_id !== filter.ownerId) continue;
      results.push(rec);
    }
    return results.sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  }

  appendEvent(ev: Omit<WorkflowEventRecord, "event_id" | "timestamp">): WorkflowEventRecord {
    const dir = this.execDir(ev.execution_id);
    fs.mkdirSync(dir, { recursive: true });
    const record: WorkflowEventRecord = {
      event_id: `wfev-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      timestamp: new Date().toISOString(),
      ...ev,
      detail: redactSecrets(ev.detail),
    };
    fs.appendFileSync(this.eventsFile(ev.execution_id), JSON.stringify(record) + "\n", "utf8");
    return record;
  }

  listEvents(executionId: string): WorkflowEventRecord[] {
    const fp = this.eventsFile(executionId);
    if (!fs.existsSync(fp)) return [];
    const lines = fs.readFileSync(fp, "utf8").split(/\r?\n/).filter(Boolean);
    return lines.map((l) => JSON.parse(l) as WorkflowEventRecord);
  }

  saveCheckpoint(cp: WorkflowCheckpointRecord): void {
    const existing = this.listCheckpoints(cp.execution_id);
    const filtered = existing.filter((c) => !(c.node_id === cp.node_id && c.attempt_number === cp.attempt_number));
    filtered.push(cp);
    const dir = this.execDir(cp.execution_id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.checkpointsFile(cp.execution_id), JSON.stringify(filtered, null, 2), "utf8");
  }

  listCheckpoints(executionId: string): WorkflowCheckpointRecord[] {
    const fp = this.checkpointsFile(executionId);
    if (!fs.existsSync(fp)) return [];
    try {
      return JSON.parse(fs.readFileSync(fp, "utf8")) as WorkflowCheckpointRecord[];
    } catch {
      return [];
    }
  }
}

/**
 * Strips arbitrary local filesystem paths from API responses while preserving
 * artifact IDs, SHA256 digests, and safe diagnostics.
 */
export function sanitizeExecutionForApi(exec: WorkflowExecutionRecord): WorkflowExecutionRecord {
  const scrub = (obj: unknown): unknown => {
    if (typeof obj === "string") {
      return redactSecrets(obj).replace(/[A-Za-z]:\\[^\s"']+/g, "[redacted-local-path]");
    }
    if (Array.isArray(obj)) return obj.map(scrub);
    if (obj && typeof obj === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (/^(workDir|isolatedTempDir|mp4Path|filePath|blobPath|localPath)$/i.test(k)) {
          out[k] = v ? "[internal-managed]" : null;
        } else {
          out[k] = scrub(v);
        }
      }
      return out;
    }
    return obj;
  };
  return scrub(exec) as WorkflowExecutionRecord;
}
