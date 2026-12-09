/**
 * M5 Phase L — Self-Improvement Safety Boundaries & Immutable Audit Trail.
 *
 * Explicitly separates SAFE autonomous optimization actions from FORBIDDEN
 * actions (modifying safety rules, removing quality gates, deleting regression
 * tests, rewriting verified scientific claims, paid services, publishing,
 * deployment, git push) and records every decision in a SHA256-chained audit log.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M5AuditLogEntry } from "./types.js";

export const ALLOWED_AUTONOMOUS_ACTIONS = new Set([
  "optimize_production_config",
  "optimize_visual_strategy",
  "optimize_scene_composition",
  "optimize_rendering_settings",
  "optimize_repair_strategy",
  "optimize_workflow_scheduling",
  "propose_experimental_strategy",
  "promote_validated_strategy",
  "rollback_production_strategy",
  "execute_autonomous_production",
]);

export const FORBIDDEN_AUTONOMOUS_ACTIONS = new Set([
  "modify_safety_rules",
  "remove_quality_gates",
  "delete_regression_tests",
  "rewrite_scientific_evidence",
  "mutate_verified_claims_without_review",
  "install_arbitrary_dependencies",
  "invoke_paid_service",
  "publish_video",
  "deploy_code",
  "git_push",
]);

export function checkAutonomousActionSafety(action: string): { allowed: boolean; reason: string } {
  if (FORBIDDEN_AUTONOMOUS_ACTIONS.has(action)) {
    return { allowed: false, reason: `Action "${action}" is strictly forbidden under M5 self-improvement safety boundaries.` };
  }
  if (!ALLOWED_AUTONOMOUS_ACTIONS.has(action)) {
    return { allowed: false, reason: `Action "${action}" is not on the explicit M5 autonomous allowlist (default-deny).` };
  }
  return { allowed: true, reason: `Action "${action}" permitted under controlled M5 optimization boundaries.` };
}

export class M5ImmutableAuditLog {
  public readonly filePath: string;

  constructor(rootDir?: string) {
    const dir = rootDir ?? path.resolve(process.cwd(), "outputs", "m5");
    fs.mkdirSync(dir, { recursive: true });
    this.filePath = path.join(dir, "audit_log.jsonl");
  }

  readAll(): M5AuditLogEntry[] {
    if (!fs.existsSync(this.filePath)) return [];
    const lines = fs.readFileSync(this.filePath, "utf8").split(/\r?\n/).filter(Boolean);
    return lines.map((line) => JSON.parse(line) as M5AuditLogEntry);
  }

  append(entry: { actor: string; action: string; target: string; allowed: boolean; reason: string }): M5AuditLogEntry {
    const existing = this.readAll();
    const prev = existing[existing.length - 1];
    const seq = prev ? prev.seq + 1 : 1;
    const prevHash = prev ? prev.entryHash : "GENESIS";
    const timestamp = new Date().toISOString();
    const payload = JSON.stringify({ seq, timestamp, ...entry, prevHash });
    const entryHash = crypto.createHash("sha256").update(payload).digest("hex");
    const full: M5AuditLogEntry = { seq, timestamp, ...entry, prevHash, entryHash };
    fs.appendFileSync(this.filePath, JSON.stringify(full) + "\n", "utf8");
    return full;
  }

  verifyHashChain(): { ok: boolean; entriesChecked: number; brokenAtSeq: number | null } {
    const entries = this.readAll();
    let expectedPrev = "GENESIS";
    for (const e of entries) {
      if (e.prevHash !== expectedPrev) {
        return { ok: false, entriesChecked: entries.length, brokenAtSeq: e.seq };
      }
      const payload = JSON.stringify({
        seq: e.seq,
        timestamp: e.timestamp,
        actor: e.actor,
        action: e.action,
        target: e.target,
        allowed: e.allowed,
        reason: e.reason,
        prevHash: e.prevHash,
      });
      const computed = crypto.createHash("sha256").update(payload).digest("hex");
      if (computed !== e.entryHash) {
        return { ok: false, entriesChecked: entries.length, brokenAtSeq: e.seq };
      }
      expectedPrev = e.entryHash;
    }
    return { ok: true, entriesChecked: entries.length, brokenAtSeq: null };
  }
}
