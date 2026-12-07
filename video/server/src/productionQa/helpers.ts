import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  EvidenceKind,
  EvidenceRef,
  InspectorReport,
  ProductionQaStatus,
  QualityFinding,
} from "./types.js";

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 12)}`;
}

export function evidence(
  partial: Omit<EvidenceRef, "id" | "confidence"> & { id?: string; confidence?: number }
): EvidenceRef {
  return {
    id: partial.id || newId("ev"),
    kind: partial.kind,
    summary: partial.summary,
    path: partial.path,
    timestampSec: partial.timestampSec,
    frameIndex: partial.frameIndex,
    metric: partial.metric,
    value: partial.value ?? null,
    confidence: partial.confidence ?? confidenceForKind(partial.kind),
  };
}

export function confidenceForKind(kind: EvidenceKind): number {
  switch (kind) {
    case "measured":
      return 0.95;
    case "heuristic":
      return 0.55;
    case "subjective":
      return 0.35;
    case "mocked":
      return 0.2;
    case "unavailable":
    default:
      return 0;
  }
}

export function meanConfidence(nums: number[]): number {
  const ok = nums.filter((n) => Number.isFinite(n));
  if (!ok.length) return 0;
  return Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 100) / 100;
}

export function worstStatus(statuses: ProductionQaStatus[]): ProductionQaStatus {
  const rank: Record<ProductionQaStatus, number> = {
    FAILED: 0,
    PARTIAL: 1,
    INSUFFICIENT_EVIDENCE: 2,
    NOT_CONNECTED: 3,
    PASSED_WITH_WARNINGS: 4,
    SKIPPED: 5,
    PASSED: 6,
  };
  let best = statuses[0] || "INSUFFICIENT_EVIDENCE";
  for (const s of statuses) {
    if (rank[s] < rank[best]) best = s;
  }
  return best;
}

export function statusFromFindings(findings: QualityFinding[], opts?: {
  softOnly?: boolean;
  skipped?: boolean;
  notConnected?: boolean;
  insufficient?: boolean;
}): ProductionQaStatus {
  if (opts?.skipped) return "SKIPPED";
  if (opts?.notConnected) return "NOT_CONNECTED";
  if (opts?.insufficient && findings.length === 0) return "INSUFFICIENT_EVIDENCE";
  const hard = findings.some(
    (f) =>
      (f.severity === "failure" || f.severity === "critical") &&
      (f.status === "FAILED" || f.status === "PARTIAL")
  );
  if (hard) return "FAILED";
  const warn = findings.some((f) => f.severity === "warning" || f.status === "PASSED_WITH_WARNINGS");
  if (warn) return "PASSED_WITH_WARNINGS";
  if (findings.some((f) => f.status === "INSUFFICIENT_EVIDENCE")) return "INSUFFICIENT_EVIDENCE";
  if (findings.some((f) => f.status === "NOT_CONNECTED")) return "NOT_CONNECTED";
  if (opts?.softOnly) return "PASSED_WITH_WARNINGS";
  return findings.length ? "PASSED" : "INSUFFICIENT_EVIDENCE";
}

export function emptyInspector(
  inspectorId: InspectorReport["inspectorId"],
  owningAgent: string,
  status: ProductionQaStatus,
  limitations: string[],
  durationMs = 0
): InspectorReport {
  return {
    inspectorId,
    status,
    score: null,
    confidence: 0,
    findings: [],
    evidence: [],
    limitations,
    warnings: [],
    durationMs,
    owningAgent,
  };
}

export function fileFingerprint(filePath: string): string {
  if (!filePath || !fs.existsSync(filePath)) return "missing";
  const st = fs.statSync(filePath);
  const fd = fs.openSync(filePath, "r");
  try {
    const head = Buffer.alloc(Math.min(65536, st.size));
    fs.readSync(fd, head, 0, head.length, 0);
    let tail = Buffer.alloc(0);
    if (st.size > 65536) {
      tail = Buffer.alloc(65536);
      fs.readSync(fd, tail, 0, tail.length, Math.max(0, st.size - 65536));
    }
    return createHash("sha256")
      .update(String(st.size))
      .update("|")
      .update(String(Math.floor(st.mtimeMs)))
      .update("|")
      .update(head)
      .update(tail)
      .digest("hex")
      .slice(0, 24);
  } finally {
    fs.closeSync(fd);
  }
}

export function resolveUnder(root: string, ...parts: string[]): string {
  return path.resolve(root, ...parts);
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}
