/**
 * Skill 17 (universal-qa-engineer) — Structured UNIVERSAL QA REPORT schema & validation.
 */

export const QA_FINAL_VERDICTS = [
  "PASS",
  "PASS_WITH_WARNINGS",
  "FAIL",
  "PARTIAL",
  "BLOCKED",
  "NOT_VERIFIED",
] as const;

export type QaFinalVerdict = (typeof QA_FINAL_VERDICTS)[number];

export const QA_VERIFICATION_LEVELS = [
  "IMPLEMENTED",
  "UNIT_TESTED",
  "INTEGRATION_TESTED",
  "END_TO_END_VERIFIED",
  "MEDIA_VERIFIED",
  "SCIENTIFICALLY_VERIFIED",
  "HUMAN_REVIEWED",
  "NOT_VERIFIED",
] as const;

export type QaVerificationLevel = (typeof QA_VERIFICATION_LEVELS)[number];

export interface QaDefectRecord {
  issue_id: string;
  severity: "P0" | "P1" | "P2" | "P3" | "P4";
  affected_module: string;
  reproduction_steps: string[];
  expected_behavior: string;
  actual_behavior: string;
  evidence: string;
  failure_classification: string;
  suspected_root_cause: string;
  related_test?: string;
  recommended_repair: string;
  verification_status: "OPEN" | "IN_DEBUG" | "FIXED_PENDING_QA" | "VERIFIED_CLOSED";
}

export interface UniversalQaReport {
  qa_run_id: string;
  project_version: string;
  commit: string;
  scope: string;
  modules_tested: string[];
  test_environment: string;
  tests_executed: number;
  tests_passed: number;
  tests_failed: number;
  tests_skipped: number;
  pre_existing_failures: string[];
  new_regressions: string[];
  security_findings: string[];
  scientific_findings: string[];
  media_findings: string[];
  integration_findings: string[];
  evidence_references: string[];
  open_defects: QaDefectRecord[];
  recommended_actions: string[];
  verification_level: QaVerificationLevel;
  final_verdict: QaFinalVerdict;
}

export function validateUniversalQaReport(report: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!report || typeof report !== "object") {
    return { valid: false, errors: ["Report must be a non-null object"] };
  }
  const r = report as Record<string, unknown>;

  const requiredStrings = [
    "qa_run_id",
    "project_version",
    "commit",
    "scope",
    "test_environment",
  ] as const;
  for (const key of requiredStrings) {
    if (typeof r[key] !== "string" || (r[key] as string).trim().length === 0) {
      errors.push(`Missing or empty string field: ${key}`);
    }
  }

  const requiredNumbers = [
    "tests_executed",
    "tests_passed",
    "tests_failed",
    "tests_skipped",
  ] as const;
  for (const key of requiredNumbers) {
    if (typeof r[key] !== "number" || !Number.isFinite(r[key]) || (r[key] as number) < 0) {
      errors.push(`Invalid non-negative number field: ${key}`);
    }
  }

  if (
    typeof r.tests_executed === "number" &&
    typeof r.tests_passed === "number" &&
    typeof r.tests_failed === "number" &&
    typeof r.tests_skipped === "number" &&
    r.tests_passed + r.tests_failed + r.tests_skipped !== r.tests_executed
  ) {
    errors.push("tests_passed + tests_failed + tests_skipped must equal tests_executed");
  }

  const requiredArrays = [
    "modules_tested",
    "pre_existing_failures",
    "new_regressions",
    "security_findings",
    "scientific_findings",
    "media_findings",
    "integration_findings",
    "evidence_references",
    "open_defects",
    "recommended_actions",
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(r[key])) {
      errors.push(`Field must be an array: ${key}`);
    }
  }

  if (!QA_VERIFICATION_LEVELS.includes(r.verification_level as QaVerificationLevel)) {
    errors.push(`Invalid verification_level: ${String(r.verification_level)}`);
  }

  if (!QA_FINAL_VERDICTS.includes(r.final_verdict as QaFinalVerdict)) {
    errors.push(`Invalid final_verdict: ${String(r.final_verdict)}`);
  }

  // Never allow PASS when there are new regressions, failed tests, or open P0/P1 defects.
  if (r.final_verdict === "PASS") {
    if (typeof r.tests_failed === "number" && r.tests_failed > 0) {
      errors.push("final_verdict cannot be PASS when tests_failed > 0");
    }
    if (Array.isArray(r.new_regressions) && r.new_regressions.length > 0) {
      errors.push("final_verdict cannot be PASS when new_regressions is non-empty");
    }
    if (Array.isArray(r.open_defects)) {
      const blocking = (r.open_defects as QaDefectRecord[]).filter(
        (d) => (d.severity === "P0" || d.severity === "P1") && d.verification_status !== "VERIFIED_CLOSED"
      );
      if (blocking.length > 0) {
        errors.push("final_verdict cannot be PASS when open P0/P1 defects exist");
      }
    }
    if (Array.isArray(r.evidence_references) && r.evidence_references.length === 0) {
      errors.push("final_verdict cannot be PASS without independent evidence_references");
    }
  }

  return { valid: errors.length === 0, errors };
}
