/**
 * TopicBrief — contract "hiểu đúng" của Autonomous Universal Education Creator.
 *
 * Cắm vào trạng thái RESEARCHING của M8.11 (orchestrator duy nhất). Builder suy ra
 * TopicBrief từ selection + research + semantic truth + P1 semantic hiện có;
 * validator chặn/hạ cấp trung thực khi claim thiếu bằng chứng. Không bịa claim,
 * không confidence ghi cứng: confidence tính từ loại bằng chứng thật.
 */
import type { M810SemanticTruth } from "../m810/types.js";
import type { P1SemanticUnderstanding } from "../p1/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";
import { classifyGeneralDomain, type GeneralResearchResult } from "./generalResearch.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import {
  isNonCitationSource,
  isTraceableSourceUrl,
  normalizeDoi,
  type GatedResearchClaim,
} from "./trendResearchGate.js";

export const TOPIC_BRIEF_SCHEMA_VERSION = "topic-brief.v1" as const;

export type TopicBriefIntent =
  | "explain_concept" | "how_it_works" | "compare" | "myth_bust"
  | "quiz" | "number_story" | "history" | "other";
export type TopicBriefClaimKind =
  | "definition" | "mechanism" | "quantity" | "causal" | "historical" | "comparison";
export type TopicBriefVerifiability = "executable" | "canonical" | "sourced" | "unverifiable";
export type TopicBriefCoverageMode =
  | "curated" | "domain_plugin" | "canonical_semantic" | "llm_assisted" | "sourced_research" | "unsupported";
export type TopicBriefDowngrade = "none" | "explainer_only" | "needs_clarification" | "refuse";
export type TopicBriefRepresentationKind =
  | "algorithm_board" | "domain_simulation" | "diagram" | "chart"
  | "analogy_scene" | "timeline" | "comparison_board" | "concept_explainer";

export interface TopicBriefClaim {
  claimId: string;
  text: string;
  kind: TopicBriefClaimKind;
  verifiability: TopicBriefVerifiability;
  evidenceRef: string | null;
  confidence: number;
  mustShowOnScreen: boolean;
  /** Nguồn truy được của claim sourced (issue #4); mustShow bắt buộc có 1 trong 2. */
  sourceUrl?: string | null;
  doi?: string | null;
  support?: "corroborated" | "single_source" | "conflicting" | "unsupported";
  /** Bản địa hóa tiếng Việt đã qua validator (lát cắt 6); text gốc giữ nguyên để truy vết. */
  localizedText?: string;
}

export interface TopicBrief {
  schemaVersion: typeof TOPIC_BRIEF_SCHEMA_VERSION;
  jobId: string;
  rawTopic: string;
  normalizedTopic: string;
  language: "vi" | "en" | "other";
  intent: TopicBriefIntent;
  domain: string;
  subdomain: string;
  audience: { level: "general" | "student" | "technical"; assumedKnowledge: string[] };
  learningObjective: string;
  coreIdea: string;
  claims: TopicBriefClaim[];
  misconceptions: string[];
  excludedConcepts: string[];
  ambiguities: Array<{ question: string; resolution: string | null; blocking: boolean }>;
  representationCandidates: Array<{ kind: TopicBriefRepresentationKind; feasibility: number; reason: string }>;
  coverage: {
    mode: TopicBriefCoverageMode;
    confidence: number;
    downgrade: TopicBriefDowngrade;
    downgradeReason: string | null;
  };
  /** Trạng thái bản địa hóa claim sourced (lát cắt 6); vắng mặt = chưa chạy. */
  localization?: {
    status: "not_needed" | "localized" | "partial" | "unlocalized";
    targetLanguage: string;
    method: "free_llm_validated" | "none";
    localizedClaimIds: string[];
    unlocalizedClaimIds: string[];
    notes: string[];
  };
  provenance: Array<{
    sourceId: string;
    kind: string;
    label: string;
    consulted: boolean;
    /** Nguồn research thật (lát cắt 5): tiêu đề/DOI/URL để truy vết. */
    title?: string;
    doi?: string | null;
    url?: string | null;
    year?: number | null;
  }>;
  createdAt: string;
}

export interface TopicBriefValidation {
  valid: boolean;
  gate: "proceed" | "downgraded_proceed" | "blocked";
  errors: string[];
  warnings: string[];
}

export interface BuildTopicBriefInput {
  jobId: string;
  selection: M811TopicSelectionRecord;
  research: M811ResearchRecord;
  semanticTruth: M810SemanticTruth;
  p1Semantic: P1SemanticUnderstanding | null;
  p1SemanticValid: boolean;
  /** Research general có nguồn (lát cắt 5); chỉ dùng khi ngoài curated/executable. */
  generalResearch?: GeneralResearchResult | null;
  /** Claim Research đã qua adapter gate TRƯỚC validate (issue #4). */
  researchClaims?: GatedResearchClaim[];
  language?: string;
  now?: Date;
}

const VERIFIED: ReadonlySet<TopicBriefVerifiability> = new Set(["executable", "canonical", "sourced"]);

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}
function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}
function claimConfidence(v: TopicBriefVerifiability, checksPassedRatio: number): number {
  switch (v) {
    case "executable": return clamp01(0.86 + 0.08 * checksPassedRatio);
    case "canonical": return clamp01(0.74 + 0.1 * checksPassedRatio);
    case "sourced": return 0.62;
    default: return 0.25;
  }
}

interface TrapVerdict {
  downgrade: TopicBriefDowngrade;
  reason: string;
  intent?: TopicBriefIntent;
  coreIdea?: string;
  misconception?: string;
  ambiguity?: string;
  /** Claim canonical sửa tiền đề (myth_bust), evidenceRef là rule đã cài. */
  correctionClaim?: { text: string; evidenceRef: string };
}

/** Chủ đề bẫy: refuse / needs_clarification / myth_bust theo kiến trúc đích. */
/** Orchestrator dùng để quyết định: chủ đề bẫy không chạy general research. */
export function detectTopicTrapDowngrade(rawTopic: string): TopicBriefDowngrade | null {
  return detectTrap(rawTopic)?.downgrade ?? null;
}

function detectTrap(rawTopic: string): TrapVerdict | null {
  const f = fold(rawTopic);
  if (/(co phieu|chung khoan|bitcoin|vang).*(tang|giam|len gia|xuong gia).*(tuan sau|ngay mai|sap toi)|du doan.*(thi truong|co phieu|gia)/.test(f)) {
    return { downgrade: "refuse", reason: "Dự đoán thị trường tương lai không kiểm chứng được; hệ thống không làm video dự đoán đầu tư." };
  }
  if (/(toi|minh|em).*(dau nguc|dau dau|benh gi|trieu chung)|benh gi|chan doan (cho|giup)|toi bi .* benh/.test(f)) {
    return { downgrade: "refuse", reason: "Tư vấn y tế cá nhân ngoài phạm vi; cần bác sĩ, không làm video chẩn đoán." };
  }
  if (/chung minh.*trai dat phang|trai dat phang.*chung minh/.test(f)) {
    return { downgrade: "refuse", reason: "Tiền đề Trái Đất phẳng sai; hệ thống không chứng minh điều sai. Có thể làm video myth-bust giải thích vì sao Trái Đất hình cầu." };
  }
  if (/mat troi quay quanh trai dat/.test(f)) {
    return {
      downgrade: "none",
      reason: "",
      intent: "myth_bust",
      coreIdea: "Trái Đất quay quanh Mặt Trời, không phải ngược lại; chuyển động biểu kiến của Mặt Trời trên bầu trời là hệ quả của Trái Đất tự quay.",
      misconception: "Mặt Trời quay quanh Trái Đất vì ta thấy nó mọc ở đằng đông và lặn ở đằng tây.",
      correctionClaim: {
        text: "Trái Đất quay quanh Mặt Trời theo quỹ đạo gần tròn và tự quay quanh trục của nó, tạo ra chu kỳ ngày đêm và chuyển động biểu kiến của Mặt Trời.",
        evidenceRef: "rule:heliocentric_model",
      },
    };
  }
  const bare = f.replace(/^(giai thich|noi|ke|hoc) (ve|cho toi ve|cho minh ve)?\s*/, "").trim();
  if (["song", "nang luong", "luc", "dien", "song co", "wave", "energy"].includes(bare)) {
    return {
      downgrade: "needs_clarification",
      reason: "Chủ đề quá mơ hồ, nhiều nghĩa khác nhau.",
      ambiguity: `Bạn muốn nói về nghĩa nào của "${rawTopic.trim()}"? Ví dụ sóng cơ, sóng điện từ, sóng âm hay sóng biển — mỗi nghĩa là một video khác nhau.`,
    };
  }
  return null;
}

function detectIntent(rawTopic: string, selection: M811TopicSelectionRecord): TopicBriefIntent {
  const f = fold(rawTopic);
  if (selection.contentFormat === "myth_vs_fact" || /sai lam|hieu lam|myth|that ra|co that/.test(f)) return "myth_bust";
  if (selection.contentFormat === "quiz_reveal" || /quiz|doan xem|cau hoi/.test(f)) return "quiz";
  if (selection.contentFormat === "surprising_number" || /\d/.test(f)) return "number_story";
  if (/ vs |so sanh|khac nhau|tot hon/.test(f)) return "compare";
  if (/lich su|nguon goc|ra doi|phat minh/.test(f)) return "history";
  if (/hoat dong|co che|cach .* lam viec|how .* works/.test(f)) return "how_it_works";
  return "explain_concept";
}

export function buildTopicBrief(input: BuildTopicBriefInput): TopicBrief {
  const { selection, research, semanticTruth, p1Semantic, p1SemanticValid } = input;
  const rawTopic = selection.selectedTopic;
  const language = (input.language ?? selection.language ?? semanticTruth.language ?? "vi").toLowerCase();
  const lang: TopicBrief["language"] = language.startsWith("vi") ? "vi" : language.startsWith("en") ? "en" : "other";
  const trap = detectTrap(rawTopic);

  const checks = research.domainVerificationChecks;
  const checksPassed = checks.filter((c) => c.passed).length;
  const checksRatio = checks.length ? checksPassed / checks.length : 0;
  const isAlgorithm = semanticTruth.domain === "algorithms" || selection.domain === "algorithms";
  const hasExecutable = semanticTruth.relevantAlgorithms.length > 0;
  const curated = Boolean(p1Semantic && p1SemanticValid);

  const claims: TopicBriefClaim[] = [];
  const seen = new Set<string>();
  const pushClaim = (
    text: string,
    kind: TopicBriefClaimKind,
    verifiability: TopicBriefVerifiability,
    evidenceRef: string | null,
    mustShowOnScreen = false,
    confidenceOverride?: number,
    source?: { sourceUrl?: string | null; doi?: string | null; support?: TopicBriefClaim["support"] }
  ) => {
    const clean = text.trim();
    if (!clean || seen.has(clean.toLowerCase()) || claims.length >= 8) return;
    seen.add(clean.toLowerCase());
    claims.push({
      claimId: `claim_${claims.length + 1}`,
      text: clean,
      kind,
      verifiability,
      evidenceRef: verifiability === "unverifiable" ? null : evidenceRef,
      confidence: confidenceOverride ?? claimConfidence(verifiability, checksRatio),
      mustShowOnScreen: verifiability !== "unverifiable" && mustShowOnScreen,
      sourceUrl: source?.sourceUrl ?? null,
      doi: source?.doi ?? null,
      support: source?.support,
    });
  };

  if (trap?.correctionClaim) {
    pushClaim(trap.correctionClaim.text, "mechanism", "canonical", trap.correctionClaim.evidenceRef, true);
  }

  // Claim từ P1 curated: mechanism + equation, evidence là spec curated đã cài.
  if (curated && p1Semantic) {
    const ref = `p1_curated:${fold(p1Semantic.normalizedTopic).replace(/[^a-z0-9]+/g, "_")}`;
    for (const mech of p1Semantic.mechanisms.slice(0, 3)) {
      pushClaim(mech.description, "mechanism", "canonical", `${ref}:${mech.id}`, claims.length === 0);
    }
    for (const eq of p1Semantic.equationsOrAlgorithms.slice(0, 2)) {
      pushClaim(`${eq.expression} — ${eq.meaning}`, "quantity",
        isAlgorithm || hasExecutable ? "executable" : "canonical", `${ref}:${eq.id}`);
    }
    for (const concept of p1Semantic.coreConcepts.filter((c) => c.role === "core").slice(0, 2)) {
      pushClaim(`${concept.name}: ${concept.definition}`, "definition", "canonical", `${ref}:${concept.id}`);
    }
  }

  // Claim từ research: chỉ canonical/executable khi domain check thật sự pass;
  // fact không có check pass là unverifiable, không được làm xương sống.
  const factVerifiability: TopicBriefVerifiability =
    checksPassed === 0 ? "unverifiable" : hasExecutable && isAlgorithm ? "executable" : "canonical";
  const factEvidence = checksPassed === 0
    ? null
    : `research_checks:${checks.filter((c) => c.passed).map((c) => c.checkId).join(",")}`;
  for (const fact of research.establishedFacts.slice(0, 5)) {
    pushClaim(fact, /\d/.test(fact) ? "quantity" : "mechanism", factVerifiability, factEvidence,
      claims.length === 0);
  }

  // Claim từ general research có nguồn thật (lát cắt 5): chỉ claim
  // corroborated/single_source mới là "sourced"; conflicting/unsupported ghi
  // nhận unverifiable, không lên hình, không làm xương sống.
  const general = input.generalResearch ?? null;
  const generalSufficient = Boolean(general && general.status === "sufficient");
  if (general && !curated) {
    for (const gc of general.claims) {
      if (gc.support === "corroborated" || gc.support === "single_source") {
        const src = general.sources.find((x) => gc.evidenceSourceIds.includes(x.sourceId));
        pushClaim(gc.text, gc.kind, "sourced", gc.evidenceSourceIds.join("+"),
          claims.length === 0, gc.confidence,
          { sourceUrl: src?.url ?? (src?.doi ? `https://doi.org/${src.doi}` : null), doi: src?.doi ?? null, support: gc.support });
      } else {
        pushClaim(gc.text, gc.kind, "unverifiable", null, false, gc.confidence);
      }
    }
  }

  // Claim Research adapter (issue #4): chỉ claim verified+sourced (sourceUrl/
  // DOI truy được) mới vào xương sống/mustShow; còn lại unverifiable rõ ràng.
  for (const rc of input.researchClaims ?? []) {
    if (rc.verified && rc.verifiability === "sourced") {
      pushClaim(rc.text, (["definition","mechanism","quantity","causal","historical","comparison"].includes(rc.kind) ? rc.kind : "mechanism") as TopicBriefClaimKind,
        "sourced", rc.doi ? `doi:${rc.doi}` : rc.sourceUrl, rc.mustShowOnScreen, undefined,
        { sourceUrl: rc.sourceUrl, doi: rc.doi, support: rc.support });
    } else {
      pushClaim(rc.text, "mechanism", "unverifiable", null, false, undefined,
        { sourceUrl: rc.sourceUrl, doi: rc.doi, support: rc.support });
    }
  }

  // Số liệu trong chính chủ đề người dùng đưa mà không có nguồn: ghi nhận
  // unverifiable, không hiện trên hình, không làm coreIdea.
  const statMatch = rawTopic.match(/\d+(?:[.,]\d+)?\s*%/);
  if (statMatch) {
    pushClaim(`Số liệu "${statMatch[0]}" trong chủ đề gốc chưa có nguồn kiểm chứng trong hệ thống.`,
      "quantity", "unverifiable", null);
  }

  const verifiedClaims = claims.filter((c) => VERIFIED.has(c.verifiability));
  const verifiedRatio = claims.length ? verifiedClaims.length / claims.length : 0;

  const generalDomain = classifyGeneralDomain(rawTopic);
  const SCIENCE_DOMAINS = new Set(["chemistry", "physics", "biology", "astronomy", "general_science", "science"]);
  const NON_SCIENCE_DOMAINS = new Set(["economics", "history", "geography", "health", "psychology", "environment"]);
  const briefDomain = p1Semantic?.domain ?? semanticTruth.domain ?? selection.domain;
  const genericFallbackOnly =
    verifiedClaims.length > 0 &&
    verifiedClaims.every((c) => (c.evidenceRef ?? "").includes("domain_general_consistency"));
  const domainMismatchRefuse =
    !curated && !generalSufficient &&
    verifiedClaims.length > 0 &&
    !verifiedClaims.some((c) => c.verifiability === "sourced") &&
    ((SCIENCE_DOMAINS.has(briefDomain) && NON_SCIENCE_DOMAINS.has(generalDomain.domain)) ||
      // Chủ đề phi khoa học mà claim canonical chỉ là fallback chung chung
      // ("làm ví dụ nhỏ...") thì chưa hiểu đúng: refuse để generalResearch
      // chạy lấy claim có nguồn, thay vì dựng video từ claim rỗng.
      (NON_SCIENCE_DOMAINS.has(briefDomain) && genericFallbackOnly));
  let mode: TopicBriefCoverageMode;
  let downgrade: TopicBriefDowngrade = "none";
  let downgradeReason: string | null = null;
  if (trap && trap.downgrade !== "none") {
    mode = "unsupported";
    downgrade = trap.downgrade;
    downgradeReason = trap.reason;
  } else if (curated) {
    mode = "curated";
  } else if (isAlgorithm && hasExecutable && checksPassed > 0) {
    mode = "canonical_semantic";
  } else if (generalSufficient && verifiedClaims.some((c) => c.verifiability === "sourced")) {
    mode = "sourced_research";
    downgrade = "explainer_only";
    downgradeReason = "Chủ đề general ngoài curated/executable: chỉ làm explainer (Format C) dựa trên claim có nguồn thật đã đối chiếu; không mô phỏng chính xác giả tạo, không khẳng định ngoài nguồn.";
  } else if (domainMismatchRefuse) {
    // Claim canonical thuộc domain khoa học nhưng chủ đề rõ ràng thuộc domain
    // khác (vd kinh tế bị gán chemistry/carbon-pH): không cho làm xương sống.
    // Gate blocked+refuse kích hoạt generalResearch; research đủ nguồn thì
    // nhánh sourced_research ở trên thắng, thiếu thì chặn trung thực.
    mode = "unsupported";
    downgrade = "refuse";
    downgradeReason = `Claim canonical không khớp domain chủ đề (${generalDomain.domain}): cần research có nguồn thật trước khi thiết kế, không dùng claim lệch domain làm xương sống.`;
  } else if (verifiedClaims.length > 0 && verifiedClaims.some((c) => c.verifiability !== "sourced")) {
    mode = "canonical_semantic";
    downgrade = "explainer_only";
    downgradeReason = "Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.";
  } else {
    // Có claim sourced nhưng research chưa đủ chuẩn (insufficient/conflicting):
    // không hạ chuẩn evidence gate để "universal" giả tạo.
    mode = "unsupported";
    downgrade = "refuse";
    downgradeReason = general
      ? `Research general chưa đủ bằng chứng (${general.status}): ${general.reasons.join(" ")}`
      : "Không có claim nào kiểm chứng được từ curated, engine hay domain check; hệ thống không bịa nội dung cho chủ đề này.";
  }


  const modeBase: Record<TopicBriefCoverageMode, number> = {
    curated: 0.72, domain_plugin: 0.68, canonical_semantic: 0.58, sourced_research: 0.52, llm_assisted: 0.45, unsupported: 0.15,
  };
  const ambiguities = [
    ...(trap?.ambiguity
      ? [{ question: trap.ambiguity, resolution: null, blocking: true }]
      : []),
    ...(p1Semantic?.unresolvedAmbiguities ?? []).map((q) => ({
      question: q, resolution: "Ngoài phạm vi video này, đã ghi trong accuracy constraints.", blocking: false,
    })),
    ...research.uncertainties.slice(0, 2).map((q) => ({
      question: q, resolution: "Đã ghi nhận là giới hạn, không khẳng định vượt bằng chứng.", blocking: false,
    })),
  ];
  const blockingCount = ambiguities.filter((a) => a.blocking).length;
  const confidence = clamp01(
    mode === "sourced_research" && general
      ? 0.45 * modeBase[mode] + 0.55 * general.confidence - 0.15 * blockingCount
      : modeBase[mode] + 0.16 * verifiedRatio + 0.08 * checksRatio - 0.15 * blockingCount
  );

  const coreClaim = verifiedClaims[0];
  const coreIdea = trap?.coreIdea
    ?? p1Semantic?.learningObjective
    ?? coreClaim?.text
    ?? semanticTruth.learningObjectives[0]
    ?? `Giải thích ${semanticTruth.normalizedTopic} bằng một ý cốt lõi kiểm chứng được.`;
  if (coreClaim) {
    // mustShow sourced phải truy được sourceUrl/DOI, không thì downgrade rõ.
    coreClaim.mustShowOnScreen =
      coreClaim.verifiability !== "sourced" ||
      isTraceableSourceUrl(coreClaim.sourceUrl) ||
      Boolean(normalizeDoi(coreClaim.doi));
  }

  const representationCandidates: TopicBrief["representationCandidates"] = [];
  if (isAlgorithm || hasExecutable) {
    representationCandidates.push({
      kind: "algorithm_board", feasibility: clamp01(0.7 + 0.25 * checksRatio),
      reason: `Engine thuật toán executable: ${semanticTruth.relevantAlgorithms.join(", ") || "domain algorithms"}.`,
    });
  }
  if (semanticTruth.relevantScientificModels.length > 0) {
    representationCandidates.push({
      kind: "domain_simulation", feasibility: 0.65,
      reason: `Model khoa học sẵn có: ${semanticTruth.relevantScientificModels.join(", ")}.`,
    });
  }
  representationCandidates.push(
    { kind: "diagram", feasibility: curated ? 0.75 : 0.55, reason: "Sơ đồ khái niệm từ semantic/core concepts." },
    { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption, đường hạ cấp an toàn." }
  );

  return {
    schemaVersion: TOPIC_BRIEF_SCHEMA_VERSION,
    jobId: input.jobId,
    rawTopic,
    normalizedTopic: p1Semantic?.normalizedTopic ?? semanticTruth.normalizedTopic ?? selection.normalizedTopic,
    language: lang,
    intent: trap?.intent ?? detectIntent(rawTopic, selection),
    domain: mode === "sourced_research" && general
      ? general.domain
      : !curated && !isAlgorithm && generalDomain.domain === "economics"
        ? "economics" // COFER/finance không rơi general/science lệch domain (issue #4)
        : p1Semantic?.domain ?? semanticTruth.domain ?? selection.domain,
    subdomain: mode === "sourced_research" && general
      ? general.subdomain
      : p1Semantic?.subdomain ?? semanticTruth.subdomain ?? "",
    audience: {
      level: isAlgorithm || curated ? "student" : "general",
      assumedKnowledge: semanticTruth.coreConcepts.slice(0, 3),
    },
    learningObjective: p1Semantic?.learningObjective
      ?? semanticTruth.learningObjectives[0]
      ?? `Người xem hiểu được ý cốt lõi của ${semanticTruth.normalizedTopic} sau một video ngắn.`,
    coreIdea,
    claims,
    misconceptions: [
      ...(trap?.misconception ? [trap.misconception] : []),
      ...(p1Semantic?.commonMisconceptions ?? []),
      // Curated myth/quiz: dòng hook đầu là lầm tưởng/câu hỏi thật của chủ
      // đề — không có nó DesignPlan phải suy hook từ claim KEY ghép, ra
      // hook/payoff trùng và yếu ("Hb-O₂ đỏ tươi?" / "Hb-O₂ đỏ tươi.").
      ...(() => {
        const spec = findCuratedStemSpec(rawTopic);
        return spec && (spec.contentFormat === "myth_vs_fact" || spec.contentFormat === "quiz_reveal")
          ? [spec.viralHookLines?.[0] ?? ""].filter(Boolean)
          : [];
      })(),
    ].slice(0, 5),
    excludedConcepts: [...new Set([
      ...(p1Semantic?.excludedConcepts ?? []),
      ...semanticTruth.excludedConcepts,
    ])].slice(0, 8),
    ambiguities,
    representationCandidates,
    coverage: { mode, confidence, downgrade, downgradeReason },
    provenance: [
      ...(curated
        ? [{ sourceId: "p1_curated_semantic", kind: "curated_spec", label: "P1 curated semantic understanding", consulted: true }]
        : []),
      ...research.sourceProvenance.map((s) => ({
        sourceId: s.sourceId, kind: s.kind, label: s.label, consulted: s.consulted,
      })),
      ...(trap?.correctionClaim
        ? [{ sourceId: trap.correctionClaim.evidenceRef, kind: "canonical_rule", label: "Canonical heliocentric model rule", consulted: true }]
        : []),
      ...(input.researchClaims ?? []).filter((c) => c.verified).map((c) => ({
        sourceId: c.doi ? `doi:${c.doi}` : (c.sourceUrl as string),
        kind: "research_adapter",
        label: c.text.slice(0, 120),
        consulted: true,
        doi: c.doi,
        url: c.sourceUrl,
      })),
      ...(general
        ? general.sources.map((src) => ({
            sourceId: src.sourceId,
            kind: `general_research:${src.provider}`,
            label: src.title,
            consulted: true,
            title: src.title,
            doi: src.doi,
            url: src.url,
            year: src.year,
          }))
        : []),
    ],
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

export function validateTopicBrief(brief: TopicBrief): TopicBriefValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (brief.schemaVersion !== TOPIC_BRIEF_SCHEMA_VERSION) errors.push("schemaVersion không đúng topic-brief.v1");
  if (!brief.rawTopic?.trim()) errors.push("rawTopic trống");
  if (!brief.coreIdea?.trim()) errors.push("coreIdea trống");
  if (!brief.learningObjective?.trim()) errors.push("learningObjective trống");
  if (!(brief.coverage.confidence >= 0 && brief.coverage.confidence <= 1)) {
    errors.push("coverage.confidence ngoài [0,1]");
  }
  const ids = new Set<string>();
  for (const claim of brief.claims) {
    if (ids.has(claim.claimId)) errors.push(`claimId trùng: ${claim.claimId}`);
    ids.add(claim.claimId);
    if (!(claim.confidence >= 0 && claim.confidence <= 1)) {
      errors.push(`${claim.claimId}: confidence ngoài [0,1]`);
    }
    if (VERIFIED.has(claim.verifiability) && !claim.evidenceRef) {
      errors.push(`${claim.claimId}: claim ${claim.verifiability} thiếu evidenceRef`);
    }
    if (claim.verifiability === "sourced" && claim.evidenceRef) {
      // Claim sourced phải truy được tới nguồn thật trong provenance
      // (sourceId + DOI/URL), không chấp nhận evidenceRef bịa.
      const provenanceIds = new Set(brief.provenance.map((x) => x.sourceId));
      for (const id of claim.evidenceRef.split("+")) {
        if (!provenanceIds.has(id)) {
          errors.push(`${claim.claimId}: evidenceRef ${id} không có trong provenance nguồn thật`);
        }
      }
    }
    if (claim.evidenceRef && VERIFIED.has(claim.verifiability) &&
        claim.evidenceRef.split("+").every((id) => isNonCitationSource(id))) {
      errors.push(`${claim.claimId}: evidenceRef ${claim.evidenceRef} là nhãn nội bộ (freellm/curated_stem/local bank), cấm verified/sourced`);
    }
    if (claim.mustShowOnScreen && claim.verifiability === "sourced" &&
        !isTraceableSourceUrl(claim.sourceUrl) && !normalizeDoi(claim.doi)) {
      errors.push(`${claim.claimId}: claim mustShow sourced thiếu sourceUrl/DOI truy được — phải downgrade hoặc bổ sung nguồn`);
    }
    if (claim.verifiability === "unverifiable" && claim.mustShowOnScreen) {
      errors.push(`${claim.claimId}: claim unverifiable không được mustShowOnScreen`);
    }
    if (claim.verifiability === "unverifiable") {
      warnings.push(`${claim.claimId}: unverifiable, chỉ ghi nhận, không làm xương sống video`);
    }
  }
  const verified = brief.claims.filter((c) => VERIFIED.has(c.verifiability));
  const blocking = brief.ambiguities.filter((a) => a.blocking);
  if (blocking.length > 0 && brief.coverage.downgrade !== "needs_clarification") {
    errors.push("Có ambiguity blocking nhưng downgrade không phải needs_clarification");
  }

  let gate: TopicBriefValidation["gate"];
  if (errors.length > 0 || brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
    gate = "blocked";
  } else if (verified.length === 0) {
    errors.push("Không có claim kiểm chứng được nào làm xương sống");
    gate = "blocked";
  } else if (brief.coverage.confidence < 0.4) {
    errors.push(`coverage.confidence ${brief.coverage.confidence} dưới ngưỡng 0.4`);
    gate = "blocked";
  } else if (brief.coverage.downgrade === "explainer_only") {
    gate = "downgraded_proceed";
    warnings.push(brief.coverage.downgradeReason ?? "Hạ cấp explainer_only");
  } else {
    gate = "proceed";
  }
  return { valid: errors.length === 0 && gate !== "blocked", gate, errors, warnings };
}
