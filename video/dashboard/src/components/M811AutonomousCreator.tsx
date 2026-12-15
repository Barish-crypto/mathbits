"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QUICK_ACCESS_HUB, type QuickAccessHubItem } from "@/lib/navGroups";
import { FormatMetricsPanel } from "./FormatMetricsPanel";
import {
  formatCreateArtifactKindLabel,
  formatCreateAudioLabel,
  formatCreateAudioModeLabel,
  formatCreateAudioStatusLabel,
  formatCreateButtonLabel,
  formatCreateCapabilityLabel,
  formatCreateCodecLabel,
  formatCreateContentFormatLabel,
  formatCreateDedupeNotice,
  formatCreateDomainLabel,
  formatCreateErrorCodeLabel,
  formatCreateMusicLicenseLabel,
  formatCreateMusicProviderLabel,
  formatCreateSingularityProfileLabel,
  formatCreateSingularityTargetLabel,
  formatCreateVisionFindingCategoryLabel,
  formatCreateHttpNotice,
  formatCreateJobErrorMessage,
  formatCreateJobStateLabel,
  formatCreateLanguageLabel,
  formatCreateMimeTypeLabel,
  formatCreateModelEngineLabel,
  formatCreatePipelineStageLabel,
  formatCreateProviderPolicyLabel,
  formatCreateQaStatusLabel,
  formatCreateReleaseDecisionLabel,
  formatCreateSkillIdLabel,
  formatCreateStartedNotice,
  formatCreateTikTokPrivacyLabel,
  formatCreateValidationStatusLabel,
  formatCreateVerifierLayerLabel,
  formatCreateTopicSourceLabel,
  formatCreateViralFormatMixLabel,
  formatCreateViralPoolLabel,
  formatCreateViralPoolTitle,
  formatCreateWarningLabel,
  isCreateViralMixLaneEmpty,
  isCreateViralPoolLow,
} from "@/lib/createUiLabels";

export {
  formatCreateArtifactKindLabel,
  formatCreateAudioLabel,
  formatCreateAudioModeLabel,
  formatCreateAudioStatusLabel,
  formatCreateButtonLabel,
  formatCreateCapabilityLabel,
  formatCreateCodecLabel,
  formatCreateContentFormatLabel,
  formatCreateDedupeNotice,
  formatCreateDomainLabel,
  formatCreateErrorCodeLabel,
  formatCreateMusicLicenseLabel,
  formatCreateMusicProviderLabel,
  formatCreateSingularityProfileLabel,
  formatCreateSingularityTargetLabel,
  formatCreateVisionFindingCategoryLabel,
  formatCreateHttpNotice,
  formatCreateJobErrorMessage,
  formatCreateJobStateLabel,
  formatCreateLanguageLabel,
  formatCreateMimeTypeLabel,
  formatCreateModelEngineLabel,
  formatCreatePipelineStageLabel,
  formatCreateProviderPolicyLabel,
  formatCreateQaStatusLabel,
  formatCreateReleaseDecisionLabel,
  formatCreateSkillIdLabel,
  formatCreateStartedNotice,
  formatCreateTikTokPrivacyLabel,
  formatCreateValidationStatusLabel,
  formatCreateVerifierLayerLabel,
  formatCreateTopicSourceLabel,
  formatCreateViralFormatMixLabel,
  formatCreateViralPoolLabel,
  formatCreateViralPoolTitle,
  formatCreateWarningLabel,
  isCreateViralMixLaneEmpty,
  isCreateViralPoolLow,
} from "@/lib/createUiLabels";

type M811JobState =
  | "IDLE"
  | "QUEUED"
  | "SELECTING_TOPIC"
  | "RESEARCHING"
  | "AWAITING_CLARIFICATION"
  | "PLANNING"
  | "GENERATING"
  | "COMPOSING"
  | "VALIDATING"
  | "REPAIRING"
  | "RENDERING"
  | "EXPORTING"
  | "SAVING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

interface M811ArtifactRecord {
  artifactId: string;
  jobId: string;
  kind: string;
  fileName: string;
  mimeType: string;
  bytes: number;
  sha256: string;
  validationStatus: "VALID" | "INVALID";
  mediaDetails?: {
    width?: number;
    height?: number;
    durationSec?: number;
    fps?: number;
    videoCodec?: string;
    audioCodec?: string;
    frameDecoded?: boolean;
    audioMode?: string;
    voiceUsed?: boolean;
    musicTrackTitle?: string;
    musicProvider?: string;
  };
}

interface M811AutonomousJob {
  jobId: string;
  state: M811JobState;
  outcome?: "publishable" | "qa_failed" | "failed" | "cancelled" | null;
  stateHistory: Array<{ from: M811JobState; to: M811JobState; at: string; durationMs: number; detail?: string }>;
  warnings: string[];
  userWarnings?: string[];
  debugWarnings?: string[];
  topicSelection: {
    selectedTopic: string;
    normalizedTopic: string;
    domain: string;
    language: string;
    contentFormat?: "explainer" | "myth_vs_fact" | "quiz_reveal" | "surprising_number";
    sourcePriorityUsed: string;
    rationale: string;
    trendingClaimed: boolean;
    /** Valid 9:16 CREATE reused a produced curated topic after pool exhaustion. */
    rotationUsed?: boolean;
  } | null;
  topicBrief?: {
    coreIdea: string;
    learningObjective: string;
    intent: string;
    claims: Array<{ claimId: string; text: string; verifiability: string; mustShowOnScreen: boolean }>;
    misconceptions: string[];
    coverage: { mode: string; confidence: number; downgrade: string; downgradeReason: string | null };
    provenance?: Array<{
      sourceId: string; kind: string; label: string; consulted: boolean;
      title?: string; doi?: string | null; url?: string | null; year?: number | null;
    }>;
  } | null;
  generalResearch?: {
    status: string;
    confidence: number;
    primarySources: Array<{
      sourceId: string; provider: string; title: string;
      doi: string | null; url: string | null; year: number | null;
    }>;
  } | null;
  clarification?: {
    question: string;
    status: "pending" | "answered";
    answer: string | null;
    originalTopic: string;
  } | null;
  topicBriefValidation?: { gate: string } | null;
  designPlan?: {
    format: string;
    representation: string;
    durationTargetSec: number;
    hook: { text: string };
    payoff: { text: string; atSec: number };
    loopOrCommentPrompt: string;
    scenes: Array<{ sceneIndex: number; startSec: number; endSec: number; objective: string }>;
    overlayCues: Array<{ role: string; text: string; fromSec: number; toSec: number }>;
    cover: { title: string };
    confidence: number;
  } | null;
  designPlanValidation?: { gate: string } | null;
  qaReports?: Array<{
    round: number;
    overallScore: number;
    evidenceCoverage: number;
    decision: string;
    decisionReason: string;
    dimensions: Array<{ id: string; label: string; score: number; maxScore: number }>;
    issues: Array<{ severity: string; code: string; message: string; autoRepairable: boolean }>;
  }>;
  repairActions?: Array<{ round: number; kind: string; target: string; resolved: boolean }>;
  research: {
    establishedFacts: string[];
    modelAssumptions: string[];
    domainVerificationChecks: Array<{ checkId: string; statement: string; passed: boolean }>;
    fabricatedCitations: boolean;
  } | null;
  semanticTruth: {
    normalizedTopic: string;
    domain: string;
    subdomain: string;
    coreConcepts: string[];
    excludedConcepts: string[];
  } | null;
  skillRouting: Array<{
    selectedSkillId: string;
    selectedEngine: string;
    requiredCapability: string;
    rationale: string;
  }>;
  modelsExecuted: Array<{
    engine: string;
    modelId: string;
    outputsPreview: Record<string, unknown>;
  }>;
  sceneCount: number;
  audioSubtitleStatus: {
    audioMode?: string;
    requestedAudioMode?: string;
    voiceUsed?: boolean;
    fallbackReason?: string | null;
    musicTrackTitle?: string | null;
    musicProvider?: string | null;
    narrationTracks: number;
    subtitleCues: number;
    status: string;
  };
  quality: {
    reportId: string;
    overallScore: number;
    evidenceCoverage: number;
    releaseDecision: string;
    criticalFailureCount: number;
    warningCount: number;
    repairsApplied: number;
    revalidated: boolean;
  } | null;
  artifacts: M811ArtifactRecord[];
  performance: {
    totalDurationMs: number;
    stageDurationsMs?: Record<string, number>;
    memoryRssMb: number;
    heapUsedMb?: number;
    externalPaidApiCalls: number;
    estimatedPaidCostUsd?: number;
    providerPolicy: string;
  } | null;
  tiktokIntegration?: {
    distribution?: {
      tiktokMetadata?: {
        title: string;
        description: string;
        hashtags: string[];
      };
    };
  } | null;
  visualFrameQa?: {
    status: "PASSED" | "WARN" | "SKIPPED";
    openingLuma: number | null;
    avgSceneDelta: number | null;
    motionDelta: number | null;
  } | null;
  grokVisionQa?: {
    status: "PASSED" | "WARN" | "BLOCKED" | "SKIPPED";
    model: string;
    provider: string;
    framesReviewed: string[];
    findings: Array<{
      severity: "High" | "Medium" | "Low";
      category: string;
      location: string;
      finding: string;
    }>;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    reviewerSummary: string;
    checkedAt: string;
    error?: string;
  } | null;
  unifiedVerification?: {
    status: "PASS" | "WARN" | "BLOCKED";
    shouldAutoPublishToTikTok: boolean;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    layersRun: string[];
    issues: Array<{
      layer: string;
      severity: "High" | "Medium" | "Low";
      message: string;
      autoRepairable: boolean;
    }>;
    summary: string;
    checkedAt: string;
  } | null;
  tiktokAutoPublish?: {
    enabled: boolean;
    attempted: boolean;
    published: boolean;
    privacyLevel: string;
    publishId?: string;
    url?: string;
    error?: string;
    coverApplied?: boolean;
    checkedAt: string;
  } | null;
  musicAttribution?: {
    title: string;
    provider: string;
    author?: string;
    license: string;
    licenseUrl?: string;
    sourceUrl?: string;
    creditLine: string | null;
  } | null;
  agentExecution?: {
    totalCatalogAgents: number;
    executedCount: number;
    succeededCount: number;
    allCatalogAgentsExecuted: boolean;
    workflowId?: string;
    records?: Array<{
      agentId: string;
      className: string;
      stage: string;
      m811Stage: string;
      role: string;
      success: boolean;
      durationMs: number;
      retries: number;
      outputSummary: string;
      error?: string;
      fallbackUsed?: boolean;
      gateFailReasons?: string[];
    }>;
    storyboardSceneCount?: number;
    scriptPreview?: {
      hook: string;
      body: string;
      cta: string;
      language: string;
    };
    logicAudit?: {
      passed: boolean;
      passedCount: number;
      totalChecks: number;
    };
    growthMetadata?: {
      title: string;
      description?: string;
      hashtags: string[];
    };
    managerJobPlan?: {
      sceneBudget: number;
      durationTargetSec: number;
      retryPolicy: { maxJobRetries: number };
      stageOrder: string[];
    };
    renderReceipt?: {
      probed: boolean;
      durationSec?: number;
      width?: number;
      height?: number;
      fps?: number;
      videoCodec?: string;
      audioCodec?: string;
      hasAudioStream: boolean;
      mismatches: string[];
    };
  } | null;
  error: {
    code: string;
    message: string;
    stage: string;
    recoverable: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

interface M811StatusPayload {
  systemState: "IDLE" | "RUNNING";
  activeJob: M811AutonomousJob | null;
  totalCompleted: number;
  totalFailed: number;
  totalCancelled?: number;
  totalJobs: number;
  providerPolicy: string;
  skillsAvailableCount: number;
  catalogTotalCount?: number;
  remainingTopicsCount?: number;
  recentHistory: M811AutonomousJob[];
  maintenanceMode?: boolean;
  maintenanceMessage?: string | null;
  createDefaults?: {
    preferViralFormats: boolean;
    viralPoolMode?: "curated_rotate" | "catalog_exhaust";
    defaultAudioMode: "music_only" | "voice_and_music" | string;
    viralTopicsCount: number;
    viralRemainingTopicsCount?: number;
    viralFormatCounts?: {
      myth_vs_fact: number;
      quiz_reveal: number;
      surprising_number: number;
    };
    viralRemainingFormatCounts?: {
      myth_vs_fact: number;
      quiz_reveal: number;
      surprising_number: number;
    };
    skillsAvailableCount?: number;
  };
}

interface M811RevenueStatus {
  mode: "funnel+saas";
  honestLabel: string;
  funnel: {
    enabled: boolean;
    productConfigured: boolean;
    productName: string;
    productUrl: string;
    ctaVi: string;
  };
  saas: {
    enabled: boolean;
    enforceCredits: boolean;
    stripeConnected: boolean;
    liveChargesEnabled: false;
    planId: string;
    planName: string;
    priceUsd: number;
    creditsRemaining: number;
    creditsUsedThisPeriod: number;
    creditsPerMonth: number;
  };
  ledger: {
    funnelImpressions: number;
    funnelClicks: number;
    funnelSales: number;
    funnelRevenueUsdRecorded: number;
    saasCreditsConsumed: number;
  };
  nextActions: string[];
}

interface M811SingularityStatus {
  config: {
    profile: string;
    armed: boolean;
    honestLabel: string;
  };
  latestPlan: {
    selectedTarget: string | null;
    score: number;
    rationale: string;
  } | null;
}

const ACTIVE_STATES = new Set<M811JobState>([
  "QUEUED",
  "SELECTING_TOPIC",
  "RESEARCHING",
  "PLANNING",
  "GENERATING",
  "COMPOSING",
  "VALIDATING",
  "REPAIRING",
  "RENDERING",
  "EXPORTING",
  "SAVING",
]);

const PIPELINE_STAGE_IDS = [
  "QUEUED",
  "SELECTING_TOPIC",
  "RESEARCHING",
  "PLANNING",
  "GENERATING",
  "COMPOSING",
  "VALIDATING",
  "REPAIRING",
  "RENDERING",
  "EXPORTING",
  "SAVING",
  "COMPLETED",
] as const satisfies ReadonlyArray<M811JobState>;

const PIPELINE_STAGES: ReadonlyArray<{ id: M811JobState; label: string }> =
  PIPELINE_STAGE_IDS.map((id) => ({
    id,
    label: formatCreatePipelineStageLabel(id) || id,
  }));

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatIso(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString();
}

function getValidVideoArtifact(job: M811AutonomousJob | null): M811ArtifactRecord | null {
  if (!job) return null;
  return job.artifacts.find((a) => a.kind === "video_mp4" && a.validationStatus === "VALID") ?? null;
}

function getValidCoverArtifact(job: M811AutonomousJob | null): M811ArtifactRecord | null {
  if (!job) return null;
  return job.artifacts.find((a) => a.kind === "cover_image" && a.validationStatus === "VALID") ?? null;
}

function getMusicDisplay(job: M811AutonomousJob, videoArt: M811ArtifactRecord | null): {
  title: string | null;
  provider: string | null;
} {
  const rawTitle =
    job.audioSubtitleStatus?.musicTrackTitle ||
    videoArt?.mediaDetails?.musicTrackTitle ||
    "";
  const rawProvider =
    job.audioSubtitleStatus?.musicProvider ||
    videoArt?.mediaDetails?.musicProvider ||
    "";
  const providerRaw = rawProvider.trim() || null;
  return {
    title: rawTitle.trim() || null,
    provider: providerRaw
      ? formatCreateMusicProviderLabel(providerRaw) || providerRaw
      : null,
  };
}

function hubCategoryTone(category: QuickAccessHubItem["category"]): string {
  switch (category) {
    case "CREATE Studio":
      return "border-cyan-500/30 bg-cyan-500/10 text-cyan-300";
    case "CREATE Pipeline":
      return "border-indigo-500/30 bg-indigo-500/10 text-indigo-300";
    case "CREATE Intelligence":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "CREATE Operations":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  }
}


const M811_NINE_AGENTS: ReadonlyArray<{
  id: string;
  label: string;
  job: string;
  states: M811JobState[];
}> = [
  { id: "manager", label: "1 · Manager", job: "Lập kế hoạch, chia ngân sách cảnh", states: ["QUEUED", "SELECTING_TOPIC"] },
  { id: "trend_hunter", label: "2 · TrendHunter", job: "Tìm góc viral, hook", states: ["SELECTING_TOPIC"] },
  { id: "research", label: "3 · Research", job: "Claim kèm nguồn, kiểm chứng", states: ["RESEARCHING"] },
  { id: "scriptwriter", label: "4 · Scriptwriter", job: "Kịch bản đọc, hook/payoff", states: ["PLANNING"] },
  { id: "storyboard", label: "5 · Storyboard", job: "Chia cảnh, nhịp hình/chữ", states: ["PLANNING"] },
  { id: "visual_generator", label: "6 · VisualGenerator", job: "Hình trực quan theo cơ chế", states: ["GENERATING"] },
  { id: "video_generator", label: "7 · VideoGenerator", job: "Render MP4, giọng, caption", states: ["COMPOSING", "RENDERING", "EXPORTING"] },
  { id: "qa_inspector", label: "8 · QAInspector", job: "Chấm QA, chặn lỗi, tự sửa", states: ["VALIDATING", "REPAIRING"] },
  { id: "growth_optimizer", label: "9 · GrowthOptimizer", job: "Cover, caption, hashtag", states: ["SAVING"] },
];

/**
 * M8.11 — Zero-Configuration One-Click Valid 9:16 CREATE UI
 *
 * PRODUCT CONTRACT (Abigail 2026-12-16, sản phẩm hoàn chỉnh):
 *   - CREATE là nút chính duy nhất để tạo video; chủ đề tuỳ chọn hoặc dán gói GHI
 *   - Nút phụ chỉ phục vụ vòng đời job: Huỷ khi đang chạy, Thử lại khi FAILED,
 *     Copy caption, Mở lại job cũ từ history
 *   - Debug dump (revenue/singularity/system pills) nằm sau dev toggle,
 *     mặt chính chỉ còn: nhập chủ đề/GHI → CREATE → 9 agent → kết quả
 */
export function M811AutonomousCreator() {
  const [statusData, setStatusData] = useState<M811StatusPayload | null>(null);
  const [revenueStatus, setRevenueStatus] = useState<M811RevenueStatus | null>(null);
  const [singularityStatus, setSingularityStatus] = useState<M811SingularityStatus | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<{
    defaultAudioMode?: string;
    codeVersion?: string | null;
    codeBranch?: string | null;
    piper?: { voiceId?: string; speakerId?: number; modelReady?: boolean; detail?: string };
    windowsSapi?: { platform?: string; detail?: string };
    edgeTts?: { detail?: string };
  } | null>(null);
  const [currentJob, setCurrentJob] = useState<M811AutonomousJob | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [systemNotice, setSystemNotice] = useState<{ message: string; tone: "error" | "info" } | null>(
    null
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [clarificationAnswer, setClarificationAnswer] = useState("");
  const [topicInput, setTopicInput] = useState("");
  const [ghiInput, setGhiInput] = useState("");
  const [ghiError, setGhiError] = useState<string | null>(null);
  const [jobActionBusy, setJobActionBusy] = useState<"cancel" | "retry" | null>(null);
  const [captionCopied, setCaptionCopied] = useState(false);
  const [submittingClarification, setSubmittingClarification] = useState(false);
  const pollTimerRef = useRef<number | null>(null);
  const pollInFlightRef = useRef(false);
  const pollBackoffUntilRef = useRef(0);
  const submittingRef = useRef(false);
  const pollErrorCountRef = useRef(0);

  const loadRevenue = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/revenue/status", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!res.ok) return;
      const json = (await res.json()) as { success?: boolean; data?: M811RevenueStatus };
      if (json.success && json.data) setRevenueStatus(json.data);
    } catch {
      // Revenue strip is informational — never block CREATE.
    }
    try {
      const res = await fetch("/api/v1/singularity/status", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!res.ok) return;
      const json = (await res.json()) as { success?: boolean; data?: M811SingularityStatus };
      if (json.success && json.data) setSingularityStatus(json.data);
    } catch {
      // Singularity strip is informational — never block CREATE.
    }
    try {
      const res = await fetch("/api/v1/voice/status", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!res.ok) return;
      const json = (await res.json()) as { success?: boolean; data?: typeof voiceStatus };
      if (json.success && json.data) setVoiceStatus(json.data);
    } catch {
      // Voice strip is informational — never block CREATE.
    }
  }, []);

  const submitClarification = useCallback(async () => {
    if (!currentJob || currentJob.state !== "AWAITING_CLARIFICATION") return;
    const answer = clarificationAnswer.trim();
    if (!answer || submittingClarification) return;
    setSubmittingClarification(true);
    try {
      const res = await fetch(
        `/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/clarification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer }),
          signal: AbortSignal.timeout(15000),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: M811AutonomousJob;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || `Clarification failed (HTTP ${res.status})`);
      }
      setCurrentJob(json.data);
      setClarificationAnswer("");
      setSystemNotice({ tone: "info", message: "Đã nhận câu trả lời — job chạy tiếp cùng mã job." });
    } catch (e) {
      setSystemNotice({
        tone: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSubmittingClarification(false);
    }
  }, [currentJob, clarificationAnswer, submittingClarification]);

  // Huỷ job đang chạy / thử lại job FAILED — nối API server đã có sẵn
  // (POST /jobs/:id/cancel|retry), lỗi hiện tiếng người.
  const runJobAction = useCallback(
    async (action: "cancel" | "retry", jobId: string) => {
      if (jobActionBusy) return;
      setJobActionBusy(action);
      try {
        const res = await fetch(
          `/api/v1/autonomous-creator/jobs/${encodeURIComponent(jobId)}/${action}`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
            signal: AbortSignal.timeout(30000) }
        );
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean; data?: M811AutonomousJob; error?: { message?: string };
        };
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json.error?.message || `HTTP ${res.status}`);
        }
        setCurrentJob(json.data);
        setSystemNotice({
          tone: "info",
          message: action === "cancel"
            ? "Đã gửi yêu cầu huỷ — job sẽ dừng ở điểm kiểm tra gần nhất."
            : "Đang thử lại job này (giữ nguyên chủ đề/gói GHI gốc).",
        });
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        setSystemNotice({
          tone: "error",
          message: /RETRY_LIMIT/.test(raw)
            ? "Job này đã thử lại đủ số lần cho phép — bấm CREATE để tạo job mới."
            : /RETRY_NOT_ALLOWED/.test(raw)
              ? "Chỉ job FAILED mới thử lại được — bấm CREATE để tạo job mới."
              : /TENANT_LOCK_BUSY/.test(raw)
                ? "Đang có job khác chạy — chờ job đó xong rồi thử lại."
                : `${action === "cancel" ? "Huỷ" : "Thử lại"} không thành công: ${raw}`,
        });
      } finally {
        setJobActionBusy(null);
      }
    },
    [jobActionBusy]
  );

  const copyCaption = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCaptionCopied(true);
      window.setTimeout(() => setCaptionCopied(false), 2000);
    } catch {
      setSystemNotice({ tone: "error", message: "Trình duyệt chặn copy tự động — bôi đen caption rồi Ctrl+C." });
    }
  }, []);

  // Mở lại job cũ từ history: nạp full job lên khu kết quả (MP4/cover/caption/QA).
  const openHistoryJob = useCallback(async (jobId: string) => {
    try {
      const res = await fetch(`/api/v1/autonomous-creator/jobs/${encodeURIComponent(jobId)}`, {
        cache: "no-store", signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean; data?: M811AutonomousJob; error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || `HTTP ${res.status}`);
      }
      setCurrentJob(json.data);
      document.querySelector('[data-testid="m811-job-progress"]')
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setSystemNotice({ tone: "error", message: `Không mở lại được job cũ: ${e instanceof Error ? e.message : String(e)}` });
    }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/autonomous-creator/status", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (res.status === 429) {
        pollBackoffUntilRef.current = Date.now() + 5000;
        setSystemNotice({
          tone: "info",
          message: formatCreateHttpNotice({ context: "status", status: 429 })!,
        });
        return;
      }
      let json: { success?: boolean; data?: M811StatusPayload; error?: { message?: string } } = {};
      try {
        json = (await res.json()) as typeof json;
      } catch {
        throw new Error(
          formatCreateHttpNotice({
            context: "status",
            raw: `Valid 9:16 CREATE status returned a non-JSON response (HTTP ${res.status}) — retry CREATE status in a moment.`,
          }) ||
            `Valid 9:16 CREATE status returned a non-JSON response (HTTP ${res.status}) — retry CREATE status in a moment.`
        );
      }
      if (!res.ok || !json.success || !json.data) {
        const mapped = formatCreateHttpNotice({ context: "status", status: res.status });
        if (mapped) throw new Error(mapped);
        throw new Error(
          json.error?.message ||
          `Valid 9:16 CREATE status unavailable (HTTP ${res.status}) — CREATE status will retry shortly.`
        );
      }
      setStatusData(json.data);
      setSystemNotice((prev) => (prev?.tone === "info" ? prev : null));
      if (json.data.activeJob) {
        setCurrentJob(json.data.activeJob);
      } else if (json.data.recentHistory.length > 0) {
        setCurrentJob((prev) => prev ?? json.data!.recentHistory[0]!);
      }
      void loadRevenue();
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setSystemNotice({
        message:
          formatCreateHttpNotice({ context: "status", raw }) || raw,
        tone: "error",
      });
    } finally {
      setLoadingStatus(false);
    }
  }, [loadRevenue]);

  const pollJob = useCallback(
    async (jobId: string) => {
      if (pollInFlightRef.current || Date.now() < pollBackoffUntilRef.current) return;
      pollInFlightRef.current = true;
      try {
        const res = await fetch(`/api/v1/autonomous-creator/jobs/${encodeURIComponent(jobId)}`, {
          cache: "no-store",
        });
        if (res.status === 429) {
          pollBackoffUntilRef.current = Date.now() + 5000;
          setSystemNotice({
            tone: "info",
            message: formatCreateHttpNotice({ context: "job_poll", status: 429 })!,
          });
          return;
        }
        let json: { success?: boolean; data?: M811AutonomousJob; error?: { message?: string } } = {};
        try {
          json = (await res.json()) as typeof json;
        } catch {
          setSystemNotice({
            tone: "error",
            message:
              formatCreateHttpNotice({
                context: "job_poll",
                raw: `Valid 9:16 CREATE poll returned a non-JSON response (HTTP ${res.status}) — retrying this CREATE job shortly.`,
              }) ||
              `Valid 9:16 CREATE poll returned a non-JSON response (HTTP ${res.status}) — retrying this CREATE job shortly.`,
          });
          return;
        }
        if (!res.ok || !json.success || !json.data) {
          const mapped = formatCreateHttpNotice({
            context: "job_poll",
            status: res.status,
          });
          if (mapped) {
            setSystemNotice({ tone: "error", message: mapped });
          }
          // 404 / repeated poll errors: stop polling a ghost job forever,
          // resync from status so CREATE unlocks.
          pollErrorCountRef.current += 1;
          if (res.status === 404 || pollErrorCountRef.current >= 5) {
            pollErrorCountRef.current = 0;
            setCurrentJob(null);
            await loadStatus();
          }
          return;
        }
        pollErrorCountRef.current = 0;
        setCurrentJob(json.data);
        setSystemNotice((prev) => (prev?.tone === "info" ? prev : null));
        if (!ACTIVE_STATES.has(json.data.state)) {
          await loadStatus();
        }
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        const mapped = formatCreateHttpNotice({
          context: "job_poll",
          raw: raw || "CREATE failed to fetch",
        });
        if (mapped) {
          setSystemNotice((prev) =>
            prev?.message === mapped ? prev : { tone: "error", message: mapped }
          );
        }
      } finally {
        pollInFlightRef.current = false;
      }
    },
    [loadStatus]
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (currentJob && ACTIVE_STATES.has(currentJob.state)) {
      pollTimerRef.current = window.setInterval(() => {
        void pollJob(currentJob.jobId);
      }, 2000);
    }
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [currentJob, pollJob]);

  const isRunning = Boolean(
    currentJob &&
      (ACTIVE_STATES.has(currentJob.state) || currentJob.state === "AWAITING_CLARIFICATION"),
  );
  const isMaintenance = Boolean(statusData?.maintenanceMode);

  const handleCreateClick = useCallback(async () => {
    if (submittingRef.current || submitting || isRunning || isMaintenance || loadingStatus) return;
    // Gói GHI: parse JSON ngay trên UI, lỗi tiếng người trước khi gọi server.
    let ghiPackage: unknown;
    if (ghiInput.trim()) {
      try {
        ghiPackage = JSON.parse(ghiInput);
      } catch {
        setGhiError("Gói GHI chưa phải JSON hợp lệ — kiểm tra dấu ngoặc/dấu phẩy rồi bấm CREATE lại. Chưa tạo job nào.");
        return;
      }
      const pkg = ghiPackage as { schema?: unknown; topic?: unknown };
      if (!pkg || typeof pkg !== "object" || pkg.schema !== "ghi-topic-package.v1") {
        setGhiError('Gói GHI phải có "schema": "ghi-topic-package.v1" — gói này thiếu/sai schema nên chưa tạo job.');
        return;
      }
      setGhiError(null);
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSystemNotice(null);
    try {
      const idempotencyKey = `m811-click-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch("/api/v1/autonomous-creator/create", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          audioMode: "voice_and_music",
          ...(topicInput.trim() ? { topic: topicInput.trim() } : {}),
          ...(ghiPackage !== undefined ? { ghiPackage } : {}),
        }),
      });
      let json: {
        success?: boolean;
        data?: {
          job: M811AutonomousJob;
          deduplicated: boolean;
          reason: string;
          createDefaults?: M811StatusPayload["createDefaults"];
        };
        error?: {
          message?: string;
          details?: { createDefaults?: M811StatusPayload["createDefaults"] };
        };
      } = {};
      try {
        json = (await res.json()) as typeof json;
      } catch {
        if (res.status === 429) {
          throw new Error(formatCreateHttpNotice({ context: "create", status: 429 })!);
        }
        throw new Error(
          formatCreateHttpNotice({
            context: "create",
            raw: `Valid 9:16 CREATE got a non-JSON response (HTTP ${res.status}). Check the API is up, then retry CREATE for a fresh job.`,
          }) ||
            `Valid 9:16 CREATE got a non-JSON response (HTTP ${res.status}). Check the API is up, then retry CREATE for a fresh job.`
          );
      }
      const errorDefaults = json.error?.details?.createDefaults;
      if (errorDefaults) {
        setStatusData((prev) => (prev ? { ...prev, createDefaults: errorDefaults } : prev));
      }
      if (!res.ok || !json.success || !json.data?.job) {
        const mapped = formatCreateHttpNotice({ context: "create", status: res.status });
        if (mapped) throw new Error(mapped);
        throw new Error(
          json.error?.message ||
          `Valid 9:16 CREATE request failed (HTTP ${res.status}) — press CREATE to retry.`
        );
      }
      setCurrentJob(json.data.job);
      if (json.data.createDefaults) {
        setStatusData((prev) =>
          prev
            ? { ...prev, createDefaults: json.data!.createDefaults, activeJob: json.data!.job }
            : prev
        );
      }
      if (json.data.deduplicated) {
        setSystemNotice({
          tone: "info",
          message: formatCreateDedupeNotice(json.data.reason),
        });
      } else {
        setSystemNotice({
          tone: "info",
          message: formatCreateStartedNotice(
            json.data.job.topicSelection?.selectedTopic,
          ),
        });
      }
      void loadStatus();
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      let message = raw;
      if (/TOPIC_POOL_EXHAUSTED/i.test(raw)) {
        message =
          "Valid 9:16 CREATE pool needs a moment — no fresh unused topic right now. CREATE rotates the curated myth / quiz / number pool after recent jobs; try CREATE again shortly.";
      } else if (/GHI_PACKAGE_INVALID/.test(raw)) {
        message = `Gói GHI bị server từ chối: ${raw.replace(/^.*GHI_PACKAGE_INVALID:?\s*/, "")} — sửa gói rồi CREATE lại, chưa trừ credit.`;
        setGhiError(message);
      } else {
        message = formatCreateHttpNotice({ context: "create", raw }) || raw;
      }
      setSystemNotice({
        tone: "error",
        message,
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [ghiInput, isMaintenance, isRunning, loadStatus, loadingStatus, submitting, topicInput]);

  // Real elapsed timer while a job is running (anchored to job.createdAt)
  useEffect(() => {
    if (!isRunning || !currentJob?.createdAt) {
      setElapsedSec(0);
      return;
    }
    const startMs = Date.parse(currentJob.createdAt);
    const tick = () => {
      const diff = Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
      setElapsedSec(diff);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [currentJob?.createdAt, isRunning]);

  // Keyboard: "C" triggers CREATE when unlocked; ignored while locked/loading/maintenance. Escape clears notice only.
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat) return;
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (ev.key === "Escape") {
        setSystemNotice(null);
        return;
      }
      if (ev.key.toLowerCase() === "c") {
        void handleCreateClick();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCreateClick]);

  // Clear informational CREATE notices once the tracked job leaves active pipeline states.
  useEffect(() => {
    if (!currentJob || ACTIVE_STATES.has(currentJob.state)) return;
    setSystemNotice((prev) => (prev?.tone === "info" ? null : prev));
  }, [currentJob?.jobId, currentJob?.state]);

  const visitedStates = new Set<M811JobState>(
    currentJob ? [...currentJob.stateHistory.map((h) => h.to), currentJob.state] : []
  );
  const currentStageLabel =
    PIPELINE_STAGES.find((s) => s.id === currentJob?.state)?.label ??
    currentJob?.state ??
    "CREATE running";
  const currentStageDetail = (() => {
    if (!currentJob?.stateHistory?.length) return null;
    for (let i = currentJob.stateHistory.length - 1; i >= 0; i -= 1) {
      const entry = currentJob.stateHistory[i]!;
      if (entry.to === currentJob.state && entry.detail?.trim()) return entry.detail.trim();
    }
    return null;
  })();
  const formattedElapsed = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")}`;
  const videoArtifact = getValidVideoArtifact(currentJob);
  const coverArt = getValidCoverArtifact(currentJob);
  const currentMusic = currentJob ? getMusicDisplay(currentJob, videoArtifact) : null;
  const activeAudioLabel = currentJob
    ? formatCreateAudioLabel({
        audioMode:
          currentJob.audioSubtitleStatus?.audioMode || videoArtifact?.mediaDetails?.audioMode,
        voiceUsed:
          currentJob.audioSubtitleStatus?.voiceUsed ?? videoArtifact?.mediaDetails?.voiceUsed,
        trackTitle: currentMusic?.title,
        provider: currentMusic?.provider,
        status: currentJob.audioSubtitleStatus?.status,
        requestedAudioMode: currentJob.audioSubtitleStatus?.requestedAudioMode,
      })
    : statusData?.createDefaults?.defaultAudioMode === "voice_and_music" ||
        statusData?.createDefaults?.preferViralFormats !== false
      ? "Valid 9:16 CREATE · CREATE Voice + Music default"
      : "Valid 9:16 CREATE · CREATE Music Only · No Voice";
  const activeFormatLabel = formatCreateContentFormatLabel(
    currentJob?.topicSelection?.contentFormat
  );
  const audioDegraded =
    currentJob?.audioSubtitleStatus?.status === "DEGRADED_OPTIONAL_AUDIO" ||
    /Voice fallback/i.test(activeAudioLabel);

  return (
    <div data-testid="m811-autonomous-page" className="mx-auto max-w-5xl space-y-8 py-4 sm:py-6 text-slate-100 ku-fade-in">
      {/* Minimal Hero with EXACTLY ONE PRIMARY CONTROL: CREATE */}
      <section className="ku-studio-hero rounded-2xl border border-slate-800/90 p-7 sm:p-12 text-center space-y-6">
        <div className="space-y-3">
          <p
            data-testid="m811-create-hero-eyebrow"
            className="text-[11px] font-medium uppercase tracking-[0.26em] text-cyan-400"
          >
            MathBits · 9 agent tự làm video học thuật
          </p>
          <h1
            data-testid="m811-create-hero-title"
            className="ku-display text-3xl sm:text-5xl font-semibold tracking-tight text-white"
          >
            Một nút. Một video hoàn chỉnh.
          </h1>
          <p
            data-testid="m811-create-hero-copy"
            className="mx-auto max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300/90"
          >
            Nhập chủ đề của bạn hoặc để trống cho hệ tự chọn. 9 agent tự nghiên cứu, viết kịch bản,
            dựng hình động, đọc giọng thật, kiểm tra và tự sửa — rồi trả MP4 dọc kèm cover, caption và báo cáo QA.
          </p>
          <details data-testid="m811-dev-details" className="mx-auto max-w-3xl text-left">
            <summary className="cursor-pointer text-[11px] text-slate-500 hover:text-slate-300">
              Chi tiết kỹ thuật (revenue · singularity) — không cần cho việc tạo video
            </summary>
          <div
            data-testid="m811-revenue-strip"
            className="mx-auto grid max-w-3xl grid-cols-1 gap-2 text-left sm:grid-cols-2"
          >
            <div
              data-testid="m811-revenue-funnel-card"
              className="rounded-xl border border-slate-800/90 bg-slate-950/50 px-3.5 py-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">
                  Valid 9:16 CREATE Funnel (Mode 1)
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    revenueStatus?.funnel.productConfigured
                      ? "border-emerald-600/50 bg-emerald-950/60 text-emerald-300"
                      : "border-amber-600/50 bg-amber-950/60 text-amber-300"
                  }`}
                  title={
                    revenueStatus?.funnel.productConfigured
                      ? "Valid 9:16 CREATE funnel Mode 1 has a product URL configured for click-out"
                      : "Valid 9:16 CREATE funnel Mode 1 needs a product URL before click-out revenue can record"
                  }
                >
                  {revenueStatus?.funnel.productConfigured
                    ? "CREATE product URL set"
                    : "CREATE needs product URL"}
                </span>
              </div>
              <p className="mt-1.5 text-slate-400">
                {revenueStatus
                  ? `${revenueStatus.funnel.productName} · CREATE revenue $${revenueStatus.ledger.funnelRevenueUsdRecorded.toFixed(2)} · ${revenueStatus.ledger.funnelSales} CREATE sales · ${revenueStatus.ledger.funnelImpressions} CREATE impressions · ${revenueStatus.ledger.funnelClicks} CREATE clicks`
                  : "Loading Valid 9:16 CREATE funnel…"}
              </p>
              {revenueStatus?.honestLabel && (
                <p
                  data-testid="m811-revenue-honest-label"
                  className="mt-1 text-[10px] text-slate-500"
                >
                  {revenueStatus.honestLabel}
                </p>
              )}
            </div>
            <div
              data-testid="m811-revenue-saas-card"
              className="rounded-xl border border-slate-800/90 bg-slate-950/50 px-3.5 py-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">
                  Valid 9:16 CREATE SaaS (Mode 3)
                </span>
                <span
                  className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                  title={
                    revenueStatus?.saas.liveChargesEnabled
                      ? "Valid 9:16 CREATE Stripe live charges enabled on this host"
                      : "Valid 9:16 CREATE Stripe live charges are off on this CREATE host (ledger / credits only)"
                  }
                >
                  {revenueStatus?.saas.planName ?? "—"} · Valid 9:16 CREATE Stripe{" "}
                  {revenueStatus?.saas.liveChargesEnabled
                    ? "CREATE live charges"
                    : "CREATE charges off"}
                  {revenueStatus
                    ? revenueStatus.saas.stripeConnected
                      ? " · CREATE connected"
                      : " · CREATE not connected"
                    : ""}
                </span>
              </div>
              <p
                className="mt-1.5 text-slate-400"
                title={
                  revenueStatus
                    ? revenueStatus.saas.enforceCredits
                      ? "Valid 9:16 CREATE credit gate is on — CREATE may refuse when credits are exhausted"
                      : "Valid 9:16 CREATE credit gate is off — CREATE is not blocked by credit balance on this host"
                    : "Loading Valid 9:16 CREATE SaaS credit ledger"
                }
              >
                {revenueStatus
                  ? `Valid 9:16 CREATE credits remaining ${revenueStatus.saas.creditsRemaining} of ${revenueStatus.saas.creditsPerMonth} · CREATE used ${revenueStatus.saas.creditsUsedThisPeriod} this period${
                      revenueStatus.saas.enforceCredits
                        ? " · CREATE credit gate on"
                        : " · CREATE credit gate off"
                    }`
                  : "Loading Valid 9:16 CREATE plan credits…"}
              </p>
              {revenueStatus?.nextActions?.length > 0 && (
                <p
                  data-testid="m811-revenue-next-actions"
                  className="mt-1 text-[10px] text-slate-500"
                  title={`Valid 9:16 CREATE revenue next actions: ${revenueStatus.nextActions.join(" · ")}`}
                >
                  CREATE next action: {revenueStatus.nextActions[0]}
                  {revenueStatus.nextActions.length > 1
                    ? ` · +${revenueStatus.nextActions.length - 1} more CREATE actions`
                    : ""}
                </p>
              )}
            </div>
            <div
              data-testid="m811-singularity-card"
              className="rounded-xl border border-slate-800/90 bg-slate-950/50 px-3.5 py-3 text-xs sm:col-span-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">
                  Valid 9:16 CREATE singularity planner
                </span>
                <span
                  className="rounded-full border border-cyan-700/50 bg-cyan-950/40 px-2 py-0.5 text-[10px] font-semibold text-cyan-200"
                  title={
                    singularityStatus?.config.armed
                      ? "Valid 9:16 CREATE singularity loop is armed (Safe Fast ticks continue)"
                      : "Valid 9:16 CREATE singularity loop is braked (no autonomous unbounded spend)"
                  }
                >
                  {formatCreateSingularityProfileLabel(
                    singularityStatus?.config.profile
                  ) ||
                    singularityStatus?.config.profile ||
                    "—"}{" "}
                  ·{" "}
                  {singularityStatus?.config.armed
                    ? "CREATE loop armed"
                    : "CREATE loop braked"}
                </span>
              </div>
              <p className="mt-1.5 text-slate-400">
                {singularityStatus?.latestPlan?.selectedTarget
                  ? `Next Valid 9:16 CREATE: ${
                      formatCreateSingularityTargetLabel(
                        singularityStatus.latestPlan.selectedTarget
                      ) || singularityStatus.latestPlan.selectedTarget
                    } (CREATE priority ${singularityStatus.latestPlan.score})`
                  : "Valid 9:16 CREATE closed-loop planner idle — braked, not unbounded."}
              </p>
              {singularityStatus?.latestPlan?.rationale && (
                <p
                  data-testid="m811-singularity-plan-rationale"
                  className="mt-1 text-[10px] text-slate-500"
                  title={`Valid 9:16 CREATE singularity plan rationale: ${singularityStatus.latestPlan.rationale}`}
                  >
                  Valid 9:16 CREATE plan:{" "}
                  {singularityStatus.latestPlan.rationale.length > 100
                    ? `${singularityStatus.latestPlan.rationale.slice(0, 100)}…`
                    : singularityStatus.latestPlan.rationale}
                </p>
              )}
              {singularityStatus?.config.honestLabel && (
                <p
                  data-testid="m811-singularity-honest-label"
                  className="mt-1 text-[10px] text-slate-500"
                >
                  {singularityStatus.config.honestLabel}
                </p>
              )}
            </div>
          </div>
          </details>
        </div>

        <div className="mx-auto max-w-2xl text-left">
          <label htmlFor="m811-topic-input" className="text-xs font-semibold text-slate-200">
            Chủ đề video (để trống = hệ tự chọn chủ đề viral)
          </label>
          <input
            id="m811-topic-input"
            data-testid="m811-topic-input"
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            disabled={submitting || isRunning || isMaintenance}
            maxLength={200}
            placeholder="Ví dụ: Vì sao dơi không hề mù?"
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
          />
        </div>

        <details data-testid="m811-ghi-details" className="mx-auto max-w-2xl text-left">
          <summary className="cursor-pointer text-xs font-semibold text-slate-200 hover:text-cyan-200">
            Hoặc dán gói chủ đề GHI (ghi-topic-package.v1) từ Thảo
          </summary>
          <textarea
            data-testid="m811-ghi-input"
            value={ghiInput}
            onChange={(e) => { setGhiInput(e.target.value); setGhiError(null); }}
            disabled={submitting || isRunning || isMaintenance}
            rows={6}
            placeholder='{"schema":"ghi-topic-package.v1","topic":"…","claims":[…]}'
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Có gói GHI thì chủ đề/claim/nguồn lấy từ gói (ô chủ đề ở trên, nếu điền, vẫn thắng).
            Gói sai schema/claim thiếu nguồn sẽ bị chặn trước khi tạo job.
          </p>
          {ghiError && (
            <p data-testid="m811-ghi-error" role="alert" className="mt-1.5 rounded-lg border border-rose-700/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {ghiError}
            </p>
          )}
        </details>

        <div
          data-testid="m811-voice-card"
          className="mx-auto max-w-2xl rounded-xl border border-slate-800/90 bg-slate-950/50 px-4 py-3 text-xs"
        >
          <span className="font-semibold text-slate-200">Giọng CREATE mặc định: </span>
          <span className="text-slate-300">
            {voiceStatus?.defaultAudioMode || "voice_and_music"} · Piper{" "}
            {voiceStatus?.piper?.voiceId || "vi_VN-vivos-x_low"} speaker{" "}
            {voiceStatus?.piper?.speakerId ?? 55} · model{" "}
            {voiceStatus
              ? voiceStatus.piper?.modelReady
                ? "sẵn sàng"
                : "chưa sẵn sàng"
              : "đang kiểm tra…"}
          </span>
          {voiceStatus && !voiceStatus.piper?.modelReady && voiceStatus.piper?.detail && (
            <p className="mt-1 text-[10px] text-amber-300">{voiceStatus.piper.detail}</p>
          )}
          <p className="mt-1 text-[10px] text-slate-400">
            Chuỗi giọng: edge-tts → Windows SAPI → Piper offline → nhạc không lời
            {voiceStatus?.codeVersion
              ? ` · backend ${voiceStatus.codeBranch ?? ""} ${voiceStatus.codeVersion.slice(0, 8)}`
              : " · chưa đọc được version backend (kiểm tra backend cũ giữ cổng)"}
          </p>
          {currentJob?.audioSubtitleStatus?.fallbackReason && (
            <p data-testid="m811-voice-fallback-reason" className="mt-1 text-[10px] text-amber-200">
              Giọng job này: voiceUsed={String(currentJob.audioSubtitleStatus.voiceUsed ?? false)} ·{" "}
              {currentJob.audioSubtitleStatus.fallbackReason}
            </p>
          )}
        </div>

        {isMaintenance && (
          <div
            role="status"
            data-testid="m811-maintenance-banner"
            className="mx-auto max-w-2xl rounded-xl border border-amber-500/50 bg-amber-950/50 px-4 py-3 text-sm text-amber-200"
          >
            <strong>Valid 9:16 CREATE Maintenance:</strong>{" "}
            {statusData?.maintenanceMessage ||
              "Valid 9:16 CREATE is paused for CREATE Maintenance — one-click CREATE stays locked; C ignored until CREATE is back."}
          </div>
        )}

        <div className="pt-2 flex flex-col items-center gap-3">
          <div className="relative inline-flex group">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-1.5 rounded-2xl blur-xl transition duration-500 ${
                isMaintenance
                  ? "bg-amber-500/15 opacity-60"
                  : submitting || isRunning
                    ? "bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-emerald-400/50 opacity-90 animate-pulse"
                    : "bg-gradient-to-r from-cyan-400/35 via-sky-300/45 to-cyan-400/35 opacity-75 group-hover:opacity-100"
              }`}
            />
            <button
              type="button"
              data-testid="m811-create-button"
              onClick={handleCreateClick}
              disabled={submitting || isRunning || isMaintenance || loadingStatus}
              aria-busy={submitting || isRunning || loadingStatus}
              aria-label={
                isMaintenance
                  ? "CREATE locked — Valid 9:16 CREATE paused for CREATE Maintenance; C ignored"
                  : loadingStatus
                    ? "CREATE locked — loading Valid 9:16 CREATE status; C ignored"
                    : submitting
                      ? "CREATE locked — submitting Valid 9:16 CREATE request; C ignored"
                      : isRunning
                        ? `CREATE locked — Valid 9:16 CREATE running (${currentStageLabel}); C ignored; no cancel on /create`
                        : "Start Valid 9:16 CREATE job with CREATE Voice and Music (shortcut: C)"
              }
              title={
                isMaintenance
                  ? "Valid 9:16 CREATE paused for CREATE Maintenance; C ignored"
                  : loadingStatus
                    ? "Loading Valid 9:16 CREATE status — CREATE locked; C ignored…"
                    : submitting
                      ? "Submitting Valid 9:16 CREATE — CREATE locked; C ignored until request finishes…"
                      : isRunning
                        ? `Valid 9:16 CREATE running (${currentStageLabel}, ${formattedElapsed}) — CREATE locked; C ignored; no cancel on /create`
                        : "Press CREATE for a Valid 9:16 CREATE job · CREATE Voice + Music (shortcut: C)"
              }
              className={`relative inline-flex min-w-[260px] sm:min-w-[290px] items-center justify-center rounded-2xl px-10 sm:px-12 py-5 font-extrabold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
                submitting || isRunning || loadingStatus || isMaintenance
                  ? "text-lg tracking-[0.08em]"
                  : "text-xl tracking-[0.22em]"
              } ${
                isMaintenance
                  ? "cursor-not-allowed bg-slate-800 text-slate-400 ring-1 ring-slate-700"
                  : submitting || isRunning
                    ? "cursor-wait bg-gradient-to-r from-cyan-500/80 via-sky-400/80 to-indigo-400/80 text-slate-950 ring-1 ring-inset ring-white/30 shadow-[0_10px_34px_rgba(34,211,238,0.28)]"
                    : "bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-400 text-slate-950 ring-1 ring-inset ring-white/50 shadow-[0_14px_40px_rgba(34,211,238,0.34)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_18px_48px_rgba(34,211,238,0.48)] active:translate-y-0 active:scale-[0.98]"
              }`}
            >
              {formatCreateButtonLabel({
                isMaintenance,
                loadingStatus,
                submitting,
                isRunning,
                stageLabel: currentStageLabel,
                elapsed: isRunning ? formattedElapsed : null,
              })}
            </button>
          </div>

          <p
            data-testid="m811-create-feedback"
            role="status"
            aria-live="polite"
            className="inline-flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-slate-300/90"
          >
            {isMaintenance ? (
              <span className="text-amber-300">
                CREATE Maintenance · Valid 9:16 CREATE locked; C ignored
              </span>
            ) : loadingStatus ? (
              <>
                <span className="inline-block h-2 w-2 rounded-full bg-slate-400 animate-pulse" />
                <span data-testid="m811-create-loading-hint" className="text-slate-300 font-medium">
                  Loading Valid 9:16 CREATE status — CREATE locked; C ignored…
                </span>
              </>
            ) : submitting ? (
              <>
                <span className="inline-block h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
                <span className="text-cyan-200 font-medium">
                  Starting Valid 9:16 CREATE (topic → research → render) — CREATE locked; C ignored until request finishes...
                </span>
              </>
            ) : isRunning ? (
              <>
                <span className="inline-block h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-cyan-200 font-medium">
                  Valid 9:16 CREATE running: {currentStageLabel}
                  {currentJob?.topicSelection?.selectedTopic
                    ? ` · ${currentJob.topicSelection.selectedTopic}`
                    : ""}
                  {activeFormatLabel ? ` · ${activeFormatLabel}` : ""}
                  {currentStageDetail ? ` · ${currentStageDetail}` : ""}
                </span>
                <span className="rounded-md border border-cyan-500/30 bg-cyan-950/60 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                  {formattedElapsed}
                </span>
              </>
            ) : (
              <>
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    currentJob?.state === "FAILED" || currentJob?.state === "CANCELLED"
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                  }`}
                />
                <span data-testid="m811-create-ready-hint">
                  {currentJob?.state === "COMPLETED" && currentJob?.outcome === "qa_failed" ? (
                    <>
                      Video xong nhưng QA chưa đạt chuẩn đăng — vẫn xem được, chưa nên đăng
                      {activeFormatLabel ? ` · ${activeFormatLabel}` : ""} · press{" "}
                      <strong className="text-white">CREATE</strong> for the next CREATE
                    </>
                  ) : currentJob?.state === "COMPLETED" ? (
                    <>
                      Valid 9:16 CREATE completed
                      {activeFormatLabel ? ` · ${activeFormatLabel}` : ""} · press{" "}
                      <strong className="text-white">CREATE</strong> or{" "}
                      <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">
                        C
                      </kbd>{" "}
                      for the next CREATE myth / quiz / number
                    </>
                  ) : currentJob?.state === "FAILED" || currentJob?.state === "CANCELLED" ? (
                    <>
                      Last Valid 9:16 CREATE{" "}
                      {(
                        formatCreateJobStateLabel(currentJob.state) ||
                        currentJob.state
                      ).toLowerCase()}{" "}
                      · press <strong className="text-white">CREATE</strong> or{" "}
                      <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">
                        C
                      </kbd>{" "}
                      to retry CREATE Voice + Music
                    </>
                  ) : (
                    <>
                      Valid 9:16 CREATE ready · press <strong className="text-white">CREATE</strong> or{" "}
                      <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">
                        C
                      </kbd>{" "}
                      for Valid 9:16 CREATE (CREATE Voice + Music)
                    </>
                  )}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Debug pills sau dev toggle — mặt chính không dump số hệ thống */}
        <details data-testid="m811-system-dev-details" className="text-left">
          <summary className="cursor-pointer text-center text-[11px] text-slate-500 hover:text-slate-300">
            Chi tiết hệ thống (tổng job · pool · provider)
          </summary>
        <div
          data-testid="m811-system-status"
          className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-300"
        >
          <span className="rounded-full border border-slate-700/90 bg-slate-900/90 px-3 py-1 font-mono text-slate-200">
            {isMaintenance
              ? "Valid 9:16 CREATE: CREATE Maintenance"
              : isRunning
                ? `Valid 9:16 CREATE: ${
                    formatCreatePipelineStageLabel(currentJob?.state) ||
                    currentJob?.state ||
                    "CREATE running"
                  }`
                : `Valid 9:16 CREATE: ${
                    String(statusData?.systemState || "IDLE").toUpperCase() === "RUNNING"
                      ? "CREATE running"
                      : "CREATE idle"
                  }`}
          </span>
          <span
            className="rounded-full border border-slate-800 bg-slate-900/75 px-3 py-1"
            title="Valid 9:16 CREATE lifetime · CREATE completed jobs (all-time host total, not just recent gallery)"
          >
            Valid 9:16 CREATE completed:{" "}
            <strong className="text-white">{statusData?.totalCompleted ?? 0}</strong>
          </span>
          <span
            data-testid="m811-create-total-jobs"
            className="rounded-full border border-slate-800 bg-slate-900/75 px-3 py-1"
            title="Valid 9:16 CREATE lifetime · CREATE total jobs across all states (all-time host total, not just recent gallery)"
          >
            Valid 9:16 CREATE total: <strong className="text-white">{statusData?.totalJobs ?? 0}</strong>
          </span>
          <span
            data-testid="m811-create-failed-count"
            className={`rounded-full border px-3 py-1 ${
              (statusData?.totalFailed ?? 0) > 0
                ? "border-amber-700/70 bg-amber-950/50 text-amber-200"
                : "border-slate-800 bg-slate-900/75"
            }`}
            title="Valid 9:16 CREATE lifetime · CREATE failed jobs (all-time host total, not just recent gallery)"
          >
            Valid 9:16 CREATE failed:{" "}
            <strong className="text-white">{statusData?.totalFailed ?? 0}</strong>
          </span>
          <span
            data-testid="m811-create-cancelled-count"
            className={`rounded-full border px-3 py-1 ${
              (statusData?.totalCancelled ?? 0) > 0
                ? "border-slate-600 bg-slate-900/90 text-slate-300"
                : "border-slate-800 bg-slate-900/75"
            }`}
            title="Valid 9:16 CREATE lifetime · CREATE cancelled jobs (all-time host total, not just recent gallery)"
          >
            Valid 9:16 CREATE cancelled:{" "}
            <strong className="text-white">{statusData?.totalCancelled ?? 0}</strong>
          </span>
          <span
            data-testid="m811-create-skills-count"
            className="rounded-full border border-slate-800 bg-slate-900/75 px-3 py-1"
            title="Valid 9:16 CREATE skills available for CREATE routing on this host (count/17 catalog slots)"
          >
            Valid 9:16 CREATE skills:{" "}
            <strong className="text-white">
              {statusData?.createDefaults?.skillsAvailableCount ??
                statusData?.skillsAvailableCount ??
                17}
              /17
            </strong>
          </span>
          {(typeof statusData?.catalogTotalCount === "number" ||
            typeof statusData?.remainingTopicsCount === "number") && (
            <span
              data-testid="m811-create-catalog-count"
              className="rounded-full border border-slate-800 bg-slate-900/75 px-3 py-1"
              title="Valid 9:16 CREATE catalog remaining/total — broader topic inventory than the curated myth/quiz/number pool CREATE prefers"
            >
              Valid 9:16 CREATE catalog:{" "}
              <strong className="text-white">
                {typeof statusData?.remainingTopicsCount === "number"
                  ? statusData.remainingTopicsCount
                  : "—"}
                /
                {typeof statusData?.catalogTotalCount === "number"
                  ? statusData.catalogTotalCount
                  : "—"}
              </strong>
            </span>
          )}
          <span
            data-testid="m811-create-provider-policy"
            className="rounded-full border border-emerald-800/70 bg-emerald-950/50 px-3 py-1 text-emerald-300"
            title={
              statusData?.providerPolicy
                ? `Valid 9:16 CREATE provider policy controls paid API spend: ${
                    formatCreateProviderPolicyLabel(statusData.providerPolicy) ||
                    statusData.providerPolicy
                  }`
                : "Valid 9:16 CREATE provider policy defaults to local/free preferred with $0 CREATE paid switch until status loads"
            }
          >
            {statusData?.providerPolicy
              ? `Valid 9:16 CREATE · ${
                  formatCreateProviderPolicyLabel(statusData.providerPolicy) ||
                  statusData.providerPolicy
                }`
              : "Valid 9:16 CREATE · local/free preferred · $0 CREATE paid switch"}
          </span>
          {statusData?.createDefaults?.defaultAudioMode && !currentJob && (
            <span
              data-testid="m811-create-default-audio"
              className="rounded-full border border-indigo-800/50 bg-indigo-950/40 px-3 py-1 text-indigo-300/90"
              title="Valid 9:16 CREATE default audio from createDefaults — CREATE requests this mode unless the job falls back"
            >
              Valid 9:16 CREATE default:{" "}
              {formatCreateAudioModeLabel(statusData.createDefaults.defaultAudioMode) ||
                statusData.createDefaults.defaultAudioMode}
            </span>
          )}
          <span
            data-testid="m811-create-audio-pill"
            title={
              audioDegraded
                ? "Valid 9:16 CREATE audio degraded — Voice+Music was requested but this job finished Music Only (amber)"
                : currentJob
                  ? "Valid 9:16 CREATE audio mode for the active/latest job (Voice+Music or Music Only)"
                  : "Valid 9:16 CREATE audio mode — idle until a job starts; host default shown in the default-audio pill"
            }
            className={
              audioDegraded
                ? "rounded-full border border-amber-700/70 bg-amber-950/50 px-3 py-1 text-amber-200"
                : "rounded-full border border-indigo-800/70 bg-indigo-950/50 px-3 py-1 text-indigo-300"
            }
          >
            {activeAudioLabel}
          </span>
          {statusData?.createDefaults &&
            statusData.createDefaults.preferViralFormats === false && (
              <span
                data-testid="m811-create-prefer-viral-off"
                className="rounded-full border border-amber-700/70 bg-amber-950/50 px-3 py-1 text-amber-200"
                title="Valid 9:16 CREATE preferViralFormats is off — CREATE may pick outside the curated myth/quiz/number pool"
              >
                Valid 9:16 CREATE curated pool off
              </span>
            )}
          {statusData?.createDefaults?.preferViralFormats && (
            <>
              <span
                data-testid="m811-create-viral-pool-pill"
                title={formatCreateViralPoolTitle({
                  viralPoolMode: statusData.createDefaults.viralPoolMode,
                })}
                className={
                  isCreateViralPoolLow(statusData.createDefaults.viralRemainingTopicsCount)
                    ? "rounded-full border border-amber-700/70 bg-amber-950/50 px-3 py-1 text-amber-200"
                    : "rounded-full border border-violet-800/70 bg-violet-950/50 px-3 py-1 text-violet-200"
                }
              >
                {formatCreateViralPoolLabel({
                  viralTopicsCount: statusData.createDefaults.viralTopicsCount,
                  viralRemainingTopicsCount: statusData.createDefaults.viralRemainingTopicsCount,
                  viralPoolMode: statusData.createDefaults.viralPoolMode,
                })}
              </span>
              {formatCreateViralFormatMixLabel(
                statusData.createDefaults.viralFormatCounts,
                statusData.createDefaults.viralRemainingFormatCounts
              ) && (
                <span
                  data-testid="m811-create-viral-mix-pill"
                  title="Valid 9:16 CREATE format mix — remaining/total per myth, quiz, and number lane (amber when any lane is empty)"
                  className={
                    isCreateViralMixLaneEmpty(statusData.createDefaults.viralRemainingFormatCounts)
                      ? "rounded-full border border-amber-700/70 bg-amber-950/50 px-3 py-1 text-amber-200"
                      : "rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-slate-300"
                  }
                >
                  {formatCreateViralFormatMixLabel(
                    statusData.createDefaults.viralFormatCounts,
                    statusData.createDefaults.viralRemainingFormatCounts
                  )}
                </span>
              )}
            </>
          )}
          <span
            data-testid="m811-create-brand-pill"
            className="rounded-full border border-cyan-800/70 bg-cyan-950/50 px-3 py-1 text-cyan-300"
            title="MathBits Valid 9:16 CREATE is the product brand — vertical 9:16 educational reels with Valid CREATE artifacts"
          >
            Brand: MathBits Valid 9:16 CREATE
          </span>
        </div>

        </details>

        {systemNotice && (
          <div
            role={systemNotice.tone === "info" ? "status" : "alert"}
            data-testid="m811-create-system-notice"
            className={
              systemNotice.tone === "info"
                ? "rounded-xl border border-cyan-700/70 bg-cyan-950/40 px-4 py-3 text-left text-sm text-cyan-100"
                : "rounded-xl border border-rose-700/70 bg-rose-950/50 px-4 py-3 text-left text-sm text-rose-200"
            }
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 flex-1">
                <strong>Valid 9:16 CREATE notice:</strong>{" "}
                {systemNotice.message}
              </p>
              <span
                data-testid="m811-create-notice-esc-hint"
                className={
                  systemNotice.tone === "info"
                    ? "shrink-0 text-[11px] text-cyan-300/80"
                    : "shrink-0 text-[11px] text-rose-300/80"
                }
              >
                Esc · dismiss Valid 9:16 CREATE notice only (does not cancel job)
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Real Stage-Based Progress (informational only — never fake percentage) */}
      {currentJob && (
        <section
          data-testid="m811-job-progress"
          className="ku-card rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                Active / Latest Valid 9:16 CREATE
              </p>
              <h2 className="text-xl font-semibold text-white">
                {currentJob.topicSelection?.selectedTopic ?? "Selecting Valid 9:16 CREATE topic..."}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span
                  className="font-mono text-slate-500"
                  title="Valid 9:16 CREATE job id — stable handle for status polls and gallery lookup"
                >
                  {currentJob.jobId}
                </span>
                <span
                  data-testid="m811-create-job-timestamps"
                  className="rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-400"
                  title="Valid 9:16 CREATE job timestamps — CREATE created · CREATE updated · CREATE completed (when finished)"
                >
                  {formatIso(currentJob.createdAt)}
                  {currentJob.updatedAt && currentJob.updatedAt !== currentJob.createdAt
                    ? ` · CREATE upd ${formatIso(currentJob.updatedAt)}`
                    : ""}
                  {currentJob.completedAt
                    ? ` · CREATE done ${formatIso(currentJob.completedAt)}`
                    : ""}
                </span>
                {currentJob.topicSelection?.domain && (
                  <span
                    className="rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-0.5 text-[11px] text-cyan-300"
                    title="Valid 9:16 CREATE topic domain for this job (subject area from topic selection)"
                  >
                    {formatCreateDomainLabel(currentJob.topicSelection.domain) ||
                      currentJob.topicSelection.domain}
                  </span>
                )}
                {activeFormatLabel && (
                  <span
                    data-testid="m811-create-format-pill"
                    className="rounded-full border border-violet-700/70 bg-violet-950/50 px-2.5 py-0.5 text-[11px] text-violet-200"
                    title="Valid 9:16 CREATE content format for this job (myth vs fact, quiz reveal, or surprising number)"
                  >
                    {activeFormatLabel}
                  </span>
                )}
                {currentJob.topicSelection?.rotationUsed && (
                  <span
                    data-testid="m811-create-rotation-pill"
                    className="rounded-full border border-amber-700/70 bg-amber-950/50 px-2.5 py-0.5 text-[11px] text-amber-200"
                    title="Valid 9:16 CREATE curated pool was fully used — this job rotated to a least-used domain topic"
                  >
                    Valid 9:16 CREATE pool rotated
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentJob.quality && (
                <span
                  data-testid="m811-create-quality-pill"
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    /reject|block|fail/i.test(currentJob.quality.releaseDecision)
                      ? "border-rose-700/60 bg-rose-950/50 text-rose-300"
                      : /warn|hold|review/i.test(currentJob.quality.releaseDecision)
                        ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                        : "border-emerald-700/60 bg-emerald-950/60 text-emerald-300"
                  }`}
                  title={`Valid 9:16 CREATE M8.8 ${
                    formatCreateReleaseDecisionLabel(currentJob.quality.releaseDecision) ||
                    currentJob.quality.releaseDecision
                  } · CREATE warnings ${currentJob.quality.warningCount}`}
                >
                  Valid 9:16 CREATE M8.8 ·{" "}
                  {formatCreateReleaseDecisionLabel(currentJob.quality.releaseDecision) ||
                    currentJob.quality.releaseDecision}{" "}
                  · {currentJob.quality.overallScore}/100
                </span>
              )}
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  currentJob.outcome === "qa_failed"
                    ? "bg-amber-950 text-amber-300 border border-amber-700/60"
                    : currentJob.state === "COMPLETED"
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                    : currentJob.state === "FAILED" || currentJob.state === "CANCELLED"
                      ? "bg-rose-950 text-rose-300 border border-rose-700/60"
                      : "bg-cyan-950 text-cyan-300 border border-cyan-700/60"
                }`}
              >
                Valid 9:16 CREATE ·{" "}
                {currentJob.outcome === "qa_failed"
                  ? "QA FAILED — chưa đạt chuẩn đăng"
                  : formatCreateJobStateLabel(currentJob.state) || currentJob.state}
              </span>
              {isRunning && (
                <button
                  type="button"
                  data-testid="m811-cancel-job"
                  disabled={jobActionBusy !== null}
                  onClick={() => void runJobAction("cancel", currentJob.jobId)}
                  className="rounded-full border border-rose-700/70 bg-rose-950/50 px-3 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50"
                >
                  {jobActionBusy === "cancel" ? "Đang huỷ…" : "Huỷ job"}
                </button>
              )}
              {currentJob.state === "FAILED" && (
                <button
                  type="button"
                  data-testid="m811-retry-job"
                  disabled={jobActionBusy !== null}
                  onClick={() => void runJobAction("retry", currentJob.jobId)}
                  className="rounded-full border border-cyan-700/70 bg-cyan-950/50 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
                >
                  {jobActionBusy === "retry" ? "Đang thử lại…" : "Thử lại job này"}
                </button>
              )}
            </div>
          </div>

          <ol className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
            {PIPELINE_STAGES.map((stage) => {
              const isCurrent = currentJob.state === stage.id;
              const isDone =
                visitedStates.has(stage.id) &&
                !isCurrent &&
                (currentJob.state === "COMPLETED" || currentJob.stateHistory.some((h) => h.from === stage.id));
              return (
                <li
                  key={stage.id}
                  className={`rounded-lg border px-2.5 py-2 transition ${
                    isCurrent
                      ? "border-cyan-400 bg-cyan-950/50 text-cyan-200 font-semibold shadow-sm shadow-cyan-500/15"
                      : isDone
                        ? "border-emerald-800/70 bg-emerald-950/30 text-emerald-300"
                        : "border-slate-800/90 bg-slate-900/40 text-slate-500"
                  }`}
                >
                  {isDone ? "✓ " : isCurrent ? "● " : "○ "}
                  {stage.label}
                </li>
              );
            })}
          </ol>

              <div
                data-testid="m811-agent-board"
                className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sky-300">9 agent đang làm việc</span>
                  <span className="text-[11px] text-slate-400">
                    {currentJob.agentExecution
                      ? `${currentJob.agentExecution.succeededCount}/${currentJob.agentExecution.totalCatalogAgents} xong`
                      : "chưa bắt đầu"}
                  </span>
                </div>
                <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {M811_NINE_AGENTS.map((agent) => {
                    const rec = currentJob.agentExecution?.records?.find(
                      (r) => r.agentId === agent.id
                    );
                    const running =
                      !rec &&
                      ACTIVE_STATES.has(currentJob.state) &&
                      agent.states.includes(currentJob.state);
                    const status = rec
                      ? rec.success
                        ? "xong"
                        : "lỗi"
                      : running
                        ? "đang chạy"
                        : currentJob.state === "COMPLETED"
                          ? "không chạy"
                          : "chờ";
                    return (
                      <li
                        key={agent.id}
                        data-testid={`m811-agent-${agent.id}`}
                        className="rounded-lg border border-slate-800 bg-slate-950/50 px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium text-slate-100">{agent.label}</span>
                          <span
                            className={
                              status === "xong"
                                ? "text-[10px] font-semibold text-emerald-300"
                                : status === "lỗi"
                                  ? "text-[10px] font-semibold text-rose-300"
                                  : status === "đang chạy"
                                    ? "text-[10px] font-semibold text-cyan-300"
                                    : "text-[10px] text-slate-500"
                            }
                          >
                            {status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                          {rec?.error || rec?.outputSummary || agent.job}
                        </p>
                        {rec?.fallbackUsed && (
                          <p className="mt-0.5 text-[10px] font-medium text-amber-300">
                            fallback curated/template — chưa phải output live
                            {rec.gateFailReasons?.length
                              ? ` · gate: ${rec.gateFailReasons.join(", ")}`
                              : ""}
                          </p>
                        )}
                        {rec && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {(rec.durationMs / 1000).toFixed(1)}s
                            {rec.retries > 0 ? ` · thử lại ${rec.retries}` : ""}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {currentJob.agentExecution?.managerJobPlan && (
                  <p data-testid="m811-manager-job-plan" className="text-[11px] text-slate-400">
                    Manager JobPlan (pipeline đang tiêu thụ):{" "}
                    {currentJob.agentExecution.managerJobPlan.sceneBudget} cảnh ·{" "}
                    {currentJob.agentExecution.managerJobPlan.durationTargetSec}s · thử lại tối đa{" "}
                    {currentJob.agentExecution.managerJobPlan.retryPolicy.maxJobRetries} lần ·{" "}
                    {currentJob.agentExecution.managerJobPlan.stageOrder.length} stage
                  </p>
                )}
                {currentJob.agentExecution?.renderReceipt && (
                  <p
                    data-testid="m811-render-receipt"
                    className={`text-[11px] ${currentJob.agentExecution.renderReceipt.mismatches.length ? "text-amber-300" : "text-emerald-300"}`}
                  >
                    VideoGenerator ffprobe:{" "}
                    {currentJob.agentExecution.renderReceipt.width ?? "?"}×
                    {currentJob.agentExecution.renderReceipt.height ?? "?"} @{" "}
                    {currentJob.agentExecution.renderReceipt.fps ?? "?"}fps ·{" "}
                    {currentJob.agentExecution.renderReceipt.durationSec?.toFixed(1) ?? "?"}s · audio{" "}
                    {currentJob.agentExecution.renderReceipt.hasAudioStream
                      ? currentJob.agentExecution.renderReceipt.audioCodec ?? "có"
                      : "KHÔNG có"}
                    {currentJob.agentExecution.renderReceipt.mismatches.length
                      ? ` · LỆCH: ${currentJob.agentExecution.renderReceipt.mismatches.join(", ")}`
                      : " · khớp kỳ vọng ✓"}
                  </p>
                )}
              </div>

          {currentStageDetail && (
            <p
              data-testid="m811-create-stage-detail"
              className="rounded-lg border border-cyan-800/40 bg-cyan-950/25 px-3 py-2 text-xs text-cyan-100/90"
            >
              <strong className="text-cyan-200">Valid 9:16 CREATE stage:</strong> {currentStageDetail}
            </p>
          )}

          {/* Useful Error & Recovery Information */}
          {currentJob.error && (
            <div
              role="alert"
              data-testid="m811-job-error"
              className="rounded-xl border border-rose-700/70 bg-rose-950/50 p-4 text-sm text-rose-200 space-y-1"
            >
              <div className="font-semibold">
                {currentJob.error.message.includes("TOPIC_POOL_EXHAUSTED") ||
                /TOPIC_POOL_EXHAUSTED/i.test(currentJob.error.code)
                  ? statusData?.createDefaults?.preferViralFormats !== false
                    ? "Valid 9:16 CREATE pool needs a moment — no fresh unused topic right now"
                    : "CREATE catalog exhausted — no unused topics left (duplicate-safe)"
                  : `Valid 9:16 CREATE failed at ${
                      formatCreatePipelineStageLabel(currentJob.error.stage) ||
                      currentJob.error.stage ||
                      "CREATE unknown stage"
                    } (${
                      formatCreateErrorCodeLabel(currentJob.error.code) ||
                      currentJob.error.code ||
                      "CREATE no code"
                    })`}
              </div>
              <p>
                {currentJob.error.message.includes("TOPIC_POOL_EXHAUSTED") ||
                /TOPIC_POOL_EXHAUSTED/i.test(currentJob.error.code)
                  ? statusData?.createDefaults?.preferViralFormats !== false
                    ? "CREATE rotates the curated myth / quiz / number pool after recent jobs. Wait for rotation or try CREATE again shortly — no USER_TOPIC_QUEUE setup required for Valid 9:16 CREATE."
                    : "Every CREATE catalog topic already has a video. Add topics to USER_TOPIC_QUEUE before pressing CREATE again."
                  : formatCreateJobErrorMessage(
                      currentJob.error.message,
                      statusData?.createDefaults?.preferViralFormats,
                      currentJob.error.code
                    )}
              </p>
              <p
                data-testid="m811-create-error-meta"
                className="font-mono text-[11px] text-rose-300/70"
              >
                Valid 9:16 CREATE error · stage{" "}
                {formatCreatePipelineStageLabel(currentJob.error.stage) ||
                  currentJob.error.stage ||
                  "CREATE unknown stage"}{" "}
                · code{" "}
                {formatCreateErrorCodeLabel(currentJob.error.code) ||
                  currentJob.error.code ||
                  "CREATE no code"}{" "}
                ·{" "}
                {currentJob.error.recoverable
                  ? "CREATE recoverable"
                  : "CREATE not recoverable"}
              </p>
              <p className="text-xs text-rose-300/80">
                {currentJob.error.recoverable
                  ? "This Valid 9:16 CREATE failure is recoverable. Click CREATE when ready to start a fresh job."
                  : "Blocked by mandatory Valid 9:16 CREATE safety or M8.8 quality gate — no Invalid artifact was released."}
              </p>
            </div>
          )}

          {currentJob.topicBrief && (
            <div
              data-testid="m811-create-topic-brief"
              className="rounded-xl border border-emerald-800/60 bg-emerald-950/20 p-3 text-xs text-slate-300 space-y-1"
            >
              <p className="font-semibold text-emerald-300">
                TopicBrief · {currentJob.topicBrief.coverage.mode} · confidence{" "}
                {Math.round(currentJob.topicBrief.coverage.confidence * 100)}%
                {currentJob.topicBrief.coverage.downgrade !== "none" &&
                  ` · hạ cấp: ${currentJob.topicBrief.coverage.downgrade}`}
                {currentJob.topicBriefValidation &&
                  ` · gate: ${currentJob.topicBriefValidation.gate}`}
              </p>
              <p><strong>Ý cốt lõi:</strong> {currentJob.topicBrief.coreIdea}</p>
              <p className="text-slate-400">
                <strong>Mục tiêu học:</strong> {currentJob.topicBrief.learningObjective}
              </p>
              <ul className="list-disc pl-4 text-slate-400">
                {currentJob.topicBrief.claims.slice(0, 4).map((c) => (
                  <li key={c.claimId}>
                    [{c.verifiability}] {c.text}
                  </li>
                ))}
              </ul>
              {currentJob.topicBrief.coverage.downgradeReason && (
                <p className="text-amber-300">{currentJob.topicBrief.coverage.downgradeReason}</p>
              )}
              {(currentJob.generalResearch?.primarySources?.length ?? 0) > 0 && (
                <div data-testid="m811-create-primary-sources" className="text-slate-400">
                  <strong>Nguồn chính:</strong>
                  <ul className="list-disc pl-4">
                    {currentJob.generalResearch!.primarySources.map((src) => (
                      <li key={src.sourceId}>
                        {src.url ? (
                          <a className="text-cyan-300 underline" href={src.url} target="_blank" rel="noreferrer">
                            {src.title}
                          </a>
                        ) : (
                          src.title
                        )}
                        {src.year ? ` (${src.year})` : ""}
                        {src.doi ? ` · DOI ${src.doi}` : ""} · {src.provider}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {currentJob.state === "AWAITING_CLARIFICATION" &&
            currentJob.clarification?.status === "pending" && (
              <div
                data-testid="m811-create-clarification"
                className="rounded-xl border border-amber-700/60 bg-amber-950/20 p-3 text-xs text-slate-200 space-y-2"
              >
                <p className="font-semibold text-amber-300">Cần làm rõ chủ đề</p>
                <p>{currentJob.clarification.question}</p>
                <div className="flex gap-2">
                  <input
                    data-testid="m811-clarification-input"
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                    value={clarificationAnswer}
                    onChange={(e) => setClarificationAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void submitClarification();
                    }}
                    placeholder="Ví dụ: sóng điện từ"
                  />
                  <button
                    data-testid="m811-clarification-submit"
                    type="button"
                    disabled={submittingClarification || !clarificationAnswer.trim()}
                    onClick={() => void submitClarification()}
                    className="rounded-lg bg-amber-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    {submittingClarification ? "Đang gửi…" : "Trả lời & chạy tiếp"}
                  </button>
                </div>
                <p className="text-slate-400">
                  Job giữ nguyên mã {currentJob.jobId}; trả lời xong hệ thống chạy tiếp, không tạo job mới.
                </p>
              </div>
            )}

          {currentJob.designPlan && (
            <div
              data-testid="m811-create-design-plan"
              className="rounded-xl border border-violet-800/60 bg-violet-950/20 p-3 text-xs text-slate-300 space-y-1"
            >
              <p className="font-semibold text-violet-300">
                DesignPlan · {currentJob.designPlan.format} ·{" "}
                {currentJob.designPlan.representation} ·{" "}
                {currentJob.designPlan.durationTargetSec}s · confidence{" "}
                {Math.round(currentJob.designPlan.confidence * 100)}%
                {currentJob.designPlanValidation &&
                  ` · gate: ${currentJob.designPlanValidation.gate}`}
              </p>
              <p><strong>Hook:</strong> {currentJob.designPlan.hook.text}</p>
              <p>
                <strong>Payoff</strong> ({currentJob.designPlan.payoff.atSec}s):{" "}
                {currentJob.designPlan.payoff.text}
              </p>
              <p className="text-slate-400">
                <strong>Comment prompt:</strong> {currentJob.designPlan.loopOrCommentPrompt}
              </p>
              <p className="text-slate-400">
                {currentJob.designPlan.scenes.length} scenes ·{" "}
                {currentJob.designPlan.overlayCues.length} overlay cues · cover:{" "}
                {currentJob.designPlan.cover.title}
              </p>
            </div>
          )}

          {(currentJob.qaReports?.length ?? 0) > 0 && (() => {
            const qa = currentJob.qaReports![currentJob.qaReports!.length - 1];
            const color = qa.decision === "publishable"
              ? "border-emerald-800/60 bg-emerald-950/20 text-emerald-300"
              : qa.decision === "repair"
                ? "border-amber-800/60 bg-amber-950/20 text-amber-300"
                : "border-rose-800/60 bg-rose-950/20 text-rose-300";
            return (
              <div
                data-testid="m811-create-qa-report"
                className={`rounded-xl border p-3 text-xs text-slate-300 space-y-1 ${color}`}
              >
                <p className="font-semibold">
                  QAReport {qa.overallScore}/100 · {qa.decision} · vòng {qa.round} ·
                  evidence {Math.round(qa.evidenceCoverage * 100)}%
                </p>
                <p className="text-slate-400">
                  {qa.dimensions.map((d) => `${d.label} ${d.score}/${d.maxScore}`).join(" · ")}
                </p>
                <p className="text-slate-400">{qa.decisionReason}</p>
                {qa.issues.slice(0, 4).map((i, idx) => (
                  <p key={idx} className="text-slate-400">
                    [{i.severity}] {i.code}: {i.message}
                    {i.autoRepairable ? " (tự sửa được)" : ""}
                  </p>
                ))}
                {(currentJob.repairActions?.length ?? 0) > 0 && (
                  <p className="text-slate-400">
                    Repair: {currentJob.repairActions!.map(
                      (a) => `vòng ${a.round} ${a.kind}${a.resolved ? " ✓" : ""}`).join(" · ")}
                  </p>
                )}
              </div>
            );
          })()}

          {((currentJob.userWarnings ?? []).length > 0 ||
            (currentJob.debugWarnings ?? []).length > 0) && (
            <div
              data-testid="m811-create-warnings"
              className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-200"
            >
              {(currentJob.userWarnings ?? []).length > 0 && (
                <p>
                  <strong>Lưu ý:</strong>{" "}
                  {(currentJob.userWarnings ?? []).join(" · ")}
                </p>
              )}
              {(currentJob.debugWarnings ?? []).length > 0 && (
                <details className="mt-1 text-slate-400">
                  <summary className="cursor-pointer">
                    Chi tiết kỹ thuật ({(currentJob.debugWarnings ?? []).length})
                  </summary>
                  <p className="mt-1">
                    {(currentJob.debugWarnings ?? [])
                      .map(formatCreateWarningLabel)
                      .join(" · ")}
                  </p>
                </details>
              )}
            </div>
          )}

          {/* Final Result Preview & Valid Artifacts (informational only) */}
          {currentJob.state === "COMPLETED" && (
            <div data-testid="m811-final-result" className="space-y-5 border-t border-slate-800/90 pt-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {currentJob.topicSelection && (
                  <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-300">Valid 9:16 CREATE topic & semantics</span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-cyan-200">
                          {formatCreateDomainLabel(currentJob.topicSelection.domain) ||
                            currentJob.topicSelection.domain}
                        </span>
                        {currentJob.semanticTruth?.subdomain && (
                          <span
                            data-testid="m811-create-subdomain"
                            className="rounded-full border border-slate-700 bg-slate-950/70 px-2 py-0.5 text-[10px] text-slate-300"
                            title="Valid 9:16 CREATE semantic subdomain for this job (finer than domain)"
                          >
                            {formatCreateDomainLabel(currentJob.semanticTruth.subdomain) ||
                              currentJob.semanticTruth.subdomain}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-100 font-medium text-sm">
                      {currentJob.topicSelection.selectedTopic}
                    </p>
                    {currentJob.semanticTruth?.normalizedTopic &&
                      currentJob.semanticTruth.normalizedTopic !==
                        currentJob.topicSelection.selectedTopic && (
                        <p
                          data-testid="m811-create-normalized-topic"
                          className="text-[11px] text-slate-500"
                        >
                          Valid 9:16 CREATE normalized: {currentJob.semanticTruth.normalizedTopic}
                        </p>
                      )}
                    {formatCreateContentFormatLabel(currentJob.topicSelection.contentFormat) && (
                      <p className="text-violet-200/90">
                        <strong>Valid 9:16 CREATE format:</strong>{" "}
                        {formatCreateContentFormatLabel(currentJob.topicSelection.contentFormat)}
                      </p>
                    )}
                    <p className="text-slate-400">
                      <strong>Valid 9:16 CREATE source:</strong>{" "}
                      {formatCreateTopicSourceLabel(currentJob.topicSelection.sourcePriorityUsed) ??
                        currentJob.topicSelection.sourcePriorityUsed}
                    </p>
                    <p
                      data-testid="m811-create-topic-language"
                      className="text-slate-400"
                    >
                      <strong>Valid 9:16 CREATE language:</strong>{" "}
                      {formatCreateLanguageLabel(currentJob.topicSelection.language) ||
                        currentJob.topicSelection.language ||
                        "—"}
                      <span
                        data-testid="m811-create-trending-claimed"
                        className={
                          currentJob.topicSelection.trendingClaimed
                            ? "ml-2 text-amber-200/90"
                            : "ml-2 text-slate-500"
                        }
                        title="Valid 9:16 CREATE trending-claimed is a CREATE topic-selection signal only — not independently CREATE-verified"
                      >
                        · Valid 9:16 CREATE trending:{" "}
                        {currentJob.topicSelection.trendingClaimed
                          ? "CREATE claimed"
                          : "CREATE not claimed"}
                      </span>
                    </p>
                    <p className="text-slate-400 leading-relaxed">
                      <strong className="text-slate-300">Valid 9:16 CREATE rationale:</strong>{" "}
                      {currentJob.topicSelection.rationale}
                    </p>
                    {currentJob.semanticTruth && (
                      <p className="text-slate-400">
                        <strong>Valid 9:16 CREATE concepts:</strong>{" "}
                        {currentJob.semanticTruth.coreConcepts.join(", ")}
                      </p>
                    )}
                    {currentJob.research && currentJob.research.establishedFacts.length > 0 && (
                      <div
                        data-testid="m811-create-research-facts"
                        className="rounded-lg border border-cyan-900/50 bg-cyan-950/20 px-3 py-2 space-y-1"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                          Valid 9:16 CREATE research facts
                        </p>
                        <ul className="list-disc space-y-0.5 pl-4 text-slate-300">
                          {currentJob.research.establishedFacts.slice(0, 4).map((fact, idx) => (
                            <li key={`fact-${idx}`}>{fact}</li>
                          ))}
                        </ul>
                        {currentJob.research.fabricatedCitations && (
                          <p className="text-[11px] text-amber-300">
                            Valid 9:16 CREATE note: possible fabricated citations were flagged and withheld from this job.
                          </p>
                        )}
                      </div>
                    )}
                    {currentJob.research &&
                      currentJob.research.domainVerificationChecks.length > 0 && (
                        <div
                          data-testid="m811-create-domain-checks"
                          className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2 space-y-1"
                        >
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                            Valid 9:16 CREATE domain checks
                          </p>
                          <ul className="space-y-0.5 text-slate-400">
                            {currentJob.research.domainVerificationChecks
                              .slice(0, 4)
                              .map((check) => (
                                <li key={check.checkId} className="flex gap-2">
                                  <span
                                    className={
                                      check.passed ? "text-emerald-400" : "text-amber-300"
                                    }
                                  >
                                    {check.passed ? "CREATE pass" : "CREATE warn"}
                                  </span>
                                  <span>{check.statement}</span>
                                </li>
                              ))}
                          </ul>
                        </div>
                      )}
                    {currentJob.research &&
                      currentJob.research.modelAssumptions.length > 0 && (
                        <p
                          data-testid="m811-create-model-assumptions"
                          className="text-slate-500"
                        >
                          <strong>Valid 9:16 CREATE assumptions:</strong>{" "}
                          {currentJob.research.modelAssumptions.slice(0, 3).join(" · ")}
                          {currentJob.research.modelAssumptions.length > 3
                            ? ` · +${currentJob.research.modelAssumptions.length - 3} more CREATE assumptions`
                            : ""}
                        </p>
                      )}
                    {currentJob.semanticTruth &&
                      currentJob.semanticTruth.excludedConcepts.length > 0 && (
                        <p
                          data-testid="m811-create-excluded-concepts"
                          className="text-slate-500"
                        >
                          <strong>Valid 9:16 CREATE excludes:</strong>{" "}
                          {currentJob.semanticTruth.excludedConcepts.slice(0, 4).join(" · ")}
                        </p>
                      )}
                    <p data-testid="m811-create-scene-count" className="text-slate-500">
                      <strong>Valid 9:16 CREATE scenes:</strong> {currentJob.sceneCount}
                    </p>
                    {currentJob.skillRouting.length > 0 && (
                      <p
                        data-testid="m811-create-skill-routing"
                        className="text-slate-400"
                        title={`Valid 9:16 CREATE skill routing: ${currentJob.skillRouting
                          .slice(0, 6)
                          .map((s) => {
                            const skill =
                              formatCreateSkillIdLabel(s.selectedSkillId) ||
                              s.selectedSkillId;
                            const cap =
                              formatCreateCapabilityLabel(s.requiredCapability) ||
                              String(s.requiredCapability || "").trim();
                            return cap ? `${skill}: ${cap}` : skill;
                          })
                          .join(" · ")}`}
                      >
                        <strong>Valid 9:16 CREATE skills:</strong>{" "}
                        {currentJob.skillRouting
                          .slice(0, 4)
                          .map(
                            (s) =>
                              formatCreateSkillIdLabel(s.selectedSkillId) ||
                              s.selectedSkillId
                          )
                          .join(" · ")}
                        {currentJob.skillRouting.length > 4
                          ? ` · +${currentJob.skillRouting.length - 4} more CREATE skills`
                          : ""}
                      </p>
                    )}
                  </div>
                )}

                {currentJob.quality && (
                  <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-300">Valid 9:16 CREATE M8.8 Quality Gate & Audio</span>
                      <span className="rounded-full border border-emerald-600/40 bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        {formatCreateReleaseDecisionLabel(
                          currentJob.quality.releaseDecision
                        ) || currentJob.quality.releaseDecision}{" "}
                        · {currentJob.quality.overallScore}/100
                      </span>
                    </div>
                    <p
                      data-testid="m811-create-quality-counts"
                      className="text-slate-200"
                    >
                      <strong>Valid 9:16 CREATE evidence:</strong>{" "}
                      {Number.isFinite(currentJob.quality.evidenceCoverage)
                        ? `${(currentJob.quality.evidenceCoverage <= 1
                            ? currentJob.quality.evidenceCoverage * 100
                            : currentJob.quality.evidenceCoverage
                          ).toFixed(1)}%`
                        : "—"}{" "}
                      · <strong>CREATE critical failures:</strong>{" "}
                      {currentJob.quality.criticalFailureCount} ·{" "}
                      <strong>Valid 9:16 CREATE warnings:</strong> {currentJob.quality.warningCount} ·{" "}
                      <strong>CREATE self-repairs applied:</strong>{" "}
                      {currentJob.quality.repairsApplied}
                      {currentJob.quality.revalidated
                        ? " · CREATE revalidated after repair"
                        : ""}
                    </p>
                    {currentJob.quality.reportId && (
                      <p
                        data-testid="m811-create-quality-report-id"
                        className="font-mono text-[11px] text-slate-500"
                      >
                        Valid 9:16 CREATE quality report: {currentJob.quality.reportId}
                      </p>
                    )}
                    <p className="text-slate-400">
                      <strong>Valid 9:16 CREATE models:</strong>{" "}
                      {currentJob.modelsExecuted
                        .map((m) => {
                          const engine =
                            formatCreateModelEngineLabel(m.engine) || m.engine;
                          const model = String(m.modelId || "").trim();
                          return model
                            ? `${engine} · CREATE model ${model}`
                            : engine;
                        })
                        .join(", ") || "—"}
                    </p>
                    {(currentMusic || audioDegraded || currentJob.audioSubtitleStatus) && (
                      <div
                        data-testid="m811-create-result-audio"
                        className={
                          audioDegraded
                            ? "rounded-lg border border-amber-700/50 bg-amber-950/35 px-3 py-2 text-amber-200 space-y-1"
                            : "rounded-lg border border-indigo-800/50 bg-indigo-950/35 px-3 py-2 text-indigo-200 space-y-1"
                        }
                      >
                        <div>{activeAudioLabel || "Valid 9:16 CREATE audio pending"}</div>
                        {currentJob.audioSubtitleStatus && (
                          <p
                            data-testid="m811-create-audio-tracks"
                            className="text-[11px] opacity-90"
                          >
                            Valid 9:16 CREATE tracks:{" "}
                            {currentJob.audioSubtitleStatus.narrationTracks} CREATE
                            narration ·{" "}
                            {currentJob.audioSubtitleStatus.subtitleCues} CREATE
                            subtitle cues
                            {formatCreateAudioStatusLabel(
                              currentJob.audioSubtitleStatus.status
                            )
                              ? ` · ${formatCreateAudioStatusLabel(
                                  currentJob.audioSubtitleStatus.status
                                )}`
                              : ""}
                            {currentJob.audioSubtitleStatus.requestedAudioMode &&
                            currentJob.audioSubtitleStatus.audioMode &&
                            currentJob.audioSubtitleStatus.requestedAudioMode.toLowerCase() !==
                              currentJob.audioSubtitleStatus.audioMode.toLowerCase()
                              ? ` · CREATE requested ${
                                  formatCreateAudioModeLabel(
                                    currentJob.audioSubtitleStatus.requestedAudioMode
                                  ) || currentJob.audioSubtitleStatus.requestedAudioMode
                                } → CREATE got ${
                                  formatCreateAudioModeLabel(
                                    currentJob.audioSubtitleStatus.audioMode
                                  ) || currentJob.audioSubtitleStatus.audioMode
                                }`
                              : ""}
                          </p>
                        )}
                      </div>
                    )}
                    {currentJob.musicAttribution && (
                      <div
                        data-testid="m811-create-music-attribution"
                        className="rounded-lg border border-violet-800/50 bg-violet-950/25 px-3 py-2 text-xs text-violet-100 space-y-1"
                      >
                        <p>
                          <strong>Valid 9:16 CREATE music:</strong>{" "}
                          {currentJob.musicAttribution.title || "Untitled CREATE track"}
                          {currentJob.musicAttribution.author
                            ? ` · ${currentJob.musicAttribution.author}`
                            : ""}
                          {currentJob.musicAttribution.provider
                            ? ` · ${
                                formatCreateMusicProviderLabel(
                                  currentJob.musicAttribution.provider
                                ) || currentJob.musicAttribution.provider
                              }`
                            : ""}
                        </p>
                        <p className="text-violet-200/80">
                          Valid 9:16 CREATE license:{" "}
                          {formatCreateMusicLicenseLabel(
                            currentJob.musicAttribution.license
                          ) ||
                            currentJob.musicAttribution.license ||
                            "—"}
                          {currentJob.musicAttribution.licenseUrl ? (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                href={currentJob.musicAttribution.licenseUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-cyan-300 hover:underline"
                                aria-label="Open Valid 9:16 CREATE music license"
                              >
                                Valid 9:16 CREATE license link
                              </a>
                            </>
                          ) : null}
                          {currentJob.musicAttribution.sourceUrl ? (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                href={currentJob.musicAttribution.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-cyan-300 hover:underline"
                                aria-label="Open Valid 9:16 CREATE music source"
                              >
                                Valid 9:16 CREATE source
                              </a>
                            </>
                          ) : null}
                        </p>
                        {currentJob.musicAttribution.creditLine && (
                          <p
                            data-testid="m811-create-music-credit"
                            className="select-all text-[11px] text-violet-200/70"
                            title="Valid 9:16 CREATE music credit line (CREATE click to select / copy CREATE attribution)"
                          >
                            Valid 9:16 CREATE credit: {currentJob.musicAttribution.creditLine}
                          </p>
                        )}
                      </div>
                    )}
                    {currentJob.visualFrameQa && currentJob.visualFrameQa.status !== "SKIPPED" && (
                      <div
                        data-testid="m811-create-frame-qa"
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          currentJob.visualFrameQa.status === "PASSED"
                            ? "border-cyan-800/50 bg-cyan-950/30 text-cyan-200"
                            : "border-amber-700/50 bg-amber-950/30 text-amber-200"
                        }`}
                      >
                        <strong>
                          Valid 9:16 CREATE Frame QA (
                          {formatCreateQaStatusLabel(currentJob.visualFrameQa.status) ||
                            currentJob.visualFrameQa.status}
                          ):
                        </strong>{" "}
                        {currentJob.visualFrameQa.openingLuma !== null
                          ? `CREATE opening luma ${currentJob.visualFrameQa.openingLuma} · CREATE black-frame check passed`
                          : "CREATE opening luma unavailable"}
                        {currentJob.visualFrameQa.avgSceneDelta !== null
                          ? ` · CREATE scene delta ${currentJob.visualFrameQa.avgSceneDelta}`
                          : ""}
                        {currentJob.visualFrameQa.motionDelta !== null
                          ? ` · CREATE motion delta ${currentJob.visualFrameQa.motionDelta}`
                          : ""}
                      </div>
                    )}
                    {currentJob.tiktokIntegration?.distribution?.tiktokMetadata && (
                      <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/25 px-3 py-2.5 text-emerald-100 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                            Caption TikTok & hashtag — sẵn sàng đăng
                          </span>
                          <button
                            type="button"
                            data-testid="m811-copy-caption"
                            onClick={() => void copyCaption(
                              `${currentJob.tiktokIntegration!.distribution!.tiktokMetadata!.description}\n${currentJob.tiktokIntegration!.distribution!.tiktokMetadata!.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}${currentJob.musicAttribution?.creditLine ? `\n${currentJob.musicAttribution.creditLine}` : ""}`
                            )}
                            className="rounded-full border border-emerald-700/70 bg-emerald-950/60 px-3 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60"
                          >
                            {captionCopied ? "Đã copy ✓" : "Copy caption"}
                          </button>
                        </div>
                        <pre className="select-all whitespace-pre-wrap font-sans text-xs text-slate-100 leading-relaxed">
                          {`${currentJob.tiktokIntegration.distribution.tiktokMetadata.description}\n${currentJob.tiktokIntegration.distribution.tiktokMetadata.hashtags
                            .map((h) => (h.startsWith("#") ? h : `#${h}`))
                            .join(" ")}${currentJob.musicAttribution?.creditLine ? `\n${currentJob.musicAttribution.creditLine}` : ""}`}
                        </pre>
                      </div>
                    )}
                    {currentJob.performance && (
                      <div
                        data-testid="m811-create-performance"
                        className="space-y-1 text-slate-500"
                      >
                        <p>
                          Valid 9:16 CREATE completed in{" "}
                          {Number.isFinite(currentJob.performance.totalDurationMs)
                            ? `${(currentJob.performance.totalDurationMs / 1000).toFixed(2)}s`
                            : "—"}{" "}
                          · CREATE memory RSS {currentJob.performance.memoryRssMb} MB
                          {typeof currentJob.performance.heapUsedMb === "number"
                            ? ` · CREATE JS heap ${currentJob.performance.heapUsedMb} MB`
                            : ""}{" "}
                          · Valid 9:16 CREATE paid API calls:{" "}
                          {currentJob.performance.externalPaidApiCalls}
                          {typeof currentJob.performance.estimatedPaidCostUsd === "number"
                            ? ` · CREATE ~$${currentJob.performance.estimatedPaidCostUsd.toFixed(2)}`
                            : currentJob.performance.externalPaidApiCalls === 0
                              ? " · CREATE $0"
                              : ""}
                        </p>
                        <p className="text-[11px] text-slate-500/90">
                          Valid 9:16 CREATE policy:{" "}
                          {formatCreateProviderPolicyLabel(
                            currentJob.performance.providerPolicy
                          ) || currentJob.performance.providerPolicy}
                        </p>
                        {currentJob.performance.stageDurationsMs &&
                          Object.keys(currentJob.performance.stageDurationsMs).length > 0 && (
                            <p
                              data-testid="m811-create-stage-durations"
                              className="font-mono text-[11px] text-slate-500"
                            >
                              Valid 9:16 CREATE stages:{" "}
                              {Object.entries(currentJob.performance.stageDurationsMs)
                                .sort((a, b) => b[1] - a[1])
                                .slice(0, 4)
                                .map(([stage, ms]) => {
                                  const label =
                                    formatCreatePipelineStageLabel(stage) || stage;
                                  return `${label} ${(Number(ms) / 1000).toFixed(1)}s`;
                                })
                                .join(" · ")}
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                )}


                {currentJob.agentExecution && (
                  <div
                    data-testid="m811-create-agent-execution"
                    className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sky-300">Valid 9:16 CREATE agent execution</span>
                      <span
                        data-testid="m811-create-agent-catalog"
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          currentJob.agentExecution.allCatalogAgentsExecuted
                            ? "border-emerald-600/40 bg-emerald-950/70 text-emerald-300"
                            : "border-amber-600/40 bg-amber-950/70 text-amber-200"
                        }`}
                      >
                        {currentJob.agentExecution.allCatalogAgentsExecuted
                          ? "CREATE full agent catalog"
                          : "CREATE partial agent catalog"}
                      </span>
                    </div>
                    <p className="text-slate-200">
                      Valid 9:16 CREATE agents: {currentJob.agentExecution.succeededCount}/
                      {currentJob.agentExecution.executedCount} CREATE succeeded ·{" "}
                      CREATE agents executed {currentJob.agentExecution.executedCount}/
                      {currentJob.agentExecution.totalCatalogAgents}
                      {typeof currentJob.agentExecution.storyboardSceneCount === "number"
                        ? ` · ${currentJob.agentExecution.storyboardSceneCount} CREATE storyboard scenes`
                        : ""}
                    </p>
                    {currentJob.agentExecution.executedCount -
                      currentJob.agentExecution.succeededCount >
                      0 && (
                      <p
                        data-testid="m811-create-agent-failed-count"
                        className="text-amber-200/90"
                      >
                        Valid 9:16 CREATE agent failures:{" "}
                        {currentJob.agentExecution.executedCount -
                          currentJob.agentExecution.succeededCount}{" "}
                        of {currentJob.agentExecution.executedCount} CREATE agents
                      </p>
                    )}
                    {currentJob.agentExecution.logicAudit && (
                      <p
                        data-testid="m811-create-agent-logic-audit"
                        className={
                          currentJob.agentExecution.logicAudit.passed
                            ? "text-emerald-300/90"
                            : "text-amber-200/90"
                        }
                      >
                        Valid 9:16 CREATE logic audit:{" "}
                        {currentJob.agentExecution.logicAudit.passedCount}/
                        {currentJob.agentExecution.logicAudit.totalChecks}{" "}
                        CREATE checks
                        {currentJob.agentExecution.logicAudit.passed
                          ? " CREATE passed"
                          : " — CREATE needs review"}
                      </p>
                    )}
                    {currentJob.agentExecution.scriptPreview?.hook && (
                      <p
                        data-testid="m811-create-agent-script-hook"
                        className="text-slate-400"
                      >
                        Valid 9:16 CREATE script hook:{" "}
                        <span className="text-slate-200">
                          {currentJob.agentExecution.scriptPreview.hook}
                        </span>
                        {currentJob.agentExecution.scriptPreview.language
                          ? ` · ${
                              formatCreateLanguageLabel(
                                currentJob.agentExecution.scriptPreview.language
                              ) || currentJob.agentExecution.scriptPreview.language
                            }`
                          : ""}
                      </p>
                    )}
                    {currentJob.agentExecution.scriptPreview?.cta && (
                      <p
                        data-testid="m811-create-agent-script-cta"
                        className="text-slate-400"
                      >
                        Valid 9:16 CREATE script CTA:{" "}
                        <span className="text-slate-200">
                          {currentJob.agentExecution.scriptPreview.cta}
                        </span>
                      </p>
                    )}
                    {currentJob.agentExecution.scriptPreview?.body && (
                      <p
                        data-testid="m811-create-agent-script-body"
                        className="text-slate-500 leading-relaxed"
                      >
                        <strong className="text-slate-400">Valid 9:16 CREATE script body:</strong>{" "}
                        {currentJob.agentExecution.scriptPreview.body.length > 180
                          ? `${currentJob.agentExecution.scriptPreview.body.slice(0, 180)}…`
                          : currentJob.agentExecution.scriptPreview.body}
                      </p>
                    )}
                    {currentJob.agentExecution.growthMetadata && (
                      <div
                        data-testid="m811-create-agent-growth"
                        className="rounded-lg border border-sky-800/40 bg-sky-950/25 px-3 py-2 space-y-1 text-sky-100"
                      >
                        {currentJob.agentExecution.growthMetadata.title && (
                          <p>
                            <strong>Valid 9:16 CREATE growth title:</strong>{" "}
                            {currentJob.agentExecution.growthMetadata.title}
                          </p>
                        )}
                        {currentJob.agentExecution.growthMetadata.description && (
                          <p
                            data-testid="m811-create-agent-growth-description"
                            className="text-[11px] text-sky-200/80 leading-relaxed"
                          >
                            Valid 9:16 CREATE growth description:{" "}
                            {currentJob.agentExecution.growthMetadata.description.length > 160
                              ? `${currentJob.agentExecution.growthMetadata.description.slice(0, 160)}…`
                              : currentJob.agentExecution.growthMetadata.description}
                          </p>
                        )}
                        {currentJob.agentExecution.growthMetadata.hashtags?.length > 0 && (
                          <p
                            data-testid="m811-create-agent-hashtags"
                            className="select-all text-[11px] text-sky-200/85"
                          >
                            Valid 9:16 CREATE growth hashtags:{" "}
                            {currentJob.agentExecution.growthMetadata.hashtags
                              .map((h) => (h.startsWith("#") ? h : `#${h}`))
                              .join(" ")}
                          </p>
                        )}
                      </div>
                    )}
                    {currentJob.agentExecution.workflowId && (
                      <p className="font-mono text-[11px] text-slate-500">
                        Valid 9:16 CREATE workflow: {currentJob.agentExecution.workflowId}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Verification, Grok Vision QA & TikTok Auto-Publish Status Strip */}
              <div
                data-testid="m811-verification-publish-strip"
                className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs"
              >
                {/* 1. Unified Content Verifier */}
                <div
                  data-testid="m811-unified-verifier-card"
                  className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-200">Valid 9:16 CREATE Content Verifier</span>
                    {currentJob.unifiedVerification ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          currentJob.unifiedVerification.status === "PASS"
                            ? "border-emerald-600/50 bg-emerald-950/60 text-emerald-300"
                            : currentJob.unifiedVerification.status === "WARN"
                              ? "border-amber-600/50 bg-amber-950/60 text-amber-300"
                              : "border-rose-600/50 bg-rose-950/60 text-rose-300"
                        }`}
                      >
                        {formatCreateQaStatusLabel(currentJob.unifiedVerification.status) ||
                          currentJob.unifiedVerification.status}
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                        Valid 9:16 CREATE verifier · Not available
                      </span>
                    )}
                  </div>
                  {currentJob.unifiedVerification ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                            currentJob.unifiedVerification.shouldAutoPublishToTikTok
                              ? "border-emerald-700/50 bg-emerald-950/40 text-emerald-300"
                              : "border-rose-700/50 bg-rose-950/40 text-rose-300"
                          }`}
                        >
                          Valid 9:16 CREATE TikTok Auto-Publish:{" "}
                          {currentJob.unifiedVerification.shouldAutoPublishToTikTok
                            ? "CREATE allowed"
                            : "CREATE blocked"}
                        </span>
                        <span
                          data-testid="m811-create-verifier-severity-counts"
                          className="font-mono text-[10px] text-slate-400"
                          title="Valid 9:16 CREATE verifier issue severity counts (CREATE High / CREATE Medium / CREATE Low) from unified verification"
                        >
                          CREATE High {currentJob.unifiedVerification.highCount} · CREATE
                          Medium {currentJob.unifiedVerification.mediumCount} · CREATE Low{" "}
                          {currentJob.unifiedVerification.lowCount}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        <strong className="text-slate-300">Valid 9:16 CREATE verifier:</strong>{" "}
                        {currentJob.unifiedVerification.summary}
                      </p>
                      {currentJob.unifiedVerification.issues?.length > 0 && (
                        <ul
                          data-testid="m811-create-verifier-issues"
                          className="space-y-1 text-[11px] text-slate-400"
                        >
                          {currentJob.unifiedVerification.issues.slice(0, 2).map((issue, idx) => (
                            <li key={`uv-issue-${idx}`} className="flex gap-1.5">
                              <span
                                className={
                                  issue.severity === "High"
                                    ? "shrink-0 text-rose-300"
                                    : issue.severity === "Medium"
                                      ? "shrink-0 text-amber-300"
                                      : "shrink-0 text-slate-400"
                                }
                              >
                                CREATE {issue.severity}
                              </span>
                              <span>
                                {issue.layer
                                  ? `${formatCreateVerifierLayerLabel(issue.layer) || issue.layer}: `
                                  : ""}
                                {issue.message}
                                {issue.autoRepairable ? " · CREATE auto-repairable" : ""}
                              </span>
                            </li>
                          ))}
                          {currentJob.unifiedVerification.issues.length > 2 && (
                            <li className="text-slate-500">
                              +{currentJob.unifiedVerification.issues.length - 2} more Valid 9:16 CREATE
                              verifier issues
                            </li>
                          )}
                        </ul>
                      )}
                      {currentJob.unifiedVerification.layersRun?.length > 0 && (
                        <p
                          data-testid="m811-create-verifier-layers"
                          className="font-mono text-[10px] text-slate-500"
                        >
                          Valid 9:16 CREATE layers:{" "}
                          {currentJob.unifiedVerification.layersRun
                            .map(
                              (layer) =>
                                formatCreateVerifierLayerLabel(layer) || layer
                            )
                            .join(" · ")}
                        </p>
                      )}
                      {currentJob.unifiedVerification.checkedAt && (
                        <p
                          data-testid="m811-create-verifier-checked-at"
                          className="font-mono text-[10px] text-slate-600"
                        >
                          Valid 9:16 CREATE verifier checked:{" "}
                          {formatIso(currentJob.unifiedVerification.checkedAt)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Valid 9:16 CREATE verification report unavailable for this historical job.
                    </p>
                  )}
                </div>

                {/* 2. Vision QA (Grok/xAI paid OFF by default) */}
                <div
                  data-testid="m811-grok-vision-qa-card"
                  className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-200">Valid 9:16 CREATE Vision QA</span>
                    {currentJob.grokVisionQa ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          currentJob.grokVisionQa.status === "PASSED"
                            ? "border-emerald-600/50 bg-emerald-950/60 text-emerald-300"
                            : currentJob.grokVisionQa.status === "WARN"
                              ? "border-amber-600/50 bg-amber-950/60 text-amber-300"
                              : currentJob.grokVisionQa.status === "BLOCKED"
                                ? "border-rose-600/50 bg-rose-950/60 text-rose-300"
                                : "border-slate-700 bg-slate-900 text-slate-300"
                        }`}
                      >
                        {formatCreateQaStatusLabel(currentJob.grokVisionQa.status) ||
                          currentJob.grokVisionQa.status}
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                        Valid 9:16 CREATE Vision QA · Skipped
                      </span>
                    )}
                  </div>
                  {currentJob.grokVisionQa ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded-md border border-cyan-700/50 bg-cyan-950/40 px-2 py-0.5 font-mono text-cyan-200">
                          {currentJob.grokVisionQa.model}
                        </span>
                        {currentJob.grokVisionQa.provider && (
                          <span
                            data-testid="m811-create-vision-provider"
                            className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 font-mono text-slate-300"
                          >
                            Valid 9:16 CREATE provider:{" "}
                            {formatCreateModelEngineLabel(
                              currentJob.grokVisionQa.provider
                            ) || currentJob.grokVisionQa.provider}
                          </span>
                        )}
                        <span className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 font-mono text-slate-300">
                          {currentJob.grokVisionQa.findings.length} Valid 9:16 CREATE finding
                          {currentJob.grokVisionQa.findings.length === 1 ? "" : "s"}
                          {currentJob.grokVisionQa.findings.length > 0
                            ? ` (CREATE High ${currentJob.grokVisionQa.highCount} · CREATE Medium ${currentJob.grokVisionQa.mediumCount} · CREATE Low ${currentJob.grokVisionQa.lowCount})`
                            : ""}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        <strong className="text-slate-300">Valid 9:16 CREATE Vision QA:</strong>{" "}
                        {currentJob.grokVisionQa.reviewerSummary ||
                          "returned no summary."}
                      </p>
                      {currentJob.grokVisionQa.findings?.length > 0 && (
                        <ul
                          data-testid="m811-create-vision-findings"
                          className="space-y-1 text-[11px] text-slate-400"
                        >
                          {currentJob.grokVisionQa.findings.slice(0, 2).map((finding, idx) => (
                            <li key={`vq-finding-${idx}`} className="flex gap-1.5">
                              <span
                                className={
                                  finding.severity === "High"
                                    ? "shrink-0 text-rose-300"
                                    : finding.severity === "Medium"
                                      ? "shrink-0 text-amber-300"
                                      : "shrink-0 text-slate-400"
                                }
                              >
                                CREATE {finding.severity}
                              </span>
                              <span>
                                {finding.category
                                  ? `${
                                      formatCreateVisionFindingCategoryLabel(
                                        finding.category
                                      ) || finding.category
                                    }: `
                                  : ""}
                                {finding.finding}
                                {finding.location ? ` · ${finding.location}` : ""}
                              </span>
                            </li>
                          ))}
                          {currentJob.grokVisionQa.findings.length > 2 && (
                            <li className="text-slate-500">
                              +{currentJob.grokVisionQa.findings.length - 2} more Valid 9:16 CREATE
                              Vision QA findings
                            </li>
                          )}
                        </ul>
                      )}
                      {currentJob.grokVisionQa.framesReviewed?.length > 0 && (
                        <p
                          data-testid="m811-create-vision-frames"
                          className="font-mono text-[10px] text-slate-500"
                        >
                          Valid 9:16 CREATE frames reviewed:{" "}
                          {currentJob.grokVisionQa.framesReviewed.length}
                        </p>
                      )}
                      {currentJob.grokVisionQa.error && (
                        <p
                          data-testid="m811-create-vision-error"
                          className="text-[11px] text-amber-200/90"
                        >
                          Valid 9:16 CREATE Vision QA error: {currentJob.grokVisionQa.error}
                        </p>
                      )}
                      {currentJob.grokVisionQa.checkedAt && (
                        <p
                          data-testid="m811-create-vision-checked-at"
                          className="font-mono text-[10px] text-slate-600"
                        >
                          Valid 9:16 CREATE Vision QA checked:{" "}
                          {formatIso(currentJob.grokVisionQa.checkedAt)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Paid Grok/xAI Vision is off by default for Valid 9:16 CREATE (CREATE cost control · $0 paid
                      Vision). Free local CREATE layout QA still runs.
                    </p>
                  )}
                </div>

                {/* 3. TikTok Auto-Publish */}
                <div
                  data-testid="m811-tiktok-autopublish-card"
                  className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-200">Valid 9:16 CREATE TikTok Publish</span>
                    {currentJob.tiktokAutoPublish?.published ? (
                      <span className="rounded-full border border-emerald-600/50 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Valid 9:16 CREATE TikTok · Published
                      </span>
                    ) : currentJob.tiktokAutoPublish?.enabled ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          currentJob.tiktokAutoPublish.attempted
                            ? "border-rose-600/50 bg-rose-950/60 text-rose-300"
                            : "border-amber-600/50 bg-amber-950/60 text-amber-300"
                        }`}
                      >
                        {currentJob.tiktokAutoPublish.attempted
                          ? "Valid 9:16 CREATE TikTok · Failed"
                          : "Valid 9:16 CREATE TikTok · Skipped"}
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                        Valid 9:16 CREATE TikTok · Disabled
                      </span>
                    )}
                  </div>
                  {currentJob.tiktokAutoPublish?.published ? (
                    <div className="space-y-1 text-slate-300">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded-md border border-emerald-700/50 bg-emerald-950/40 px-2 py-0.5 font-mono text-emerald-200">
                          Valid 9:16 CREATE TikTok ID:{" "}
                          {currentJob.tiktokAutoPublish.publishId ?? "—"}
                        </span>
                        <span className="rounded-md border border-cyan-700/50 bg-cyan-950/40 px-2 py-0.5 text-cyan-200">
                          Valid 9:16 CREATE TikTok cover:{" "}
                          {currentJob.tiktokAutoPublish.coverApplied
                            ? "CREATE cover applied"
                            : "CREATE original MP4 frame"}
                        </span>
                      </div>
                      <p
                        data-testid="m811-create-tiktok-privacy"
                        className="text-[11px] text-slate-400"
                      >
                        Valid 9:16 CREATE privacy:{" "}
                        {formatCreateTikTokPrivacyLabel(
                          currentJob.tiktokAutoPublish.privacyLevel
                        ) || currentJob.tiktokAutoPublish.privacyLevel}
                        {currentJob.tiktokAutoPublish.url ? (
                          <>
                            {" "}
                            ·{" "}
                            <a
                              href={currentJob.tiktokAutoPublish.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-cyan-400 hover:underline"
                              aria-label="Open published Valid 9:16 CREATE TikTok post"
                              title="Open published Valid 9:16 CREATE TikTok post (external)"
                            >
                              View Valid 9:16 CREATE post
                            </a>
                          </>
                        ) : null}
                      </p>
                    </div>
                  ) : currentJob.tiktokAutoPublish?.enabled ? (
                    <p className="text-amber-200/90 leading-relaxed">
                      {currentJob.tiktokAutoPublish.error ||
                        "Valid 9:16 CREATE TikTok publish skipped before upload."}
                    </p>
                  ) : (
                    <p className="text-slate-500">
                      {currentJob.tiktokAutoPublish?.error ||
                        "Valid 9:16 CREATE TikTok auto-publish is off on this CREATE host."}                    </p>
                  )}
                  {currentJob.tiktokAutoPublish?.checkedAt && (
                    <p
                      data-testid="m811-create-tiktok-checked-at"
                      className="font-mono text-[10px] text-slate-600"
                    >
                      Valid 9:16 CREATE TikTok publish checked:{" "}
                      {formatIso(currentJob.tiktokAutoPublish.checkedAt)}
                      {currentJob.tiktokAutoPublish.attempted
                        ? " · CREATE upload attempted"
                        : " · CREATE upload not attempted"}
                    </p>
                  )}
                </div>
              </div>

              {/* Embedded Valid MP4 Preview */}
              {videoArtifact && (
                <div className="rounded-xl border border-slate-800/90 bg-black/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        Valid 9:16 CREATE MP4 ({videoArtifact.fileName})
                      </span>
                      <span
                        data-testid="m811-create-preview-brand"
                        className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200"
                        title="MathBits Valid 9:16 CREATE brand on this preview — Valid CREATE MP4 only (INVALID CREATE artifacts never stream here)"
                      >
                        Brand: MathBits Valid 9:16 CREATE
                      </span>
                      <span
                        data-testid="m811-video-meta"
                        className="font-mono text-slate-400"
                        title={[
                          `Valid 9:16 CREATE MP4 sha256:${videoArtifact.sha256.slice(0, 16)}`,
                          formatCreateValidationStatusLabel(videoArtifact.validationStatus) ||
                            videoArtifact.validationStatus,
                          typeof videoArtifact.mediaDetails?.frameDecoded === "boolean"
                            ? videoArtifact.mediaDetails.frameDecoded
                              ? "CREATE frame decoded"
                              : "CREATE frame not decoded"
                            : null,
                          formatCreateAudioModeLabel(videoArtifact.mediaDetails?.audioMode)
                            ? `CREATE audio ${formatCreateAudioModeLabel(videoArtifact.mediaDetails?.audioMode)}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      >
                        {videoArtifact.mediaDetails?.width}×{videoArtifact.mediaDetails?.height} ·{" "}
                        {videoArtifact.mediaDetails?.fps ? `${videoArtifact.mediaDetails.fps} FPS · ` : ""}
                        {videoArtifact.mediaDetails?.durationSec}s ·{" "}
                        {[
                          formatCreateCodecLabel(videoArtifact.mediaDetails?.videoCodec) ||
                            videoArtifact.mediaDetails?.videoCodec,
                          formatCreateCodecLabel(videoArtifact.mediaDetails?.audioCodec) ||
                            videoArtifact.mediaDetails?.audioCodec,
                        ]
                          .filter(Boolean)
                          .join(" / ") || "CREATE codecs unavailable"}{" "}
                        · {formatBytes(videoArtifact.bytes)}
                        {typeof videoArtifact.mediaDetails?.voiceUsed === "boolean"
                          ? videoArtifact.mediaDetails.voiceUsed
                            ? " · CREATE voice track"
                            : " · CREATE no voice track"
                          : ""}
                        {typeof videoArtifact.mediaDetails?.frameDecoded === "boolean"
                          ? videoArtifact.mediaDetails.frameDecoded
                            ? " · CREATE frame decoded"
                            : " · CREATE frame not decoded"
                          : ""}
                        {formatCreateAudioModeLabel(videoArtifact.mediaDetails?.audioMode)
                          ? ` · ${formatCreateAudioModeLabel(videoArtifact.mediaDetails?.audioMode)}`
                          : ""}
                        {" · "}
                        CREATE sha256:{videoArtifact.sha256.slice(0, 12)}
                        {" · "}
                        {formatCreateValidationStatusLabel(videoArtifact.validationStatus) ||
                          videoArtifact.validationStatus}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(videoArtifact.artifactId)}`}
                        download={videoArtifact.fileName}
                        aria-label="Download Valid 9:16 CREATE MP4"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 transition"
                      >
                        Download Valid 9:16 CREATE MP4
                      </a>
                      {coverArt && (
                        <a
                          href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(coverArt.artifactId)}`}
                          download={coverArt.fileName}
                          aria-label="Download Valid 9:16 CREATE cover PNG"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 transition"
                        >
                          Download Valid 9:16 CREATE Cover
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center gap-5 pt-1">
                    <div className="w-full max-w-[300px] aspect-[9/16] overflow-hidden rounded-xl border border-slate-800 bg-black shadow-lg">
                      <video
                        data-testid="m811-video-player"
                        controls
                        playsInline
                        preload="metadata"
                        aria-label="Valid 9:16 CREATE preview"
                        title="Valid 9:16 CREATE job preview — streams Valid CREATE MP4 artifacts only (INVALID CREATE never play here)"
                        className="h-full w-full object-cover"
                        src={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/video`}
                      />
                    </div>
                    {coverArt && (
                      <div
                        data-testid="m811-cover-preview"
                        className="flex flex-col items-center gap-2 w-full max-w-[200px] shrink-0"
                      >
                        <a
                          href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(coverArt.artifactId)}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Open Valid 9:16 CREATE cover PNG"
                          title="Open Valid 9:16 CREATE TikTok cover (Valid CREATE cover.png artifact only)"
                          className="group block w-full aspect-[9/16] overflow-hidden rounded-xl border border-emerald-500/35 bg-slate-950 shadow-lg hover:border-emerald-400/70 transition"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(coverArt.artifactId)}`}
                            alt="Valid 9:16 CREATE TikTok cover (cover.png)"
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                          />
                        </a>
                        <div className="text-center space-y-0.5">
                          <div className="text-xs font-medium text-emerald-200">
                            Valid 9:16 CREATE TikTok cover (cover.png)
                          </div>
                          <div
                            data-testid="m811-cover-meta"
                            className="font-mono text-[10px] text-slate-400"
                            title={`Valid 9:16 CREATE cover sha256:${coverArt.sha256.slice(0, 12)} · Valid CREATE artifact only`}
                          >
                            9:16 · {formatBytes(coverArt.bytes)}
                            {coverArt.mediaDetails?.width && coverArt.mediaDetails?.height
                              ? ` · ${coverArt.mediaDetails.width}×${coverArt.mediaDetails.height}`
                              : ""}
                            {" · "}
                            CREATE sha256:{coverArt.sha256.slice(0, 12)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Output Folder Path Hint */}
              <div
                data-testid="m811-output-folder"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/50 px-4 py-2.5 text-xs"
              >
                <span className="text-slate-400">
                  Valid 9:16 CREATE output
                  {videoArtifact
                    ? ` · ${
                        formatCreateValidationStatusLabel(videoArtifact.validationStatus) ||
                        videoArtifact.validationStatus
                      } MP4`
                    : currentJob.artifacts.length > 0
                      ? ` · ${currentJob.artifacts.length} artifacts`
                      : ""}
                </span>
                <code
                  data-testid="m811-output-path"
                  className="font-mono text-cyan-300 break-all"
                  title={
                    videoArtifact
                      ? `Valid 9:16 CREATE job ${currentJob.jobId} · CREATE sha256:${videoArtifact.sha256.slice(0, 12)}`
                      : `Valid 9:16 CREATE job ${currentJob.jobId}`
                  }
                >
                  server/data/m811_autonomous/artifacts/{currentJob.jobId}/
                </code>
              </div>

              {/* Stored Validated Artifacts (read-only informational links — zero extra creation buttons) */}
              {currentJob.artifacts.length > 0 && (
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">
                    Valid 9:16 CREATE Valid artifacts ({currentJob.artifacts.length})
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {currentJob.artifacts.map((art) => (
                      <li
                        key={art.artifactId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                      >
                        <div>
                          <span className="font-medium text-slate-100">{art.fileName}</span>{" "}
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                              art.validationStatus === "VALID"
                                ? "border-emerald-700/50 bg-emerald-950/40 text-emerald-300"
                                : "border-rose-700/50 bg-rose-950/40 text-rose-300"
                            }`}
                            title={
                              art.validationStatus === "VALID"
                                ? "Valid 9:16 CREATE artifact passed validation — downloadable"
                                : "Valid 9:16 CREATE artifact failed validation — not downloadable"
                            }
                          >
                            {formatCreateValidationStatusLabel(art.validationStatus) ||
                              art.validationStatus}
                          </span>{" "}
                          <span className="text-slate-500">
                            (
                            {formatCreateArtifactKindLabel(art.kind) || art.kind}
                            {art.mimeType
                              ? ` · ${
                                  formatCreateMimeTypeLabel(art.mimeType) || art.mimeType
                                }`
                              : ""}{" "}
                            · {formatBytes(art.bytes)} · CREATE sha256:{art.sha256.slice(0, 12)})
                          </span>
                        </div>
                        {art.validationStatus === "VALID" ? (
                          <a
                            href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(art.artifactId)}`}
                            className="text-cyan-400 hover:underline"
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open Valid 9:16 CREATE artifact ${art.fileName}`}
                            title={`Open Valid 9:16 CREATE artifact ${art.fileName} (Valid CREATE only)`}
                          >
                            Open Valid 9:16 CREATE artifact
                          </a>
                        ) : (
                          <span
                            data-testid="m811-artifact-invalid"
                            className="text-[11px] text-rose-300/80"
                            title="Valid 9:16 CREATE downloads require validationStatus=VALID — INVALID CREATE artifacts stay blocked"
                          >
                            Valid 9:16 CREATE{" "}
                            {formatCreateValidationStatusLabel("INVALID") ||
                              "Invalid CREATE — not downloadable"}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Video Gallery & Valid 9:16 CREATE History — collapsible <details> (closed by default, zero extra <button> elements) */}
      <section
        data-testid="m811-history"
        className="ku-card rounded-2xl p-6"
      >
        <details data-testid="m811-history-details" className="group">
          <summary className="flex flex-wrap items-center justify-between gap-3 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-300 group-hover:text-white transition">
                Recent Valid 9:16 CREATE · Video Gallery
              </h2>
              <p className="text-xs text-slate-500">
                Recent Valid 9:16 CREATE jobs with inline MP4 preview, format + audio labels, and Valid-only downloads.
              </p>
              {statusData && (
                <p
                  data-testid="m811-history-summary-totals"
                  className="pt-1 text-[11px] font-mono text-slate-500"
                >
                  Valid 9:16 CREATE lifetime · CREATE completed {statusData.totalCompleted} · CREATE
                  failed {statusData.totalFailed} · CREATE cancelled{" "}
                  {statusData.totalCancelled ?? 0}
                  {" · CREATE total "}
                  {statusData.totalJobs}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <span
                data-testid="m811-create-gallery-recent-count"
                className="rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs font-mono text-slate-400"
                title="Valid 9:16 CREATE gallery shows recentHistory only — lifetime totals are the counters above"
              >
                {`Valid 9:16 CREATE gallery · ${statusData?.recentHistory.length ?? 0} CREATE recent (not CREATE lifetime total)`}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800/90 bg-slate-900/70 px-3 py-1 text-xs text-slate-300 group-hover:border-cyan-500/40 group-hover:text-cyan-200 transition">
                <span>View recent Valid 9:16 CREATE gallery</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-200 group-open:rotate-180"
                >
                  ▾
                </span>
              </span>
            </div>
          </summary>

          <div className="mt-4 border-t border-slate-800/80 pt-4">
            {loadingStatus ? (
              <div
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
                aria-busy="true"
                aria-label="Loading Valid 9:16 CREATE history"
                data-testid="m811-history-loading"
              >
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 space-y-3 animate-pulse"
                  >
                    <div className="h-4 w-2/3 rounded bg-slate-800" />
                    <div className="h-36 rounded-lg bg-slate-800/70" />
                    <div className="h-3 w-1/2 rounded bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : !statusData || statusData.recentHistory.length === 0 ? (
              <div
                data-testid="m811-history-empty"
                className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-8 text-center space-y-1.5"
              >
                <p className="text-sm font-medium text-slate-300">No Valid 9:16 CREATE jobs yet</p>
                <p className="text-xs text-slate-500">
                  Press CREATE or C above to pick a Valid 9:16 CREATE topic, research and verify
                  facts, then produce a Valid 9:16 CREATE MP4 (CREATE Voice + Music by default).
                </p>
                {statusData?.createDefaults && (
                  <p
                    data-testid="m811-history-empty-defaults"
                    className="pt-1 text-[11px] text-slate-500"
                  >
                    {statusData.createDefaults.preferViralFormats !== false
                      ? formatCreateViralPoolLabel({
                          viralTopicsCount: statusData.createDefaults.viralTopicsCount,
                          viralRemainingTopicsCount:
                            statusData.createDefaults.viralRemainingTopicsCount,
                          viralPoolMode: statusData.createDefaults.viralPoolMode,
                        })
                      : "Valid 9:16 CREATE curated pool off"}
                    {" · "}
                    {`CREATE default ${
                      formatCreateAudioModeLabel(
                        statusData.createDefaults.defaultAudioMode
                      ) || statusData.createDefaults.defaultAudioMode
                    }`}
                  </p>
                )}
              </div>
            ) : (
              <div
                data-testid="m811-history-gallery"
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {statusData.recentHistory.map((item) => {
                  const itemVideo = getValidVideoArtifact(item);
                  const itemCover = getValidCoverArtifact(item);
                  const music = getMusicDisplay(item, itemVideo);
                  const itemAudioLabel = formatCreateAudioLabel({
                    audioMode:
                      item.audioSubtitleStatus?.audioMode ||
                      itemVideo?.mediaDetails?.audioMode,
                    voiceUsed:
                      item.audioSubtitleStatus?.voiceUsed ??
                      itemVideo?.mediaDetails?.voiceUsed,
                    trackTitle: music.title,
                    provider: music.provider,
                    status: item.audioSubtitleStatus?.status,
                    requestedAudioMode: item.audioSubtitleStatus?.requestedAudioMode,
                  });
                  const itemAudioDegraded =
                    item.audioSubtitleStatus?.status === "DEGRADED_OPTIONAL_AUDIO" ||
                    /Voice fallback/i.test(itemAudioLabel);
                  return (
                    <article
                      key={item.jobId}
                      className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-4 flex flex-col justify-between gap-3 hover:border-slate-700 transition"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-sm font-semibold text-white leading-snug">
                              {item.topicSelection?.selectedTopic ?? "Valid 9:16 CREATE Run"}
                            </h3>
                            <button
                              type="button"
                              data-testid="m811-history-open"
                              onClick={() => void openHistoryJob(item.jobId)}
                              className="rounded-full border border-cyan-700/70 bg-cyan-950/50 px-3 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/60"
                            >
                              Mở lại xem MP4 / cover / caption / QA
                            </button>
                            {item.state === "FAILED" && (
                              <button
                                type="button"
                                data-testid="m811-history-retry"
                                disabled={jobActionBusy !== null}
                                onClick={() => void runJobAction("retry", item.jobId)}
                                className="ml-2 rounded-full border border-amber-700/70 bg-amber-950/50 px-3 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/60 disabled:opacity-50"
                              >
                                Thử lại
                              </button>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {item.topicSelection?.domain && (
                                <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                                  {formatCreateDomainLabel(item.topicSelection.domain) ||
                                    item.topicSelection.domain}
                                </span>
                              )}
                              {item.semanticTruth?.subdomain && (
                                <span
                                  data-testid="m811-history-subdomain"
                                  className="rounded-full border border-cyan-700/40 bg-cyan-950/40 px-2 py-0.5 text-cyan-200/90"
                                  title="Valid 9:16 CREATE semantic subdomain for this gallery job (finer than domain)"
                                >
                                  {formatCreateDomainLabel(item.semanticTruth.subdomain) ||
                                    item.semanticTruth.subdomain}
                                </span>
                              )}
                              {formatCreateContentFormatLabel(item.topicSelection?.contentFormat) && (
                                <span className="rounded-full border border-violet-700/60 bg-violet-950/40 px-2 py-0.5 text-violet-200">
                                  {formatCreateContentFormatLabel(item.topicSelection?.contentFormat)}
                                </span>
                              )}
                              {formatCreateTopicSourceLabel(
                                item.topicSelection?.sourcePriorityUsed,
                              ) && (
                                <span
                                  data-testid="m811-history-topic-source"
                                  className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                                  title={
                                    item.topicSelection?.sourcePriorityUsed
                                      ? `Valid 9:16 CREATE topic source: ${item.topicSelection.sourcePriorityUsed}`
                                      : "Valid 9:16 CREATE topic source"
                                  }
                                >
                                  {formatCreateTopicSourceLabel(
                                    item.topicSelection?.sourcePriorityUsed,
                                  )}
                                </span>
                              )}
                              {item.topicSelection?.rotationUsed && (
                                <span
                                  data-testid="m811-history-rotation-pill"
                                  className="rounded-full border border-amber-700/60 bg-amber-950/40 px-2 py-0.5 text-amber-200"
                                  title="Valid 9:16 CREATE curated pool was fully used — this gallery job rotated to a least-used domain topic"
                                >
                                  Valid 9:16 CREATE pool rotated
                                </span>
                              )}
                              {item.topicSelection?.language && (
                                <span
                                  data-testid="m811-history-language"
                                  className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                                  title={`Valid 9:16 CREATE topic language: ${
                                    formatCreateLanguageLabel(item.topicSelection.language) ||
                                    item.topicSelection.language
                                  }`}
                                >
                                  {formatCreateLanguageLabel(item.topicSelection.language) ||
                                    item.topicSelection.language}
                                </span>
                              )}
                              {item.topicSelection?.trendingClaimed && (
                                <span
                                  data-testid="m811-history-trending-claimed"
                                  className="rounded-full border border-amber-700/50 bg-amber-950/40 px-2 py-0.5 text-amber-200"
                                  title="Valid 9:16 CREATE trending-claimed is a CREATE topic-selection signal only — not independently CREATE-verified"
                                >
                                  Valid 9:16 CREATE trending claimed
                                </span>
                              )}
                              {item.topicSelection?.rationale && (
                                <span
                                  data-testid="m811-history-topic-rationale"
                                  className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                                  title={`Valid 9:16 CREATE topic-selection rationale: ${item.topicSelection.rationale}`}
                                >
                                  Valid 9:16 CREATE rationale:{" "}
                                  {item.topicSelection.rationale.length > 28
                                    ? `${item.topicSelection.rationale.slice(0, 28)}…`
                                    : item.topicSelection.rationale}
                                </span>
                              )}
                              <span
                                data-testid="m811-history-created-at"
                                className="text-slate-500"
                                title="Valid 9:16 CREATE gallery job CREATE created timestamp"
                              >
                                {formatIso(item.createdAt)}
                              </span>
                              {item.completedAt && (
                                <span
                                  data-testid="m811-history-completed-at"
                                  className="text-slate-500"
                                  title="Valid 9:16 CREATE gallery job CREATE completed timestamp"
                                >
                                  · CREATE done {formatIso(item.completedAt)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {item.quality && (
                              <span
                                data-testid="m811-history-quality"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  /reject|block|fail/i.test(item.quality.releaseDecision)
                                    ? "border-rose-700/60 bg-rose-950/50 text-rose-300"
                                    : /warn|hold|review/i.test(item.quality.releaseDecision)
                                      ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                      : "border-emerald-700/60 bg-emerald-950/60 text-emerald-300"
                                }`}
                                title={`Valid 9:16 CREATE gallery M8.8 ${
                                  formatCreateReleaseDecisionLabel(item.quality.releaseDecision) ||
                                  item.quality.releaseDecision
                                } · CREATE warnings ${item.quality.warningCount}${
                                  Number.isFinite(item.quality.evidenceCoverage)
                                    ? ` · CREATE evidence ${
                                        item.quality.evidenceCoverage <= 1
                                          ? Math.round(item.quality.evidenceCoverage * 100)
                                          : Math.round(item.quality.evidenceCoverage)
                                      }%`
                                    : ""
                                }${item.quality.revalidated ? " · CREATE revalidated" : ""}`}
                              >
                                Valid 9:16 CREATE{" "}
                                {formatCreateReleaseDecisionLabel(item.quality.releaseDecision) ||
                                  item.quality.releaseDecision}{" "}
                                ·{" "}
                                {item.quality.overallScore}/100
                                {item.quality.warningCount > 0
                                  ? ` · ${item.quality.warningCount}w`
                                  : ""}
                                {item.quality.criticalFailureCount > 0
                                  ? ` · ${item.quality.criticalFailureCount} CREATE critical`
                                  : ""}
                                {item.quality.repairsApplied > 0
                                  ? ` · ${item.quality.repairsApplied} CREATE repairs`
                                  : ""}
                                {item.quality.revalidated ? " · CREATE revalidated" : ""}
                              </span>
                            )}
                            {item.agentExecution && (
                              <span
                                data-testid="m811-history-agent-execution"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.agentExecution.allCatalogAgentsExecuted
                                    ? "border-sky-700/60 bg-sky-950/50 text-sky-300"
                                    : "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                }`}
                                title={[
                                  item.agentExecution.allCatalogAgentsExecuted
                                    ? "Valid 9:16 CREATE full agent catalog"
                                    : "Valid 9:16 CREATE partial agent catalog",
                                  item.agentExecution.workflowId
                                    ? `CREATE workflow ${item.agentExecution.workflowId}`
                                    : null,
                                  typeof item.agentExecution.storyboardSceneCount === "number"
                                    ? `${item.agentExecution.storyboardSceneCount} CREATE storyboard scenes`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                Valid 9:16 CREATE agents {item.agentExecution.succeededCount}/
                                {item.agentExecution.executedCount}
                                {item.agentExecution.totalCatalogAgents > 0
                                  ? ` · CREATE catalog ${item.agentExecution.executedCount}/${item.agentExecution.totalCatalogAgents}`
                                  : ""}
                                {typeof item.agentExecution.storyboardSceneCount === "number"
                                  ? ` · ${item.agentExecution.storyboardSceneCount} CREATE scenes`
                                  : ""}
                              </span>
                            )}
                            {item.agentExecution?.logicAudit && (
                              <span
                                data-testid="m811-history-logic-audit"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.agentExecution.logicAudit.passed
                                    ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-300"
                                    : "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                }`}
                                title={
                                  item.agentExecution.logicAudit.passed
                                    ? "Valid 9:16 CREATE logic audit CREATE passed"
                                    : "Valid 9:16 CREATE logic audit CREATE needs review"
                                }
                              >
                                Valid 9:16 CREATE logic audit{" "}
                                {item.agentExecution.logicAudit.passedCount}/
                                {item.agentExecution.logicAudit.totalChecks}
                                {item.agentExecution.logicAudit.passed
                                  ? " CREATE passed"
                                  : " CREATE needs review"}
                              </span>
                            )}
                            {item.unifiedVerification && (
                              <span
                                data-testid="m811-history-verifier"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.unifiedVerification.status === "PASS"
                                    ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-300"
                                    : item.unifiedVerification.status === "WARN"
                                      ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                      : "border-rose-700/60 bg-rose-950/40 text-rose-300"
                                }`}
                                title={[
                                  item.unifiedVerification.layersRun?.length
                                    ? `Valid 9:16 CREATE layers: ${item.unifiedVerification.layersRun
                                        .map(
                                          (layer) =>
                                            formatCreateVerifierLayerLabel(layer) || layer
                                        )
                                        .join(" · ")}`
                                    : item.unifiedVerification.summary ||
                                      "Valid 9:16 CREATE Content Verifier",
                                  item.unifiedVerification.shouldAutoPublishToTikTok
                                    ? "CREATE TikTok auto-publish allowed"
                                    : "CREATE TikTok auto-publish blocked by verifier",
                                ].join(" · ")}
                              >
                                Valid 9:16 CREATE verifier ·{" "}
                                {formatCreateQaStatusLabel(item.unifiedVerification.status) ||
                                  item.unifiedVerification.status}
                                {item.unifiedVerification.layersRun?.length
                                  ? ` · ${item.unifiedVerification.layersRun.length} CREATE layers`
                                  : ""}
                                {item.unifiedVerification.issues?.length > 0
                                  ? ` · ${item.unifiedVerification.issues.length} CREATE issues`
                                  : ""}
                                {item.unifiedVerification.highCount > 0
                                  ? ` · CREATE High ${item.unifiedVerification.highCount}`
                                  : ""}
                                {item.unifiedVerification.shouldAutoPublishToTikTok
                                  ? " · CREATE TikTok allowed"
                                  : " · CREATE TikTok blocked"}
                              </span>
                            )}
                            {item.tiktokAutoPublish && (
                              <span
                                data-testid="m811-history-tiktok"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.tiktokAutoPublish.published
                                    ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-300"
                                    : item.tiktokAutoPublish.enabled &&
                                        item.tiktokAutoPublish.attempted
                                      ? "border-rose-700/60 bg-rose-950/40 text-rose-300"
                                      : item.tiktokAutoPublish.enabled
                                        ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                        : "border-slate-700 bg-slate-900 text-slate-400"
                                }`}
                                title={[
                                  item.tiktokAutoPublish.error ||
                                    (item.tiktokAutoPublish.published
                                      ? "Valid 9:16 CREATE TikTok published"
                                      : item.tiktokAutoPublish.enabled
                                        ? "Valid 9:16 CREATE TikTok enabled"
                                        : "Valid 9:16 CREATE TikTok auto-publish disabled"),
                                  item.tiktokAutoPublish.privacyLevel
                                    ? `CREATE privacy ${
                                        formatCreateTikTokPrivacyLabel(
                                          item.tiktokAutoPublish.privacyLevel
                                        ) || item.tiktokAutoPublish.privacyLevel
                                      }`
                                    : null,
                                  item.tiktokAutoPublish.publishId
                                    ? `CREATE TikTok ID ${item.tiktokAutoPublish.publishId}`
                                    : null,
                                  typeof item.tiktokAutoPublish.coverApplied === "boolean"
                                    ? item.tiktokAutoPublish.coverApplied
                                      ? "CREATE cover applied"
                                      : "CREATE original MP4 cover"
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                {item.tiktokAutoPublish.published
                                  ? "Valid 9:16 CREATE TikTok · Published"
                                  : item.tiktokAutoPublish.enabled &&
                                      item.tiktokAutoPublish.attempted
                                    ? "Valid 9:16 CREATE TikTok · Failed"
                                    : item.tiktokAutoPublish.enabled
                                      ? "Valid 9:16 CREATE TikTok · Skipped"
                                      : "Valid 9:16 CREATE TikTok · Disabled"}
                                {item.tiktokAutoPublish.privacyLevel
                                  ? ` · ${
                                      formatCreateTikTokPrivacyLabel(
                                        item.tiktokAutoPublish.privacyLevel
                                      ) || item.tiktokAutoPublish.privacyLevel
                                    }`
                                  : ""}
                                {typeof item.tiktokAutoPublish.coverApplied === "boolean"
                                  ? item.tiktokAutoPublish.coverApplied
                                    ? " · CREATE cover applied"
                                    : " · CREATE original MP4 frame"
                                  : ""}
                              </span>
                            )}
                            {item.visualFrameQa && item.visualFrameQa.status !== "SKIPPED" && (
                              <span
                                data-testid="m811-history-frame-qa"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.visualFrameQa.status === "PASSED"
                                    ? "border-cyan-700/60 bg-cyan-950/40 text-cyan-300"
                                    : "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                }`}
                                title={[
                                  item.visualFrameQa.openingLuma !== null
                                    ? `Valid 9:16 CREATE opening luma ${item.visualFrameQa.openingLuma} · CREATE black-frame check passed`
                                    : "Valid 9:16 CREATE opening luma unavailable",
                                  item.visualFrameQa.avgSceneDelta !== null
                                    ? `CREATE scene delta ${item.visualFrameQa.avgSceneDelta}`
                                    : null,
                                  item.visualFrameQa.motionDelta !== null
                                    ? `CREATE motion delta ${item.visualFrameQa.motionDelta}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "Valid 9:16 CREATE Frame QA"}
                              >
                                Valid 9:16 CREATE Frame QA ·{" "}
                                {formatCreateQaStatusLabel(item.visualFrameQa.status) ||
                                  item.visualFrameQa.status}
                                {item.visualFrameQa.openingLuma !== null
                                  ? ` · CREATE luma ${item.visualFrameQa.openingLuma}`
                                  : ""}
                              </span>
                            )}
                            {item.grokVisionQa && (
                              <span
                                data-testid="m811-history-vision-qa"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.grokVisionQa.status === "PASSED"
                                    ? "border-cyan-700/60 bg-cyan-950/40 text-cyan-300"
                                    : item.grokVisionQa.status === "WARN"
                                      ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                      : item.grokVisionQa.status === "BLOCKED"
                                        ? "border-rose-700/60 bg-rose-950/40 text-rose-300"
                                        : "border-slate-700 bg-slate-900 text-slate-400"
                                }`}
                                title={
                                  item.grokVisionQa.reviewerSummary
                                    ? `Valid 9:16 CREATE Vision QA: ${item.grokVisionQa.reviewerSummary}`
                                    : `Valid 9:16 CREATE Vision QA · ${
                                        formatCreateModelEngineLabel(
                                          item.grokVisionQa.provider
                                        ) ||
                                        item.grokVisionQa.provider ||
                                        item.grokVisionQa.model
                                      }`
                                }
                              >
                                Valid 9:16 CREATE Vision ·{" "}
                                {formatCreateQaStatusLabel(item.grokVisionQa.status) ||
                                  item.grokVisionQa.status}
                                {item.grokVisionQa.highCount > 0
                                  ? ` · CREATE High ${item.grokVisionQa.highCount}`
                                  : ""}
                              </span>
                            )}
                            {item.performance && Number.isFinite(item.performance.totalDurationMs) && (
                              <span
                                data-testid="m811-history-duration"
                                className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] text-slate-400"
                                title="Valid 9:16 CREATE job wall-clock duration (CREATE created → CREATE completed)"
                              >
                                {(item.performance.totalDurationMs / 1000).toFixed(1)}s
                              </span>
                            )}
                            {item.performance && (
                              <span
                                data-testid="m811-history-paid"
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.performance.externalPaidApiCalls > 0
                                    ? "border-amber-700/60 bg-amber-950/40 text-amber-200"
                                    : "border-emerald-800/50 bg-emerald-950/30 text-emerald-300/90"
                                }`}
                                title={[
                                  `Valid 9:16 CREATE policy: ${
                                    formatCreateProviderPolicyLabel(
                                      item.performance.providerPolicy
                                    ) || item.performance.providerPolicy
                                  }`,
                                  typeof item.performance.heapUsedMb === "number"
                                    ? `CREATE JS heap ${item.performance.heapUsedMb} MB`
                                    : null,
                                  Number.isFinite(item.performance.memoryRssMb)
                                    ? `CREATE memory RSS ${item.performance.memoryRssMb} MB`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                {item.performance.externalPaidApiCalls > 0
                                  ? `Valid 9:16 CREATE paid API calls: ${item.performance.externalPaidApiCalls}${
                                      typeof item.performance.estimatedPaidCostUsd === "number"
                                        ? ` · CREATE ~$${item.performance.estimatedPaidCostUsd.toFixed(2)}`
                                        : ""
                                    }`
                                  : "Valid 9:16 CREATE paid API calls: CREATE $0"}
                                {typeof item.performance.heapUsedMb === "number"
                                  ? ` · CREATE JS heap ${item.performance.heapUsedMb} MB`
                                  : ""}
                              </span>
                            )}
                            <span
                              data-testid="m811-history-job-state"
                              className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold border ${
                                item.outcome === "qa_failed"
                                  ? "border-amber-800/70 bg-amber-950/40 text-amber-300"
                                  : item.state === "COMPLETED"
                                  ? "border-emerald-800/70 bg-emerald-950/40 text-emerald-300"
                                  : item.state === "FAILED" || item.state === "CANCELLED"
                                    ? "border-rose-800/70 bg-rose-950/40 text-rose-300"
                                    : "border-cyan-800/70 bg-cyan-950/40 text-cyan-300"
                              }`}
                              title={`Valid 9:16 CREATE gallery job state: ${
                                formatCreateJobStateLabel(item.state) || item.state
                              }`}
                            >
                              Valid 9:16 CREATE ·{" "}
                              {item.outcome === "qa_failed"
                                ? "QA FAILED — chưa đạt chuẩn đăng"
                                : formatCreateJobStateLabel(item.state) || item.state}
                            </span>
                          </div>
                        </div>

                        {itemVideo ? (
                          <div
                            className="mx-auto w-full max-w-[240px] aspect-[9/16] overflow-hidden rounded-xl border border-slate-800 bg-black shadow-md"
                            title="Valid 9:16 CREATE gallery preview — streams Valid CREATE MP4 only (INVALID CREATE never play here)"
                          >
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                              src={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(item.jobId)}/video`}
                              aria-label="Valid 9:16 CREATE gallery job preview"
                            />
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            data-testid="m811-history-audio-pill"
                            title={
                              itemAudioDegraded
                                ? "Valid 9:16 CREATE audio degraded — Voice+Music was requested but this gallery job finished Music Only (amber)"
                                : "Valid 9:16 CREATE audio mode for this gallery job (Voice+Music or Music Only)"
                            }
                            className={
                              itemAudioDegraded
                                ? "rounded-md border border-amber-700/50 bg-amber-950/40 px-2 py-0.5 text-amber-200"
                                : "rounded-md border border-indigo-800/50 bg-indigo-950/40 px-2 py-0.5 text-indigo-300/90"
                            }
                          >
                            {itemAudioLabel}
                          </span>
                          {(item.audioSubtitleStatus?.narrationTracks > 0 ||
                            item.audioSubtitleStatus?.subtitleCues > 0) && (
                            <span
                              data-testid="m811-history-audio-tracks"
                              className="rounded-md border border-indigo-800/40 bg-indigo-950/30 px-2 py-0.5 text-indigo-200/80"
                              title={[
                                "Valid 9:16 CREATE narration tracks and CREATE subtitle cues",
                                formatCreateAudioStatusLabel(
                                  item.audioSubtitleStatus.status
                                ),
                                item.audioSubtitleStatus.requestedAudioMode &&
                                item.audioSubtitleStatus.audioMode &&
                                item.audioSubtitleStatus.requestedAudioMode.toLowerCase() !==
                                  item.audioSubtitleStatus.audioMode.toLowerCase()
                                  ? `CREATE requested ${
                                      formatCreateAudioModeLabel(
                                        item.audioSubtitleStatus.requestedAudioMode
                                      ) || item.audioSubtitleStatus.requestedAudioMode
                                    } → CREATE got ${
                                      formatCreateAudioModeLabel(
                                        item.audioSubtitleStatus.audioMode
                                      ) || item.audioSubtitleStatus.audioMode
                                    }`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            >
                              Valid 9:16 CREATE audio:{" "}
                              {item.audioSubtitleStatus.narrationTracks} CREATE narr ·{" "}
                              {item.audioSubtitleStatus.subtitleCues} CREATE cues
                              {formatCreateAudioStatusLabel(
                                item.audioSubtitleStatus.status
                              )
                                ? ` · ${formatCreateAudioStatusLabel(
                                    item.audioSubtitleStatus.status
                                  )}`
                                : ""}
                              {item.audioSubtitleStatus.requestedAudioMode &&
                              item.audioSubtitleStatus.audioMode &&
                              item.audioSubtitleStatus.requestedAudioMode.toLowerCase() !==
                                item.audioSubtitleStatus.audioMode.toLowerCase()
                                ? ` · CREATE requested ${
                                    formatCreateAudioModeLabel(
                                      item.audioSubtitleStatus.requestedAudioMode
                                    ) || item.audioSubtitleStatus.requestedAudioMode
                                  } → CREATE got ${
                                    formatCreateAudioModeLabel(
                                      item.audioSubtitleStatus.audioMode
                                    ) || item.audioSubtitleStatus.audioMode
                                  }`
                                : ""}
                            </span>
                          )}
                          {item.quality?.reportId && (
                            <span
                              data-testid="m811-history-quality-report"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-slate-500"
                              title="Valid 9:16 CREATE M8.8 quality report id for this gallery job"
                            >
                              CREATE QA {item.quality.reportId.slice(0, 12)}
                              {item.quality.reportId.length > 12 ? "…" : ""}
                            </span>
                          )}
                          {item.semanticTruth?.coreConcepts?.length > 0 && (
                            <span
                              data-testid="m811-history-concepts"
                              className="rounded-md border border-cyan-800/40 bg-cyan-950/25 px-2 py-0.5 text-cyan-200/80"
                              title={`Valid 9:16 CREATE core concepts: ${item.semanticTruth.coreConcepts.slice(0, 5).join(" · ")}`}
                            >
                              Valid 9:16 CREATE concepts: {item.semanticTruth.coreConcepts.length}
                            </span>
                          )}
                          {item.musicAttribution?.title && (
                            <span
                              data-testid="m811-history-music"
                              className="rounded-md border border-violet-800/50 bg-violet-950/30 px-2 py-0.5 text-violet-200/90"
                              title={[
                                item.musicAttribution.license
                                  ? `Valid 9:16 CREATE license: ${
                                      formatCreateMusicLicenseLabel(
                                        item.musicAttribution.license
                                      ) || item.musicAttribution.license
                                    }`
                                  : "Valid 9:16 CREATE music attribution",
                                item.musicAttribution.creditLine
                                  ? `Valid 9:16 CREATE credit: ${item.musicAttribution.creditLine}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            >
                              Valid 9:16 CREATE music: {item.musicAttribution.title}
                              {item.musicAttribution.provider
                                ? ` · ${
                                    formatCreateMusicProviderLabel(
                                      item.musicAttribution.provider
                                    ) || item.musicAttribution.provider
                                  }`
                                : ""}
                              {item.musicAttribution.license
                                ? ` · ${
                                    formatCreateMusicLicenseLabel(
                                      item.musicAttribution.license
                                    ) || item.musicAttribution.license
                                  }`
                                : ""}
                            </span>
                          )}
                          {item.tiktokIntegration?.distribution?.tiktokMetadata?.title && (
                            <span
                              data-testid="m811-history-tiktok-caption"
                              className="rounded-md border border-pink-800/40 bg-pink-950/25 px-2 py-0.5 text-pink-200/90"
                              title={`Valid 9:16 CREATE TikTok caption metadata: ${[
                                item.tiktokIntegration.distribution.tiktokMetadata.description,
                                ...(item.tiktokIntegration.distribution.tiktokMetadata.hashtags ||
                                  []),
                              ]
                                .filter(Boolean)
                                .slice(0, 4)
                                .join(" · ")}`}
                            >
                              Valid 9:16 CREATE caption:{" "}
                              {item.tiktokIntegration.distribution.tiktokMetadata.title.length > 28
                                ? `${item.tiktokIntegration.distribution.tiktokMetadata.title.slice(0, 28)}…`
                                : item.tiktokIntegration.distribution.tiktokMetadata.title}
                              {item.tiktokIntegration.distribution.tiktokMetadata.hashtags
                                ?.length > 0
                                ? ` · ${item.tiktokIntegration.distribution.tiktokMetadata.hashtags.length}#`
                                : ""}
                            </span>
                          )}
                          {item.semanticTruth?.normalizedTopic &&
                            item.semanticTruth.normalizedTopic !==
                              item.topicSelection?.selectedTopic && (
                              <span
                                data-testid="m811-history-normalized"
                                className="rounded-md border border-cyan-800/40 bg-cyan-950/25 px-2 py-0.5 text-cyan-200/80"
                                title={`Valid 9:16 CREATE normalized topic: ${item.semanticTruth.normalizedTopic}`}
                              >
                                Valid 9:16 CREATE normalized:{" "}
                                {item.semanticTruth.normalizedTopic.length > 32
                                  ? `${item.semanticTruth.normalizedTopic.slice(0, 32)}…`
                                  : item.semanticTruth.normalizedTopic}
                              </span>
                            )}
                          {item.skillRouting?.length > 0 && (
                            <span
                              data-testid="m811-history-skills"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                              title={`Valid 9:16 CREATE skill routing: ${item.skillRouting
                                .slice(0, 6)
                                .map((s) => {
                                  const skill =
                                    formatCreateSkillIdLabel(s.selectedSkillId) ||
                                    s.selectedSkillId;
                                  const cap =
                                    formatCreateCapabilityLabel(s.requiredCapability) ||
                                    String(s.requiredCapability || "").trim();
                                  return cap ? `${skill}: ${cap}` : skill;
                                })
                                .join(" · ")}`}
                            >
                              Valid 9:16 CREATE skills: {item.skillRouting.length}
                            </span>
                          )}
                          {item.research?.fabricatedCitations && (
                            <span
                              data-testid="m811-history-fabricated-citations"
                              className="rounded-md border border-amber-700/50 bg-amber-950/40 px-2 py-0.5 text-amber-200"
                              title="Valid 9:16 CREATE research flagged possible fabricated citations and withheld them from this job"
                            >
                              Valid 9:16 CREATE citations flagged
                            </span>
                          )}
                          {item.agentExecution?.growthMetadata?.title && (
                            <span
                              data-testid="m811-history-growth-title"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                              title={`Valid 9:16 CREATE growth metadata: ${
                                item.agentExecution.growthMetadata.description ||
                                item.agentExecution.growthMetadata.title
                              }`}
                            >
                              Valid 9:16 CREATE growth:{" "}
                              {item.agentExecution.growthMetadata.title.length > 28
                                ? `${item.agentExecution.growthMetadata.title.slice(0, 28)}…`
                                : item.agentExecution.growthMetadata.title}
                            </span>
                          )}
                          {item.agentExecution?.growthMetadata?.hashtags?.length > 0 && (
                            <span
                              data-testid="m811-history-growth-hashtags"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                              title={`Valid 9:16 CREATE growth hashtags: ${item.agentExecution.growthMetadata.hashtags
                                .slice(0, 6)
                                .join(" ")}`}
                            >
                              Valid 9:16 CREATE hashtags:{" "}
                              {item.agentExecution.growthMetadata.hashtags.length}
                            </span>
                          )}
                          {item.research &&
                            (item.research.establishedFacts.length > 0 ||
                              item.research.domainVerificationChecks.length > 0) && (
                              <span
                                data-testid="m811-history-research"
                                className="rounded-md border border-cyan-800/50 bg-cyan-950/30 px-2 py-0.5 text-cyan-200/90"
                                title={
                                  item.research.domainVerificationChecks.length
                                    ? `Valid 9:16 CREATE domain checks ${
                                        item.research.domainVerificationChecks.filter(
                                          (c) => c.passed,
                                        ).length
                                      }/${item.research.domainVerificationChecks.length} passed`
                                    : "Valid 9:16 CREATE research facts for this gallery job"
                                }
                              >
                                Valid 9:16 CREATE research: {item.research.establishedFacts.length} facts
                                {item.research.domainVerificationChecks.length > 0
                                  ? ` · ${
                                      item.research.domainVerificationChecks.filter(
                                        (c) => c.passed,
                                      ).length
                                    }/${item.research.domainVerificationChecks.length} checks`
                                  : ""}
                              </span>
                            )}
                          {item.research?.modelAssumptions?.length > 0 && (
                            <span
                              data-testid="m811-history-assumptions"
                              className="rounded-md border border-amber-800/40 bg-amber-950/30 px-2 py-0.5 text-amber-200/90"
                              title={`Valid 9:16 CREATE model assumptions: ${item.research.modelAssumptions.slice(0, 3).join(" · ")}`}
                            >
                              Valid 9:16 CREATE assumptions: {item.research.modelAssumptions.length}
                            </span>
                          )}
                          {item.semanticTruth?.excludedConcepts?.length > 0 && (
                            <span
                              data-testid="m811-history-excludes"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                              title={`Valid 9:16 CREATE excluded concepts: ${item.semanticTruth.excludedConcepts.slice(0, 4).join(" · ")}`}
                            >
                              Valid 9:16 CREATE excludes: {item.semanticTruth.excludedConcepts.length}
                            </span>
                          )}
                          {(item.userWarnings?.length ?? 0) > 0 && (
                            <span
                              data-testid="m811-history-warnings"
                              className="rounded-md border border-amber-700/50 bg-amber-950/35 px-2 py-0.5 text-amber-200"
                              title={(item.userWarnings ?? []).join(" · ")}
                            >
                              Lưu ý: {item.userWarnings?.length}
                            </span>
                          )}
                          {item.modelsExecuted?.length > 0 && (
                            <span
                              data-testid="m811-history-models"
                              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                              title={`Valid 9:16 CREATE models: ${item.modelsExecuted
                                .slice(0, 4)
                                .map((m) => {
                                  const engine =
                                    formatCreateModelEngineLabel(m.engine) || m.engine;
                                  const model = String(m.modelId || "").trim();
                                  return model
                                    ? `${engine} · CREATE model ${model}`
                                    : engine;
                                })
                                .join(" · ")}`}
                            >
                              Valid 9:16 CREATE models: {item.modelsExecuted.length}
                            </span>
                          )}
                          {item.performance?.stageDurationsMs &&
                            Object.keys(item.performance.stageDurationsMs).length > 0 && (
                              <span
                                data-testid="m811-history-stages"
                                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                                title={`Valid 9:16 CREATE stage durations: ${Object.entries(item.performance.stageDurationsMs)
                                  .slice(0, 5)
                                  .map(([stage, ms]) => {
                                    const label =
                                      formatCreatePipelineStageLabel(stage) || stage;
                                    return `${label} ${(Number(ms) / 1000).toFixed(1)}s`;
                                  })
                                  .join(" · ")}`}
                              >
                                Valid 9:16 CREATE stages:{" "}
                                {Object.keys(item.performance.stageDurationsMs).length}
                              </span>
                            )}
                          {itemCover && (
                            <span
                              data-testid="m811-history-cover"
                              className="rounded-md border border-violet-800/40 bg-violet-950/30 px-2 py-0.5 text-violet-200/90"
                              title={`Valid 9:16 CREATE gallery cover · ${formatBytes(itemCover.bytes)} · Valid CREATE artifact only`}
                            >
                              Valid 9:16 CREATE cover · {formatBytes(itemCover.bytes)}
                            </span>
                          )}
                        </div>

                        {item.error && (
                          <div
                            data-testid="m811-history-error"
                            className="text-xs text-rose-300/90 bg-rose-950/35 border border-rose-800/50 rounded-lg px-2.5 py-1.5 space-y-1"
                          >
                            <p>
                              {formatCreateJobErrorMessage(
                                item.error.message,
                                statusData?.createDefaults?.preferViralFormats,
                                item.error.code
                              )}
                            </p>
                            <p
                              data-testid="m811-history-error-meta"
                              className="font-mono text-[10px] text-rose-200/70"
                              title={`Valid 9:16 CREATE gallery error stage ${
                                formatCreatePipelineStageLabel(item.error.stage) ||
                                item.error.stage ||
                                "CREATE unknown stage"
                              } · ${
                                formatCreateErrorCodeLabel(item.error.code) ||
                                item.error.code ||
                                "CREATE no code"
                              }`}
                            >
                              Valid 9:16 CREATE failed at{" "}
                              {formatCreatePipelineStageLabel(item.error.stage) ||
                                item.error.stage ||
                                "CREATE unknown stage"}
                              {item.error.code
                                ? ` · ${
                                    formatCreateErrorCodeLabel(item.error.code) ||
                                    item.error.code
                                  }`
                                : ""}
                              {item.error.recoverable
                                ? " · CREATE recoverable — rerun CREATE"
                                : " · CREATE not recoverable"}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <span
                            data-testid="m811-history-artifacts"
                            className="font-mono text-[11px] text-slate-500"
                            title={[
                              itemVideo
                                ? `Valid 9:16 CREATE MP4 sha256:${itemVideo.sha256.slice(0, 12)}`
                                : "Valid 9:16 CREATE job artifacts",
                              itemVideo
                                ? formatCreateValidationStatusLabel(itemVideo.validationStatus) ||
                                  itemVideo.validationStatus
                                : null,
                              itemVideo?.mediaDetails?.durationSec
                                ? `${itemVideo.mediaDetails.durationSec}s`
                                : null,
                              formatCreateCodecLabel(itemVideo?.mediaDetails?.videoCodec) ||
                                itemVideo?.mediaDetails?.videoCodec ||
                                null,
                              formatCreateCodecLabel(itemVideo?.mediaDetails?.audioCodec) ||
                                itemVideo?.mediaDetails?.audioCodec ||
                                null,
                              typeof itemVideo?.mediaDetails?.frameDecoded === "boolean"
                                ? itemVideo.mediaDetails.frameDecoded
                                  ? "CREATE frame decoded"
                                  : "CREATE frame not decoded"
                                : null,
                              formatCreateAudioModeLabel(itemVideo?.mediaDetails?.audioMode)
                                ? `CREATE audio ${formatCreateAudioModeLabel(itemVideo?.mediaDetails?.audioMode)}`
                                : null,
                              typeof itemVideo?.mediaDetails?.voiceUsed === "boolean"
                                ? itemVideo.mediaDetails.voiceUsed
                                  ? "CREATE voice track"
                                  : "CREATE no voice track"
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          >
                            {item.artifacts.length} Valid 9:16 CREATE artifact
                            {item.artifacts.length === 1 ? "" : "s"}
                            {item.artifacts.length > 0
                              ? ` · ${
                                  item.artifacts.filter((a) => a.validationStatus === "VALID")
                                    .length
                                } Valid CREATE`
                              : ""}
                            {item.artifacts.some((a) => a.validationStatus === "INVALID")
                              ? ` · ${
                                  item.artifacts.filter((a) => a.validationStatus === "INVALID")
                                    .length
                                } Invalid CREATE`
                              : ""}
                            {itemVideo ? ` · ${formatBytes(itemVideo.bytes)}` : ""}
                            {itemVideo?.mediaDetails?.width && itemVideo?.mediaDetails?.height
                              ? ` · ${itemVideo.mediaDetails.width}×${itemVideo.mediaDetails.height}`
                              : ""}
                            {itemVideo?.mediaDetails?.fps
                              ? ` · ${itemVideo.mediaDetails.fps} FPS`
                              : ""}
                            {itemVideo?.mediaDetails?.durationSec
                              ? ` · ${itemVideo.mediaDetails.durationSec}s`
                              : ""}
                            {typeof itemVideo?.mediaDetails?.frameDecoded === "boolean"
                              ? itemVideo.mediaDetails.frameDecoded
                                ? " · CREATE frame decoded"
                                : " · CREATE frame not decoded"
                              : ""}
                            {formatCreateAudioModeLabel(itemVideo?.mediaDetails?.audioMode)
                              ? ` · ${formatCreateAudioModeLabel(itemVideo?.mediaDetails?.audioMode)}`
                              : ""}
                            {typeof item.sceneCount === "number"
                              ? ` · ${item.sceneCount} CREATE scenes`
                              : ""}
                          </span>
                          <p
                            data-testid="m811-history-job-id"
                            className="select-all truncate font-mono text-[10px] text-slate-600"
                            title="Valid 9:16 CREATE gallery job id — select-all to copy for status/download APIs"
                          >
                            Valid 9:16 CREATE: {item.jobId}
                          </p>
                        </div>
                        {itemVideo ? (
                          <a
                            href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(item.jobId)}/download?artifactId=${encodeURIComponent(itemVideo.artifactId)}`}
                            download={itemVideo.fileName}
                            aria-label="Download Valid 9:16 CREATE MP4"
                            title="Download Valid 9:16 CREATE gallery MP4 — Valid CREATE artifact only"
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 transition"
                          >
                            Download Valid 9:16 CREATE MP4
                            {itemVideo.mediaDetails?.durationSec
                              ? ` · ${itemVideo.mediaDetails.durationSec}s`
                              : ""}
                          </a>
                        ) : (
                          <span
                            data-testid="m811-history-no-mp4"
                            className="text-[11px] text-slate-500"
                            title="Valid 9:16 CREATE gallery job has no Valid CREATE MP4 yet (INVALID CREATE or missing)"
                          >
                            No Valid 9:16 CREATE MP4
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </details>
      </section>

      <FormatMetricsPanel />

      {/* Unified Quick Access Hub — collapsed by default, pure Next.js <Link> cards (zero extra <button> elements) */}
      <section
        data-testid="m811-quick-access-hub"
        aria-label="Valid 9:16 CREATE job routes"
        className="ku-card rounded-2xl overflow-hidden"
      >
        <details className="group">
          <summary
            className="list-none cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 px-6 py-4 hover:bg-slate-900/60 transition [&::-webkit-details-marker]:hidden"
            title="Valid 9:16 CREATE quick routes — same one-button CREATE flow as / and /create"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-block text-xs text-slate-400 transition-transform duration-200 group-open:rotate-180"
              >
                ▾
              </span>
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-300">
                  Valid 9:16 CREATE job routes
                </h2>
                <p className="text-xs text-slate-500">
                  Quick links to / and /create — same one-button Valid 9:16 CREATE job flow.
                </p>
              </div>
            </div>
            <span
              className="rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs font-mono text-slate-400"
              title="Count of Valid 9:16 CREATE quick-access routes in this hub"
            >
              Valid 9:16 CREATE · {QUICK_ACCESS_HUB.length} CREATE routes
            </span>
          </summary>

          <div className="px-6 pb-6 pt-2 border-t border-slate-800/70">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {QUICK_ACCESS_HUB.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="ku-card-interactive group rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${hubCategoryTone(
                      item.category
                    )}`}
                  >
                    {item.category}
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-xs text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition"
                  >
                    →
                  </span>
                </div>
                <div className="text-sm font-semibold text-white group-hover:text-cyan-200 transition">
                  {item.label}
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{item.description}</p>
              </div>
              <span className="font-mono text-[10px] text-slate-500 group-hover:text-slate-400">
                {item.href}
              </span>
            </Link>
          ))}
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
