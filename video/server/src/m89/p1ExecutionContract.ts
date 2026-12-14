/**
 * P1.2 internal field execution contract.
 *
 * This is intentionally an internal/reporting contract, not a public schema change.
 * It records what the Creative Director produced, what M8.7 attached, what M8.9
 * actually consumed, and what evidence exists. A field is never marked EXECUTED
 * merely because it is present in JSON, and VERIFIED only when the caller supplies
 * output evidence (filter presence alone is EXECUTED, not VERIFIED).
 */
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import type { P1CreativeDirection, P1SceneDirection, P1VisualMedium } from "../p1/types.js";
import {
  buildP1CreativeFiltersDetailed,
  type P1CreativeFilterAnalysis,
} from "./p1CreativeFilters.js";
import type { P1SceneVerification } from "./p1FrameVerification.js";

export type P1FieldStatus =
  | "GENERATED"
  | "VALIDATED"
  | "ATTACHED"
  | "EXECUTED"
  | "VERIFIED"
  | "METADATA_ONLY"
  | "UNSUPPORTED"
  | "FAILED";

export type P1ExecutionResult = "EXECUTED" | "SKIPPED" | "FAILED" | "NOT_APPLICABLE";
export type P1VerificationResult = "PASS" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";

export interface P1FieldExecution {
  field: string;
  source: string;
  /** Exact declared value fed to the handler (or the metadata source when not executable). */
  sourceValue?: string;
  targetModule: string;
  executionHandler: string;
  supportedOperation: string;
  executionResult: P1ExecutionResult;
  status: P1FieldStatus;
  verification: string;
  /** Whether this field emitted/applied an FFmpeg filter or renderer operation. */
  filterApplied?: boolean;
  executionTimestamp?: string;
  /** JSON evidence from P1.3 frame verification when available. */
  outputEvidence?: string;
  verificationMethod?: string;
  verificationResult?: P1VerificationResult;
  failureStage?: string;
  failureReason?: string;
}

export interface P1ReportVerification {
  method: string;
  result: "PASS" | "PARTIAL" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";
  summary: string;
  mode: "light" | "deep";
  scenes: P1SceneVerification[];
}

export interface P1ExecutionReport {
  schemaVersion: "p1.execution.v1";
  experienceId: string;
  sceneIndex: number;
  sceneId: string;
  hasCreativeDirection: boolean;
  filters: string[];
  fields: P1FieldExecution[];
  overallStatus: "EXECUTED" | "PARTIAL" | "METADATA_ONLY" | "UNSUPPORTED" | "FAILED";
  notes: string[];
  /** Actual rendering path for this scene. Fallback means the primary P1 render failed and a P1-free retry succeeded. */
  renderPath?: "primary" | "fallback";
  primaryRenderFailed?: string;
  fallbackRenderSucceeded?: boolean;
  finalExportSucceeded?: boolean;
  /** Present when P1.3 frame verification ran for this scene. */
  verification?: P1ReportVerification;
}

export interface BuildP1ExecutionReportParams {
  experience: M87ComposedExperience;
  scene: M87ComposedScene;
  analysis: P1CreativeFilterAnalysis;
  creativeDirection?: P1CreativeDirection;
  /** Optional output evidence. If omitted, executed fields stay EXECUTED, not VERIFIED. */
  verification?: {
    camera?: string;
    lighting?: string;
    medium?: string;
    overall?: string;
  };
  /** P1.3 per-scene frame verification result (maps PASS→VERIFIED, FAIL→FAILED, UNAVAILABLE→explicit). */
  frameVerification?: {
    scene?: P1SceneVerification;
    summary?: {
      overallStatus: "PASS" | "PARTIAL" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";
      mode: "light" | "deep";
      scenes: P1SceneVerification[];
    };
  };
  /** Actual rendering path for this scene (primary or P1-free fallback). */
  renderPath?: "primary" | "fallback";
  primaryRenderFailed?: string;
  fallbackRenderSucceeded?: boolean;
  timestamp?: string;
}

function row(
  field: string,
  source: string,
  targetModule: string,
  executionHandler: string,
  supportedOperation: string,
  executionResult: P1ExecutionResult,
  status: P1FieldStatus,
  verification: string,
  failureReason?: string
): P1FieldExecution {
  return {
    field,
    source,
    targetModule,
    executionHandler,
    supportedOperation,
    executionResult,
    status,
    verification,
    ...(failureReason ? { failureReason } : {}),
  };
}

function cameraStatus(analysis: P1CreativeFilterAnalysis["camera"], evidence?: string): {
  result: P1ExecutionResult;
  status: P1FieldStatus;
  verification: string;
  failureReason?: string;
} {
  if (!analysis.supported) {
    return {
      result: "SKIPPED",
      status: "UNSUPPORTED",
      verification: "No filter emitted; unsupported instruction intentionally not substituted.",
      failureReason: analysis.reason ?? "Unsupported camera instruction.",
    };
  }
  if (analysis.filter === null) {
    return {
      result: "EXECUTED",
      status: "EXECUTED",
      verification: "Supported no-op; no filter emitted (static camera).",
    };
  }
  return {
    result: "EXECUTED",
    status: evidence ? "VERIFIED" : "EXECUTED",
    verification: evidence ?? "Filter present; frame-level measurement not performed in this export.",
  };
}

function lightingStatus(analysis: P1CreativeFilterAnalysis["lighting"], evidence?: string): {
  result: P1ExecutionResult;
  status: P1FieldStatus;
  verification: string;
  failureReason?: string;
} {
  if (!analysis.supported) {
    return {
      result: "SKIPPED",
      status: "UNSUPPORTED",
      verification: "No filter emitted; unsupported lighting intentionally not substituted.",
      failureReason: analysis.reason ?? "Unsupported lighting instruction.",
    };
  }
  if (analysis.filter === null) {
    return {
      result: "EXECUTED",
      status: "EXECUTED",
      verification: "Supported no-op; no filter emitted (neutral lighting).",
    };
  }
  return {
    result: "EXECUTED",
    status: evidence ? "VERIFIED" : "EXECUTED",
    verification: evidence ?? "Filter present; frame-level measurement not performed in this export.",
  };
}

function mediumStatus(analysis: P1CreativeFilterAnalysis["medium"], evidence?: string): {
  result: P1ExecutionResult;
  status: P1FieldStatus;
  verification: string;
  failureReason?: string;
} {
  if (!analysis.supported) {
    return {
      result: "SKIPPED",
      status: "UNSUPPORTED",
      verification: "No accent emitted; unsupported medium intentionally not substituted.",
      failureReason: analysis.reason ?? "Unsupported visual medium.",
    };
  }
  return {
    result: "EXECUTED",
    status: evidence ? "VERIFIED" : "EXECUTED",
    verification: evidence ?? "Accent filter present; frame-level measurement not performed in this export.",
  };
}

export function buildP1ExecutionReport(
  params: BuildP1ExecutionReportParams
): P1ExecutionReport {
  const { experience, scene, analysis, creativeDirection, verification } = params;
  const direction: P1SceneDirection | undefined = scene.creativeDirection;
  const hasDirection = Boolean(direction);
  const fields: P1FieldExecution[] = [];

  fields.push(
    row(
      "sceneDirections",
      hasDirection ? `scene.creativeDirection.sceneIndex=${direction!.sceneIndex}` : "missing scene.creativeDirection",
      "M8.7 applyP1CreativeDirection",
      "applyP1CreativeDirection / buildP1CreativeFiltersDetailed",
      hasDirection
        ? "Attach all P1 scene fields to the scene; M8.9 projects camera/lightingColor/visualMedium."
        : "No attachment; M8.9 produces no P1 filters.",
      hasDirection ? "EXECUTED" : "NOT_APPLICABLE",
      hasDirection ? "EXECUTED" : "METADATA_ONLY",
      hasDirection
        ? "Scene creativeDirection present; sceneIndex and field projection verified in contract."
        : "No scene creativeDirection; no P1 filter emitted."
    )
  );

  if (!hasDirection || !direction) {
    fields.push(
      row(
        "cameraMovement",
        creativeDirection?.cameraMovement ?? "missing global cameraMovement",
        "M8.9 p1CreativeFilters",
        "analyzeCamera",
        "No camera operation; missing scene direction.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "No P1 filter emitted; legacy/missing direction path."
      ),
      row(
        "lighting",
        creativeDirection?.lighting ?? "missing global lighting",
        "M8.9 p1CreativeFilters",
        "analyzeLighting",
        "No color operation; missing scene direction.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "No P1 filter emitted; missing scene direction."
      ),
      row(
        "medium",
        creativeDirection?.medium ?? "missing global medium",
        "M8.9 p1CreativeFilters",
        "analyzeMedium",
        "No accent; missing scene direction.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "No accent emitted; missing scene direction."
      ),
      row(
        "visualMetaphors",
        creativeDirection?.visualMetaphors?.join(" | ") ?? "missing global visualMetaphors",
        "M8.7 attach",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Not consumed by M8.9; no visual element generated from the metaphor."
      ),
      row(
        "creativeApproach",
        creativeDirection?.creativeApproach ?? "missing creativeApproach",
        "P1 Director / M8.7 metadata",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Does not control M8.9 rendering."
      ),
      row(
        "visualIdentity",
        JSON.stringify(creativeDirection?.visualIdentity ?? {}),
        "P1 Director / M8.7 metadata",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Palette/typography/motif do not control M8.9 rendering."
      ),
      row(
        "colorGrade",
        creativeDirection?.colorGrade ?? "missing colorGrade",
        "none (no M8.9 handler)",
        "none",
        "UNSUPPORTED by this renderer; only lightingColor keyword is consumed.",
        "SKIPPED",
        "UNSUPPORTED",
        "No colorGrade handler; not falsely reported as executed."
      ),
      row(
        "transitions",
        creativeDirection?.transitions ?? "missing global transitions",
        "M8.9 exporter",
        "none (fixed 0.35s xfade)",
        "UNSUPPORTED by this renderer; transition field is not read.",
        "SKIPPED",
        "UNSUPPORTED",
        "M8.9 uses fixed xfade; scene transition is not applied."
      ),
      row(
        "pacing",
        creativeDirection?.pacing ?? "missing global pacing",
        "M8.10/M8.7 timing",
        "none",
        "UNSUPPORTED by M8.9; pacing field is not read.",
        "SKIPPED",
        "UNSUPPORTED",
        "Scene durations come from M8.10/M8.7, not pacing."
      )
    );
  } else {
    const camera = cameraStatus(analysis.camera, verification?.camera);
    const lighting = lightingStatus(analysis.lighting, verification?.lighting);
    const medium = mediumStatus(analysis.medium, verification?.medium);

    fields.push(
      row(
        "cameraMovement",
        creativeDirection?.cameraMovement ?? direction.camera,
        "M8.9 p1CreativeFilters",
        "analyzeCamera / zoompan",
        camera.status === "UNSUPPORTED"
          ? "Unsupported; no safe zoompan mapping."
          : analysis.camera.operation,
        camera.result,
        camera.status,
        camera.verification,
        camera.failureReason
      ),
      row(
        "lighting",
        creativeDirection?.lighting ?? direction.lightingColor,
        "M8.9 p1CreativeFilters",
        "analyzeLighting / colorbalance+eq",
        lighting.status === "UNSUPPORTED"
          ? "Unsupported; no safe color-balance mapping."
          : analysis.lighting.operation,
        lighting.result,
        lighting.status,
        lighting.verification,
        lighting.failureReason
      ),
      row(
        "medium",
        creativeDirection?.medium ?? direction.visualMedium,
        "M8.9 p1CreativeFilters",
        "analyzeMedium / accent",
        "Metadata only; no medium-specific composition or renderer selection.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Global medium is retained for traceability; it does not select a renderer."
      ),
      row(
        "medium.accent",
        direction.visualMedium,
        "M8.9 p1CreativeFilters",
        "analyzeMedium / drawbox",
        analysis.medium.supported ? analysis.medium.operation : "Unsupported; no accent.",
        medium.result,
        medium.status,
        medium.verification,
        medium.failureReason
      ),
      row(
        "medium.composition",
        direction.visualMedium,
        "none (no medium-specific composition handler)",
        "none",
        "UNSUPPORTED by this renderer; medium accent is stylistic only.",
        "SKIPPED",
        "UNSUPPORTED",
        "No medium-specific composition path; not falsely reported as executed."
      ),
      row(
        "medium.rendererSelection",
        direction.visualMedium,
        "none (domain renderer selected by M8.9 domain/model)",
        "none",
        "UNSUPPORTED by this renderer; no medium-based renderer selection.",
        "SKIPPED",
        "UNSUPPORTED",
        "Domain renderer remains domain/model based; not medium-based."
      ),
      row(
        "visualMetaphors",
        direction.visualMetaphor,
        "M8.7 attach",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Attached by M8.7 but not consumed by M8.9; no visual element generated from the metaphor."
      ),
      row(
        "creativeApproach",
        creativeDirection?.creativeApproach ?? "missing creativeApproach",
        "P1 Director / M8.7 metadata",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Does not control M8.9 rendering."
      ),
      row(
        "visualIdentity",
        JSON.stringify(creativeDirection?.visualIdentity ?? {}),
        "P1 Director / M8.7 metadata",
        "none",
        "Metadata/traceability only.",
        "NOT_APPLICABLE",
        "METADATA_ONLY",
        "Palette/typography/motif do not control M8.9 rendering."
      ),
      row(
        "colorGrade",
        creativeDirection?.colorGrade ?? "missing colorGrade",
        "none (no M8.9 handler)",
        "none",
        "UNSUPPORTED by this renderer; only lightingColor keyword is consumed.",
        "SKIPPED",
        "UNSUPPORTED",
        "No colorGrade handler; not falsely reported as executed."
      ),
      row(
        "transitions",
        `${creativeDirection?.transitions ?? ""} | scene: ${direction.transition}`,
        "M8.9 exporter",
        "none (fixed 0.35s xfade)",
        "UNSUPPORTED by this renderer; scene transition field is not read.",
        "SKIPPED",
        "UNSUPPORTED",
        "M8.9 uses fixed xfade; scene transition is not applied."
      ),
      row(
        "pacing",
        `${creativeDirection?.pacing ?? ""} | scene: ${direction.pacing}`,
        "M8.10/M8.7 timing",
        "none",
        "UNSUPPORTED by M8.9; pacing field is not read.",
        "SKIPPED",
        "UNSUPPORTED",
        "Scene durations come from M8.10/M8.7, not pacing."
      )
    );
  }

  const timestamp = params.timestamp ?? new Date().toISOString();
  const verificationByField = new Map(
    (params.frameVerification?.scene?.fields ?? []).map((f) => [f.field, f] as const)
  );

  for (const f of fields) {
    f.sourceValue = f.sourceValue ?? f.source;
    f.filterApplied = f.filterApplied ?? false;
    f.executionTimestamp = f.executionTimestamp ?? timestamp;
    const v = verificationByField.get(f.field);
    if (!v) {
      f.verificationMethod = "not_applicable";
      f.verificationResult = "NOT_APPLICABLE";
      continue;
    }
    f.verificationMethod = v.method;
    f.verificationResult = v.status;
    f.outputEvidence = JSON.stringify(v.evidence);
    if (v.status === "PASS") {
      if (f.status === "EXECUTED" || f.status === "ATTACHED") f.status = "VERIFIED";
      f.verification = `VERIFIED (${v.method}): ${v.result}`;
    } else if (v.status === "FAIL") {
      f.status = "FAILED";
      f.failureStage = v.failureStage ?? "output_verification";
      f.failureReason = v.failureReason ?? v.result;
      f.verification = `FAILED (${v.method}): ${v.result}`;
    } else if (v.status === "UNAVAILABLE") {
      f.verification = `VERIFICATION_UNAVAILABLE (${v.method}): ${v.failureReason ?? v.result}`;
    } else {
      f.verification = `NOT_APPLICABLE: ${v.result}`;
    }
  }

  const statuses = new Set(fields.map((f) => f.status));
  const verificationOverall = params.frameVerification?.summary?.overallStatus;
  let overallStatus: P1ExecutionReport["overallStatus"];
  if (statuses.has("FAILED") || verificationOverall === "FAIL") overallStatus = "FAILED";
  else if (verificationOverall === "PARTIAL") overallStatus = "PARTIAL";
  else if (statuses.has("UNSUPPORTED") && statuses.has("EXECUTED")) overallStatus = "PARTIAL";
  else if (statuses.has("UNSUPPORTED")) overallStatus = "UNSUPPORTED";
  else if (statuses.has("METADATA_ONLY")) overallStatus = "METADATA_ONLY";
  else if (statuses.has("ATTACHED")) overallStatus = "PARTIAL";
  else overallStatus = "EXECUTED";

  const notes = [
    "Camera is a 2D zoompan crop/scale, not genuine 3D camera movement.",
    "Medium execution is limited to a 4px accent line; no medium-specific composition or renderer selection.",
    "Transitions and pacing are not consumed by M8.9; fixed xfade and M8.10/M8.7 durations apply.",
    "VERIFIED requires explicit output evidence; filter presence alone is EXECUTED.",
  ];
  if (verification?.overall) notes.push(`Verification evidence: ${verification.overall}`);
  if (params.frameVerification?.summary) {
    notes.push(
      `P1.3 frame verification: ${params.frameVerification.summary.overallStatus} (${params.frameVerification.summary.mode} mode).`
    );
  }
  if (params.renderPath === "fallback") {
    notes.push(
      "Primary scene render failed; a P1-free fallback render succeeded and the final export succeeded, but this scene's P1 filters were not applied."
    );
  }

  return {
    schemaVersion: "p1.execution.v1",
    experienceId: experience.experienceId,
    sceneIndex: scene.order,
    sceneId: scene.sceneId,
    hasCreativeDirection: hasDirection,
    filters: analysis.filters,
    fields,
    overallStatus,
    notes,
    renderPath: params.renderPath,
    primaryRenderFailed: params.primaryRenderFailed,
    fallbackRenderSucceeded: params.fallbackRenderSucceeded,
    finalExportSucceeded: params.renderPath === "fallback" ? true : undefined,
    verification: params.frameVerification?.summary
      ? {
          method: params.frameVerification.scene?.method ?? "p1_frame_verification",
          result: params.frameVerification.summary.overallStatus,
          summary: params.frameVerification.scene?.summary ?? "",
          mode: params.frameVerification.summary.mode,
          scenes: params.frameVerification.summary.scenes,
        }
      : undefined,
  };
}

export function buildP1ExecutionReports(
  experience: M87ComposedExperience,
  sceneDurations: number[],
  fps: number,
  width: number,
  height: number,
  options?: {
    verifications?: P1SceneVerification[];
    summary?: {
      overallStatus: "PASS" | "PARTIAL" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";
      mode: "light" | "deep";
      scenes: P1SceneVerification[];
    };
    renderPaths?: Array<"primary" | "fallback">;
    primaryRenderFailed?: Array<string | undefined>;
    fallbackRenderSucceeded?: Array<boolean | undefined>;
    timestamp?: string;
  }
): P1ExecutionReport[] {
  if (!experience.creativeDirection) return [];
  return experience.scenes.map((scene, index) => {
    const analysis = buildP1CreativeFiltersDetailed(
      scene,
      width,
      height,
      sceneDurations[index] ?? scene.durationSec,
      fps
    );
    return buildP1ExecutionReport({
      experience,
      scene,
      analysis,
      creativeDirection: experience.creativeDirection,
      frameVerification: {
        scene: options?.verifications?.[index],
        summary: options?.summary,
      },
      renderPath: options?.renderPaths?.[index] ?? "primary",
      primaryRenderFailed: options?.primaryRenderFailed?.[index],
      fallbackRenderSucceeded: options?.fallbackRenderSucceeded?.[index],
      timestamp: options?.timestamp,
    });
  });
}

export function isP1VisualMedium(value: string): value is P1VisualMedium {
  return (
    value === "scientific_simulation" ||
    value === "mathematical_visualization" ||
    value === "algorithm_animation" ||
    value === "abstract_conceptual" ||
    value === "cinematic_explainer" ||
    value === "historical_documentary"
  );
}