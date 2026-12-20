/**
 * M8.11 — QAReport hợp nhất + vòng tự sửa có giới hạn
 * (Autonomous Universal Education Creator, lát cắt 3).
 *
 * Không xây hệ QA song song: builder này tổng hợp bằng chứng đã có trong
 * job M8.11 — M8.8 quality gate, unified verifier, visual frame QA,
 * P1.3 frame verification, Grok vision QA (nếu bật), scorecard kỹ thuật,
 * TopicBrief/DesignPlan — thành một QAReport duy nhất theo rubric spec
 * format (100 điểm). Thiếu bằng chứng thì check là UNAVAILABLE, trừ điểm
 * qua mẫu số và trần điểm rõ ràng; không bao giờ mặc định PASS.
 *
 * Repair: chỉ sửa lỗi deterministic được chỉ ra (overlay chữ, caption
 * timing, nhịp/payoff cue, loudness), tối đa 3 vòng, giữ best-so-far,
 * khoá claim đã kiểm chứng (repair không được đổi số liệu của claim
 * executable/canonical/sourced). Lỗi học thuật/bản quyền/nội dung sai
 * là không-sửa-được: báo fail trung thực, không vá ở tầng render.
 */
import {
  auditOnScreenText,
  sanitizeOnScreenText,
  buildSceneVisualEvents,
  layoutModeForScene,
  maxVisualEventGapSec,
  isTruncatedText,
  deriveSceneMechanism,
  buildSceneTextAnchors,
  isMetaText,
  isNonPhysicalMechanismElement,
  isTextAnchorTautology,
  isForeignLanguageText,
  isPureNumberText,
  isGenericRoleLabel,
  isGenericMechanismLabel,
  hasMaskedStatPlaceholder,
  payoffGateNumberSet,
  payoffPropositionIssues,
  derivePayoffProposition,
  stripRoleLabelPrefix,
  hasCaptionRolePrefix,
  sceneGraphSignature,
  isSupportedMechanismPrimitive,
  maskPayoffNumbers,
  validateSceneVisualAsset,
  assetCreditPresent,
  SCENE_LAYOUT_MODES,
  type DesignPlan,
} from "./designPlan.js";
import { classifyPostPackageIssueCode, validateDesignPlanBottomCaptions, validateDesignPlanPackaging } from "./postPackage.js";
import type { TopicBrief } from "./topicBrief.js";
import type { UnifiedVerificationReport } from "./unifiedContentVerifier.js";
import type { M811VisualFrameQaResult } from "./visualFrameQa.js";
import type { M811GrokVisionQaResult } from "./grokVisionQa.js";
import type { P1VerificationSummary } from "../m89/p1FrameVerification.js";
import type { SubtitleTimingInfo } from "./subtitleTiming.js";
import type { OcrEvidenceResult } from "./ocrEvidence.js";
import {
  M89_SCENE_GRAPH_NODE_KINDS,
  assessM89SceneGraph,
} from "../m89/types.js";
import { expandCaptionCuesToKaraoke, auditVietnameseSubtitleCues } from "../m89/videoLocalization.js";
import { nextVisualGrammar } from "../m89/visualGrammar.js";
import { numbersIn } from "./numbers.js";

export const QA_REPORT_SCHEMA_VERSION = "qa-report.v1" as const;
export const QA_PUBLISH_THRESHOLD = 85;
export const QA_MIN_EVIDENCE_COVERAGE = 0.85;
export const QA_MAX_REPAIR_ROUNDS = 3;

export type QaDimensionId =
  | "academic"
  | "rhythm_retention"
  | "visual"
  | "text"
  | "audio"
  | "packaging";

export type QaCheckStatus = "PASS" | "FAIL" | "UNAVAILABLE";
export type QaDecision = "publishable" | "repair" | "fail";
export type QaIssueSeverity = "critical" | "error" | "warning" | "info";
export type RepairActionKind =
  | "overlay_text"
  | "caption_timing"
  | "scene_duration"
  | "label_fix"
  | "audio_mix"
  | "hook_rewrite"
  | "eye_path"
  | "visual_grammar"
  | "progression_rewrite"
  | "payoff_stat_gate";

export const QA_RUBRIC: ReadonlyArray<{
  id: QaDimensionId;
  label: string;
  maxScore: number;
  mandatory: boolean;
}> = [
  { id: "academic", label: "Học thuật", maxScore: 25, mandatory: true },
  { id: "rhythm_retention", label: "Nhịp / retention", maxScore: 20, mandatory: false },
  { id: "visual", label: "Hình", maxScore: 15, mandatory: true },
  { id: "text", label: "Chữ", maxScore: 15, mandatory: false },
  { id: "audio", label: "Âm thanh", maxScore: 10, mandatory: false },
  { id: "packaging", label: "Đóng gói", maxScore: 15, mandatory: false },
];

export interface QaCheck {
  checkId: string;
  dimension: QaDimensionId;
  label: string;
  status: QaCheckStatus;
  /** Trọng số trong dimension; UNAVAILABLE vẫn nằm ở mẫu số nên bị trừ điểm. */
  weight: number;
  /** Bằng chứng bắt buộc: UNAVAILABLE ở check này thì trần điểm 84, không publishable. */
  mandatoryEvidence: boolean;
  evidence: string;
  source: string;
}

export interface QaIssue {
  issueId: string;
  dimension: QaDimensionId;
  severity: QaIssueSeverity;
  code: string;
  sceneIndex: number | null;
  message: string;
  evidenceRef: string;
  autoRepairable: boolean;
  repairKind: RepairActionKind | null;
  /** Đường dẫn đích trong DesignPlan, ví dụ designPlan.overlayCues[0].text */
  target: string | null;
}

export interface QaDimensionScore {
  id: QaDimensionId;
  label: string;
  maxScore: number;
  score: number;
  mandatory: boolean;
  checks: QaCheck[];
}

export interface QAReport {
  schemaVersion: typeof QA_REPORT_SCHEMA_VERSION;
  jobId: string;
  round: number;
  mp4Sha256: string | null;
  overallScore: number;
  /** Điểm trước khi áp trần bằng chứng, để truy vết vì sao bị cap. */
  uncappedScore: number;
  scoreCap: number | null;
  scoreCapReason: string | null;
  evidenceCoverage: number;
  decision: QaDecision;
  decisionReason: string;
  dimensions: QaDimensionScore[];
  issues: QaIssue[];
  layersRun: string[];
  layersUnavailable: Array<{ layer: string; reason: string }>;
  createdAt: string;
}

export interface RepairAction {
  actionId: string;
  jobId: string;
  round: number;
  issueId: string;
  kind: RepairActionKind;
  target: string;
  before: string;
  after: string;
  appliedBy: "deterministic";
  applied: boolean;
  revalidated: boolean;
  resolved: boolean;
  scoreBefore: number;
  scoreAfter: number | null;
  createdAt: string;
}

/** Subset cấu trúc của M8.8 report — tránh phụ thuộc vòng vào m88 engine. */
export interface QaM88ReportInput {
  weightedScore?: number;
  overallEvidenceCoverage?: number;
  criticalIssues?: ReadonlyArray<{
    code?: string;
    category?: string;
    severity?: string;
    message?: string;
    recommendedAction?: string;
    evidenceRef?: string;
  }>;
  warnings?: ReadonlyArray<{
    code?: string;
    category?: string;
    severity?: string;
    message?: string;
    recommendedAction?: string;
    evidenceRef?: string;
  }>;
  categoryScores?: ReadonlyArray<{ category: string; score: number; evidenceCoverage?: number }>;
  releaseGate?: { decision?: string; reason?: string };
}

export interface BuildQaReportInput {
  jobId: string;
  round?: number;
  mp4Sha256?: string | null;
  topicBrief?: TopicBrief | null;
  designPlan?: DesignPlan | null;
  designPlanValidation?: { valid: boolean; gate: string; errors: string[]; warnings: string[] } | null;
  m88QualityReport?: QaM88ReportInput | null;
  unifiedVerification?: UnifiedVerificationReport | null;
  visualFrameQa?: M811VisualFrameQaResult | null;
  grokVisionQa?: M811GrokVisionQaResult | null;
  p1FrameVerification?: P1VerificationSummary | null;
  scorecard?: {
    score: number;
    dimensions: ReadonlyArray<{ id: string; status: string; score: number; detail: string }>;
    blockers?: string[];
  } | null;
  audio?: {
    actualAudioMode?: string | null;
    voiceUsed?: boolean;
    musicAvailable?: boolean;
    fallbackReason?: string | null;
    loudnormApplied?: boolean;
    loudnessLufs?: number | null;
    truePeakDbtp?: number | null;
  } | null;
  subtitleTiming?: SubtitleTimingInfo | null;
  /** OCR chữ trên frame render (chỉ khi máy có tesseract); thiếu thì UNAVAILABLE. */
  ocr?: OcrEvidenceResult | null;
  safeZoneCompliant?: boolean | null;
  packaging?: {
    coverPresent?: boolean;
    captionPresent?: boolean;
    hashtagsCount?: number;
    musicAttributionPresent?: boolean;
    commentPromptPresent?: boolean;
  } | null;
  durationSec?: number | null;
  targetDurationSec?: number | null;
  now?: Date;
}

const VERIFIED = new Set(["executable", "canonical", "sourced"]);
const HOOK_MAX_WORDS = 9;
const OVERLAY_MAX_CHARS = 48;
const LABEL_MAX_WORDS = 7;

function words(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}

/**
 * QA scene graph (contract scene-graph.v1) đọc structural qua unknown:
 * type DesignPlan phía designPlan.ts có thể chưa khai mechanism.graph,
 * QA không phụ thuộc file đó. Scene không khai graph = plan cũ, không
 * trừ điểm; chỉ scene CÓ graph mới bị gate rỗng/kind lạ/nhãn lệch/mồ côi.
 */
interface SceneGraphQa {
  present: boolean;
  empty: boolean;
  /** Node kind ngoài registry renderer (không vẽ được). */
  undrawableNodes: string[];
  /** Nhãn node không neo mechanism.elements. */
  unanchoredLabels: string[];
  /** Node không nối edge nào (graph >1 node) / edge trỏ node không tồn tại. */
  orphans: string[];
  /** Chữ ký tập kind+label+edge (bỏ seed/id) để bắt graph lặp nguyên trạng. */
  signature: string | null;
}

function normalizeGraphLabel(text: unknown): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}\s%°.,/+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function assessSceneGraphForQa(mechanism: unknown): SceneGraphQa {
  const absent: SceneGraphQa = {
    present: false, empty: false, undrawableNodes: [],
    unanchoredLabels: [], orphans: [], signature: null,
  };
  if (!mechanism || typeof mechanism !== "object") return absent;
  const graph = (mechanism as { graph?: unknown }).graph;
  if (graph == null) return absent;
  const assessment = assessM89SceneGraph(graph);
  if (assessment.status === "empty") return { ...absent, present: true, empty: true };
  const rawNodes = (graph as { nodes: unknown[] }).nodes;
  const rawEdges = Array.isArray((graph as { edges?: unknown }).edges)
    ? ((graph as { edges: unknown[] }).edges)
    : [];
  const elements = Array.isArray((mechanism as { elements?: unknown }).elements)
    ? ((mechanism as { elements: unknown[] }).elements).map(normalizeGraphLabel).filter(Boolean)
    : [];
  const nodes = rawNodes.map((n) => {
    const node = (n && typeof n === "object" ? n : {}) as Record<string, unknown>;
    return {
      id: String(node.id ?? ""),
      kind: String(node.kind ?? ""),
      label: String(node.label ?? ""),
      role: String(node.role ?? ""),
    };
  });
  const undrawableNodes = nodes
    .filter((n) => !M89_SCENE_GRAPH_NODE_KINDS.has(n.kind))
    .map((n) => `"${n.label || n.id || "?"}" (kind "${n.kind || "thiếu"}")`);
  // Node họ số mũ/Avogadro (sub-variant: hằng số Avogadro/phân tử
  // nước/trường hạt/cơ thể) neo chính phần tử nó vẽ như validator
  // sceneGraph — không bắt chứa trong mechanism.elements.
  const exponentRoles = new Set([
    "human_body", "atom_field", "exponent_ladder", "mole_bridge",
    "avogadro_constant", "body_mass", "water_molecule", "element_atom",
    "atom_exchange",
  ]);
  const iceRoles = new Set([
    "floating_ice", "ice_sheet", "lake_water", "fish_under_ice",
    "open_lattice", "density_compare", "insulating_layer",
  ]);
  const unanchoredLabels = nodes
    .filter((n) => {
      const label = normalizeGraphLabel(n.label);
      if (!label) return true;
      if (exponentRoles.has(n.role) &&
          /\b(co the nguoi|nguyen tu|thang luy thua|so mol|avogadro|phan tu nuoc|trao doi khi|khoi luong)\b/.test(label)) {
        return false;
      }
      if (iceRoles.has(n.role) &&
          /\b(cuc bang|lop bang|mat ho|nuoc long|ca duoi|mang lien ket hydro|mat do bang|mat do nuoc|day ho|chat ran chim)\b/.test(label)) {
        return false;
      }
      return !elements.some((el) =>
        label === el ||
        (label.length >= 3 && el.length >= 3 &&
          (label.includes(el) || el.includes(label))));
    })
    .map((n) => `"${n.label || "(nhãn trống)"}"`);
  const nodeIds = new Set(nodes.map((n) => n.id).filter(Boolean));
  const degree = new Map<string, number>();
  const orphans: string[] = [];
  for (const rawEdge of rawEdges) {
    const edge = (rawEdge && typeof rawEdge === "object" ? rawEdge : {}) as Record<string, unknown>;
    const from = String(edge.from ?? "");
    const to = String(edge.to ?? "");
    if (!nodeIds.has(from) || !nodeIds.has(to)) {
      orphans.push(`edge "${from || "?"} -> ${to || "?"}" trỏ node không tồn tại`);
      continue;
    }
    degree.set(from, (degree.get(from) ?? 0) + 1);
    degree.set(to, (degree.get(to) ?? 0) + 1);
  }
  if (nodes.length > 1) {
    for (const n of nodes) {
      if (!n.id || (degree.get(n.id) ?? 0) === 0) {
        orphans.push(`node "${n.label || n.id || "?"}" không nối edge nào`);
      }
    }
  }
  const keyById = new Map(nodes.map((n) => [n.id, `${n.kind}:${normalizeGraphLabel(n.label)}`]));
  const nodePart = nodes.map((n) => `${n.kind}:${normalizeGraphLabel(n.label)}`).sort().join(",");
  const edgePart = rawEdges
    .map((rawEdge) => {
      const edge = (rawEdge && typeof rawEdge === "object" ? rawEdge : {}) as Record<string, unknown>;
      const from = String(edge.from ?? "");
      const to = String(edge.to ?? "");
      return `${keyById.get(from) ?? from}->${keyById.get(to) ?? to}:` +
        `${normalizeGraphLabel(edge.relation)}:${normalizeGraphLabel(edge.label)}`;
    })
    .sort()
    .join(",");
  return {
    present: true,
    empty: false,
    undrawableNodes,
    unanchoredLabels,
    orphans,
    signature: `${nodePart}|${edgePart}`,
  };
}
function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

class ReportBuilder {
  checks: QaCheck[] = [];
  issues: QaIssue[] = [];
  layersRun = new Set<string>();
  layersUnavailable: Array<{ layer: string; reason: string }> = [];
  private issueSeq = 0;

  check(
    dimension: QaDimensionId,
    checkId: string,
    label: string,
    status: QaCheckStatus,
    weight: number,
    evidence: string,
    source: string,
    mandatoryEvidence = false
  ): void {
    this.checks.push({ checkId, dimension, label, status, weight, mandatoryEvidence, evidence, source });
    if (status !== "UNAVAILABLE") this.layersRun.add(source);
  }

  issue(
    dimension: QaDimensionId,
    severity: QaIssueSeverity,
    code: string,
    message: string,
    evidenceRef: string,
    autoRepairable: boolean,
    repairKind: RepairActionKind | null = null,
    target: string | null = null,
    sceneIndex: number | null = null
  ): void {
    const key = `${code}|${message}`;
    if (this.issues.some((i) => `${i.code}|${i.message}` === key)) return;
    this.issueSeq += 1;
    this.issues.push({
      issueId: `qa_issue_${this.issueSeq}`,
      dimension,
      severity,
      code,
      sceneIndex,
      message,
      evidenceRef,
      autoRepairable,
      repairKind,
      target,
    });
  }

  unavailable(layer: string, reason: string): void {
    if (!this.layersUnavailable.some((l) => l.layer === layer)) {
      this.layersUnavailable.push({ layer, reason });
    }
  }
}

/**
 * Cổng stat payoff vòng 3 (đồng bộ validator PAYOFF_STAT_LEAK của
 * designPlan): số trong payoff text (bỏ số generic 0/1/2) là stat/evidence
 * đáp án — chỉ hiện từ payoff.atSec. Trước mốc đó mọi bề mặt chữ hiển thị
 * (overlay/milestone/anchorBadge/payoffEarly/nhãn scene/event/anchor/
 * mechanism.process) phải ẩn/mask "?", anchorBadge phải khai
 * startSec >= payoff.atSec + placeholderText. "Payoff sớm <=2s" của vòng
 * cũ là lộ đáp án hook, không còn là PASS.
 */
export function payoffGateNumbers(plan: DesignPlan): Set<string> {
  // Dùng chung cổng với builder/validator: cơ số 10 của "7×10²⁷"
  // không phải stat payoff — hằng số Avogadro 6,022×10²³ hiện trước
  // payoff không bị coi là lộ đáp án.
  return payoffGateNumberSet(plan.payoff.text);
}

export function payoffStatLeaks(plan: DesignPlan): string[] {
  const gateNumbers = payoffGateNumbers(plan);
  const contains = (text: string): boolean =>
    numbersIn(text).some((n) => gateNumbers.has(n));
  const at = plan.payoff.atSec;
  const leaks: string[] = [];
  for (const cue of plan.overlayCues ?? []) {
    if (cue.fromSec < at - 0.01 && contains(cue.text)) {
      leaks.push(`overlay ${cue.role} "${cue.text}" hiện số payoff từ ${cue.fromSec}s`);
    }
  }
  for (const milestone of plan.milestones ?? []) {
    if (milestone.atSec < at - 0.01 && contains(milestone.text)) {
      leaks.push(`milestone "${milestone.text}" hiện số payoff từ ${milestone.atSec}s`);
    }
  }
  if (plan.payoffEarly && plan.payoffEarly.atSec < at - 0.01 &&
      contains(plan.payoffEarly.text)) {
    leaks.push(
      `payoffEarly hiện stat payoff từ ${plan.payoffEarly.atSec}s trước mốc payoff ${at}s`);
  }
  if (plan.anchorBadge) {
    const badge = plan.anchorBadge;
    if (badge.startSec === undefined || badge.startSec < at - 0.01) {
      if (contains(badge.text)) {
        leaks.push(
          `anchorBadge "${badge.text}" chứa số payoff nhưng startSec=${badge.startSec ?? "thiếu"} trước mốc payoff ${at}s`);
      } else if (badge.startSec === undefined) {
        leaks.push(`anchorBadge "${badge.text}" thiếu startSec (contract vòng 3: startSec >= payoff + placeholder)`);
      }
    }
    if (!badge.placeholderText?.trim()) {
      leaks.push(`anchorBadge "${badge.text}" thiếu placeholderText hiện trước startSec`);
    }
  }
  for (const scene of plan.scenes ?? []) {
    if (scene.startSec >= at - 0.01) continue;
    const surfaces: Array<[string, string]> = [
      ...(scene.visual?.labels ?? []).map((t) => ["nhãn", t] as [string, string]),
      ...(scene.visual?.onScreenText ?? []).map((t) => ["onScreenText", t] as [string, string]),
      ...(scene.visual?.events ?? []).map((e) => ["nhãn bước", e.label] as [string, string]),
      ...(scene.visual?.textAnchors ?? []).map((a) => ["textAnchor", a.text] as [string, string]),
      ...(scene.visual?.mechanism?.process
        ? [["mechanism.process", scene.visual.mechanism.process] as [string, string]]
        : []),
    ];
    for (const [kind, text] of surfaces) {
      if (contains(text)) {
        leaks.push(`scene ${scene.sceneIndex} ${kind} "${text}" hiện số payoff từ ${scene.startSec}s`);
      }
    }
  }
  return leaks;
}


/**
 * Cổng publishable TikTok (làn 18, job ISS 2026-12-19): QA 95 cho video
 * 90s music-only xoay vòng 4 claim, nhãn template/mảnh, caption vai,
 * payoff ở 80s, cover cụt, caption thừa "1." là chấm quá dễ. Các helper
 * dưới bắt đúng họ bệnh đó ở tầng QA: lỗi cổng là error chặn
 * publishable, nhiều lỗi cổng thì trần điểm 84.
 */
function publishGateNorm(text: unknown): string {
  return normalizeGraphLabel(text).replace(/\?/g, " ").replace(/\s+/g, " ").trim();
}

function eventCoreLabel(label: string): string {
  let t = publishGateNorm(label);
  // publishGateNorm đã xoá dấu hai chấm: bóc tiền tố pha theo cụm cụ thể.
  t = t.replace(
    /^(khi bien doi tiep dien|khi trang thai ro dan|khi doi chieu ket qua|khi kiem chung lai|luc bat dau|o trang thai cuoi|khi trang thai thay doi)\s+/,
    ""
  );
  t = t.replace(/\s+(khi bien doi tiep dien|khi trang thai ro dan|khi doi chieu ket qua|khi kiem chung lai|o trang thai cuoi)$/, "");
  t = t.replace(/\s*\(buoc [a-z]+\)$/, "");
  return t.trim();
}

const PUBLISH_TEMPLATE_CORES = new Set([
  "trang thai doi dan", "dieu kien dang xet", "tinh huong kiem chung",
  "doi chieu hai phia", "co che dang dien ra tren hinh",
  "luc lam vat doi chuyen dong", "su that o 400 km",
]);

function publishLabelFragmentHits(plan: DesignPlan): string[] {
  const hits: string[] = [];
  for (const sc of plan.scenes ?? []) {
    const mech = sc.visual?.mechanism;
    const surfaces: Array<[string, string]> = [
      ...(mech?.elements ?? []).map((t) => ["element", t] as [string, string]),
      ...(((mech as { graph?: { nodes?: Array<{ label?: string }> } } | undefined)?.graph?.nodes ?? [])
        .map((n) => ["node", String(n.label ?? "")] as [string, string])),
    ];
    for (const [kind, raw] of surfaces) {
      const t = String(raw || "").trim();
      const f = publishGateNorm(t);
      if (!f) continue;
      const sameSide = f.match(/^so sanh (.+) va (.+)$/);
      const bad =
        /^(noi dung cua chu de|cau hoi nguoc|ca hai|tuong duong|einstein nang|lay thuc|hoc hanh|thang man tinh|dieu kien|ghi nho|mau sac|cam nhan)$/.test(f) ||
        /^(protagonist|initial discussion|manchurian|his failure|suppress them|seven days)/.test(f) ||
        /\b[a-z][A-Z]{2,}\b/.test(t) || // iSS: hỏng hoa/thường khi trích cụm
        /^toc (?!do\b)/.test(f) || // "tốc quỹ đạo": cụt mất "độ"
        /^(dan|chiu|cong|bay|roi|cham|het|phi) /.test(f) ||
        / (cua vat the|trong co che)$/.test(f) ||
        /^trang thai con lai cua /.test(f) ||
        /^lien ket cua /.test(f) ||
        Boolean(sameSide && sameSide[1] === sameSide[2]);
      if (bad) hits.push(`scene ${sc.sceneIndex} ${kind} "${t}"`);
    }
  }
  return hits;
}

export function buildQaReport(input: BuildQaReportInput): QAReport {
  const b = new ReportBuilder();
  const brief = input.topicBrief ?? null;
  const plan = input.designPlan ?? null;
  const m88 = input.m88QualityReport ?? null;
  const unified = input.unifiedVerification ?? null;
  const visual = input.visualFrameQa ?? null;
  const grok = input.grokVisionQa ?? null;
  const p1 = input.p1FrameVerification ?? null;

  // ── Học thuật ──────────────────────────────────────────────────────────
  if (!brief) {
    b.check("academic", "claims_verified", "Claim cốt lõi đã kiểm chứng", "UNAVAILABLE", 3,
      "Không có TopicBrief trong job", "topic_brief", true);
    b.unavailable("topic_brief", "job chưa có TopicBrief");
  } else {
    const core = brief.claims.filter((c) => c.mustShowOnScreen);
    const badCore = core.filter((c) => !VERIFIED.has(c.verifiability));
    const verifiedRatio = brief.claims.length === 0
      ? 0
      : brief.claims.filter((c) => VERIFIED.has(c.verifiability)).length / brief.claims.length;
    if (badCore.length > 0) {
      b.check("academic", "claims_verified", "Claim cốt lõi đã kiểm chứng", "FAIL", 3,
        `${badCore.length} claim mustShowOnScreen chưa kiểm chứng được`, "topic_brief", true);
      b.issue("academic", "critical", "CORE_CLAIM_UNVERIFIABLE",
        `Claim cốt lõi không kiểm chứng được: ${badCore.map((c) => c.claimId).join(", ")}`,
        "topicBrief.claims", false);
    } else if (brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
      b.check("academic", "claims_verified", "Claim cốt lõi đã kiểm chứng", "FAIL", 3,
        `TopicBrief hạ cấp ${brief.coverage.downgrade}`, "topic_brief", true);
      b.issue("academic", "critical", "TOPIC_BRIEF_BLOCKED",
        brief.coverage.downgradeReason ?? `TopicBrief ${brief.coverage.downgrade}`,
        "topicBrief.coverage", false);
    } else {
      b.check("academic", "claims_verified", "Claim cốt lõi đã kiểm chứng",
        verifiedRatio >= 0.5 ? "PASS" : "FAIL", 3,
        `${Math.round(verifiedRatio * 100)}% claim executable/canonical/sourced, coverage=${brief.coverage.mode}`,
        "topic_brief", true);
      if (verifiedRatio < 0.5) {
        b.issue("academic", "error", "CLAIM_EVIDENCE_THIN",
          "Dưới một nửa claim có bằng chứng kiểm chứng được", "topicBrief.claims", false);
      }
    }
  }

  const m88Academic = (m88?.categoryScores ?? []).filter((c) =>
    c.category === "semantic_correctness" || c.category === "scientific_and_algorithm_correctness");
  if (!m88) {
    b.check("academic", "m88_academic_gate", "M8.8 semantic/scientific gate", "UNAVAILABLE", 2,
      "Không có M8.8 quality report", "m88", true);
    b.unavailable("m88", "job chưa có M8.8 quality report");
  } else if (m88Academic.length === 0) {
    b.check("academic", "m88_academic_gate", "M8.8 semantic/scientific gate", "UNAVAILABLE", 2,
      "M8.8 report thiếu categoryScores học thuật", "m88", true);
    b.unavailable("m88", "thiếu categoryScores học thuật");
  } else {
    const avg = m88Academic.reduce((s, c) => s + c.score, 0) / m88Academic.length;
    b.check("academic", "m88_academic_gate", "M8.8 semantic/scientific gate",
      avg >= 75 && m88.releaseGate?.decision !== "BLOCKED" ? "PASS" : "FAIL", 2,
      `điểm học thuật M8.8 trung bình ${Math.round(avg)}, gate=${m88.releaseGate?.decision ?? "?"}`,
      "m88", true);
  }

  if (!unified) {
    b.check("academic", "unified_fact_check", "Unified scientific fact check", "UNAVAILABLE", 2,
      "Chưa chạy unified verifier", "unified_verifier", true);
    b.unavailable("unified_verifier", "chưa chạy unified verifier");
  } else {
    const factHigh = unified.issues.filter(
      (i) => i.layer === "scientific_fact_check" && i.severity === "High");
    const ran = unified.layersRun.includes("scientific_fact_check");
    b.check("academic", "unified_fact_check", "Unified scientific fact check",
      !ran ? "UNAVAILABLE" : factHigh.length === 0 ? "PASS" : "FAIL", 2,
      ran ? `${factHigh.length} lỗi High ở fact check` : "layer fact check không chạy",
      "unified_verifier", true);
    for (const i of factHigh) {
      b.issue("academic", "critical", "SCIENTIFIC_FACT_HIGH", i.message,
        "unified.scientific_fact_check", false);
    }
  }

  if (grok && grok.status !== "SKIPPED") {
    const contentHigh = grok.findings.filter((f) => f.severity === "High");
    b.check("academic", "vision_content_review", "Vision QA nội dung",
      grok.status === "BLOCKED" || contentHigh.length > 0 ? "FAIL" : "PASS", 1,
      `vision status=${grok.status}, high=${grok.highCount}`, "vision_qa");
    if (grok.status === "BLOCKED") {
      b.issue("academic", "critical", "VISION_QA_BLOCKED", grok.reviewerSummary,
        "grokVisionQa", false);
    }
  } else {
    b.check("academic", "vision_content_review", "Vision QA nội dung", "UNAVAILABLE", 1,
      "Vision QA tắt/không chạy (opt-in)", "vision_qa");
    b.unavailable("vision_qa", "vision QA tắt hoặc bị skip");
  }

  // ── Nhịp / retention ───────────────────────────────────────────────────
  if (!plan) {
    b.check("rhythm_retention", "hook_promise", "Hook 2 giây đầu", "UNAVAILABLE", 3,
      "Không có DesignPlan", "design_plan", true);
    b.check("rhythm_retention", "payoff_timing", "Payoff đúng nhịp", "UNAVAILABLE", 2,
      "Không có DesignPlan", "design_plan");
    b.unavailable("design_plan", "job chưa có DesignPlan");
  } else {
    const hookWords = words(plan.hook.text).length;
    const hookOk = plan.format === "A_music_only" ? hookWords > 0 : hookWords > 0 && hookWords <= HOOK_MAX_WORDS;
    b.check("rhythm_retention", "hook_promise", "Hook 2 giây đầu", hookOk ? "PASS" : "FAIL", 3,
      `hook "${plan.hook.text}" (${hookWords} từ, format ${plan.format})`, "design_plan", true);
    if (!hookOk) {
      b.issue("rhythm_retention", "error", "HOOK_TOO_LONG",
        `Hook ${hookWords} từ, vượt ${HOOK_MAX_WORDS} từ đọc trong 1 giây`,
        "designPlan.hook.text", true, "hook_rewrite", "designPlan.hook.text");
    }
    // Long videos: payoff near the end is correct rhythm; stat payoff
    // không lộ trước mốc payoff được chấm riêng (payoff_stat_gate).
    // Limit scales with duration.
    const payoffLimit = Math.max(
      plan.format === "C_explainer_voice" ? 25 : 21,
      plan.durationTargetSec - 10,
    );
    const payoffOk = plan.payoff.atSec <= payoffLimit && plan.payoff.atSec > 0;
    b.check("rhythm_retention", "payoff_timing", "Payoff đúng nhịp", payoffOk ? "PASS" : "FAIL", 2,
      `payoff tại ${plan.payoff.atSec}s (giới hạn ${payoffLimit}s)`, "design_plan");
    if (!payoffOk) {
      b.issue("rhythm_retention", "warning", "PAYOFF_LATE",
        `Payoff tại ${plan.payoff.atSec}s, muộn hơn ${payoffLimit}s`,
        "designPlan.payoff.atSec", true, "scene_duration", "designPlan.payoff.atSec");
    }
    // Vòng 3: bỏ "payoffEarly <=2s là PASS" (lộ đáp án hook frame đầu).
    // PASS khi stat payoff không lộ trước payoff.atSec trên mọi bề mặt
    // chữ, anchorBadge (nếu có) khai startSec/placeholder đúng contract,
    // payoffEarly nằm tại/sau mốc payoff và có thử thách kết. Lộ sớm =
    // FAIL trừ điểm + issue PAYOFF_STAT_LEAK chặn publishable.
    const statLeaks = payoffStatLeaks(plan);
    const badgeOk = !plan.anchorBadge ||
      ((plan.anchorBadge.startSec ?? -1) >= plan.payoff.atSec - 0.01 ||
        !numbersIn(plan.anchorBadge.text).some((n) => payoffGateNumbers(plan).has(n))) &&
      Boolean(plan.anchorBadge.placeholderText?.trim()) &&
      plan.anchorBadge.startSec !== undefined;
    const payoffGateOk = statLeaks.length === 0 && badgeOk &&
      Boolean(plan.payoffEarly) &&
      (plan.payoffEarly!.atSec >= plan.payoff.atSec - 0.01 ||
        !numbersIn(plan.payoffEarly!.text).some((n) => payoffGateNumbers(plan).has(n))) &&
      Boolean(plan.challengeEnding);
    b.check("rhythm_retention", "payoff_stat_gate",
      "Stat payoff gate sau mốc payoff + anchor badge placeholder + thử thách kết",
      payoffGateOk ? "PASS" : "FAIL", 2,
      statLeaks.length > 0
        ? `lộ stat payoff trước ${plan.payoff.atSec}s: ${statLeaks.slice(0, 4).join("; ")}${statLeaks.length > 4 ? ` (+${statLeaks.length - 4} chỗ)` : ""}`
        : `payoff=${plan.payoff.atSec}s payoffEarly=${plan.payoffEarly?.atSec ?? "?"}s anchor=${plan.anchorBadge ? `"${plan.anchorBadge.text}" startSec=${plan.anchorBadge.startSec ?? "thiếu"} placeholder="${plan.anchorBadge.placeholderText ?? "thiếu"}"` : "none"} challenge=${plan.challengeEnding ? "yes" : "no"}`,
      "design_plan");
    if (statLeaks.length > 0) {
      b.issue("rhythm_retention", "error", "PAYOFF_STAT_LEAK",
        `Stat/evidence payoff lộ trước mốc payoff ${plan.payoff.atSec}s (${statLeaks.length} chỗ): ${statLeaks.slice(0, 4).join("; ")} — trước mốc chỉ ẩn/dấu hỏi, anchorBadge hiện text thật từ startSec >= payoff`,
        "designPlan.payoff.atSec", true, "payoff_stat_gate", "designPlan.payoffStatGate");
    }
    const longScenes = plan.scenes.filter((s) => s.endSec - s.startSec > 8);
    b.check("rhythm_retention", "scene_pacing", "Không đoạn chết dài", longScenes.length === 0 ? "PASS" : "FAIL", 1,
      longScenes.length === 0 ? `${plan.scenes.length} scenes, không scene nào >8s`
        : `scene ${longScenes.map((s) => s.sceneIndex).join(",")} dài >8s`, "design_plan");
  }
  if (visual && visual.status !== "SKIPPED") {
    b.check("rhythm_retention", "motion_detected", "Chuyển động trong scene",
      visual.motionDetected ? "PASS" : "FAIL", 2,
      `motionDelta=${visual.motionDelta ?? "?"}`, "visual_frame_qa");
    if (!visual.motionDetected) {
      b.issue("rhythm_retention", "warning", "MOTION_NOT_DETECTED",
        "Không đo thấy chuyển động trong scene đầu", "visualFrameQa.motionDelta", false);
    }
  } else {
    b.check("rhythm_retention", "motion_detected", "Chuyển động trong scene", "UNAVAILABLE", 2,
      "Visual frame QA bị skip/không có", "visual_frame_qa");
  }
  const duration = input.durationSec ?? null;
  const target = input.targetDurationSec ?? plan?.durationTargetSec ?? null;
  if (duration != null && target != null && target > 0) {
    const drift = Math.abs(duration - target) / target;
    b.check("rhythm_retention", "duration_match", "Thời lượng khớp mục tiêu",
      drift <= 0.15 ? "PASS" : "FAIL", 1,
      `${duration}s so với mục tiêu ${target}s`, "mp4_metadata");
  } else {
    b.check("rhythm_retention", "duration_match", "Thời lượng khớp mục tiêu", "UNAVAILABLE", 1,
      "Thiếu duration MP4 hoặc mục tiêu", "mp4_metadata");
  }

  // ── Hình ───────────────────────────────────────────────────────────────
  if (!visual || visual.status === "SKIPPED") {
    b.check("visual", "frame_qa", "Visual frame QA trên MP4 thật", "UNAVAILABLE", 3,
      visual ? "Visual frame QA bị skip (FFmpeg không decode được frame)" : "Chưa chạy visual frame QA",
      "visual_frame_qa", true);
    b.unavailable("visual_frame_qa", visual ? "bị skip" : "chưa chạy");
  } else {
    const ok = visual.openingNotBlack === true && visual.scenesVisuallyDistinct !== false &&
      visual.placeholderMosaic !== true;
    b.check("visual", "frame_qa", "Visual frame QA trên MP4 thật", ok ? "PASS" : "FAIL", 3,
      `openingLuma=${visual.openingLuma ?? "?"}, sceneDelta=${visual.avgSceneDelta ?? "?"}, status=${visual.status}`,
      "visual_frame_qa", true);
    if (visual.openingNotBlack === false) {
      b.issue("visual", "critical", "OPENING_BLACK_FRAME",
        "Frame mở đầu đen/tối", "visualFrameQa.openingLuma", false);
    }
    if (visual.placeholderMosaic === true) {
      b.issue("visual", "critical", "VISUAL_PLACEHOLDER_MOSAIC",
        `Board bị mosaic/checkerboard placeholder che kín (saturatedBoardFraction=${visual.saturatedBoardFraction ?? "?"})`,
        "visualFrameQa.saturatedBoardFraction", false);
    }
    if (visual.stageOccupancyFraction != null) {
      const vivid = visual.stageOccupancyFraction >= 0.06 && visual.motionDetected !== false &&
        visual.placeholderMosaic !== true;
      b.check("visual", "visual_vividness", "Hình trực quan chiếm khung và chuyển động",
        vivid ? "PASS" : "FAIL", 2,
        `stageOccupancy=${visual.stageOccupancyFraction}, motionDelta=${visual.motionDelta ?? "?"}, placeholder=${visual.placeholderMosaic ?? "?"}`,
        "visual_frame_qa", true);
      if (!vivid && visual.placeholderMosaic !== true) {
        b.issue("visual", "error", "VISUAL_NOT_VIVID",
          "Stage trống/tĩnh/hộp chữ: hình chưa kể chuyện trực quan, cần cảnh động theo visual grammar chiếm khung",
          "visualFrameQa.stageOccupancyFraction", true, "visual_grammar", "designPlan.visualGrammar");
      }
    }
    // Abigail 2026-12-15 bỏ nguyên tắc đường mắt: tâm chuyển động chỉ còn
    // là tín hiệu tham khảo (warning), không chặn QA. Chuẩn chặn là hình
    // trực quan đúng cơ chế + stage chiếm khung (VISUAL_NOT_VIVID trên).
    if (visual.eyePath && visual.eyePath.pathLength !== null) {
      const requiredZones = visual.eyePath.sceneCentroids.length >= 6 ? 3 : 2;
      const eyeOk = visual.eyePath.pathLength >= 0.35 && (visual.eyePath.distinctZones ?? 0) >= requiredZones;
      b.check("visual", "eye_movement_path", "Tâm chuyển động (tham khảo, không chặn)",
        eyeOk ? "PASS" : "UNAVAILABLE", 0,
        `pathLength=${visual.eyePath.pathLength}, distinctZones=${visual.eyePath.distinctZones}, centroids=${JSON.stringify(visual.eyePath.sceneCentroids)}`,
        "visual_frame_qa.eyePath");
      if (!eyeOk) {
        b.issue("visual", "warning", "EYE_PATH_STATIC",
          `Tâm chuyển động ít dịch chuyển (pathLength=${visual.eyePath.pathLength}, distinctZones=${visual.eyePath.distinctZones}) — chỉ tham khảo từ khi bỏ đường mắt, kiểm tra hình trực quan có đúng cơ chế không`,
          "visualFrameQa.eyePath", true, "visual_grammar", "designPlan.visualGrammar");
      }
    } else {
      b.check("visual", "eye_movement_path", "Tâm chuyển động (tham khảo, không chặn)",
        "UNAVAILABLE", 0, "Chưa đo được tâm chuyển động trên MP4", "visual_frame_qa.eyePath");
    }
    // Caption chồng cue (ca thật mất nhiệt: chữ vàng chồng/méo khi chuyển
    // cue) — audit timing plan, repair caption_timing clamp không chồng.
    const planCues = (input.designPlan?.scenes ?? [])
      .flatMap((s) => s.captionCues ?? [])
      .slice()
      .sort((a, b2) => a.startSec - b2.startSec);
    const overlap = planCues.find((c, i) => i > 0 && c.startSec < planCues[i - 1]!.endSec - 0.001);
    if (overlap) {
      b.issue("text", "error", "CAPTION_CUE_OVERLAP",
        `Caption cue "${overlap.text}" bắt đầu ${overlap.startSec}s trước khi cue trước kết thúc — hai cue chồng chữ khi chuyển cảnh`,
        "designPlan.scenes[].captionCues", true, "caption_timing", "designPlan.scenes[].captionCues");
    }
    // Lặp cảnh (Birthday 3 cảnh gốc lặp 5 vòng): hash nội dung scene.
    {
      const seen = new Map<string, number>();
      for (const sc of input.designPlan?.scenes ?? []) {
        const key = [sc.objective, sc.narration ?? "", (sc.captionCues ?? []).map((c) => c.text).join(" "), sc.visual?.description ?? ""]
          .join("|").toLowerCase().replace(/\s+/g, " ").trim();
        if (seen.has(key)) {
          b.issue("rhythm_retention", "error", "SCENE_REPEATED",
            `Scene ${sc.sceneIndex} lặp nguyên scene ${seen.get(key)} — 90s phải tiến triển ý mới, không loop 3 cảnh gốc`,
            "designPlan.scenes", true, "progression_rewrite", "designPlan.scenes");
          break;
        }
        seen.set(key, sc.sceneIndex);
      }
      const frag = (input.designPlan?.scenes ?? []).flatMap((sc) => sc.captionCues ?? [])
        .find((c) => /^[—\-–]/.test(c.text.trim()) || (c.text.trim().split(/\s+/).length === 1 && !/^\d/.test(c.text.trim())));
      if (frag) {
        b.issue("text", "error", "CAPTION_FRAGMENT",
          `Caption mảnh cụt: "${frag.text}" — karaoke phải là cụm có nghĩa`,
          "designPlan.scenes[].captionCues", true, "caption_timing", "designPlan.scenes[].captionCues");
      }
    }
    if (visual.scenesVisuallyDistinct === false) {
      b.issue("visual", "warning", "SCENES_NOT_DISTINCT",
        "Các scene không đủ khác biệt hình ảnh", "visualFrameQa.avgSceneDelta", false);
    }
  }
  // ── Cổng sát nội dung / chữ phải sát visual (Abigail 2026-12-18) ──────
  // Hình 13/15, Chữ 14/15 cho video Mpemba là QA không đo độ sát: scene
  // thiếu mechanism gắn claim, chữ treo không neo phần tử, hình lặp qua
  // nhiều claim, chữ cắt cụt/chồng, caption vỡ cụm đều trừ điểm/chặn.
  if (plan) {
    const scenes = plan.scenes ?? [];
    const mechMissing = scenes.filter((sc) => !sc.visual?.mechanism);
    // ── Cổng ngữ nghĩa CONTRACT+QA vòng 2 (job băng nổi) ──────────────
    // Chữ meta planner, element số trần/hook/nhãn vai, anchor tautology,
    // primitive ngoài registry, nhãn bước lặp, cover ngoại ngữ: mỗi họ
    // lỗi một mã rõ và trừ điểm Hình/Chữ thật, không còn Hình13/Chữ14.
    const jobLanguage = brief?.language ?? "vi";
    const metaHits: string[] = [];
    const nonPhysicalHits: string[] = [];
    const tautologyHits: string[] = [];
    const unknownPrimitiveHits: string[] = [];
    const repeatedLabelHits: string[] = [];
    const genericLabelHits: string[] = [];
    const foreignHits: string[] = [];
    if (plan.cover?.subtitle) {
      if (isMetaText(plan.cover.subtitle)) metaHits.push(`cover.subtitle: "${plan.cover.subtitle}"`);
      if (isForeignLanguageText(plan.cover.subtitle, jobLanguage) ||
          auditOnScreenText(plan.cover.subtitle, jobLanguage).length > 0) {
        foreignHits.push(`cover.subtitle: "${plan.cover.subtitle}" (job ${jobLanguage})`);
      }
    }
    if (plan.cover?.title && isMetaText(plan.cover.title)) {
      metaHits.push(`cover.title: "${plan.cover.title}"`);
    }
    const planLabelCounts = new Map<string, number>();
    for (const sc of scenes) {
      const mech = sc.visual?.mechanism;
      if (isMetaText(sc.objective) || isGenericRoleLabel(sc.objective)) {
        metaHits.push(`scene ${sc.sceneIndex} objective: "${sc.objective}"`);
      }
      for (const t of [...(sc.visual?.onScreenText ?? []), ...(sc.visual?.labels ?? [])]) {
        if (isMetaText(t)) metaHits.push(`scene ${sc.sceneIndex} onScreenText: "${t}"`);
        if (isGenericMechanismLabel(t) || hasMaskedStatPlaceholder(t)) {
          genericLabelHits.push(`scene ${sc.sceneIndex} nhãn: "${t}"`);
        }
      }
      if (mech) {
        if (!isSupportedMechanismPrimitive(mech.primitive)) {
          unknownPrimitiveHits.push(`scene ${sc.sceneIndex}: "${mech.primitive}"`);
        }
        if (isMetaText(mech.process)) {
          metaHits.push(`scene ${sc.sceneIndex} process: "${mech.process}"`);
        }
        for (const el of mech.elements ?? []) {
          if (isMetaText(el)) metaHits.push(`scene ${sc.sceneIndex} element: "${el}"`);
          else if (isNonPhysicalMechanismElement(el)) {
            nonPhysicalHits.push(`scene ${sc.sceneIndex}: "${el}"`);
          }
        }
        for (const node of mech.graph?.nodes ?? []) {
          if (isGenericMechanismLabel(node.label) || hasMaskedStatPlaceholder(node.label)) {
            genericLabelHits.push(`scene ${sc.sceneIndex} node graph: "${node.label}"`);
          }
        }
      }
      for (const a of sc.visual?.textAnchors ?? []) {
        if (isMetaText(a.text) || isMetaText(a.mechanism) || isMetaText(a.element)) {
          metaHits.push(`scene ${sc.sceneIndex} anchor: "${a.text}" / "${a.mechanism}"`);
        }
        if (isTextAnchorTautology(a.text, a.element)) {
          tautologyHits.push(`scene ${sc.sceneIndex}: "${a.text}" = "${a.element}"`);
        }
        if (isGenericMechanismLabel(a.text) || isGenericMechanismLabel(a.mechanism) ||
            hasMaskedStatPlaceholder(a.text)) {
          genericLabelHits.push(`scene ${sc.sceneIndex} anchor: "${a.text}"`);
        }
      }
      const sceneLabelCounts = new Map<string, number>();
      for (const ev of sc.visual?.events ?? []) {
        const key = ev.label.trim().toLowerCase();
        if (!key) continue;
        sceneLabelCounts.set(key, (sceneLabelCounts.get(key) ?? 0) + 1);
        planLabelCounts.set(key, (planLabelCounts.get(key) ?? 0) + 1);
        if (isMetaText(ev.label)) metaHits.push(`scene ${sc.sceneIndex} nhãn bước: "${ev.label}"`);
        if (isPureNumberText(ev.label) || isGenericRoleLabel(ev.label)) {
          repeatedLabelHits.push(`scene ${sc.sceneIndex}: nhãn bước số thuần/nhãn vai "${ev.label}"`);
        }
        if (isGenericMechanismLabel(ev.label) || hasMaskedStatPlaceholder(ev.label)) {
          genericLabelHits.push(`scene ${sc.sceneIndex} nhãn bước: "${ev.label}"`);
        }
      }
      for (const [label, count] of sceneLabelCounts) {
        if (count > 1) repeatedLabelHits.push(`scene ${sc.sceneIndex}: "${label}" x${count} trong scene`);
      }
    }
    for (const [label, count] of planLabelCounts) {
      if (count > 2) repeatedLabelHits.push(`"${label}" x${count} toàn plan`);
    }
    // ── Cổng scene graph (scene-graph.v1) ──────────────────────────────
    // Scene có graph: rỗng/kind lạ/nhãn không neo elements/node mồ côi
    // đều trừ điểm Hình thật (gộp vào 2 check semantic dưới) + issue
    // error chặn publishable. Scene không graph (plan cũ, primitive cũ):
    // không trừ điểm, chỉ ghi graph coverage x/y scene vào evidence.
    const graphQaByScene = scenes.map((sc) => ({
      sc,
      qa: assessSceneGraphForQa(sc.visual?.mechanism),
    }));
    const graphCoverage = graphQaByScene.filter((x) => x.qa.present).length;
    const graphEmptyHits: string[] = [];
    const graphUndrawableHits: string[] = [];
    const graphUnanchoredHits: string[] = [];
    const graphOrphanHits: string[] = [];
    for (const { sc, qa } of graphQaByScene) {
      if (!qa.present) continue;
      const target = "designPlan.scenes[].visual.mechanism.graph";
      if (qa.empty) {
        graphEmptyHits.push(`scene ${sc.sceneIndex}`);
        b.issue("visual", "error", "SCENE_GRAPH_EMPTY",
          `Scene ${sc.sceneIndex}: mechanism.graph khai mà rỗng (không có node) — renderer không có gì để vẽ cho cơ chế này`,
          target, true, "visual_grammar", target, sc.sceneIndex);
      }
      if (qa.undrawableNodes.length > 0) {
        graphUndrawableHits.push(`scene ${sc.sceneIndex}: ${qa.undrawableNodes.join(", ")}`);
        b.issue("visual", "error", "SCENE_GRAPH_UNDRAWABLE",
          `Scene ${sc.sceneIndex}: node graph kind ngoài registry renderer, không vẽ được: ${qa.undrawableNodes.join(", ")}`,
          target, true, "visual_grammar", target, sc.sceneIndex);
      }
      if (qa.unanchoredLabels.length > 0) {
        graphUnanchoredHits.push(`scene ${sc.sceneIndex}: ${qa.unanchoredLabels.join(", ")}`);
        b.issue("visual", "error", "SCENE_GRAPH_LABEL_UNANCHORED",
          `Scene ${sc.sceneIndex}: nhãn node graph không neo mechanism.elements (${(sc.visual?.mechanism?.elements ?? []).join(", ") || "thiếu elements"}): ${qa.unanchoredLabels.join(", ")} — chữ trên hình lệch phần tử cơ chế đang nói`,
          target, true, "visual_grammar", target, sc.sceneIndex);
      }
      if (qa.orphans.length > 0) {
        graphOrphanHits.push(`scene ${sc.sceneIndex}: ${qa.orphans.join(", ")}`);
        b.issue("visual", "error", "SCENE_GRAPH_ORPHAN",
          `Scene ${sc.sceneIndex}: graph có node mồ côi/edge hỏng: ${qa.orphans.join(", ")} — phần tử hiện trên hình không nối quan hệ cơ chế nào`,
          target, true, "visual_grammar", target, sc.sceneIndex);
      }
    }
    const graphIssueCount =
      graphEmptyHits.length + graphUndrawableHits.length +
      graphUnanchoredHits.length + graphOrphanHits.length;
    const graphOk = graphIssueCount === 0;
    const graphEvidence =
      `graph coverage ${graphCoverage}/${scenes.length} scene` +
      (graphOk ? "" :
        `, graph lỗi=${graphIssueCount} (rỗng=${graphEmptyHits.length} khôngVẽĐược=${graphUndrawableHits.length} nhãnLệch=${graphUnanchoredHits.length} mồCôi=${graphOrphanHits.length})`);
    const semanticVisualOk =
      metaHits.length === 0 && nonPhysicalHits.length === 0 &&
      tautologyHits.length === 0 && unknownPrimitiveHits.length === 0 && graphOk &&
      genericLabelHits.length === 0;
    b.check("visual", "semantic_mechanism_gate", "Cơ chế thật: không meta/element giả/tautology/primitive lạ/graph hỏng",
      semanticVisualOk ? "PASS" : "FAIL", 4,
      (semanticVisualOk
        ? "mechanism/element/anchor đều là vật thể-cơ chế thật"
        : `meta=${metaHits.length} elementGiả=${nonPhysicalHits.length} tautology=${tautologyHits.length} primitiveLạ=${unknownPrimitiveHits.length}`) +
        `; ${graphEvidence}`,
      "design_plan", true);
    const elementsPhysicalOk =
      nonPhysicalHits.length === 0 && unknownPrimitiveHits.length === 0 && graphOk;
    b.check("visual", "mechanism_elements_physical", "Element là vật thể/khái niệm thật của claim, graph vẽ được và neo element",
      elementsPhysicalOk ? "PASS" : "FAIL", 3,
      (elementsPhysicalOk
        ? "mọi element là vật thể/khái niệm, primitive thuộc registry"
        : [...nonPhysicalHits, ...unknownPrimitiveHits,
           ...graphEmptyHits.map((h) => `graph rỗng ${h}`),
           ...graphUndrawableHits, ...graphUnanchoredHits, ...graphOrphanHits]
            .slice(0, 4).join("; ")) + `; ${graphEvidence}`,
      "design_plan", true);
    const semanticTextOk =
      metaHits.length === 0 && tautologyHits.length === 0 &&
      repeatedLabelHits.length === 0 && foreignHits.length === 0 &&
      genericLabelHits.length === 0;
    b.check("text", "semantic_text_gate", "Chữ người xem: không meta/tautology/nhãn lặp/ngoại ngữ",
      semanticTextOk ? "PASS" : "FAIL", 4,
      semanticTextOk
        ? "chữ trên hình là nội dung claim đúng ngôn ngữ job"
        : `meta=${metaHits.length} tautology=${tautologyHits.length} nhãnLặp=${repeatedLabelHits.length} ngoạiNgữ=${foreignHits.length}`,
      "design_plan", true);
    b.check("text", "step_label_uniqueness", "Nhãn bước không lặp nguyên văn, neo nội dung",
      repeatedLabelHits.length === 0 ? "PASS" : "FAIL", 3,
      repeatedLabelHits.length === 0
        ? "mỗi nhãn bước một nội dung riêng"
        : repeatedLabelHits.slice(0, 4).join("; "),
      "design_plan", true);
    if (metaHits.length > 0) {
      b.issue("text", "critical", "META_TEXT_ON_SCREEN",
        `Chữ meta/planning lọt lên màn hình (${metaHits.length} chỗ): ${metaHits.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].visual", true, "visual_grammar", "designPlan.scenes[].visual");
    }
    if (nonPhysicalHits.length > 0) {
      b.issue("visual", "critical", "MECHANISM_ELEMENT_NOT_PHYSICAL",
        `Element mechanism không phải vật thể/khái niệm thật (${nonPhysicalHits.length} chỗ): ${nonPhysicalHits.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].visual.mechanism.elements", true, "visual_grammar", "designPlan.scenes[].visual.mechanism");
    }
    if (tautologyHits.length > 0) {
      b.issue("text", "critical", "TEXT_ANCHOR_TAUTOLOGY",
        `TextAnchor tautology, chữ chỉ lặp lại phần tử (${tautologyHits.length} chỗ): ${tautologyHits.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].visual.textAnchors", true, "visual_grammar", "designPlan.scenes[].visual.textAnchors");
    }
    if (unknownPrimitiveHits.length > 0) {
      b.issue("visual", "error", "UNKNOWN_MECHANISM_PRIMITIVE",
        `Primitive ngoài registry renderer: ${unknownPrimitiveHits.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].visual.mechanism.primitive", true, "visual_grammar", "designPlan.scenes[].visual.mechanism");
    }
    if (repeatedLabelHits.length > 0) {
      b.issue("text", "error", "STEP_LABEL_REPEATED",
        `Nhãn bước lặp/không neo nội dung (${repeatedLabelHits.length} chỗ): ${repeatedLabelHits.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].visual.events", true, "visual_grammar", "designPlan.scenes[].visual.events");
    }
    if (genericLabelHits.length > 0) {
      b.issue("text", "error", "GENERIC_MECHANISM_LABEL",
        `Nhãn ghép máy móc từ đối tượng generic/placeholder che số (${genericLabelHits.length} chỗ): ${genericLabelHits.slice(0, 4).join("; ")} — nhãn phải là đối tượng thật của claim`,
        "designPlan.scenes[].visual", true, "visual_grammar", "designPlan.scenes[].visual");
    }
    if (foreignHits.length > 0) {
      b.issue("text", "error", "FOREIGN_LANGUAGE_TEXT",
        `Chữ không đúng ngôn ngữ job: ${foreignHits.join("; ")}`,
        "designPlan.cover.subtitle", false);
    }
    const anchorBad = scenes.filter((sc) => {
      const mech = sc.visual?.mechanism;
      if (!mech) return false;
      const anchors = sc.visual?.textAnchors ?? [];
      return anchors.length === 0 || anchors.some((a) =>
        !mech.elements.includes(a.element) ||
        isTextAnchorTautology(a.text, a.element) ||
        isMetaText(a.text) || isMetaText(a.mechanism));
    });
    const mechOk = mechMissing.length === 0 && anchorBad.length === 0;
    b.check("visual", "text_visual_anchoring", "Chữ neo đúng phần tử visual theo claim",
      mechOk ? "PASS" : "FAIL", 3,
      mechOk
        ? `${scenes.length} scene đều có mechanism + textAnchors neo phần tử`
        : `thiếu mechanism scene ${mechMissing.map((s) => s.sceneIndex).join(",") || "-"}; anchor lệch scene ${anchorBad.map((s) => s.sceneIndex).join(",") || "-"}`,
      "design_plan", true);
    if (mechMissing.length > 0) {
      b.issue("visual", "critical", "VISUAL_MECHANISM_MISSING",
        `${mechMissing.length}/${scenes.length} scene không có visual mechanism gắn claim — hình generic không mã hoá cơ chế đang nói`,
        "designPlan.scenes[].visual.mechanism", true, "visual_grammar", "designPlan.scenes[].visual.mechanism");
    }
    if (anchorBad.length > 0) {
      b.issue("visual", "critical", "TEXT_VISUAL_MISMATCH",
        `Scene ${anchorBad.map((s) => s.sceneIndex).join(",")}: chữ cơ chế không neo phần tử visual đang hiện (chữ mô tả cơ chế không có trên hình)`,
        "designPlan.scenes[].visual.textAnchors", true, "visual_grammar", "designPlan.scenes[].visual.textAnchors");
    }
    // Hình lặp nguyên xi qua nhiều scene trong khi claim đổi: mechanism
    // giống hệt + sceneDelta thấp (bằng chứng frame 1 frame/giây).
    // Signature mechanism gồm cả scene graph (tập kind+label+edge, bỏ
    // seed/id): graph đổi thì hình đổi, mechanism chữ giống nhau không
    // còn bị coi lặp oan; ngược lại graph lặp nguyên trạng qua >=3 scene
    // claim/objective khác vẫn là hình lặp dù process/elements viết khác.
    const mechKeys = scenes.map((sc, i) =>
      sc.visual?.mechanism
        ? `${sc.visual.mechanism.primitive}|${sc.visual.mechanism.elements.join(",")}|${sc.visual.mechanism.process}|graph:${graphQaByScene[i]!.qa.signature ?? "-"}`
        : "");
    const distinctMech = new Set(mechKeys.filter(Boolean)).size;
    const distinctClaims = new Set(scenes.flatMap((sc) => sc.claimIds ?? [])).size;
    const lowMotionRatio =
      visual?.sampledFrameCount && visual.lowMotionSeconds
        ? visual.lowMotionSeconds.length / Math.max(1, visual.sampledFrameCount)
        : 0;
    // Mechanism giống hệt qua >=3 scene mà claim/objective đã khác là
    // hình lặp, kể cả khi toàn plan có >2 mechanism phân biệt.
    const mechGroups = new Map<string, typeof scenes>();
    scenes.forEach((sc, i) => {
      const key = mechKeys[i]!;
      if (!key) return;
      mechGroups.set(key, [...(mechGroups.get(key) ?? []), sc]);
    });
    const repeatedMechGroup = [...mechGroups.values()].find((group) =>
      group.length >= 3 &&
      (new Set(group.map((sc) => sc.objective)).size >= 2 ||
        new Set(group.flatMap((sc) => sc.claimIds ?? [])).size >= 2));
    const graphGroups = new Map<string, typeof scenes>();
    graphQaByScene.forEach(({ sc, qa }) => {
      if (!qa.signature) return;
      graphGroups.set(qa.signature, [...(graphGroups.get(qa.signature) ?? []), sc]);
    });
    const repeatedGraphGroup = [...graphGroups.values()].find((group) =>
      group.length >= 3 &&
      (new Set(group.map((sc) => sc.objective)).size >= 2 ||
        new Set(group.flatMap((sc) => sc.claimIds ?? [])).size >= 2));
    const repeatedVisual =
      Boolean(repeatedMechGroup) || Boolean(repeatedGraphGroup) ||
      (scenes.length >= 6 && distinctClaims >= 3 && distinctMech <= 2 &&
        (visual?.scenesVisuallyDistinct === false || lowMotionRatio >= 0.25));
    b.check("visual", "visual_follows_claim", "Hình đổi theo claim từng scene",
      repeatedVisual ? "FAIL" : "PASS", 2,
      `${distinctMech} mechanism / ${distinctClaims} claim, lowMotion=${Math.round(lowMotionRatio * 100)}% giây, sceneDelta=${visual?.avgSceneDelta ?? "?"}; ${graphEvidence}${repeatedMechGroup ? `, mechanism giống hệt ${repeatedMechGroup.length} scene claim/objective khác` : ""}${repeatedGraphGroup ? `, scene graph giống hệt ${repeatedGraphGroup.length} scene claim/objective khác` : ""}`,
      "design_plan+visual_frame_qa", true);
    if (repeatedVisual) {
      b.issue("visual", "error", "VISUAL_REPEATED_ACROSS_CLAIMS",
        repeatedGraphGroup
          ? `Scene graph lặp nguyên trạng (cùng tập kind+label+edge) qua ${repeatedGraphGroup.length} scene (scene ${repeatedGraphGroup.map((sc) => sc.sceneIndex).join(",")}) trong khi claim/objective khác — hình không đổi theo nội dung`
          : repeatedMechGroup
            ? `Mechanism giống hệt qua ${repeatedMechGroup.length} scene (scene ${repeatedMechGroup.map((sc) => sc.sceneIndex).join(",")}) trong khi claim/objective khác — hình không đổi theo nội dung`
            : `Hình/mechanism lặp qua ${scenes.length} scene trong khi claim đổi (${distinctMech} mechanism cho ${distinctClaims} claim)`,
        repeatedGraphGroup
          ? "designPlan.scenes[].visual.mechanism.graph"
          : "designPlan.scenes[].visual.mechanism",
        true, "visual_grammar",
        repeatedGraphGroup
          ? "designPlan.scenes[].visual.mechanism.graph"
          : "designPlan.scenes[].visual.mechanism");
    }
    // QA frame 1 frame/giây: black/freeze theo giây.
    if (visual && visual.sampledFrameCount) {
      const blackMid = (visual.blackSeconds ?? []).filter(
        (t) => t > 1 && t < (input.durationSec ?? 999) - 1);
      const freezeLong = (visual.freezeSegments ?? []).filter((seg) => seg.durationSec >= 3);
      const frameOk = blackMid.length === 0 && freezeLong.length === 0;
      b.check("visual", "frame_qa_1fps", "QA frame 1 frame/giây (black/freeze theo giây)",
        frameOk ? "PASS" : "FAIL", 2,
        `${visual.sampledFrameCount} frame đã kiểm tra; black giây ${blackMid.join(",") || "0"}; freeze ${freezeLong.map((x) => `${x.startSec}-${x.endSec}s`).join(",") || "0"}; lowMotion ${(visual.lowMotionSeconds ?? []).length} giây`,
        "visual_frame_qa", true);
      if (blackMid.length > 0) {
        b.issue("visual", "error", "BLACK_SECONDS_1FPS",
          `Frame đen ở giây ${blackMid.join(", ")} (QA 1 frame/giây)`,
          "visualFrameQa.blackSeconds", false);
      }
      if (freezeLong.length > 0) {
        b.issue("visual", "error", "FREEZE_SEGMENTS_1FPS",
          `Hình đứng yên ${freezeLong.map((x) => `${x.startSec}s-${x.endSec}s`).join(", ")} (QA 1 frame/giây)`,
          "visualFrameQa.freezeSegments", false);
      }
    }
    // Chữ cắt cụt/chồng + caption vỡ cụm + hook generic/payoff cụt.
    const truncatedLabels = scenes.flatMap((sc) =>
      (sc.visual?.events ?? []).filter((e) => isTruncatedText(e.label) || /\.\.\.|…/.test(e.label))
        .map((e) => `scene ${sc.sceneIndex}: "${e.label}"`));
    const layoutTruncated = visual?.layoutQa?.truncatedCount ?? 0;
    const layoutOverlap =
      (visual?.layoutQa as { overlapCount?: number } | null | undefined)?.overlapCount ??
      (visual?.layoutQa?.truncatedSamples ?? [])
        .filter((t) => /overlap|chồng|tràn|overflow/i.test(t)).length;
    const textFitOk = truncatedLabels.length === 0 && layoutTruncated === 0 && layoutOverlap === 0;
    b.check("text", "text_not_truncated", "Chữ không cắt cụt/chồng (nhãn bước + layout)",
      textFitOk ? "PASS" : "FAIL", 2,
      textFitOk ? "nhãn bước trọn nghĩa, layout không truncated/overlap"
        : `nhãn cụt ${truncatedLabels.slice(0, 4).join("; ") || "-"}; layout truncated=${layoutTruncated} overlap=${layoutOverlap}`,
      "design_plan+visual_frame_qa", true);
    if (!textFitOk) {
      b.issue("text", "error", "TEXT_TRUNCATED_OR_OVERLAP",
        `Chữ cắt cụt/chồng: ${truncatedLabels.slice(0, 4).join("; ")}${layoutTruncated ? `; layout truncated ${layoutTruncated} mẫu` : ""}${layoutOverlap ? `; layout overlap ${layoutOverlap} mẫu` : ""}`,
        "designPlan.scenes[].visual.events", true, "overlay_text", "designPlan.scenes[].visual.events");
    }
    const brokenCaptions: string[] = [];
    for (const sc of scenes) {
      (sc.captionCues ?? []).forEach((cue, ci) => {
        const t = cue.text.trim();
        const next = sc.captionCues[ci + 1]?.text.trim() ?? "";
        if (/^(độ\s*[CF]\b|°[CF]\b)/i.test(t)) brokenCaptions.push(`scene ${sc.sceneIndex}: "${t}"`);
        if (/\d$/.test(t) && /^(độ|°|%|phần trăm|giây)/i.test(next)) {
          brokenCaptions.push(`scene ${sc.sceneIndex}: "${t}" | "${next}"`);
        }
        if (/hiệu ứng$/i.test(t) && /^[A-ZÀ-Ỹ]/.test(next)) {
          brokenCaptions.push(`scene ${sc.sceneIndex}: "${t}" | "${next}"`);
        }
      });
    }
    b.check("text", "caption_phrase_integrity", "Caption không vỡ cụm số+đơn vị/tên riêng",
      brokenCaptions.length === 0 ? "PASS" : "FAIL", 2,
      brokenCaptions.length === 0 ? "caption giữ cụm nghĩa" : brokenCaptions.slice(0, 4).join("; "),
      "design_plan", true);
    if (brokenCaptions.length > 0) {
      b.issue("text", "error", "CAPTION_PHRASE_SPLIT",
        `Caption vỡ cụm: ${brokenCaptions.slice(0, 4).join("; ")}`,
        "designPlan.scenes[].captionCues", true, "caption_timing", "designPlan.scenes[].captionCues");
    }
    // Số trong narration/script không truy về claim/evidence/chủ đề.
    if (brief) {
      const allowedNums = new Set<string>();
      const collect = (t: string) => (t.match(/\d[\d.,]*/g) ?? []).forEach((n) => allowedNums.add(n.replace(/[.,]$/, "")));
      collect(brief.rawTopic); collect(brief.coreIdea);
      for (const c of brief.claims) { collect(c.text); collect(c.localizedText ?? ""); }
      const untraceable: string[] = [];
      for (const sc of scenes) {
        if (!sc.narration) continue;
        for (const n of sc.narration.match(/\d[\d.,]*/g) ?? []) {
          const clean = n.replace(/[.,]$/, "");
          if (!allowedNums.has(clean) && Number(clean.replace(",", ".")) > 10) {
            untraceable.push(`scene ${sc.sceneIndex}: "${clean}"`);
          }
        }
      }
      if (untraceable.length > 0) {
        b.issue("academic", "error", "UNTRACEABLE_NUMBER_IN_SCRIPT",
          `Số trong script không truy về claim/evidence: ${[...new Set(untraceable)].slice(0, 6).join("; ")}`,
          "designPlan.scenes[].narration", true, "progression_rewrite", "designPlan.scenes[].narration");
      }
    }
    const genericHook = /^điều này hoạt động thế nào\??$/i.test(plan.hook.text.trim());
    const payoffTrunc = isTruncatedText(plan.payoff.text) || isTruncatedText(plan.cover.title);
    const payoffIssues = payoffPropositionIssues(
      plan.payoff.text,
      (brief?.claims ?? []).map((c) => c.text).join(" ")
    );
    b.check("text", "hook_payoff_complete", "Hook sát nội dung, payoff/cover trọn nghĩa",
      !genericHook && !payoffTrunc && payoffIssues.length === 0 ? "PASS" : "FAIL", 2,
      `hook "${plan.hook.text}"; payoff "${plan.payoff.text}"; cover "${plan.cover.title}"` +
        (payoffIssues.length ? `; payoff chưa là mệnh đề: ${payoffIssues.join(", ")}` : ""),
      "design_plan", true);
    if (payoffIssues.length > 0) {
      b.issue("text", "error", "PAYOFF_NOT_PROPOSITION",
        `Payoff "${plan.payoff.text}" không phải mệnh đề trọn có số liệu thật (${payoffIssues.join(", ")}) — placeholder/biến/mảnh công thức không được lên màn hình`,
        "designPlan.payoff.text", true, "hook_rewrite", "designPlan.payoff.text");
    }
    if (genericHook) {
      b.issue("text", "error", "HOOK_SCRIPT_MISMATCH",
        `Hook plan generic "${plan.hook.text}" lệch nội dung/script`,
        "designPlan.hook.text", true, "hook_rewrite", "designPlan.hook.text");
    }
    if (payoffTrunc) {
      b.issue("text", "error", "PAYOFF_OR_COVER_TRUNCATED",
        `Payoff/cover cắt cụt: payoff "${plan.payoff.text}", cover "${plan.cover.title}"`,
        "designPlan.payoff.text", true, "hook_rewrite", "designPlan.payoff.text");
    }
  }

  if (p1) {
    const status: QaCheckStatus = p1.failedFields > 0 ? "FAIL"
      : p1.unavailableFields > 0 && p1.passedFields === 0 ? "UNAVAILABLE" : "PASS";
    b.check("visual", "p1_frame_verification", "P1.3 frame verification", status, 2,
      `pass=${p1.passedFields} fail=${p1.failedFields} unavailable=${p1.unavailableFields}`,
      "p1_frame_verification");
    if (p1.failedFields > 0) {
      b.issue("visual", "error", "P1_FRAME_FIELDS_FAILED",
        `${p1.failedFields} field frame verification FAIL`, "p1FrameVerification", false);
    }
  } else {
    b.check("visual", "p1_frame_verification", "P1.3 frame verification", "UNAVAILABLE", 2,
      "Không có P1.3 frame verification cho job này", "p1_frame_verification");
    b.unavailable("p1_frame_verification", "không có summary cho job");
  }
  const scorecardVisual = input.scorecard?.dimensions.find((d) => d.id === "safety" || d.id === "technical");
  if (scorecardVisual) {
    b.check("visual", "technical_container", "Container/kỹ thuật MP4",
      scorecardVisual.status === "PASS" ? "PASS" : "FAIL", 1,
      scorecardVisual.detail, "video_scorecard");
  } else {
    b.check("visual", "technical_container", "Container/kỹ thuật MP4", "UNAVAILABLE", 1,
      "Chưa có scorecard kỹ thuật", "video_scorecard");
  }

  // ── Chữ ────────────────────────────────────────────────────────────────
  if (!plan) {
    b.check("text", "overlay_text_fit", "Chữ overlay vừa khung", "UNAVAILABLE", 3,
      "Không có DesignPlan", "design_plan", true);
  } else {
    const badCues = plan.overlayCues
      .map((cue, idx) => ({ cue, idx }))
      .filter(({ cue }) =>
        cue.text.length > OVERLAY_MAX_CHARS ||
        (cue.role === "hook" && words(cue.text).length > HOOK_MAX_WORDS) ||
        (cue.role === "label" && words(cue.text).length > LABEL_MAX_WORDS));
    b.check("text", "overlay_text_fit", "Chữ overlay vừa khung",
      badCues.length === 0 ? "PASS" : "FAIL", 3,
      badCues.length === 0
        ? `${plan.overlayCues.length} overlay cues trong giới hạn`
        : `cue ${badCues.map(({ idx }) => idx).join(",")} quá dài`,
      "design_plan", true);
    for (const { cue, idx } of badCues) {
      b.issue("text", "error", cue.role === "hook" ? "HOOK_TEXT_OVERFLOW" : "OVERLAY_TEXT_OVERFLOW",
        `Overlay cue ${idx} (${cue.role}) quá dài: "${cue.text}"`,
        `designPlan.overlayCues[${idx}]`, true, "overlay_text",
        `designPlan.overlayCues[${idx}].text`);
    }
    // Chữ rác/chưa Việt hóa trên hình là lỗi chặn đăng, không phải warning:
    // video thật từng qua QA với hook "Blood Blue Veins Myth: Hb-O₂ đỏ tươi |?".
    const bigCenterCues = plan.overlayCues.filter((c) => c.role !== "label" && c.role !== "milestone");
    if (bigCenterCues.length > 0) {
      b.issue("text", "critical", "BIG_CENTER_TEXT",
        `Overlay ${bigCenterCues.map((c) => c.role).join(",")} chữ lớn giữa khung: hook/payoff thuộc cover/caption, khung hình phải dành cho hình ảnh trực quan`,
        "designPlan.overlayCues", true, "overlay_text", "designPlan.overlayCues");
    }
    const lang = brief?.language ?? "vi";
    const textQuality: Array<{ label: string; text: string; idx: number | null }> = [
      { label: "hook", text: plan.hook.text, idx: plan.overlayCues.findIndex((c) => c.role === "hook") },
      { label: "payoff", text: plan.payoff.text, idx: plan.overlayCues.findIndex((c) => c.role === "payoff") },
      ...plan.overlayCues.map((cue, idx) => ({ label: `overlay ${cue.role}`, text: cue.text, idx })),
    ];
    const seenTextIssue = new Set<string>();
    let textQualityBad = 0;
    for (const item of textQuality) {
      for (const issueText of auditOnScreenText(item.text, lang)) {
        const key = `${item.text}|${issueText}`;
        if (seenTextIssue.has(key)) continue;
        seenTextIssue.add(key);
        textQualityBad += 1;
        b.issue("text", "critical", "ON_SCREEN_TEXT_GARBAGE",
          `${item.label}: ${issueText}`,
          item.idx !== null && item.idx >= 0 ? `designPlan.overlayCues[${item.idx}]` : "designPlan.hook.text",
          item.idx !== null && item.idx >= 0, "overlay_text",
          item.idx !== null && item.idx >= 0 ? `designPlan.overlayCues[${item.idx}].text` : null);
      }
    }
    b.check("text", "on_screen_text_quality", "Chữ trên hình sạch và đúng ngôn ngữ",
      textQualityBad === 0 ? "PASS" : "FAIL", 2,
      textQualityBad === 0 ? "hook/payoff/overlay không ký tự rác, đúng ngôn ngữ"
        : `${textQualityBad} lỗi chữ rác/chưa Việt hóa`,
      "design_plan", true);
    const captionFragments = plan.scenes.flatMap((scene) =>
      scene.captionCues
        .filter((c, ci) => (ci === 0 && /^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(c.text.trim())) || /\|/.test(c.text))
        .map((c) => `scene ${scene.sceneIndex}: "${c.text}"`)
    );
    b.check("text", "caption_fragments", "Caption nguyên câu, không mảnh cụt",
      captionFragments.length === 0 ? "PASS" : "FAIL", 2,
      captionFragments.length === 0 ? "caption cues không bắt đầu bằng mảnh viết thường"
        : captionFragments.join("; "),
      "design_plan", true);
    if (captionFragments.length > 0) {
      b.issue("text", "critical", "CAPTION_FRAGMENT",
        `Caption mảnh cụt: ${captionFragments.join("; ")}`,
        "designPlan.scenes[].captionCues", true, "caption_timing",
        "designPlan.scenes[].captionCues");
    }
    // Caption cụm nghĩa: cụm >8 từ là câu dài đứng yên
    // che nhịp đọc; milestone hiện >2.5s che chủ thể. Cả hai sửa được.
    const longCaptionChunks = plan.scenes.flatMap((scene) =>
      scene.captionCues
        .filter((c) => c.text.trim().split(/\s+/).filter(Boolean).length > 8)
        .map((c) => `scene ${scene.sceneIndex}: "${c.text}"`)
    );
    b.check("text", "caption_karaoke_chunks", "Caption cụm nghĩa 4-7 từ",
      longCaptionChunks.length === 0 ? "PASS" : "FAIL", 2,
      longCaptionChunks.length === 0
        ? "caption cues đều cụm ngắn đồng bộ"
        : longCaptionChunks.join("; "),
      "design_plan", true);
    if (longCaptionChunks.length > 0) {
      b.issue("text", "error", "CAPTION_CHUNK_TOO_LONG",
        `Caption câu dài đứng yên: ${longCaptionChunks.join("; ")}`,
        "designPlan.scenes[].captionCues", true, "caption_timing",
        "designPlan.scenes[].captionCues");
    }
    const longMilestoneIdx = plan.overlayCues.findIndex(
      (c) => c.role === "milestone" && c.toSec - c.fromSec > 2.5
    );
    if (longMilestoneIdx >= 0) {
      b.issue("text", "error", "MILESTONE_COVERS_SUBJECT",
        `Mốc số hiện quá 2.5s che chủ thể: "${plan.overlayCues[longMilestoneIdx]!.text}"`,
        `designPlan.overlayCues[${longMilestoneIdx}]`, true, "overlay_text",
        `designPlan.overlayCues[${longMilestoneIdx}].text`);
    }
    // Khung hình động (ca dơi 2026-12-15): chặn publish khi bố cục tĩnh,
    // sự kiện hình thưa, panel/nhãn generic không liên quan claim, hoặc
    // caption cắt giữa cụm ghép — repair đổi layout/grammar/sub-beat/
    // rechunk, không hạ gate.
    {
      const layouts = new Set(plan.scenes.map((sc) => sc.visual.layoutMode).filter(Boolean));
      const staticLayout = plan.scenes.length >= 6 && layouts.size < 3;
      b.check("visual", "layout_diversity", "Bố cục luân phiên theo beat (>=3 mode)",
        staticLayout ? "FAIL" : "PASS", 2,
        `${layouts.size} layout cho ${plan.scenes.length} cảnh: ${[...layouts].join(",") || "thiếu"}`,
        "design_plan", true);
      if (staticLayout) {
        b.issue("visual", "error", "STATIC_LAYOUT",
          `Khung cứng: chỉ ${layouts.size} bố cục cho ${plan.scenes.length} cảnh — cần luân phiên mechanism_full/comparison_split/step_build/zoom_callout`,
          "designPlan.scenes[].visual.layoutMode", true, "visual_grammar", "designPlan.scenes");
      }
      const sparse = plan.scenes
        .map((sc) => ({ sc, gap: maxVisualEventGapSec(sc.endSec - sc.startSec, sc.visual.events) }))
        .filter(({ sc, gap }) => sc.endSec - sc.startSec >= 3.5 && gap > 2.2);
      b.check("visual", "visual_event_density", "Sự kiện hình/chữ mỗi <=2.2s trong cảnh",
        sparse.length === 0 ? "PASS" : "FAIL", 2,
        sparse.length === 0 ? "mọi cảnh có reveal/label/arrow/wave theo nhịp"
          : sparse.map(({ sc, gap }) => `scene ${sc.sceneIndex} trống ${gap}s`).join("; "),
        "design_plan", true);
      if (sparse.length > 0) {
        b.issue("visual", "error", "LOW_VISUAL_EVENT_DENSITY",
          `Cảnh tĩnh quá lâu: ${sparse.map(({ sc, gap }) => `scene ${sc.sceneIndex} (${gap}s không sự kiện)`).join(", ")} — thêm sub-beat reveal/label/highlight mỗi ~1.2-2s`,
          "designPlan.scenes[].visual.events", true, "visual_grammar", "designPlan.scenes");
      }
      // Nhãn/panel generic không liên quan: thuật ngữ hệ mô phỏng khác
      // (di truyền/phân tử) xuất hiện trên hình mà claim/chủ đề không có.
      const briefText = `${brief?.normalizedTopic ?? ""} ${brief?.rawTopic ?? ""} ${(brief?.claims ?? []).map((c) => c.text).join(" ")}`.toLowerCase();
      const GENERIC_PANELS: Array<[RegExp, RegExp, string]> = [
        [/thế hệ|thích nghi|chuỗi gen|fitness/i, /genetic|di truyền|tiến hóa|evolution/, "panel thuật toán di truyền"],
        [/cấu trúc phân tử|liên kết động/i, /phân tử|molecule|nguyên tử|atom|hóa học|chemistry/, "header phân tử"],
        [/thang ph|obitan/i, /ph|obitan|orbital|axit|acid|hóa học|chemistry/, "panel pH/obitan"],
      ];
      const onScreen = plan.scenes.flatMap((sc) => [
        ...sc.visual.onScreenText, ...sc.visual.labels,
        ...(sc.visual.events ?? []).map((e) => e.label),
      ]);
      const irrelevant = GENERIC_PANELS.filter(([labelRe, topicRe]) =>
        onScreen.some((t) => labelRe.test(t)) && !topicRe.test(briefText));
      if (irrelevant.length > 0) {
        b.issue("visual", "error", "IRRELEVANT_GENERIC_LABEL",
          `Nhãn/panel không liên quan claim: ${irrelevant.map((x) => x[2]).join(", ")} — mọi chữ/số trên màn hình phải phục vụ claim của cảnh`,
          "designPlan.scenes[].visual", true, "visual_grammar", "designPlan.scenes");
      }
      const compoundAudit = auditVietnameseSubtitleCues(
        plan.scenes.flatMap((sc) => sc.captionCues)
      );
      if (!compoundAudit.passed) {
        b.issue("text", "error", "CAPTION_FRAGMENT",
          `Caption cắt giữa cụm ghép tiếng Việt: ${compoundAudit.splitPairs.join(", ")} — rechunk theo cụm nghĩa`,
          "designPlan.scenes[].captionCues", true, "caption_timing", "designPlan.scenes[].captionCues");
      }
    }
    const layoutTruncated = visual?.layoutQa?.truncatedCount ?? null;
    const layoutOverlap =
      (visual?.layoutQa as { overlapCount?: number } | null | undefined)?.overlapCount ??
      (visual?.layoutQa?.truncatedSamples ?? [])
        .filter((t) => /overlap|chồng|tràn|overflow/i.test(t)).length;
    if (layoutTruncated != null) {
      b.check("text", "layout_truncation", "Không cắt/chồng chữ layout",
        layoutTruncated === 0 && layoutOverlap === 0 ? "PASS" : "FAIL", 1,
        `truncated=${layoutTruncated} overlap=${layoutOverlap}`, "visual_frame_qa");
      if (layoutTruncated > 0 || layoutOverlap > 0) {
        b.issue("text", "warning", "LAYOUT_TEXT_TRUNCATED",
          `${layoutTruncated} mẫu layout bị cắt chữ, ${layoutOverlap} mẫu chồng chữ`,
          "visualFrameQa.layoutQa", true,
          "overlay_text", "designPlan.overlayCues");
      }
    }
  }
  // Bản địa hóa claim sourced (lát cắt 6): chưa dịch được thì QA ghi rõ,
  // không để narration tiếng Anh lọt qua im lặng.
  if (brief?.localization && brief.localization.status !== "not_needed") {
    const loc = brief.localization;
    const ok = loc.unlocalizedClaimIds.length === 0;
    b.check("text", "claim_localization", "Claim sourced đã bản địa hóa tiếng Việt",
      ok ? "PASS" : "FAIL", 1,
      `status=${loc.status} localized=${loc.localizedClaimIds.length} unlocalized=${loc.unlocalizedClaimIds.length} method=${loc.method}`,
      "claim_localization");
    if (!ok) {
      b.issue("text", "warning", "CLAIM_NOT_LOCALIZED",
        `${loc.unlocalizedClaimIds.length} claim sourced còn nguyên tiếng Anh trong narration/overlay/caption (chưa có free LLM hoặc bản dịch bị validator loại)`,
        "topicBrief.localization", false);
    }
  }
  const timing = input.subtitleTiming ?? null;
  if (timing) {
    const bad = timing.malformedCues + timing.emptyCues + (timing.cuesPastDuration ? 1 : 0);
    b.check("text", "caption_timing", "Caption timing hợp lệ", bad === 0 ? "PASS" : "FAIL", 2,
      `cues=${timing.cueCount} malformed=${timing.malformedCues} empty=${timing.emptyCues} pastDuration=${timing.cuesPastDuration}`,
      "subtitle_timing");
    if (bad > 0) {
      b.issue("text", "error", "CAPTION_TIMING_INVALID",
        "Caption có cue hỏng/rỗng/vượt thời lượng", "subtitleTiming", true,
        "caption_timing", "designPlan.scenes[].captionCues");
    }
  } else if (plan?.format === "A_music_only" || plan?.format === "B_hook_board") {
    b.check("text", "caption_timing", "Caption timing hợp lệ", "PASS", 2,
      "Format không thoại: không bắt buộc SRT", "design_plan");
  } else {
    b.check("text", "caption_timing", "Caption timing hợp lệ", "UNAVAILABLE", 2,
      "Thiếu dữ liệu subtitle timing", "subtitle_timing");
  }
  if (unified) {
    const subIssues = unified.issues.filter((i) => i.layer === "subtitle_localization");
    b.check("text", "subtitle_localization", "Subtitle tiếng Việt không cắt cụm từ",
      subIssues.length === 0 ? "PASS" : "FAIL", 1,
      `${subIssues.length} lỗi localization`, "unified_verifier");
    for (const i of subIssues) {
      b.issue("text", i.severity === "High" ? "error" : "warning",
        "SUBTITLE_COMPOUND_SPLIT", i.message, "unified.subtitle_localization",
        i.autoRepairable, i.autoRepairable ? "caption_timing" : null,
        "designPlan.scenes[].captionCues");
    }
  }
  if (input.safeZoneCompliant != null) {
    b.check("text", "safe_zone", "Chữ trong vùng an toàn TikTok",
      input.safeZoneCompliant ? "PASS" : "FAIL", 1,
      `safeZoneCompliant=${input.safeZoneCompliant}`, "mp4_metadata");
    if (!input.safeZoneCompliant) {
      b.issue("text", "error", "SAFE_ZONE_VIOLATION",
        "Chữ/nội dung vượt vùng an toàn TikTok", "tiktokSafeZoneCompliant", true,
        "overlay_text", "designPlan.overlayCues");
    }
  } else {
    b.check("text", "safe_zone", "Chữ trong vùng an toàn TikTok", "UNAVAILABLE", 1,
      "Chưa đo safe-zone", "mp4_metadata");
  }

  if (input.ocr) {
    b.check("text", "ocr_on_screen_text", "OCR thấy chữ kỳ vọng trên hình",
      input.ocr.status, 1, input.ocr.detail, "ocr");
    if (input.ocr.status === "UNAVAILABLE") {
      b.unavailable("ocr", input.ocr.detail);
    } else if (input.ocr.status === "FAIL") {
      b.issue("text", "warning", "OCR_EXPECTED_TEXT_NOT_FOUND",
        input.ocr.detail, "ocrEvidence", false);
    }
  } else {
    b.check("text", "ocr_on_screen_text", "OCR thấy chữ kỳ vọng trên hình", "UNAVAILABLE", 1,
      "Chưa chạy OCR evidence", "ocr");
    b.unavailable("ocr", "chưa chạy OCR evidence");
  }

  // ── Âm thanh ───────────────────────────────────────────────────────────
  const audio = input.audio ?? null;
  if (!audio) {
    b.check("audio", "audio_present", "Có track âm thanh dùng được", "UNAVAILABLE", 2,
      "Thiếu trạng thái audio", "audio_status", true);
    b.check("audio", "loudness", "Loudness −14 LUFS ±1", "UNAVAILABLE", 2,
      "Thiếu đo loudness", "audio_status", true);
    b.unavailable("audio_status", "thiếu trạng thái audio");
  } else {
    const present = audio.voiceUsed === true || audio.musicAvailable === true;
    b.check("audio", "audio_present", "Có track âm thanh dùng được",
      present ? "PASS" : "FAIL", 2,
      `mode=${audio.actualAudioMode ?? "?"} voice=${audio.voiceUsed ?? "?"} music=${audio.musicAvailable ?? "?"}`,
      "audio_status", true);
    if (!present) {
      b.issue("audio", "critical", "AUDIO_MISSING", "Không có track nhạc/thoại dùng được",
        "audioSubtitleStatus", false);
    }
    if (audio.loudnessLufs != null) {
      const ok = audio.loudnessLufs >= -15 && audio.loudnessLufs <= -13 &&
        (audio.truePeakDbtp == null || audio.truePeakDbtp <= -1);
      b.check("audio", "loudness", "Loudness −14 LUFS ±1", ok ? "PASS" : "FAIL", 2,
        `${audio.loudnessLufs} LUFS, truePeak=${audio.truePeakDbtp ?? "?"} dBTP`, "audio_status", true);
      if (!ok) {
        b.issue("audio", "warning", "LOUDNESS_OFF_TARGET",
          `Loudness ${audio.loudnessLufs} LUFS ngoài −14±1`, "audio.loudnessLufs", true,
          "audio_mix", "designPlan.audio.loudnessTargetLufs");
      }
    } else if (audio.loudnormApplied) {
      b.check("audio", "loudness", "Loudness −14 LUFS ±1", "PASS", 2,
        "Render đã áp loudnorm về mục tiêu −14 LUFS (chưa đo lại sau render)", "audio_status", true);
    } else {
      b.check("audio", "loudness", "Loudness −14 LUFS ±1", "UNAVAILABLE", 2,
        "Chưa đo loudness và không ghi nhận loudnorm", "audio_status", true);
      b.unavailable("loudness", "chưa đo loudness sau render");
    }
    if (plan?.format === "C_explainer_voice") {
      const voiceOk = audio.voiceUsed === true;
      b.check("audio", "format_c_voice", "Format C có thoại thật từ DesignPlan narration",
        voiceOk ? "PASS" : "FAIL", 2,
        voiceOk
          ? "voiceUsed=true, narration từ DesignPlan"
          : `Format C nhưng voiceUsed=${audio.voiceUsed ?? "?"} fallback=${audio.fallbackReason ?? "?"}`,
        "audio_status", true);
      if (!voiceOk) {
        b.issue("audio", "critical", "FORMAT_C_VOICE_MISSING",
          "Format C không có track thoại thật (provider voice không cấu hình/không dùng được); không fake success",
          "audioSubtitleStatus.voiceUsed", false);
      }
    }
    if (audio.fallbackReason) {
      b.issue("audio", "warning", "AUDIO_FALLBACK",
        `Audio fallback: ${audio.fallbackReason}`, "audioSubtitleStatus.fallbackReason", false);
    }
  }

  // ── Đóng gói ───────────────────────────────────────────────────────────
  const pack = input.packaging ?? null;
  const packCheck = (
    checkId: string, label: string, value: boolean | undefined, weight: number, evidence: string
  ) => {
    if (value === undefined) {
      b.check("packaging", checkId, label, "UNAVAILABLE", weight, "Chưa có bằng chứng đóng gói", "packaging");
    } else {
      b.check("packaging", checkId, label, value ? "PASS" : "FAIL", weight, evidence, "packaging");
    }
  };
  packCheck("cover_present", "Có cover", pack?.coverPresent, 1, "cover.png trong artifact");
  packCheck("caption_post", "Caption + hashtag sẵn sàng",
    pack?.captionPresent === undefined ? undefined
      : pack.captionPresent && (pack.hashtagsCount ?? 0) >= 3,
    2, `caption=${pack?.captionPresent ?? "?"} hashtags=${pack?.hashtagsCount ?? "?"}`);
  packCheck("music_attribution", "Attribution nhạc đầy đủ", pack?.musicAttributionPresent, 2,
    "music attribution trong provenance");
  if (pack?.musicAttributionPresent === false) {
    b.issue("packaging", "critical", "MUSIC_RIGHTS_UNCLEAR",
      "Thiếu attribution/bản quyền nhạc", "musicAttribution", false);
  }
  packCheck("comment_prompt", "Comment prompt kéo tương tác",
    pack?.commentPromptPresent ?? (plan ? plan.loopOrCommentPrompt.trim().length > 0 : undefined),
    1, plan ? `prompt: "${plan.loopOrCommentPrompt}"` : "comment prompt trong gói đăng");

  // ── Asset stock/generated: bản quyền + credit + ảnh trống ─────────────
  // Chỉ kích hoạt khi plan có asset không-procedural; plan procedural cũ
  // không thêm check nào nên điểm số giữ nguyên. Lỗi bản quyền/provenance
  // là critical không sửa tự động (không vá ở tầng render).
  const assetScenes = (plan?.scenes ?? []).filter(
    (sc) => sc.visual?.asset && sc.visual.asset.source !== "procedural"
  );
  if (plan && assetScenes.length > 0) {
    const rightsErrors: Array<{ sceneIndex: number; code: string; message: string }> = [];
    for (const sc of assetScenes) {
      const asset = sc.visual.asset!;
      for (const err of validateSceneVisualAsset(asset, sc.visual.mechanism?.elements ?? null)) {
        const code = err.split(":")[0]!.trim();
        rightsErrors.push({ sceneIndex: sc.sceneIndex, code, message: err });
      }
      if (asset.source === "licensed_stock" && asset.attribution &&
          !assetCreditPresent(plan, asset)) {
        rightsErrors.push({
          sceneIndex: sc.sceneIndex,
          code: "ASSET_CREDIT_MISSING",
          message: `ASSET_CREDIT_MISSING: credit stock "${asset.attribution}" không xuất hiện trong captionPost hoặc provenance`,
        });
      }
    }
    b.check("packaging", "asset_rights", "Bản quyền/credit asset stock-generated",
      rightsErrors.length === 0 ? "PASS" : "FAIL", 2,
      rightsErrors.length === 0
        ? `${assetScenes.length} scene asset đủ license/attribution/provenance + credit trong caption/provenance`
        : rightsErrors.slice(0, 4).map((e) => `scene ${e.sceneIndex}: ${e.message}`).join("; "),
      "design_plan.asset");
    for (const e of rightsErrors) {
      b.issue("packaging", "critical", e.code,
        `scene ${e.sceneIndex}: ${e.message}`,
        "designPlan.scenes[].visual.asset", false, null,
        "designPlan.scenes[].visual.asset", e.sceneIndex);
    }
    // Ảnh đen/trắng/trống: đo từ metadata asset (imageStats renderer
    // ghi), sceneFrameStats của visualFrameQa, hoặc blackSeconds 1fps
    // chồng khoảng scene asset. Không có dữ liệu đo thì không thêm
    // check (không bịa PASS/FAIL).
    const blankScenes: Array<{ sceneIndex: number; evidence: string }> = [];
    let measuredScenes = 0;
    for (const sc of assetScenes) {
      const asset = sc.visual.asset!;
      const frameStats = visual?.sceneFrameStats?.find((s) => s.sceneIndex === sc.sceneIndex);
      const meanLuma = asset.imageStats?.meanLuma ?? frameStats?.meanLuma ?? null;
      const lumaVariance = asset.imageStats?.lumaVariance ?? frameStats?.lumaVariance ?? null;
      const blackInScene = (visual?.blackSeconds ?? []).filter(
        (t) => t >= sc.startSec && t < sc.endSec
      ).length;
      const openingWhite = sc.sceneIndex === 0 && (visual?.openingLuma ?? 0) >= 247;
      if (meanLuma == null && lumaVariance == null && !visual?.blackSeconds && !openingWhite) {
        continue;
      }
      measuredScenes += 1;
      const reasons: string[] = [];
      if (meanLuma != null && meanLuma <= 8) reasons.push(`meanLuma=${meanLuma} (đen)`);
      if (meanLuma != null && meanLuma >= 247) reasons.push(`meanLuma=${meanLuma} (trắng)`);
      if (lumaVariance != null && lumaVariance < 4) reasons.push(`lumaVariance=${lumaVariance} (phẳng/trống)`);
      if (blackInScene >= 2) reasons.push(`${blackInScene} giây đen 1fps trong scene`);
      if (openingWhite) reasons.push(`openingLuma=${visual!.openingLuma} (trắng)`);
      if (reasons.length > 0) {
        blankScenes.push({ sceneIndex: sc.sceneIndex, evidence: reasons.join(", ") });
      }
    }
    if (measuredScenes > 0) {
      b.check("visual", "asset_image_not_blank", "Ảnh asset không đen/trắng/trống",
        blankScenes.length === 0 ? "PASS" : "FAIL", 1,
        blankScenes.length === 0
          ? `${measuredScenes} scene asset có dữ liệu luma/variance đều không trống`
          : blankScenes.map((s) => `scene ${s.sceneIndex}: ${s.evidence}`).join("; "),
        "visual_frame_qa+design_plan.asset");
      for (const s of blankScenes) {
        b.issue("visual", "warning", "ASSET_IMAGE_BLANK",
          `scene ${s.sceneIndex}: ảnh asset có dấu hiệu đen/trắng/trống (${s.evidence})`,
          "designPlan.scenes[].visual.asset.imageStats", false, null,
          "designPlan.scenes[].visual.asset", s.sceneIndex);
      }
    }
  }

  // ── Issue tổng hợp từ các lớp ──────────────────────────────────────────
  for (const i of m88?.criticalIssues ?? []) {
    b.issue("academic", "critical", i.code ?? "M88_CRITICAL",
      i.message ?? "M8.8 critical issue", i.evidenceRef ?? "m88.qualityReport",
      i.recommendedAction === "AUTO_FIX",
      i.recommendedAction === "AUTO_FIX" ? "label_fix" : null);
  }
  for (const i of unified?.issues ?? []) {
    if (i.layer === "scientific_fact_check" || i.layer === "subtitle_localization") continue;
    if (i.severity === "Low") continue;
    const dimension: QaDimensionId =
      i.layer === "visual_frame_qa" || i.layer === "artifact_presence" ? "visual"
      : i.layer === "audio_truthfulness" ? "audio"
      : i.layer === "subtitle_timing" ? "text"
      : i.layer === "duration_match" ? "rhythm_retention"
      : "academic";
    b.issue(dimension, i.severity === "High" ? "critical" : "warning",
      `UNIFIED_${i.layer.toUpperCase()}`, i.message, `unified.${i.layer}`,
      i.autoRepairable,
      i.autoRepairable ? (dimension === "text" ? "caption_timing" : "label_fix") : null);
  }
  if (input.designPlanValidation && !input.designPlanValidation.valid) {
    for (const e of input.designPlanValidation.errors) {
      b.issue("academic", "error", "DESIGN_PLAN_INVALID", e, "designPlanValidation", false);
    }
  }


  // ── Cổng publishable TikTok (làn 18) ────────────────────────────────
  let publishGateErrorCount = 0;
  if (plan) {
    const scenes = plan.scenes ?? [];
    const gateIssue = (
      dimension: QaDimensionId, code: string, message: string,
      evidenceRef: string, repairKind: RepairActionKind,
    ) => {
      publishGateErrorCount += 1;
      b.issue(dimension, "error", code, message, evidenceRef, true, repairKind, evidenceRef);
    };
    // Chu kỳ nội dung: objective bỏ tiền tố vai chỉ còn vài ý xoay vòng
    // qua nhiều scene (ISS: 4 ý / 15 scene) là video kéo dài, không tiến triển.
    const objectiveCores = scenes.map((sc) =>
      publishGateNorm(stripRoleLabelPrefix(sc.objective ?? "")).replace(/[\d.,]+/g, "#"));
    const distinctObjectives = new Set(objectiveCores.filter(Boolean)).size;
    const contentCycle = scenes.length >= 8 &&
      distinctObjectives / Math.max(1, scenes.length) < 0.5;
    if (contentCycle) b.check("rhythm_retention", "content_progression", "Nội dung tiến triển, không xoay vòng vài claim",
      contentCycle ? "FAIL" : "PASS", 3,
      `${distinctObjectives} ý phân biệt / ${scenes.length} scene`,
      "design_plan", true);
    if (contentCycle) {
      gateIssue("rhythm_retention", "CONTENT_CYCLE_REPEATED",
        `Chỉ ${distinctObjectives} ý phân biệt xoay vòng qua ${scenes.length} scene — video kéo dài bằng tiền tố vai (Hiểu lầm/Kiểm chứng/Ứng dụng...) thay vì tiến triển nội dung; rút ngắn theo độ phức tạp hoặc thêm ý mới thật`,
        "designPlan.scenes", "progression_rewrite");
    }
    // Cấu trúc hình lặp: cùng bộ kind graph chiếm đa số scene dài.
    const structureKeys = scenes.map((sc) => {
      const nodes = (sc.visual?.mechanism as { graph?: { nodes?: Array<{ kind?: string }> } } | undefined)
        ?.graph?.nodes ?? [];
      return nodes.map((n) => String(n.kind ?? "")).sort().join("+");
    }).filter(Boolean);
    const structureCounts = new Map<string, number>();
    for (const k of structureKeys) structureCounts.set(k, (structureCounts.get(k) ?? 0) + 1);
    const dominantStructure = Math.max(0, ...structureCounts.values());
    const structureRepeated = scenes.length >= 8 && structureKeys.length >= 8 &&
      dominantStructure / structureKeys.length >= 0.6;
    if (structureRepeated) b.check("visual", "visual_structure_diversity", "Cấu trúc hình đa dạng theo scene",
      structureRepeated ? "FAIL" : "PASS", 3,
      `cấu trúc graph trội nhất ${dominantStructure}/${structureKeys.length} scene có graph`,
      "design_plan", true);
    if (structureRepeated) {
      gateIssue("visual", "VISUAL_STRUCTURE_REPEATED",
        `Cùng một cấu trúc sơ đồ lặp ${dominantStructure}/${structureKeys.length} scene — đổi nhãn không phải đổi hình; mỗi chặng cơ chế cần cấu trúc hình riêng`,
        "designPlan.scenes[].visual.mechanism.graph", "visual_grammar");
    }
    // Nhãn bước template: bỏ tiền/hậu tố pha thì lõi lặp nguyên văn.
    const eventCores = scenes.flatMap((sc) =>
      (sc.visual?.events ?? []).map((e) => eventCoreLabel(e.label)));
    const coreCounts = new Map<string, number>();
    for (const c of eventCores) if (c) coreCounts.set(c, (coreCounts.get(c) ?? 0) + 1);
    const templateCores = [...coreCounts.entries()]
      .filter(([core, count]) => count >= 3 || (PUBLISH_TEMPLATE_CORES.has(core) && count >= 2));
    const templateEventCount = templateCores.reduce((sum, [, count]) => sum + count, 0);
    const eventTemplateBad = scenes.length >= 8 &&
      (templateCores.some(([, count]) => count >= 4) ||
        (eventCores.length > 0 && templateEventCount / eventCores.length >= 0.4));
    if (eventTemplateBad) b.check("text", "step_label_template_gate", "Nhãn bước là nội dung thật, không template pha",
      eventTemplateBad ? "FAIL" : "PASS", 3,
      templateCores.length
        ? `lõi nhãn lặp: ${templateCores.slice(0, 4).map(([c, n]) => `"${c}" x${n}`).join("; ")}`
        : "không lõi nhãn bước nào lặp template",
      "design_plan", true);
    if (eventTemplateBad) {
      gateIssue("text", "STEP_LABEL_TEMPLATE_REPEATED",
        `Nhãn bước template lặp lõi (${templateCores.slice(0, 4).map(([c, n]) => `"${c}" x${n}`).join("; ")}) — tiền tố "Khi biến đổi tiếp diễn:" không biến nhãn rỗng thành nội dung`,
        "designPlan.scenes[].visual.events", "visual_grammar");
    }
    // Nhãn bước lặp lõi ngay trong một scene (plan ISS dựng lại: cùng
    // một mệnh đề gắn 4 tiền/hậu tố pha trong một scene) — người xem
    // thấy cùng một nhãn quay vòng, không phải tiến triển bước.
    const withinSceneRepeats: string[] = [];
    for (const sc of scenes) {
      const cores = (sc.visual?.events ?? []).map((e) => eventCoreLabel(e.label)).filter(Boolean);
      const counts = new Map<string, number>();
      for (const c of cores) counts.set(c, (counts.get(c) ?? 0) + 1);
      for (const [core, count] of counts) {
        // Mệnh đề cơ chế cụ thể gắn pha là tiến triển bước thật; chỉ
        // lõi template/generic lặp mới là nhãn rỗng quay vòng.
        if (count >= 3 && PUBLISH_TEMPLATE_CORES.has(core)) {
          withinSceneRepeats.push(`scene ${sc.sceneIndex}: "${core}" x${count}`);
        }
      }
    }
    if (withinSceneRepeats.length >= 2) {
      if (true) b.check("text", "step_label_within_scene_repeat",
        "Nhãn bước không lặp lõi trong cùng scene", "FAIL", 3,
        withinSceneRepeats.slice(0, 5).join("; "), "design_plan", true);
      gateIssue("text", "STEP_LABEL_WITHIN_SCENE_REPEAT",
        `Nhãn bước lặp lõi trong cùng scene (${withinSceneRepeats.length} scene): ${withinSceneRepeats.slice(0, 5).join("; ")} — gắn tiền tố pha không biến một mệnh đề thành bốn bước`,
        "designPlan.scenes[].visual.events", "visual_grammar");
    }
    // Caption xoay vòng: cùng cue lặp qua nhiều scene.
    const captionCounts = new Map<string, number>();
    for (const sc of scenes) {
      for (const cue of sc.captionCues ?? []) {
        const key = publishGateNorm(cue.text);
        if (key) captionCounts.set(key, (captionCounts.get(key) ?? 0) + 1);
      }
    }
    const repeatedCaptions = [...captionCounts.entries()].filter(([, n]) => n >= 4);
    if (scenes.length >= 8 && repeatedCaptions.length >= 2) {
      if (true) b.check("text", "caption_cycle_gate",
        "Caption không xoay vòng qua scene", "FAIL", 2,
        repeatedCaptions.slice(0, 4).map(([t, n]) => `"${t}" x${n}`).join("; "),
        "design_plan", true);
      gateIssue("text", "CAPTION_CYCLE_REPEATED",
        `Caption cue xoay vòng qua scene: ${repeatedCaptions.slice(0, 4).map(([t, n]) => `"${t}" x${n}`).join("; ")} — mỗi scene caption phải nói ý mới của scene đó`,
        "designPlan.scenes[].captionCues", "caption_timing");
    }
    // Element/node mảnh hoặc ghép máy móc còn lọt qua cổng cũ.
    const fragmentHits = publishLabelFragmentHits(plan);
    const fragmentBad = fragmentHits.length >= 3;
    if (fragmentBad) b.check("text", "label_fragment_publish_gate", "Element/nhãn node trọn nghĩa, không mảnh ghép máy móc",
      fragmentBad ? "FAIL" : "PASS", 3,
      fragmentBad ? fragmentHits.slice(0, 5).join("; ") : `${fragmentHits.length} nhãn mảnh (dưới ngưỡng chặn)`,
      "design_plan", true);
    if (fragmentBad) {
      gateIssue("text", "LABEL_FRAGMENT_PUBLISH_GATE",
        `Element/nhãn node mảnh hoặc ghép máy móc (${fragmentHits.length} chỗ): ${fragmentHits.slice(0, 5).join("; ")} — nhãn phải là đối tượng trọn nghĩa của claim`,
        "designPlan.scenes[].visual.mechanism", "visual_grammar");
    }
    // Caption vai/placeholder/đơn vị đứng đầu cue. Tiền tố vai trò
    // ("Cơ chế nhân quả: Không khí", "Biến đổi tiếp theo:") không
    // bao giờ là caption đáy hợp lệ: một cue cũng chặn publish,
    // không chờ đủ 3 như placeholder/đơn vị cụt (job Vacuum lọt
    // với đúng 2 cue vai trần + 1 cue vai kèm nội dung cụt).
    const captionGateHits: string[] = [];
    let captionRoleHits = 0;
    for (const sc of scenes) {
      for (const cue of sc.captionCues ?? []) {
        const t = cue.text.trim();
        const f = publishGateNorm(t);
        if (hasCaptionRolePrefix(t)) {
          captionRoleHits += 1;
          captionGateHits.push(`scene ${sc.sceneIndex}: "${t}"`);
        } else if (/(^|\s)\?\s*(km\/s|m\/s|kg|g|mol|%|do c)\b/i.test(t) ||
            /^(km\/s|m\/s|kg|mol|%)\b/i.test(t) ||
            f === "≈ ? km/s") {
          captionGateHits.push(`scene ${sc.sceneIndex}: "${t}"`);
        }
      }
    }
    const captionGateBad = captionRoleHits >= 1 || captionGateHits.length >= 3;
    if (captionGateBad) b.check("text", "caption_publish_gate", "Caption không nhãn vai/placeholder/đơn vị cụt",
      captionGateBad ? "FAIL" : "PASS", 2,
      captionGateBad ? captionGateHits.slice(0, 5).join("; ") : `${captionGateHits.length} cue caption đáng ngờ (dưới ngưỡng chặn)`,
      "design_plan", true);
    if (captionGateBad) {
      gateIssue("text", "CAPTION_PUBLISH_GATE",
        `Caption cue là nhãn vai/placeholder/đơn vị cụt (${captionGateHits.length} chỗ): ${captionGateHits.slice(0, 5).join("; ")} — caption phải là cụm nghĩa người xem đọc hiểu`,
        "designPlan.scenes[].captionCues", "caption_timing");
    }
    // Độ dài/format/giọng: explainer dài không thoại không giữ retention.
    const effectiveDuration = input.durationSec ?? plan.durationTargetSec;
    const longMusicOnly = effectiveDuration > 45 &&
      plan.format !== "A_music_only" && audio?.voiceUsed !== true;
    if (longMusicOnly) b.check("rhythm_retention", "duration_voice_fit", "Độ dài tương xứng giọng đọc/format",
      longMusicOnly ? "FAIL" : "PASS", 3,
      `${effectiveDuration}s format=${plan.format} voice=${audio?.voiceUsed ?? "?"}`,
      "design_plan+audio_status", true);
    if (longMusicOnly) {
      gateIssue("rhythm_retention", "DURATION_FORMAT_MISMATCH",
        `Video ${effectiveDuration}s format ${plan.format} không có giọng đọc — myth/explainer đơn giản phải rút 25-40s music-only hoặc có thoại thật, 90s nhạc nền không đủ điều kiện đăng`,
        "designPlan.durationTargetSec", "scene_duration");
    }
    const payoffTooLate = plan.payoff.atSec > 60;
    if (plan.payoff.atSec > 45) b.check("rhythm_retention", "payoff_publish_timing", "Payoff không muộn quá nhịp TikTok",
      plan.payoff.atSec <= 45 ? "PASS" : "FAIL", 2,
      `payoff tại ${plan.payoff.atSec}s / ${plan.durationTargetSec}s`,
      "design_plan", true);
    if (payoffTooLate) {
      gateIssue("rhythm_retention", "PAYOFF_TOO_LATE_FOR_TIKTOK",
        `Payoff tại ${plan.payoff.atSec}s — người xem TikTok không chờ tới cuối video 90s; payoff chính phải tới trong 45s đầu hoặc rút ngắn video`,
        "designPlan.payoff.atSec", "scene_duration");
    }
    // Cover/caption đóng gói sạch.
    const coverTitle = plan.cover?.title?.trim() ?? "";
    const coverNorm = publishGateNorm(coverTitle);
    const payoffNorm = publishGateNorm(plan.payoff.text);
    const coverFragment = Boolean(coverTitle) && !/\d/.test(coverTitle) &&
      words(coverTitle).length <= 3 &&
      (/^toc (?!do\b)/.test(coverNorm) ||
        (payoffNorm.includes(coverNorm) && payoffNorm.length > coverNorm.length + 3 &&
          !payoffNorm.startsWith(coverNorm)));
    const captionEnumeration = /\s\d+\.\s+[A-ZÀ-Ỹ]/.test(plan.captionPost?.text ?? "");
    const packagingGateBad = coverFragment || captionEnumeration;
    if (packagingGateBad) b.check("packaging", "cover_caption_publish_gate", "Cover/caption trọn nghĩa, không mảnh thừa",
      packagingGateBad ? "FAIL" : "PASS", 2,
      `cover "${coverTitle}"; caption "${plan.captionPost?.text ?? ""}"`,
      "design_plan", true);
    if (coverFragment) {
      gateIssue("packaging", "COVER_TITLE_FRAGMENT",
        `Cover title "${coverTitle}" là mảnh cụt của payoff "${plan.payoff.text}" — cover phải là hook/cụm trọn nghĩa đọc độc lập được`,
        "designPlan.cover.title", "hook_rewrite");
    }
    // Payoff/objective mệnh đề cụt (job Vacuum: payoff "Đặt câu hỏi
    // ngược trực giác đời thường khi loại bỏ hoàn toàn lực." không trả
    // lời hook, objective "Đặt câu hỏi ngược trực giác đời" cụt).
    const payoffNormFull = publishGateNorm(plan.payoff.text);
    const payoffFragment =
      /^(dat cau hoi|noi dung|chu de|khi loai bo)/.test(payoffNormFull) ||
      /\b(hoan toan luc|truc giac doi|loai bo hoan toan)\.?$/.test(payoffNormFull) ||
      // Băng nổi: payoff hydro không kết luận nhẹ hơn/nổi + không số
      // mật độ là mảnh cơ chế, không mệnh đề trả lời hook.
      (/lien ket hydro/.test(payoffNormFull) &&
        /(mo rong the tich|khi dong dac)/.test(payoffNormFull) &&
        !/(bang nhe hon|nhe hon nuoc|noi tren|mat do|\d)/.test(payoffNormFull)) ||
      !/(cung luc|cung|bang|la |thi |nen |vi |=|≈|\d)/.test(payoffNormFull);
    const objectiveFragments = scenes
      .map((sc) => stripRoleLabelPrefix(sc.objective ?? ""))
      .filter((o) => {
        const n = publishGateNorm(o).replace(/[?.!,;:]+$/g, "").trim();
        return /(truc giac doi|hoan toan luc|da tha|bi hut manh)$/.test(n) ||
          // Objective băng nổi cắt cụt của artifact 7c9b54 + đuôi cụt
          // giới từ/mệnh đề chung: "…chìm trong chính", "…dạng mở →
          // thể tích", "…quanh ≈ 4°C chìm", "…mở rộng thể", "Kết
          // hydro mở rộng" (mất "liên" của cụm liên kết hydro).
          /^(ket hydro mo rong|mang lien ket hydro mo rong the|hau het chat ran chim trong chinh|mang h-bond dang mo.*the tich|nuoc dac nhat quanh.*chim)$/.test(n) ||
          /\b(trong chinh|dang mo|mo rong the|quanh|chinh|the)$/.test(n) && /\b(bang|nuoc|hydro|chat ran|mat do)\b/.test(n);
      });
    if (payoffFragment || objectiveFragments.length >= 2) {
      if (true) b.check("text", "payoff_objective_proposition_gate",
        "Payoff/objective là mệnh đề trả lời hook, không cụt", "FAIL", 3,
        `payoff "${plan.payoff.text}"; objective cụt: ${objectiveFragments.slice(0, 3).join("; ")}`,
        "design_plan", true);
      gateIssue("text", "PAYOFF_OBJECTIVE_FRAGMENT",
        `Payoff "${plan.payoff.text}" không phải mệnh đề trả lời hook${objectiveFragments.length ? `; objective cụt: ${objectiveFragments.slice(0, 3).join("; ")}` : ""} — payoff phải nói kết quả thật của chủ đề`,
        "designPlan.payoff.text", "hook_rewrite");
    }
    // Hashtag/caption đóng gói: quá 5 hashtag hoặc caption lặp tiêu đề.
    const hashtagCount = plan.captionPost?.hashtags?.length ?? 0;
    if (hashtagCount > 5) {
      gateIssue("packaging", "HASHTAG_OVERLOAD",
        `Caption có ${hashtagCount} hashtag, vượt chuẩn 3-5 hashtag đăng TikTok`,
        "designPlan.captionPost.hashtags", "hook_rewrite");
    }
    // Cổng đóng gói làn 10: cover hero text-only, caption lặp tiêu đề,
    // số vi-VN, hashtag, placeholder, lộ payoff trong caption/cover.
    for (const pkgIssue of validateDesignPlanPackaging(plan, { locale: brief?.language ?? "vi" })) {
      const blockingPkg = classifyPostPackageIssueCode(pkgIssue.code, { severity: pkgIssue.severity }).group === "blocking_publish" && !/COVER_PAYOFF_NUMBER_LEAK|HASHTAG_ENGLISH_GENERIC/.test(pkgIssue.code);
      if (pkgIssue.severity === "error" && blockingPkg) {
        gateIssue("packaging", `POST_PACKAGE_${pkgIssue.code}`, pkgIssue.message,
          "designPlan.cover/captionPost", "hook_rewrite");
      }
    }
    // Cổng caption đáy làn 10: tràn 2 dòng, mảnh vô nghĩa, chồng/lặp/quá nhanh.
    for (const capIssue of validateDesignPlanBottomCaptions(plan)) {
      if (capIssue.severity === "error" && !/MISSING|EMPTY/.test(capIssue.code)) {
        gateIssue("text", `BOTTOM_CAPTION_${capIssue.code}`, capIssue.message,
          "designPlan.scenes[].captionCues", "caption_timing");
      }
    }
    // Claim/objective tiếng Anh lọt plan tiếng Việt (job Goldfish scene
    // 5-6 "Protagonist's memories", "Initial discussion") là lỗi đăng,
    // không phải warning localization.
    const foreignObjectives = scenes
      .map((sc) => stripRoleLabelPrefix(sc.objective ?? ""))
      .filter((o) => /^(protagonist|initial discussion|manchurian|the |this |how |why )/i.test(o));
    if (foreignObjectives.length > 0) {
      gateIssue("text", "FOREIGN_OBJECTIVE_ON_SCREEN",
        `Objective tiếng Anh lọt plan tiếng Việt: ${foreignObjectives.slice(0, 3).join("; ")} — claim chưa localize không được lên màn hình`,
        "designPlan.scenes[].objective", "hook_rewrite");
    }
    if (captionEnumeration) {
      gateIssue("packaging", "CAPTION_ENUMERATION_FRAGMENT",
        `Caption đăng chứa mảnh đánh số thừa: "${plan.captionPost.text}" — bỏ "1."/mảnh liệt kê trước khi đăng`,
        "designPlan.captionPost.text", "hook_rewrite");
    }
  }

  // ── Chấm điểm ──────────────────────────────────────────────────────────
  const dimensions: QaDimensionScore[] = QA_RUBRIC.map((rubric) => {
    const checks = b.checks.filter((c) => c.dimension === rubric.id);
    const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
    const earned = checks.filter((c) => c.status === "PASS").reduce((s, c) => s + c.weight, 0);
    const score = totalWeight === 0 ? 0 : Math.round((rubric.maxScore * earned) / totalWeight);
    return { id: rubric.id, label: rubric.label, maxScore: rubric.maxScore, score, mandatory: rubric.mandatory, checks };
  });
  const totalWeight = b.checks.reduce((s, c) => s + c.weight, 0);
  const availableWeight = b.checks.filter((c) => c.status !== "UNAVAILABLE")
    .reduce((s, c) => s + c.weight, 0);
  const evidenceCoverage = totalWeight === 0 ? 0
    : Number((availableWeight / totalWeight).toFixed(3));
  const uncappedScore = clampScore(dimensions.reduce((s, d) => s + d.score, 0));

  const mandatoryUnavailable = b.checks.filter(
    (c) => c.mandatoryEvidence && c.status === "UNAVAILABLE");
  let scoreCap: number | null = null;
  let scoreCapReason: string | null = null;
  if (mandatoryUnavailable.length > 0) {
    scoreCap = QA_PUBLISH_THRESHOLD - 1;
    scoreCapReason = `Thiếu bằng chứng bắt buộc: ${mandatoryUnavailable.map((c) => c.checkId).join(", ")}`;
  } else if (evidenceCoverage < QA_MIN_EVIDENCE_COVERAGE) {
    scoreCap = QA_PUBLISH_THRESHOLD - 1;
    scoreCapReason = `Evidence coverage ${evidenceCoverage} dưới ${QA_MIN_EVIDENCE_COVERAGE}`;
  } else if (publishGateErrorCount >= 3) {
    scoreCap = QA_PUBLISH_THRESHOLD - 1;
    scoreCapReason = `${publishGateErrorCount} lỗi cổng publishable TikTok (chu kỳ nội dung/template/nhãn/độ dài/cover) — chưa đủ điều kiện đăng`;
  }
  const overallScore = scoreCap == null ? uncappedScore : Math.min(uncappedScore, scoreCap);

  const critical = b.issues.filter((i) => i.severity === "critical");
  const criticalNonRepairable = critical.filter((i) => !i.autoRepairable);
  const mandatoryZero = dimensions.filter((d) => d.mandatory && d.score === 0);
  const repairable = b.issues.filter((i) => i.autoRepairable);

  let decision: QaDecision;
  let decisionReason: string;
  if (criticalNonRepairable.length > 0 || mandatoryZero.length > 0) {
    decision = "fail";
    decisionReason = criticalNonRepairable.length > 0
      ? `Có ${criticalNonRepairable.length} lỗi critical không sửa tự động được`
      : `Dimension bắt buộc 0 điểm: ${mandatoryZero.map((d) => d.id).join(", ")}`;
  } else if (
    overallScore >= QA_PUBLISH_THRESHOLD &&
    evidenceCoverage >= QA_MIN_EVIDENCE_COVERAGE &&
    mandatoryUnavailable.length === 0 &&
    critical.length === 0 &&
    !b.issues.some((i) => i.severity === "error")
  ) {
    decision = "publishable";
    decisionReason = `Đạt ${overallScore}/100, evidence coverage ${evidenceCoverage}, không critical`;
  } else if (repairable.length > 0) {
    decision = "repair";
    decisionReason = overallScore >= QA_PUBLISH_THRESHOLD
      ? `${overallScore}/100 đạt điểm nhưng còn ${b.issues.filter((i) => i.severity === "error").length} lỗi error (publishable cần 0 error); có ${repairable.length} lỗi sửa tự động được`
      : `${overallScore}/100 dưới ngưỡng hoặc thiếu bằng chứng; có ${repairable.length} lỗi sửa tự động được`;
  } else {
    decision = "fail";
    decisionReason = `${overallScore}/100 không đạt ngưỡng và không còn lỗi sửa tự động được`;
  }

  return {
    schemaVersion: QA_REPORT_SCHEMA_VERSION,
    jobId: input.jobId,
    round: input.round ?? 0,
    mp4Sha256: input.mp4Sha256 ?? null,
    overallScore,
    uncappedScore,
    scoreCap,
    scoreCapReason,
    evidenceCoverage,
    decision,
    decisionReason,
    dimensions,
    issues: b.issues,
    layersRun: [...b.layersRun].sort(),
    layersUnavailable: b.layersUnavailable,
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

// ── Repair planner / apply ────────────────────────────────────────────────

function shortenPreservingNumbers(text: string, maxWords: number, maxChars: number): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  const ws = words(clean);
  let candidate = ws.slice(0, maxWords).join(" ");
  while (candidate.length > maxChars && candidate.includes(" ")) {
    candidate = candidate.slice(0, candidate.lastIndexOf(" ")).trim();
  }
  if (!candidate || candidate === clean) return null;
  // Khoá số liệu: rút ngắn không được làm mất/đổi con số nào.
  const beforeNums = numbersIn(clean);
  const afterNums = numbersIn(candidate);
  if (beforeNums.join(",") !== afterNums.join(",")) return null;
  return candidate;
}

export interface RepairPlanResult {
  actions: RepairAction[];
  skipped: Array<{ issueId: string; code: string; reason: string }>;
}

export function planRepairActions(
  report: QAReport,
  plan: DesignPlan | null,
  brief: TopicBrief | null,
  now: Date = new Date()
): RepairPlanResult {
  const actions: RepairAction[] = [];
  const skipped: RepairPlanResult["skipped"] = [];
  if (!plan) {
    for (const issue of report.issues.filter((i) => i.autoRepairable)) {
      skipped.push({ issueId: issue.issueId, code: issue.code, reason: "Không có DesignPlan để sửa" });
    }
    return { actions, skipped };
  }
  const verifiedClaimIds = new Set(
    (brief?.claims ?? []).filter((c) => VERIFIED.has(c.verifiability)).map((c) => c.claimId));
  let seq = 0;
  const push = (
    issue: QaIssue, kind: RepairActionKind, target: string, before: string, after: string
  ) => {
    seq += 1;
    actions.push({
      actionId: `repair_${report.jobId}_r${report.round + 1}_${seq}`,
      jobId: report.jobId,
      round: report.round + 1,
      issueId: issue.issueId,
      kind,
      target,
      before,
      after,
      appliedBy: "deterministic",
      applied: false,
      revalidated: false,
      resolved: false,
      scoreBefore: report.overallScore,
      scoreAfter: null,
      createdAt: now.toISOString(),
    });
  };

  const seenRepairKinds = new Set<string>();
  for (const issue of report.issues.filter((i) => i.autoRepairable && i.repairKind)) {
    // Một kind repair áp một lần: nhiều issue cùng kind (static layout +
    // event thưa + nhãn generic) không được xoay layout/grammar chồng
    // nhau tới mức quay về trạng thái cũ.
    if (issue.repairKind === "visual_grammar" || issue.repairKind === "caption_timing" ||
        issue.repairKind === "progression_rewrite" || issue.repairKind === "eye_path") {
      if (seenRepairKinds.has(issue.repairKind)) continue;
      seenRepairKinds.add(issue.repairKind);
    }
    switch (issue.repairKind) {
      case "overlay_text":
      case "label_fix": {
        const m = issue.target?.match(/overlayCues\[(\d+)\]/);
        const idx = m ? Number(m[1]) : plan.overlayCues.findIndex((c) => c.role !== "label" && c.role !== "milestone");
        const cue = idx >= 0 ? plan.overlayCues[idx] : undefined;
        if (!cue) {
          skipped.push({ issueId: issue.issueId, code: issue.code, reason: "Không xác định được overlay cue đích" });
          break;
        }
        const sceneCue = plan.scenes.flatMap((s) => s.overlayTexts)
          .find((o) => o.text === cue.text);
        const claimLocked = sceneCue?.claimId != null && verifiedClaimIds.has(sceneCue.claimId);
        if (cue.role !== "label" && cue.role !== "milestone") {
          // Repair chữ lớn giữa khung = gỡ mọi cue hook/payoff/comment
          // (chỉ số giảm dần để splice không lệch), giữ nhãn ngắn + mốc số.
          const bigIdx = plan.overlayCues
            .map((c, i) => (c.role !== "label" && c.role !== "milestone" ? i : -1))
            .filter((i) => i >= 0)
            .sort((a, b) => b - a);
          for (const i of bigIdx) {
            push(issue, "overlay_text", `designPlan.overlayCues[${i}].text`, plan.overlayCues[i]!.text, "");
          }
          break;
        }
        if (cue.role === "milestone") {
          // Mốc số dài: giữ nguyên số verified, chỉ rút thời gian hiện.
          push(issue, "overlay_text", `designPlan.overlayCues[${idx}].text`, cue.text, cue.text);
          break;
        }
        const sanitized = sanitizeOnScreenText(cue.text)
          .replace(/;.*$/, "")
          .replace(/[?.!]+$/, "")
          .trim();
        const shortened = sanitized && sanitized !== cue.text &&
            numbersIn(sanitized).join(",") === numbersIn(cue.text).join(",")
          ? sanitized
          : shortenPreservingNumbers(
              cue.text, LABEL_MAX_WORDS, OVERLAY_MAX_CHARS);
        if (!shortened) {
          skipped.push({
            issueId: issue.issueId, code: issue.code,
            reason: claimLocked
              ? "Rút ngắn sẽ đổi/mất số liệu của claim đã kiểm chứng (khoá claim)"
              : "Không rút ngắn được mà giữ nguyên số liệu",
          });
          break;
        }
        push(issue, "overlay_text", `designPlan.overlayCues[${idx}].text`, cue.text, shortened);
        break;
      }
      case "hook_rewrite": {
        // Payoff placeholder/biến/mảnh công thức: viết lại thành mệnh
        // đề trọn suy từ claim của brief, không rút ngắn mảnh cụt.
        if (issue.target === "designPlan.payoff.text") {
          const proposition = brief ? derivePayoffProposition(brief) : null;
          if (!proposition || proposition === plan.payoff.text) {
            skipped.push({ issueId: issue.issueId, code: issue.code, reason: "Không suy được mệnh đề payoff trọn từ claim của brief" });
            break;
          }
          push(issue, "hook_rewrite", "designPlan.payoff.text", plan.payoff.text, proposition);
          break;
        }
        const shortened = shortenPreservingNumbers(plan.hook.text, HOOK_MAX_WORDS, OVERLAY_MAX_CHARS);
        if (!shortened) {
          skipped.push({ issueId: issue.issueId, code: issue.code, reason: "Hook không rút ngắn được mà giữ số liệu" });
          break;
        }
        push(issue, "hook_rewrite", "designPlan.hook.text", plan.hook.text, shortened);
        break;
      }
      case "caption_timing": {
        push(issue, "caption_timing", "designPlan.scenes[].captionCues",
          "caption cues chưa clamp", `clamp cue về [0, ${plan.durationTargetSec}s], bỏ cue rỗng, sửa chồng lấn`);
        break;
      }
      case "payoff_stat_gate": {
        push(issue, "payoff_stat_gate", "designPlan.payoffStatGate",
          `stat payoff lộ trước ${plan.payoff.atSec}s`,
          `mask số payoff thành "?" trên bề mặt chữ trước ${plan.payoff.atSec}s, dời overlay/milestone stat về mốc payoff, anchorBadge startSec>=payoff + placeholder "?", payoffEarly.atSec=payoff.atSec`);
        break;
      }
      case "scene_duration": {
        // Cùng công thức với QA check payoff_timing (không hard-code 25/21
        // khiến repair video 90s kéo payoff về 25s quá tay).
        const limit = Math.max(plan.format === "C_explainer_voice" ? 25 : 21, plan.durationTargetSec - 10);
        if (plan.payoff.atSec <= limit) {
          skipped.push({ issueId: issue.issueId, code: issue.code, reason: "Payoff đã trong giới hạn" });
          break;
        }
        push(issue, "scene_duration", "designPlan.payoff.atSec",
          String(plan.payoff.atSec), String(limit));
        break;
      }
      case "visual_grammar": {
        push(issue, "visual_grammar", "designPlan.visualGrammar",
          plan.visualGrammar ?? "(thiếu)",
          `${nextVisualGrammar(plan.visualGrammar)} (đổi hẳn grammar hình + eyePath, re-render)`);
        break;
      }
      case "progression_rewrite": {
        push(issue, "progression_rewrite", "designPlan.scenes",
          "scene lặp nguyên văn", "viết lại scene trùng thành ý tiến triển mới từ claim/example/limit/application + caption sạch");
        break;
      }
      case "eye_path": {
        push(issue, "eye_path", "designPlan.scenes[].eyePath",
          plan.scenes.map((s) => s.eyePath?.focalZone ?? "?").join(">"),
          "xoay focal qua vùng đối diện + đổi hướng chuyển động/caption anchor từng scene");
        break;
      }
      case "audio_mix": {
        // Bù delta đo được: render -15.18 LUFS với target -14 thì vòng sửa
        // nâng target lên -12.82; đặt lại đúng -14 là no-op re-render tốn
        // nguyên một vòng render mà không đổi kết quả.
        const measured = Number(issue.message.match(/(-?\d+(?:\.\d+)?) LUFS/)?.[1]);
        const adjusted = Number.isFinite(measured)
          ? Math.max(-17, Math.min(-11, plan.audio.loudnessTargetLufs + (-14 - measured)))
          : -14;
        push(issue, "audio_mix", "designPlan.audio.loudnessTargetLufs",
          String(plan.audio.loudnessTargetLufs), String(Number(adjusted.toFixed(2))));
        break;
      }
    }
  }
  return { actions, skipped };
}

export function applyRepairActions(
  plan: DesignPlan,
  actions: RepairAction[],
  brief: TopicBrief | null
): { plan: DesignPlan; applied: RepairAction[]; rejected: Array<{ actionId: string; reason: string }> } {
  const next: DesignPlan = structuredClone(plan);
  const applied: RepairAction[] = [];
  const rejected: Array<{ actionId: string; reason: string }> = [];
  const verifiedClaimIds = new Set(
    (brief?.claims ?? []).filter((c) => VERIFIED.has(c.verifiability)).map((c) => c.claimId));

  for (const action of actions) {
    let ok = false;
    let reason = "target không hỗ trợ";
    if (action.kind === "overlay_text") {
      const m = action.target.match(/overlayCues\[(\d+)\]/);
      const idx = m ? Number(m[1]) : -1;
      const cue = idx >= 0 ? next.overlayCues[idx] : undefined;
      if (cue && cue.text === action.before) {
        if (action.after === "") {
          const old = cue.text;
          next.overlayCues.splice(idx, 1);
          for (const scene of next.scenes) {
            scene.overlayTexts = scene.overlayTexts.filter((o) => o.text !== old);
          }
          ok = true;
        } else if (numbersIn(cue.text).join(",") !== numbersIn(action.after).join(",")) {
          reason = "sửa chữ làm đổi số liệu";
        } else {
          const old = cue.text;
          cue.text = action.after;
          if (cue.role === "milestone" && cue.toSec - cue.fromSec > 2) {
            cue.toSec = Number((cue.fromSec + 2).toFixed(2));
            for (const m of next.milestones ?? []) {
              if (m.text === old) m.durationSec = 2;
            }
          }
          for (const scene of next.scenes) {
            for (const overlay of scene.overlayTexts) {
              if (overlay.text === old) overlay.text = action.after;
            }
          }
          if (next.hook.text === old) next.hook.text = action.after;
          if (next.payoff.text === old) next.payoff.text = action.after;
          ok = true;
        }
      } else {
        reason = "overlay cue đích không khớp before (plan đã đổi)";
      }
    } else if (action.kind === "hook_rewrite" && action.target === "designPlan.payoff.text") {
      // Số payoff mới phải truy về claim/coreIdea/topic của brief —
      // payoff cũ là placeholder nên không bắt bằng số payoff cũ.
      const briefNumbers = new Set(numbersIn(
        `${(brief?.claims ?? []).map((c) => c.text).join(" ")} ${brief?.coreIdea ?? ""} ${brief?.normalizedTopic ?? ""}`));
      const traceable = numbersIn(action.after).every((n) => briefNumbers.has(n));
      if (next.payoff.text === action.before && traceable &&
          payoffPropositionIssues(action.after).length === 0) {
        const old = next.payoff.text;
        next.payoff.text = action.after;
        for (const cue of next.overlayCues) if (cue.text === old) cue.text = action.after;
        for (const scene of next.scenes) {
          for (const overlay of scene.overlayTexts) {
            if (overlay.text === old) overlay.text = action.after;
          }
        }
        ok = true;
      } else {
        reason = "payoff không khớp before, chưa là mệnh đề, hoặc số không truy về brief";
      }
    } else if (action.kind === "hook_rewrite") {
      if (next.hook.text === action.before &&
          numbersIn(next.hook.text).join(",") === numbersIn(action.after).join(",")) {
        const old = next.hook.text;
        next.hook.text = action.after;
        for (const cue of next.overlayCues) if (cue.text === old) cue.text = action.after;
        for (const scene of next.scenes) {
          for (const overlay of scene.overlayTexts) {
            if (overlay.text === old) overlay.text = action.after;
          }
        }
        ok = true;
      } else {
        reason = "hook không khớp before hoặc đổi số liệu";
      }
    } else if (action.kind === "caption_timing") {
      let changed = false;
      for (const scene of next.scenes) {
        // Gộp mảnh nối câu viết thường vào cue trước / viết hoa câu mới,
        // bỏ ký tự phân đoạn nội bộ — sửa thật chữ caption, không chỉ timing.
        const rejoined: typeof scene.captionCues = [];
        for (const c of scene.captionCues) {
          const text = sanitizeOnScreenText(c.text);
          const startsLower = /^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(text);
          const prev = rejoined[rejoined.length - 1];
          if (startsLower && prev && !/[.!?]$/.test(prev.text.trim())) {
            prev.text = `${prev.text.replace(/[,;:]+$/, "")} — ${text}`;
            prev.endSec = Math.max(prev.endSec, c.endSec);
            changed = true;
          } else {
            const fixed = startsLower ? text.charAt(0).toUpperCase() + text.slice(1) : text;
            if (fixed !== c.text) changed = true;
            rejoined.push({ ...c, text: fixed });
          }
        }
        scene.captionCues = rejoined;
        const cleaned = scene.captionCues
          .filter((c) => c.text.trim().length > 0)
          .map((c) => ({
            ...c,
            startSec: Math.max(0, Math.min(c.startSec, next.durationTargetSec)),
            endSec: Math.max(0, Math.min(c.endSec, next.durationTargetSec)),
          }))
          .filter((c) => c.endSec > c.startSec)
          .sort((a, b) => a.startSec - b.startSec);
        for (let i = 1; i < cleaned.length; i++) {
          if (cleaned[i].startSec < cleaned[i - 1].endSec) {
            cleaned[i].startSec = cleaned[i - 1].endSec;
            if (cleaned[i].endSec <= cleaned[i].startSec) {
              cleaned[i].endSec = Math.min(next.durationTargetSec, cleaned[i].startSec + 0.5);
            }
          }
        }
        // Câu caption dài đứng yên -> chia lại cụm karaoke 2-4 từ,
        // timing tỉ lệ theo từ trong cue gốc.
        const karaoke = expandCaptionCuesToKaraoke(cleaned);
        if (JSON.stringify(karaoke) !== JSON.stringify(scene.captionCues)) changed = true;
        scene.captionCues = karaoke;
      }
      // Cross-scene overlap: clamp globally in time order.
      {
        let prevEnd = 0;
        for (const scene of next.scenes) {
          for (const cue of scene.captionCues) {
            if (cue.startSec < prevEnd) {
              cue.startSec = prevEnd;
              if (cue.endSec <= cue.startSec) cue.endSec = Math.min(next.durationTargetSec, cue.startSec + 0.5);
              changed = true;
            }
            prevEnd = Math.max(prevEnd, cue.endSec);
          }
        }
      }
      ok = changed;
      reason = changed ? "" : "caption cues đã hợp lệ, không có gì để clamp";
    } else if (action.kind === "payoff_stat_gate") {
      // Mask số payoff trên mọi bề mặt chữ trước mốc payoff (không đổi số
      // claim: số thật vẫn hiện từ payoff scene/overlay sau mốc), dời
      // overlay/milestone chứa stat về mốc payoff thay vì mask thành
      // milestone không số, chốt anchorBadge/payoffEarly theo contract.
      const gateNumbers = payoffGateNumbers(next);
      const at = next.payoff.atSec;
      let changed = false;
      const mask = (text: string): string => {
        const masked = maskPayoffNumbers(text, gateNumbers);
        if (masked !== text) changed = true;
        return masked;
      };
      for (const cue of next.overlayCues) {
        if (cue.fromSec < at - 0.01 &&
            numbersIn(cue.text).some((n) => gateNumbers.has(n))) {
          const dur = Math.max(0.5, cue.toSec - cue.fromSec);
          cue.fromSec = at;
          cue.toSec = Number(Math.min(next.durationTargetSec, at + dur).toFixed(2));
          changed = true;
        }
      }
      for (const milestone of next.milestones ?? []) {
        if (milestone.atSec < at - 0.01 &&
            numbersIn(milestone.text).some((n) => gateNumbers.has(n))) {
          milestone.atSec = at;
          changed = true;
        }
      }
      if (next.payoffEarly && next.payoffEarly.atSec < at - 0.01 &&
          numbersIn(next.payoffEarly.text).some((n) => gateNumbers.has(n))) {
        next.payoffEarly.atSec = at;
        changed = true;
      }
      if (next.anchorBadge) {
        if (next.anchorBadge.startSec === undefined ||
            (next.anchorBadge.startSec < at - 0.01 &&
             numbersIn(next.anchorBadge.text).some((n) => gateNumbers.has(n)))) {
          next.anchorBadge.startSec = at;
          changed = true;
        }
        if (!next.anchorBadge.placeholderText?.trim()) {
          next.anchorBadge.placeholderText = "?";
          changed = true;
        }
      }
      for (const scene of next.scenes) {
        if (scene.startSec >= at - 0.01) continue;
        scene.visual.labels = scene.visual.labels.map(mask);
        scene.visual.onScreenText = scene.visual.onScreenText.map(mask);
        for (const ev of scene.visual.events ?? []) ev.label = mask(ev.label);
        for (const anchor of scene.visual.textAnchors ?? []) anchor.text = mask(anchor.text);
        if (scene.visual.mechanism) {
          scene.visual.mechanism.process = mask(scene.visual.mechanism.process);
        }
      }
      ok = changed && payoffStatLeaks(next).length === 0;
      reason = ok ? "" : changed
        ? "mask/dời xong vẫn còn bề mặt lộ stat payoff"
        : "không còn stat payoff lộ trước mốc payoff để sửa";
    } else if (action.kind === "scene_duration") {
      const after = Number(action.after);
      if (Number.isFinite(after) && after > 0 && after < next.payoff.atSec) {
        const delta = Number((next.payoff.atSec - after).toFixed(2));
        next.payoff.atSec = after;
        // Dịch thật payoff/comment cue và biên scene để re-render đổi nhịp,
        // không chỉ đổi con số atSec trong contract.
        for (const cue of next.overlayCues) {
          if (cue.role === "payoff" || cue.role === "comment") {
            const dur = cue.toSec - cue.fromSec;
            cue.fromSec = Number(Math.max(0, cue.fromSec - delta).toFixed(2));
            cue.toSec = Number(Math.min(next.durationTargetSec, cue.fromSec + dur).toFixed(2));
          }
        }
        for (const scene of next.scenes) {
          for (const overlay of scene.overlayTexts) {
            if (overlay.role === "payoff" || overlay.role === "comment_prompt") {
              const dur = overlay.endSec - overlay.startSec;
              overlay.startSec = Number(Math.max(0, overlay.startSec - delta).toFixed(2));
              overlay.endSec = Number(Math.min(next.durationTargetSec, overlay.startSec + dur).toFixed(2));
            }
          }
        }
        // Scene payoff bắt đầu sớm hơn; scene thân bài co lại tương ứng.
        const payoffScene = next.scenes.find((sc) =>
          sc.overlayTexts.some((o) => o.role === "payoff"));
        if (payoffScene && payoffScene.startSec > after) {
          const bodyScene = next.scenes[payoffScene.sceneIndex - 1];
          payoffScene.startSec = after;
          if (bodyScene && bodyScene.endSec > after) bodyScene.endSec = after;
        }
        ok = true;
      } else {
        reason = "payoff.atSec đích không hợp lệ";
      }
    } else if (action.kind === "visual_grammar" || action.kind === "eye_path") {
      if (action.kind === "visual_grammar") {
        next.visualGrammar = nextVisualGrammar(next.visualGrammar);
        // Repair cổng ngữ nghĩa: cover subtitle ngoại ngữ/meta bị gỡ,
        // nhãn event dedupe toàn plan khi dựng lại mechanism/anchor.
        if (next.cover.subtitle &&
            (isMetaText(next.cover.subtitle) ||
             isForeignLanguageText(next.cover.subtitle, brief?.language ?? "vi"))) {
          next.cover.subtitle = null;
        }
        const usedEventLabels = new Set<string>();
        // Chống lặp thật sau repair: mechanism/graph signature mỗi
        // loại tối đa 2 scene — thử variantOffset kế tiếp thay vì
        // dựng lại đúng biến thể đã lặp (bệnh repair vòng 1 không hết
        // VISUAL_REPEATED_ACROSS_CLAIMS/STEP_LABEL_REPEATED).
        const usedGraphSignatures = new Map<string, number>();
        const usedMechanismKeys = new Map<string, number>();
        next.scenes.forEach((scene, i) => {
          scene.visual.grammar = nextVisualGrammar(scene.visual.grammar);
          // Đổi bố cục luân phiên + sinh lại sự kiện hình theo nhịp và
          // gỡ nhãn panel generic không liên quan claim.
          void SCENE_LAYOUT_MODES;
          scene.visual.layoutMode = layoutModeForScene(i + 1);
          const genericLabel = /thế hệ|thích nghi|chuỗi gen|fitness|cấu trúc phân tử|liên kết động/i;
          scene.visual.labels = scene.visual.labels.filter(
            (l) => !genericLabel.test(l) && !isMetaText(l) && !isPureNumberText(l) &&
              !isGenericMechanismLabel(l) && !hasMaskedStatPlaceholder(l) &&
              !isGenericRoleLabel(l));
          scene.visual.onScreenText = scene.visual.onScreenText.filter(
            (l) => !genericLabel.test(l) && !isMetaText(l) &&
              !isGenericMechanismLabel(l) && !hasMaskedStatPlaceholder(l));
          // Dựng lại mechanism + textAnchors từ claim của scene: chữ
          // neo đúng phần tử visual sau repair, không chỉ đổi grammar.
          const claim = (brief?.claims ?? []).find((c) => scene.claimIds.includes(c.claimId));
          let mechanism = deriveSceneMechanism({
            claimText: claim?.localizedText ?? claim?.text ?? scene.objective,
            objective: scene.objective,
            grammar: scene.visual.grammar,
            claimId: scene.claimIds[0] ?? claim?.claimId ?? "claim_unknown",
            boardLines: [...scene.visual.labels, scene.objective],
            sceneIndex: i,
          });
          for (let attempt = 1; attempt <= 11; attempt++) {
            const sig = mechanism.graph ? sceneGraphSignature(mechanism.graph) : "";
            const key = `${mechanism.primitive}|${mechanism.elements.join(",")}|${mechanism.process}`;
            if ((usedGraphSignatures.get(sig) ?? 0) < 2 &&
                (usedMechanismKeys.get(key) ?? 0) < 2) break;
            mechanism = deriveSceneMechanism({
              claimText: claim?.localizedText ?? claim?.text ?? scene.objective,
              objective: scene.objective,
              grammar: scene.visual.grammar,
              claimId: scene.claimIds[0] ?? claim?.claimId ?? "claim_unknown",
              boardLines: [...scene.visual.labels, scene.objective],
              sceneIndex: i,
              variantOffset: attempt,
            });
          }
          const finalSig = mechanism.graph ? sceneGraphSignature(mechanism.graph) : "";
          const finalKey = `${mechanism.primitive}|${mechanism.elements.join(",")}|${mechanism.process}`;
          usedGraphSignatures.set(finalSig, (usedGraphSignatures.get(finalSig) ?? 0) + 1);
          usedMechanismKeys.set(finalKey, (usedMechanismKeys.get(finalKey) ?? 0) + 1);
          scene.visual.mechanism = mechanism;
          scene.visual.textAnchors = buildSceneTextAnchors({
            texts: [scene.objective, ...scene.overlayTexts.map((o) => o.text)],
            mechanism: scene.visual.mechanism,
          });
          // Nhãn bước từ mệnh đề cơ chế thật + anchor + objective đã
          // gỡ prefix vai; không template "element: process" rút
          // thành element trần, không nhãn vai/generic/placeholder.
          const processClauses = scene.visual.mechanism.process
            .split(/;|,\s+/)
            .map((c) => c.trim())
            .filter((c) => c.split(/\s+/).length >= 3);
          scene.visual.events = buildSceneVisualEvents({
            spanSec: Math.max(0.5, scene.endSec - scene.startSec),
            grammar: scene.visual.grammar,
            layoutMode: scene.visual.layoutMode,
            labels: [
              ...processClauses,
              ...scene.visual.textAnchors.map((a) => a.text),
              ...scene.visual.labels,
              stripRoleLabelPrefix(scene.objective),
            ].filter((l) => !isGenericRoleLabel(l) && !isGenericMechanismLabel(l) &&
              !hasMaskedStatPlaceholder(l) && !isMetaText(l)),
            usedLabels: usedEventLabels,
          });
        });
      }
      // Đổi thật đường mắt: lật focal qua trục dọc + dịch dọc luân phiên,
      // caption anchor sang phía đối diện — re-render sẽ dẫn mắt khác hẳn.
      const flip: Record<string, string> = {
        upper_left: "upper_right", upper_right: "center_left",
        center_left: "center_right", center_right: "lower_left",
        lower_left: "lower_right", lower_right: "upper_left", center: "center_left",
      };
      let changed = false;
      next.scenes.forEach((scene, i) => {
        if (!scene.eyePath) return;
        const old = scene.eyePath;
        scene.eyePath = {
          ...old,
          focalZone: (flip[old.focalZone] ?? "center_left") as typeof old.focalZone,
          focalPoint: {
            x: Number((1 - old.focalPoint.x).toFixed(2)),
            y: Number(Math.max(0.22, Math.min(0.66, old.focalPoint.y + (i % 2 === 0 ? 0.14 : -0.14))).toFixed(2)),
          },
          motionDirection: old.motionDirection === "left_to_right" ? "right_to_left" : "left_to_right",
          captionAnchor: old.captionAnchor === "lower_left" ? "lower_right" : "lower_left",
          rationale: `${old.rationale} (repair: đổi focal sau EYE_PATH_STATIC)`,
        };
        for (const cue of scene.captionCues) cue.anchor = scene.eyePath.captionAnchor;
        changed = true;
      });
      ok = changed;
      reason = changed ? "" : "plan không có eyePath để sửa";
    } else if (action.kind === "progression_rewrite") {
      const beats = ["hiểu lầm thường gặp","cơ chế nhân quả bước một","biến đổi trạng thái tiếp theo","ví dụ cụ thể","con số có nguồn và quy mô","trường hợp biên","kiểm chứng tình huống khác","đối chiếu trường hợp ngược","ứng dụng thực tế","giới hạn giả định","chuỗi nhân quả tóm tắt","điểm quyết định cuối"];
      const seen = new Set<string>(); let changed = false;
      next.scenes.forEach((scene, i) => {
        const key = [scene.objective, scene.narration ?? "", scene.captionCues.map((c) => c.text).join(" ")].join("|").toLowerCase();
        if (seen.has(key) || i > 0 && scene.narration && next.scenes.slice(0, i).some((x) => x.narration === scene.narration)) {
          const beat = beats[i % beats.length]!;
          scene.objective = `${beat.charAt(0).toUpperCase() + beat.slice(1)} của cơ chế`;
          if (scene.narration) scene.narration = `Tiếp theo, ${beat} làm rõ thêm cơ chế. ${scene.narration}`;
          scene.visual.description = `${scene.visual.description} Hình riêng cho ${beat}.`;
          scene.visual.layoutMode = layoutModeForScene(i + 1);
          scene.visual.grammar = nextVisualGrammar(scene.visual.grammar);
          scene.visual.events = buildSceneVisualEvents({
            spanSec: Math.max(0.5, scene.endSec - scene.startSec),
            grammar: scene.visual.grammar,
            layoutMode: scene.visual.layoutMode,
            labels: [beat, ...scene.captionCues.map((c) => c.text), scene.objective],
          });
          changed = true;
        }
        seen.add([scene.objective, scene.narration ?? "", scene.captionCues.map((c) => c.text).join(" ")].join("|").toLowerCase());
      });
      ok = changed; reason = changed ? "" : "không có scene trùng để viết lại";
    } else if (action.kind === "audio_mix") {
      const after = Number(action.after);
      if (Number.isFinite(after) && after >= -17 && after <= -11) {
        next.audio.loudnessTargetLufs = after;
        ok = true;
      } else {
        reason = "loudnessTargetLufs đích ngoài khoảng -17..-11";
      }
    }
    void verifiedClaimIds;
    if (ok) {
      applied.push({ ...action, applied: true });
    } else {
      rejected.push({ actionId: action.actionId, reason });
    }
  }
  return { plan: next, applied, rejected };
}

// ── Vòng lặp tự sửa ───────────────────────────────────────────────────────

export interface QaRepairLoopResult {
  finalPlan: DesignPlan;
  finalReport: QAReport;
  reports: QAReport[];
  actions: RepairAction[];
  roundsUsed: number;
  stoppedReason:
    | "publishable"
    | "max_rounds"
    | "no_repairable_actions"
    | "no_improvement"
    | "fail_non_repairable";
  bestScore: number;
}

/**
 * Vòng sửa tối đa 3 vòng. `evaluate` chấm lại sản phẩm sau khi áp repair
 * (ở lifecycle thật: re-render + chạy lại QA layers + buildQaReport).
 * Giữ best-so-far: vòng nào làm điểm giảm thì quay lại plan/report tốt nhất.
 */
export async function runQaRepairLoop(input: {
  initialPlan: DesignPlan;
  initialReport: QAReport;
  brief: TopicBrief | null;
  maxRounds?: number;
  evaluate: (plan: DesignPlan, round: number, actions: RepairAction[]) => Promise<QAReport>;
}): Promise<QaRepairLoopResult> {
  const maxRounds = Math.max(1, Math.min(QA_MAX_REPAIR_ROUNDS, input.maxRounds ?? QA_MAX_REPAIR_ROUNDS));
  const reports: QAReport[] = [input.initialReport];
  const allActions: RepairAction[] = [];
  let bestPlan = input.initialPlan;
  let bestReport = input.initialReport;
  let currentPlan = input.initialPlan;
  let currentReport = input.initialReport;
  const seenIssueKeys = new Set<string>();

  if (currentReport.decision === "publishable") {
    return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
      roundsUsed: 0, stoppedReason: "publishable", bestScore: bestReport.overallScore };
  }
  if (currentReport.decision === "fail") {
    return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
      roundsUsed: 0, stoppedReason: "fail_non_repairable", bestScore: bestReport.overallScore };
  }

  for (let round = 1; round <= maxRounds; round++) {
    const planned = planRepairActions(currentReport, currentPlan, input.brief);
    const fresh = planned.actions.filter((a) => {
      const issue = currentReport.issues.find((i) => i.issueId === a.issueId);
      const key = `${issue?.code ?? a.kind}|${a.target}|${a.before}`;
      if (seenIssueKeys.has(key)) return false;
      seenIssueKeys.add(key);
      return true;
    });
    if (fresh.length === 0) {
      return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
        roundsUsed: round - 1, stoppedReason: "no_repairable_actions", bestScore: bestReport.overallScore };
    }
    const { plan: repairedPlan, applied } = applyRepairActions(currentPlan, fresh, input.brief);
    if (applied.length === 0) {
      return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
        roundsUsed: round - 1, stoppedReason: "no_repairable_actions", bestScore: bestReport.overallScore };
    }
    const nextReport = await input.evaluate(repairedPlan, round, applied);
    reports.push(nextReport);
    const nextCodes = new Set(nextReport.issues.map((i) => i.code));
    for (const action of applied) {
      const issue = currentReport.issues.find((i) => i.issueId === action.issueId);
      allActions.push({
        ...action,
        revalidated: true,
        resolved: issue ? !nextCodes.has(issue.code) : false,
        scoreAfter: nextReport.overallScore,
      });
    }
    const errCount = (r: QAReport) => r.issues.filter((i) => i.severity === "critical" || i.severity === "error").length;
    const improved = nextReport.overallScore > bestReport.overallScore ||
      (nextReport.overallScore === bestReport.overallScore && errCount(nextReport) < errCount(bestReport));
    if (improved) {
      bestPlan = repairedPlan;
      bestReport = nextReport;
    }
    currentPlan = repairedPlan;
    currentReport = nextReport;
    if (nextReport.decision === "publishable") {
      // Publishable beats a higher-scoring non-publishable best.
      return { finalPlan: repairedPlan, finalReport: nextReport, reports, actions: allActions,
        roundsUsed: round, stoppedReason: "publishable", bestScore: nextReport.overallScore };
    }
    if (nextReport.decision === "fail") {
      return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
        roundsUsed: round, stoppedReason: "fail_non_repairable", bestScore: bestReport.overallScore };
    }
    if (!improved) {
      return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
        roundsUsed: round, stoppedReason: "no_improvement", bestScore: bestReport.overallScore };
    }
  }
  return { finalPlan: bestPlan, finalReport: bestReport, reports, actions: allActions,
    roundsUsed: maxRounds, stoppedReason: "max_rounds", bestScore: bestReport.overallScore };
}
