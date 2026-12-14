/**
 * M8.11 — Bounded Singularity (lát 1: đề xuất trước, chưa tự áp dụng).
 *
 * Vòng tự cải thiện có phanh, xây trên singularity hiện có
 * (singularityEngine/Apply/Allowlist/Metrics/Baseline) chứ không thay thế:
 * engine cũ lập wave plan theo target; lớp này biến bằng chứng thất bại
 * thật (job FAILED/BLOCKED, QAReport issues, repair không resolved,
 * format metrics kém) thành đề xuất một-giả-thuyết trong allowlist hẹp,
 * qua validator cứng, vào ledger chờ Abigail/Muse duyệt. Lát này KHÔNG
 * tự commit code, KHÔNG tự đăng bài, KHÔNG tiêu tiền.
 *
 * Luật cứng (validator từ chối, không có override):
 * - Không sửa quality gate, test, secret, auth, publish, chi tiêu.
 * - Claim đã kiểm chứng bị khóa: đề xuất không được đổi nội dung claim.
 * - Một giả thuyết duy nhất mỗi đề xuất, bằng chứng tối thiểu lặp lại.
 * - Trần vòng/chi phí/thời gian: tối đa 3 vòng, 0 USD, 30 phút mỗi đề xuất.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normalizeRepoPath } from "./singularityAllowlist.js";

export const BOUNDED_SINGULARITY_SCHEMA_VERSION = "bounded-singularity.v1" as const;

/** Trần cứng của lát 1. Nới trần là quyết định của Abigail, không tự nới. */
export const BOUNDED_CAPS = {
  maxRounds: 3,
  maxCostUsd: 0,
  maxMinutes: 30,
  maxProposalsPerDay: 3,
  minEvidenceCount: 2,
} as const;

export type BoundedSurface =
  | "timing"
  | "font"
  | "overlay"
  | "format"
  | "render_params";

/**
 * Allowlist hẹp theo bề mặt. Cố ý hẹp hơn singularityAllowlist cũ (vốn cho
 * sửa cả test và toàn bộ m811/m89): đề xuất tự cải thiện chỉ được chạm
 * tham số trình bày/render, không chạm thước đo.
 */
export const BOUNDED_SURFACE_FILES: Record<BoundedSurface, readonly string[]> = {
  timing: [
    "server/src/m811/designPlan.ts",
    "server/src/m811/designPlanRender.ts",
    "server/src/m89/renderBindingHelpers.ts",
  ],
  font: [
    "server/src/m89/textOverlay.ts",
    "server/src/m89/motionGraphics.ts",
  ],
  overlay: [
    "server/src/m89/textOverlay.ts",
    "server/src/m811/designPlan.ts",
    "server/src/m811/designPlanRender.ts",
  ],
  format: [
    "server/src/m811/formatMetrics.ts",
    "server/src/m811/designPlan.ts",
    "server/src/m811/createOptions.ts",
  ],
  render_params: [
    "server/src/m89/videoExporter.ts",
    "server/src/m89/renderBindingHelpers.ts",
    "server/src/m811/designPlanRender.ts",
  ],
};

/** Vùng cấm tuyệt đối, kiểm tra trước allowlist. */
const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /\.(test|spec)\.ts$/,
  /qaReport/i,
  /qualityGate|unifiedContentVerifier|dynamicQaLearner/i,
  /topicBrief|generalResearch|claimLocalization/i, // claim đã kiểm chứng bị khóa
  /auth|secret|credential|oauth|token/i,
  /publish|tiktok/i,
  /package(-lock)?\.json$/,
  /\.env/,
  /\.github\//,
  /singularity(Engine|Apply|Allowlist|Metrics|Baseline)/i, // không tự sửa phanh
  /boundedSingularity/i,
];

export type FailureCategory =
  | "overlay_text"
  | "timing"
  | "font"
  | "audio"
  | "visual"
  | "packaging"
  | "academic"
  | "render"
  | "format_metrics"
  | "job_failure"
  | "repair_unresolved";

/** Đầu vào cấu trúc tối thiểu — tránh phụ thuộc vòng vào types của job/QA. */
export interface BoundedJobEvidenceInput {
  jobId: string;
  state: string;
  qaReports?: Array<{
    round: number;
    overallScore: number;
    decision: string;
    issues: Array<{
      issueId: string;
      code: string;
      severity: string;
      message: string;
      evidenceRef?: string;
    }>;
  }>;
  repairActions?: Array<{
    actionId: string;
    issueId: string;
    kind: string;
    resolved: boolean;
    scoreBefore: number;
    scoreAfter: number | null;
  }>;
  quality?: { releaseDecision?: string; status?: string } | null;
}

export interface BoundedFormatAggregateInput {
  format: string;
  eligibleVideos: number;
  medianViews: number | null;
  medianCompletionRatePct: number | null;
  medianSaveSharePer1000: number | null;
}

export interface FailureCluster {
  clusterId: string;
  category: FailureCategory;
  code: string;
  count: number;
  /** Điểm nặng: critical=4, error=3, warning=2, info=1, cộng theo lần xuất hiện. */
  severityScore: number;
  jobIds: string[];
  evidenceRefs: string[];
  sampleMessages: string[];
  meanQaScore: number | null;
}

function categorize(code: string): FailureCategory {
  const c = code.toUpperCase();
  if (/OVERLAY|TEXT_OVERFLOW|CAPTION_OVERFLOW|HOOK.*TEXT/.test(c)) return "overlay_text";
  if (/FONT|GLYPH|TYPEFACE/.test(c)) return "font";
  if (/TIMING|DURATION|PAYOFF|SCENE_COUNT|PACING|RHYTHM/.test(c)) return "timing";
  if (/VOICE|AUDIO|LOUDNESS|MUSIC|NARRATION/.test(c)) return "audio";
  if (/VISUAL|FRAME|BLACK|SAFE_ZONE|GEOMETRY/.test(c)) return "visual";
  if (/COVER|CAPTION_POST|HASHTAG|PACKAGING|TITLE/.test(c)) return "packaging";
  if (/CLAIM|FACT|ACADEMIC|EVIDENCE|MISCONCEPTION/.test(c)) return "academic";
  if (/RENDER|EXPORT|FFMPEG|MP4/.test(c)) return "render";
  return "visual";
}

const SEVERITY_WEIGHT: Record<string, number> = {
  critical: 4,
  error: 3,
  warning: 2,
  info: 1,
};

/**
 * Gom bằng chứng thất bại thành cụm nguyên nhân lặp lại.
 * Chỉ lấy issue từ QAReport cuối của mỗi job (bản quyết định), job
 * FAILED/BLOCKED không có QA issue, repair không resolved, và format
 * đủ mẫu nhưng hiệu quả kém rõ rệt.
 */
export function collectFailureClusters(input: {
  jobs: BoundedJobEvidenceInput[];
  formatAggregates?: BoundedFormatAggregateInput[];
}): FailureCluster[] {
  const byKey = new Map<string, FailureCluster & { qaScoreSum: number; qaScoreN: number }>();
  const add = (
    category: FailureCategory,
    code: string,
    jobId: string,
    evidenceRef: string,
    message: string,
    severity: string,
    qaScore: number | null,
  ) => {
    const key = `${category}:${code}`;
    let cluster = byKey.get(key);
    if (!cluster) {
      cluster = {
        clusterId: `cluster_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`,
        category,
        code,
        count: 0,
        severityScore: 0,
        jobIds: [],
        evidenceRefs: [],
        sampleMessages: [],
        meanQaScore: null,
        qaScoreSum: 0,
        qaScoreN: 0,
      };
      byKey.set(key, cluster);
    }
    cluster.count += 1;
    cluster.severityScore += SEVERITY_WEIGHT[severity] ?? 1;
    if (jobId && !cluster.jobIds.includes(jobId)) cluster.jobIds.push(jobId);
    if (evidenceRef && !cluster.evidenceRefs.includes(evidenceRef)) {
      cluster.evidenceRefs.push(evidenceRef);
    }
    if (message && cluster.sampleMessages.length < 3 && !cluster.sampleMessages.includes(message)) {
      cluster.sampleMessages.push(message);
    }
    if (qaScore !== null) {
      cluster.qaScoreSum += qaScore;
      cluster.qaScoreN += 1;
    }
  };

  for (const job of input.jobs) {
    const reports = job.qaReports ?? [];
    const last = reports[reports.length - 1];
    let sawIssue = false;
    if (last) {
      for (const issue of last.issues) {
        if (issue.severity === "info") continue;
        sawIssue = true;
        add(
          categorize(issue.code),
          issue.code,
          job.jobId,
          issue.evidenceRef || `job:${job.jobId}:qa_round_${last.round}:${issue.issueId}`,
          issue.message,
          issue.severity,
          last.overallScore,
        );
      }
    }
    const blocked =
      job.state === "FAILED" ||
      job.quality?.releaseDecision === "BLOCKED" ||
      job.quality?.status === "BLOCKED" ||
      last?.decision === "fail";
    if (blocked && !sawIssue) {
      add(
        "job_failure",
        `JOB_${job.state}`,
        job.jobId,
        `job:${job.jobId}:state_${job.state}`,
        `Job kết thúc ${job.state} không có QA issue phân loại được`,
        "error",
        last?.overallScore ?? null,
      );
    }
    for (const action of job.repairActions ?? []) {
      if (!action.resolved) {
        add(
          "repair_unresolved",
          `REPAIR_${action.kind.toUpperCase()}_UNRESOLVED`,
          job.jobId,
          `job:${job.jobId}:repair_${action.actionId}`,
          `Repair ${action.kind} không resolved (điểm ${action.scoreBefore} → ${action.scoreAfter ?? "?"})`,
          "warning",
          last?.overallScore ?? null,
        );
      }
    }
  }

  for (const agg of input.formatAggregates ?? []) {
    // Đủ mẫu theo spec format (>=6 video qua 72h) nhưng completion thấp:
    // bằng chứng format kém, không kết luận khi mẫu nhỏ.
    if (
      agg.eligibleVideos >= 6 &&
      agg.medianCompletionRatePct !== null &&
      agg.medianCompletionRatePct < 25
    ) {
      add(
        "format_metrics",
        `FORMAT_${agg.format}_LOW_COMPLETION`,
        "",
        `format_metrics:${agg.format}:eligible_${agg.eligibleVideos}`,
        `Format ${agg.format}: trung vị xem hết ${agg.medianCompletionRatePct}% trên ${agg.eligibleVideos} video đủ mẫu`,
        "warning",
        null,
      );
    }
  }

  return [...byKey.values()]
    .map(({ qaScoreSum, qaScoreN, ...cluster }) => ({
      ...cluster,
      meanQaScore: qaScoreN ? Math.round((qaScoreSum / qaScoreN) * 10) / 10 : null,
    }))
    .sort((a, b) => b.severityScore - a.severityScore || b.count - a.count);
}

export type ProposalStatus =
  | "proposed"
  | "rejected"
  | "approved"
  | "applied"
  | "rolled_back";

export interface BoundedProposal {
  schemaVersion: typeof BOUNDED_SINGULARITY_SCHEMA_VERSION;
  proposalId: string;
  clusterId: string;
  category: FailureCategory;
  /** Đúng một giả thuyết. Nhiều giả thuyết = nhiều đề xuất. */
  hypothesis: string;
  change: {
    surface: BoundedSurface;
    files: string[];
    description: string;
  };
  predictedImprovement: {
    metric: string;
    baseline: number;
    target: number;
    unit: string;
  };
  verification: {
    tests: string[];
    goldenTopics: true;
    qaScoreMinDelta: number;
  };
  rollback: {
    condition: string;
    action: string;
  };
  budget: { rounds: number; costUsd: number; minutes: number };
  evidenceRefs: string[];
  evidenceCount: number;
  /** Claim đã kiểm chứng bị khóa; đề xuất phải xác nhận không đổi claim. */
  lockedClaimsAcknowledged: true;
  status: ProposalStatus;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  scoreBefore: number | null;
  scoreAfter: number | null;
}

export interface ProposalValidation {
  ok: boolean;
  errors: string[];
}

export function validateBoundedProposal(
  proposal: Omit<BoundedProposal, "status" | "decidedBy" | "decidedAt" | "decisionNote" | "scoreAfter">,
  context?: { proposalsCreatedToday?: number },
): ProposalValidation {
  const errors: string[] = [];

  if (!proposal.hypothesis?.trim()) errors.push("Thiếu giả thuyết");
  if (/\n\s*(?:\d+[.)]|[-*])\s/.test(proposal.hypothesis ?? "")) {
    errors.push("Nhiều giả thuyết trong một đề xuất — tách thành nhiều đề xuất");
  }
  if (proposal.evidenceCount < BOUNDED_CAPS.minEvidenceCount) {
    errors.push(
      `Bằng chứng chưa lặp lại đủ: ${proposal.evidenceCount} < ${BOUNDED_CAPS.minEvidenceCount}`,
    );
  }
  if (!proposal.evidenceRefs?.length) errors.push("Thiếu evidenceRefs tới job/report thật");
  if (proposal.lockedClaimsAcknowledged !== true) {
    errors.push("Chưa xác nhận khóa claim đã kiểm chứng");
  }

  const allowedFiles = BOUNDED_SURFACE_FILES[proposal.change.surface];
  if (!allowedFiles) {
    errors.push(`Bề mặt không được phép: ${String(proposal.change.surface)}`);
  }
  if (!proposal.change.files?.length) errors.push("Thiếu file dự kiến sửa");
  for (const raw of proposal.change.files ?? []) {
    const p = normalizeRepoPath(raw);
    if (!p) {
      errors.push(`Đường dẫn ngoài repo root: ${raw}`);
      continue;
    }
    if (FORBIDDEN_PATTERNS.some((re) => re.test(p))) {
      errors.push(`Chạm vùng cấm (gate/test/secret/auth/publish/claim): ${p}`);
      continue;
    }
    if (allowedFiles && !allowedFiles.includes(p)) {
      errors.push(`File ngoài allowlist hẹp của bề mặt ${proposal.change.surface}: ${p}`);
    }
  }

  const { baseline, target } = proposal.predictedImprovement ?? { baseline: NaN, target: NaN };
  if (!Number.isFinite(baseline) || !Number.isFinite(target) || target === baseline) {
    errors.push("Dự đoán cải thiện phải đo được: baseline và target khác nhau, hữu hạn");
  }
  if (!proposal.verification?.tests?.length) errors.push("Thiếu kế hoạch kiểm chứng (test)");
  if (proposal.verification?.goldenTopics !== true) {
    errors.push("Kiểm chứng bắt buộc gồm golden topics");
  }
  if (!proposal.rollback?.condition?.trim() || !proposal.rollback?.action?.trim()) {
    errors.push("Thiếu điều kiện/hành động rollback");
  }

  const budget = proposal.budget ?? { rounds: Infinity, costUsd: Infinity, minutes: Infinity };
  if (budget.rounds > BOUNDED_CAPS.maxRounds) {
    errors.push(`Vượt trần vòng: ${budget.rounds} > ${BOUNDED_CAPS.maxRounds}`);
  }
  if (budget.costUsd > BOUNDED_CAPS.maxCostUsd) {
    errors.push(`Vượt trần chi phí: ${budget.costUsd} > ${BOUNDED_CAPS.maxCostUsd} USD`);
  }
  if (budget.minutes > BOUNDED_CAPS.maxMinutes) {
    errors.push(`Vượt trần thời gian: ${budget.minutes} > ${BOUNDED_CAPS.maxMinutes} phút`);
  }
  if ((context?.proposalsCreatedToday ?? 0) >= BOUNDED_CAPS.maxProposalsPerDay) {
    errors.push(`Vượt trần đề xuất trong ngày: ${BOUNDED_CAPS.maxProposalsPerDay}`);
  }

  return { ok: errors.length === 0, errors };
}

const CATEGORY_TEMPLATE: Partial<
  Record<
    FailureCategory,
    {
      surface: BoundedSurface;
      files: string[];
      hypothesis: (c: FailureCluster) => string;
      change: string;
      metric: string;
      unit: string;
      tests: string[];
    }
  >
> = {
  overlay_text: {
    surface: "overlay",
    files: ["server/src/m89/textOverlay.ts"],
    hypothesis: (c) =>
      `Cue chữ tràn khung lặp lại (${c.code}, ${c.count} lần) do cỡ chữ khởi điểm quá lớn so với độ dài cue; auto-fit sớm hơn sẽ hết tràn mà vẫn trên sàn đọc được.`,
    change: "Giảm cỡ chữ khởi điểm/auto-fit overlay theo độ dài cue, giữ sàn 44px",
    metric: "qa_overlay_issue_count",
    unit: "issues/job",
    tests: ["server/src/m89/textOverlay.test.ts", "server/src/m811/designPlanRender.test.ts"],
  },
  timing: {
    surface: "timing",
    files: ["server/src/m811/designPlanRender.ts"],
    hypothesis: (c) =>
      `Lỗi nhịp lặp lại (${c.code}, ${c.count} lần) do phân bổ thời lượng scene chưa khớp storyboard; chỉnh resample timing sẽ giảm lỗi nhịp.`,
    change: "Chỉnh resample scene timing theo nhịp hook/body/payoff của DesignPlan",
    metric: "qa_timing_issue_count",
    unit: "issues/job",
    tests: ["server/src/m811/designPlanRender.test.ts", "server/src/m811/designPlan.test.ts"],
  },
  font: {
    surface: "font",
    files: ["server/src/m89/textOverlay.ts"],
    hypothesis: (c) =>
      `Lỗi font lặp lại (${c.code}, ${c.count} lần) do thứ tự chọn font chưa ưu tiên font đủ glyph tiếng Việt trên mọi platform.`,
    change: "Chỉnh thứ tự ứng viên font và fallback glyph, giữ nguyên nội dung chữ",
    metric: "qa_font_issue_count",
    unit: "issues/job",
    tests: ["server/src/m89/textOverlay.test.ts"],
  },
  format_metrics: {
    surface: "format",
    files: ["server/src/m811/formatMetrics.ts"],
    hypothesis: (c) =>
      `Format kém hiệu quả lặp lại (${c.code}) do trọng số format chưa phản ánh đủ completion; chỉnh trọng số trong trần spec sẽ tăng tỉ lệ format giữ chân tốt hơn.`,
    change: "Chỉnh trọng số format trong trần đã duyệt, không đổi ngưỡng kết luận",
    metric: "median_completion_rate_pct",
    unit: "%",
    tests: ["server/src/m811/formatMetrics.test.ts"],
  },
  render: {
    surface: "render_params",
    files: ["server/src/m89/renderBindingHelpers.ts"],
    hypothesis: (c) =>
      `Lỗi render lặp lại (${c.code}, ${c.count} lần) do tham số render chưa khớp thời lượng hiệu dụng sau transition; chuẩn hóa tham số sẽ hết lỗi.`,
    change: "Chuẩn hóa tham số render theo thời lượng hiệu dụng của MP4",
    metric: "render_failure_count",
    unit: "jobs",
    tests: ["server/src/m811/designPlanRender.test.ts", "server/src/m811/qaReport.test.ts"],
  },
  visual: {
    surface: "render_params",
    files: ["server/src/m89/videoExporter.ts"],
    hypothesis: (c) =>
      `Lỗi hình lặp lại (${c.code}, ${c.count} lần) do tham số khung hình/safe-area chưa khớp chuẩn 9:16; chỉnh tham số exporter sẽ giảm lỗi hình.`,
    change: "Chỉnh tham số khung hình/safe-area trong exporter, giữ chuẩn TikTok safe zone",
    metric: "qa_visual_issue_count",
    unit: "issues/job",
    tests: ["server/src/m811/qaReport.test.ts"],
  },
};

/**
 * Sinh đề xuất từ cụm lỗi lặp lại. Cụm không có template an toàn
 * (academic/audio/packaging/job_failure/repair_unresolved) không tự sinh
 * đề xuất — chúng cần người phân tích, không đoán mò.
 */
export function generateBoundedProposals(
  clusters: FailureCluster[],
  existing: BoundedProposal[],
  now = new Date(),
): BoundedProposal[] {
  const activeClusterIds = new Set(
    existing
      .filter((p) => p.status === "proposed" || p.status === "approved")
      .map((p) => p.clusterId),
  );
  const createdToday = existing.filter(
    (p) => p.createdAt.slice(0, 10) === now.toISOString().slice(0, 10),
  ).length;

  const proposals: BoundedProposal[] = [];
  for (const cluster of clusters) {
    if (cluster.count < BOUNDED_CAPS.minEvidenceCount) continue;
    if (activeClusterIds.has(cluster.clusterId)) continue;
    const template = CATEGORY_TEMPLATE[cluster.category];
    if (!template) continue;
    if (createdToday + proposals.length >= BOUNDED_CAPS.maxProposalsPerDay) break;

    const isCompletion = template.metric === "median_completion_rate_pct";
    const proposal: BoundedProposal = {
      schemaVersion: BOUNDED_SINGULARITY_SCHEMA_VERSION,
      proposalId: `bsp_${createHash("sha256")
        .update(`${cluster.clusterId}:${now.toISOString().slice(0, 10)}`)
        .digest("hex")
        .slice(0, 12)}`,
      clusterId: cluster.clusterId,
      category: cluster.category,
      hypothesis: template.hypothesis(cluster),
      change: {
        surface: template.surface,
        files: [...template.files],
        description: template.change,
      },
      predictedImprovement: {
        metric: template.metric,
        baseline: isCompletion ? 25 : cluster.count,
        target: isCompletion ? 35 : Math.max(0, Math.floor(cluster.count / 2)),
        unit: template.unit,
      },
      verification: {
        tests: [...template.tests],
        goldenTopics: true,
        qaScoreMinDelta: 0,
      },
      rollback: {
        condition: "Golden topics hoặc test liên quan đỏ, hoặc QA score trung bình giảm sau áp dụng",
        action: "Revert commit áp dụng, ghi ledger rolled_back kèm điểm trước/sau",
      },
      budget: { rounds: 1, costUsd: 0, minutes: 30 },
      evidenceRefs: [...cluster.evidenceRefs],
      evidenceCount: cluster.count,
      lockedClaimsAcknowledged: true,
      status: "proposed",
      createdAt: now.toISOString(),
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      scoreBefore: cluster.meanQaScore,
      scoreAfter: null,
    };
    const validation = validateBoundedProposal(proposal, {
      proposalsCreatedToday: createdToday + proposals.length,
    });
    if (validation.ok) proposals.push(proposal);
  }
  return proposals;
}

export interface BoundedLedger {
  version: 1;
  updatedAt: string;
  proposals: BoundedProposal[];
}

export function resolveBoundedLedgerPath(storePath?: string): string {
  if (storePath) return storePath;
  if (process.env.M811_BOUNDED_SINGULARITY_LEDGER) {
    return process.env.M811_BOUNDED_SINGULARITY_LEDGER;
  }
  return path.resolve(process.cwd(), "data", "m811_bounded_singularity_ledger.json");
}

export function loadBoundedLedger(storePath?: string): BoundedLedger {
  const file = resolveBoundedLedgerPath(storePath);
  try {
    if (!fs.existsSync(file)) return { version: 1, updatedAt: new Date(0).toISOString(), proposals: [] };
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as BoundedLedger;
    if (!Array.isArray(parsed.proposals)) throw new Error("ledger proposals không phải mảng");
    return parsed;
  } catch (err) {
    // Ledger hỏng thì dừng, không ghi đè mất lịch sử duyệt.
    throw new Error(`BOUNDED_LEDGER_UNREADABLE: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function saveBoundedLedger(ledger: BoundedLedger, storePath?: string): void {
  const file = resolveBoundedLedgerPath(storePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify({ ...ledger, updatedAt: new Date().toISOString() }, null, 2));
  fs.renameSync(tmp, file);
}

export function appendProposals(
  proposals: BoundedProposal[],
  storePath?: string,
): BoundedLedger {
  const ledger = loadBoundedLedger(storePath);
  const known = new Set(ledger.proposals.map((p) => p.proposalId));
  for (const proposal of proposals) {
    const validation = validateBoundedProposal(proposal, {
      proposalsCreatedToday: ledger.proposals.filter(
        (p) => p.createdAt.slice(0, 10) === proposal.createdAt.slice(0, 10),
      ).length,
    });
    if (!validation.ok) {
      throw new Error(`BOUNDED_PROPOSAL_INVALID: ${validation.errors.join("; ")}`);
    }
    if (!known.has(proposal.proposalId)) ledger.proposals.push(proposal);
  }
  saveBoundedLedger(ledger, storePath);
  return loadBoundedLedger(storePath);
}

const ALLOWED_TRANSITIONS: Record<ProposalStatus, ProposalStatus[]> = {
  proposed: ["approved", "rejected"],
  approved: ["applied", "rejected"],
  applied: ["rolled_back"],
  rejected: [],
  rolled_back: [],
};

export function transitionProposal(
  proposalId: string,
  next: ProposalStatus,
  opts: { decidedBy: string; note?: string; scoreAfter?: number | null; storePath?: string },
): BoundedProposal {
  const ledger = loadBoundedLedger(opts.storePath);
  const proposal = ledger.proposals.find((p) => p.proposalId === proposalId);
  if (!proposal) throw new Error(`BOUNDED_PROPOSAL_NOT_FOUND: ${proposalId}`);
  if (!ALLOWED_TRANSITIONS[proposal.status].includes(next)) {
    throw new Error(
      `BOUNDED_PROPOSAL_TRANSITION_INVALID: ${proposal.status} -> ${next}`,
    );
  }
  proposal.status = next;
  proposal.decidedBy = opts.decidedBy;
  proposal.decidedAt = new Date().toISOString();
  proposal.decisionNote = opts.note ?? null;
  if (opts.scoreAfter !== undefined) proposal.scoreAfter = opts.scoreAfter;
  saveBoundedLedger(ledger, opts.storePath);
  return proposal;
}
