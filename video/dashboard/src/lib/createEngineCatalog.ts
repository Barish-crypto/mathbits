import type { UiLang } from "./uiLocale";
import { clampCreateDurationSec } from "./createProduceUx";

export type CreateEngineId =
  | "free_produce"
  | "m43"
  | "m45"
  | "m6_os"
  | "m6_workflow"
  | "m6_batch";

export type CreateOrientation = "vertical_9x16" | "landscape_16x9";
export type M43AudioMode = "voice_and_music" | "music_only";
export type M43ExecutionMode = "parallel_safe" | "sequential";
export type M45VariantType =
  | "scientific"
  | "cinematic"
  | "conceptual"
  | "technical"
  | "documentary";
export type M6Priority = "low" | "normal" | "high" | "urgent";
export type M67Complexity = "beginner" | "intermediate" | "advanced";
export type M66SchedulingPolicy =
  | "FIFO"
  | "PRIORITY"
  | "FAIR_SHARE"
  | "RESOURCE_AWARE"
  | "DEADLINE_AWARE";
export type M66FailurePolicy =
  | "CONTINUE_OTHER_JOBS"
  | "FAIL_FAST_SESSION"
  | "PAUSE_SESSION"
  | "REQUIRE_APPROVAL";

export interface CreateEngineSpec {
  id: CreateEngineId;
  family: "M4" | "M6";
  badge: string;
  labelVi: string;
  labelEn: string;
  summaryVi: string;
  summaryEn: string;
  endpoint: string;
  consoleHref: string;
}

export const CREATE_ENGINE_SPECS: readonly CreateEngineSpec[] = [
  {
    id: "free_produce",
    family: "M4",
    badge: "M4.1 · M4.2",
    labelVi: "Fast Reel (Cyber-Lab HUD)",
    labelEn: "Fast Reel (Cyber-Lab HUD)",
    summaryVi:
      "Xuất nhanh reel thuật toán 1 bảng & chủ đề khoa học M4.2 (15–120s, music_only, giữ nguyên chủ đề đã chọn).",
    summaryEn:
      "Fast 1-board Cyber-Lab HUD algorithm & M4.2 domain reels (15–120s, music_only, preserves explicit topic).",
    endpoint: "/api/pipeline/free-produce",
    consoleHref: "/jobs",
  },
  {
    id: "m43",
    family: "M4",
    badge: "M4.3",
    labelVi: "Evidence Mode (16 bước · QC)",
    labelEn: "Evidence Mode (16 stages · QC)",
    summaryVi:
      "Orchestrator 16 giai đoạn, truy vết nguồn M3, giọng đọc + phụ đề, kiểm định SHA256 & báo cáo QC.",
    summaryEn:
      "16-stage orchestrator with M3 source traceability, narration & subtitles, SHA256 verification & QC reports.",
    endpoint: "/api/m43/jobs",
    consoleHref: "/m43",
  },
  {
    id: "m45",
    family: "M4",
    badge: "M4.4 · M4.5",
    labelVi: "AI Director + Motion 2D/3D",
    labelEn: "AI Director + 2D/3D Motion",
    summaryVi:
      "Đạo diễn AI M4.5 + động cơ đồ họa khoa học 2D/3D M4.4: lập kế hoạch kịch bản, đa biến thể & tự tinh chỉnh.",
    summaryEn:
      "M4.5 AI Director + M4.4 2D/3D scientific motion engine: Director Plan preview, multi-variant & auto-refinement.",
    endpoint: "/api/m45/jobs",
    consoleHref: "/m45",
  },
  {
    id: "m6_os",
    family: "M6",
    badge: "M6.1 · M6.4 · M6.5",
    labelVi: "Universal Video OS",
    labelEn: "Universal Video OS",
    summaryVi:
      "Control Plane M6.1 cô lập tài nguyên, kho Artifact SHA256 M6.4 & chuỗi truy vết tri thức 10 mắt xích M6.5.",
    summaryEn:
      "Isolated M6.1 Job Control Plane, M6.4 Content-Addressed Artifact Registry & M6.5 10-link knowledge traceability.",
    endpoint: "/api/m6/jobs",
    consoleHref: "/m6",
  },
  {
    id: "m6_workflow",
    family: "M6",
    badge: "M6.2 · M6.7",
    labelVi: "DAG Workflow + 68 Templates",
    labelEn: "DAG Workflow + 68 Templates",
    summaryVi:
      "Chạy luồng DAG M6.2 kết hợp bộ lập kế hoạch thích ứng & 68 template sản xuất đa ngành M6.7.",
    summaryEn:
      "Execute M6.2 DAG workflow templates paired with M6.7 Adaptive Production Planner across 68 templates & 9 disciplines.",
    endpoint: "/api/m6/workflows/executions",
    consoleHref: "/m6",
  },
  {
    id: "m6_batch",
    family: "M6",
    badge: "M6.6",
    labelVi: "Multi-Job Batch tự hành",
    labelEn: "Autonomous Multi-Job Batch",
    summaryVi:
      "Đưa nhiều chủ đề vào hàng đợi cùng lúc với bộ lập lịch công bằng, giới hạn song song & cô lập lỗi M6.6.",
    summaryEn:
      "Queue multiple topics as one autonomous M6.6 batch with fair scheduling, concurrency caps & failure isolation.",
    endpoint: "/api/m6/multijob/batches",
    consoleHref: "/m6",
  },
] as const;

export const M45_VARIANT_OPTIONS: readonly M45VariantType[] = [
  "scientific",
  "cinematic",
  "conceptual",
  "technical",
  "documentary",
] as const;

export const M6_PRIORITIES: readonly M6Priority[] = [
  "low",
  "normal",
  "high",
  "urgent",
] as const;

export const M67_COMPLEXITIES: readonly M67Complexity[] = [
  "beginner",
  "intermediate",
  "advanced",
] as const;

export const M66_SCHEDULING_POLICIES: readonly M66SchedulingPolicy[] = [
  "FAIR_SHARE",
  "PRIORITY",
  "FIFO",
  "RESOURCE_AWARE",
  "DEADLINE_AWARE",
] as const;

export const M66_FAILURE_POLICIES: readonly M66FailurePolicy[] = [
  "CONTINUE_OTHER_JOBS",
  "FAIL_FAST_SESSION",
  "PAUSE_SESSION",
  "REQUIRE_APPROVAL",
] as const;

export function getCreateEngineSpec(id: CreateEngineId): CreateEngineSpec {
  return CREATE_ENGINE_SPECS.find((e) => e.id === id) ?? CREATE_ENGINE_SPECS[0]!;
}

export function engineLabel(spec: CreateEngineSpec, lang: UiLang): string {
  return lang === "en" ? spec.labelEn : spec.labelVi;
}

export function engineSummary(spec: CreateEngineSpec, lang: UiLang): string {
  return lang === "en" ? spec.summaryEn : spec.summaryVi;
}

/** M6.1 & M6.2 control plane enforces 45–60s target duration window. */
export function clampM6DurationSec(raw: number): number {
  if (!Number.isFinite(raw)) return 52;
  return Math.min(60, Math.max(45, Math.round(raw)));
}

/** M4.3 & M4.5 support 20–120s (defaulting cleanly when out of bounds). */
export function clampM4EvidenceDurationSec(raw: number): number {
  if (!Number.isFinite(raw)) return 52;
  return Math.min(120, Math.max(20, Math.round(raw)));
}

/** Parse newline/semicolon separated topics for M6.6 batch creation, deduplicated in order. */
export function parseBatchTopics(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/\r?\n|;/)) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function buildM43JobPayload(opts: {
  topic: string;
  language: string;
  orientation: CreateOrientation;
  durationTarget: number;
  audioMode: M43AudioMode;
  executionMode: M43ExecutionMode;
  targetAudience?: string;
  runMediaRender: boolean;
}) {
  return {
    topic: opts.topic.trim(),
    language: opts.language === "en" ? "en" : "vi",
    orientation: opts.orientation,
    targetDurationSec: clampM4EvidenceDurationSec(opts.durationTarget),
    audioMode: opts.audioMode,
    executionMode: opts.executionMode,
    targetAudience: opts.targetAudience?.trim() || undefined,
    runMediaRender: opts.runMediaRender,
    startImmediately: true,
  };
}

export function buildM45JobPayload(opts: {
  topic: string;
  language: string;
  orientation: CreateOrientation;
  durationTarget: number;
  variantTypes: M45VariantType[];
  enableRefinement: boolean;
  runMediaRender: boolean;
  asyncRun: boolean;
}) {
  const variants: M45VariantType[] =
    opts.variantTypes.length > 0 ? opts.variantTypes : ["scientific", "cinematic"];
  return {
    topic: opts.topic.trim(),
    language: opts.language === "en" ? "en" : "vi",
    orientation: opts.orientation,
    targetDurationSec: clampM4EvidenceDurationSec(opts.durationTarget),
    variantTypes: variants,
    enableRefinement: opts.enableRefinement,
    runMediaRender: opts.runMediaRender,
    async: opts.asyncRun,
  };
}

export function buildM6OsJobPayload(opts: {
  topic: string;
  language: string;
  orientation: CreateOrientation;
  durationTarget: number;
  priority: M6Priority;
  runMediaRender: boolean;
  enableRefinement: boolean;
}) {
  return {
    topic: opts.topic.trim(),
    language: opts.language === "en" ? "en" : "vi",
    orientation: opts.orientation,
    targetDurationSec: clampM6DurationSec(opts.durationTarget),
    priority: opts.priority,
    runMediaRender: opts.runMediaRender,
    enableRefinement: opts.enableRefinement,
  };
}

export function buildM6WorkflowPayload(opts: {
  topic: string;
  language: string;
  orientation: CreateOrientation;
  durationTarget: number;
  priority: M6Priority;
  templateId?: string;
  runMediaRender: boolean;
}) {
  return {
    topic: opts.topic.trim(),
    language: opts.language === "en" ? "en" : "vi",
    orientation: opts.orientation,
    targetDurationSec: clampM6DurationSec(opts.durationTarget),
    priority: opts.priority,
    templateId: opts.templateId?.trim() || undefined,
    runMediaRender: opts.runMediaRender,
  };
}

export function buildM6BatchPayload(opts: {
  batchName: string;
  topics: string[];
  language: string;
  orientation: CreateOrientation;
  priority: M6Priority;
  schedulingPolicy: M66SchedulingPolicy;
  failurePolicy: M66FailurePolicy;
  concurrencyLimit: number;
  runMediaRender: boolean;
}) {
  const lang = opts.language === "en" ? "en" : "vi";
  const clampedConcurrency = Math.min(4, Math.max(1, Math.round(opts.concurrencyLimit || 2)));
  return {
    name: opts.batchName.trim() || `Create Batch (${opts.topics.length} topics)`,
    scheduling_policy: opts.schedulingPolicy,
    failure_policy: opts.failurePolicy,
    concurrency_limit: clampedConcurrency,
    jobs: opts.topics.map((topic) => ({
      topic,
      language: lang,
      orientation: opts.orientation,
      priority: opts.priority,
      run_media_render: opts.runMediaRender,
    })),
  };
}

export function recommendedDurationForEngine(
  engine: CreateEngineId,
  currentDuration: number
): number {
  if (engine === "m6_os" || engine === "m6_workflow") {
    return clampM6DurationSec(currentDuration);
  }
  if (engine === "m43" || engine === "m45") {
    return clampM4EvidenceDurationSec(currentDuration);
  }
  return clampCreateDurationSec(currentDuration);
}
