/**
 * GHI → TopicBrief adapter (cầu nối Thảo/GHI → MathBits M8.11).
 *
 * Thảo (hệ nghiên cứu GHI) xuất một gói chủ đề máy-đọc-được
 * (`ghi-topic-package.v1`): topic + claim fact/inference/hypothesis/
 * counterevidence + nguồn primary/secondary kèm vintage + falsifier +
 * cơ chế hình ảnh/đường mắt. Adapter này validate fail-loud rồi map vào
 * đúng contract TopicBrief (`topic-brief.v1`) của RESEARCHING — không dựng
 * pipeline song song, không nâng inference thành fact, không trộn vintage
 * số liệu lặng lẽ, confidence tính từ chất lượng nguồn/claim.
 *
 * Gói không qua được validator thì CREATE dừng trước khi tạo job/trừ
 * credit với mã `GHI_PACKAGE_INVALID: ...`.
 */
import crypto from "node:crypto";
import {
  TOPIC_BRIEF_SCHEMA_VERSION,
  validateTopicBrief,
  type TopicBrief,
  type TopicBriefClaim,
  type TopicBriefClaimKind,
  type TopicBriefIntent,
  type TopicBriefValidation,
} from "./topicBrief.js";

export const GHI_TOPIC_PACKAGE_SCHEMA_VERSION = "ghi-topic-package.v1" as const;

/** Brand mặc định cho gói GHI (kênh ẩn danh của Abigail/Thảo). */
export const GHI_DEFAULT_BRAND = { id: "song-ngam-kinh-te", name: "Sóng Ngầm Kinh Tế" } as const;

export function resolveGhiBrandName(pkg: Pick<GhiTopicPackage, "brand">): string {
  const name = pkg.brand?.name?.trim();
  return name || GHI_DEFAULT_BRAND.name;
}

export type GhiClaimKind = "fact" | "inference" | "hypothesis" | "counterevidence";
export type GhiSourceKind = "primary" | "secondary";

export interface GhiTopicSource {
  id: string;
  title: string;
  publisher: string;
  url: string;
  accessedAt: string;
  /** Vintage của chuỗi số liệu, vd "cofer-2026q2-revised-2026-09-30". */
  vintage: string;
  kind: GhiSourceKind;
  year?: number;
}

export interface GhiTopicClaim {
  id: string;
  text: string;
  kind: GhiClaimKind;
  topicBriefKind: TopicBriefClaimKind;
  confidence: number;
  sourceIds: string[];
  mustShowOnScreen?: boolean;
  /** Claim chứa số liệu; mặc định suy từ text có chữ số. */
  numeric?: boolean;
  /**
   * Lý do khai báo rõ khi claim số liệu dùng nguồn khác `dataVintage`
   * của gói (vd chuỗi cũ chỉ minh họa một quý). Không khai = bị chặn.
   */
  mixedVintageReason?: string;
}

export interface GhiTopicFalsifier {
  id: string;
  statement: string;
  metric: string;
  threshold: string;
  horizon: string;
}

export interface GhiTopicPackage {
  schemaVersion: typeof GHI_TOPIC_PACKAGE_SCHEMA_VERSION;
  packageId: string;
  topic: string;
  language: "vi" | "en";
  domain: string;
  subdomain?: string;
  intent?: TopicBriefIntent;
  coreIdea: string;
  learningObjective: string;
  hook: string;
  payoff: string;
  /** Cơ chế hình ảnh gắn với claim (không trang trí). */
  visualMechanism: string;
  /** Đường mắt dự kiến: các điểm hút mắt theo thứ tự cảnh/nhịp. */
  eyePath: string[];
  durationTargetSec?: number;
  sceneCount?: number;
  /** Vintage chuẩn của gói; claim số liệu phải khớp hoặc khai lý do trộn. */
  dataVintage: string;
  mixedVintageReason?: string;
  claims: GhiTopicClaim[];
  sources: GhiTopicSource[];
  falsifiers: GhiTopicFalsifier[];
  /** Brand kênh đóng dấu video; mặc định Sóng Ngầm Kinh Tế cho gói GHI. */
  brand?: { id?: string; name?: string };
  limitations?: string[];
  misconceptions?: string[];
  counterevidence?: string[];
  excludedConcepts?: string[];
}

export interface GhiPackageValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  package: GhiTopicPackage | null;
}

export interface GhiAdaptedTopicBrief {
  topicBrief: TopicBrief;
  validation: TopicBriefValidation;
  createRequest: {
    topic: string;
    language: "vi" | "en";
    durationTargetSec: number;
    sceneCount: number;
  };
  warnings: string[];
}

const CLAIM_KINDS: ReadonlySet<string> = new Set(["fact", "inference", "hypothesis", "counterevidence"]);
const TOPIC_BRIEF_KINDS: ReadonlySet<string> = new Set([
  "definition", "mechanism", "quantity", "causal", "historical", "comparison",
]);
const INTENTS: ReadonlySet<string> = new Set([
  "explain_concept", "how_it_works", "compare", "myth_bust", "quiz", "number_story", "history", "other",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}
function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean) : [];
}
function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}

/** Validate gói GHI từ unknown input; gom mọi lỗi, không sửa lặng lẽ. */
export function validateGhiTopicPackage(input: unknown): GhiPackageValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(input)) {
    return { valid: false, errors: ["gói phải là JSON object"], warnings, package: null };
  }
  const p = input;
  if (p.schemaVersion !== GHI_TOPIC_PACKAGE_SCHEMA_VERSION) {
    errors.push(`schemaVersion phải là "${GHI_TOPIC_PACKAGE_SCHEMA_VERSION}"`);
  }
  const packageId = str(p.packageId);
  if (!packageId) errors.push("packageId trống");
  const topic = str(p.topic);
  if (!topic) errors.push("topic trống");
  if (topic.length > 200) errors.push(`topic dài ${topic.length} ký tự, vượt giới hạn 200 của CREATE`);
  const language = str(p.language).toLowerCase();
  if (language !== "vi" && language !== "en") errors.push(`language phải là "vi" hoặc "en", nhận "${str(p.language)}"`);
  for (const field of ["domain", "coreIdea", "learningObjective", "hook", "payoff", "visualMechanism", "dataVintage"] as const) {
    if (!str(p[field])) errors.push(`${field} trống`);
  }
  if (p.intent !== undefined && !INTENTS.has(str(p.intent))) {
    errors.push(`intent không hợp lệ: "${str(p.intent)}"`);
  }
  const eyePath = typeof p.eyePath === "string" ? [str(p.eyePath)].filter(Boolean) : strArray(p.eyePath);
  if (eyePath.length === 0) errors.push("eyePath trống: gói phải khai đường mắt dự kiến (nguyên tắc lõi MathBits)");

  const durationTargetSec = p.durationTargetSec === undefined ? undefined : Number(p.durationTargetSec);
  if (durationTargetSec !== undefined &&
      (!Number.isInteger(durationTargetSec) || durationTargetSec < 8 || durationTargetSec > 120)) {
    errors.push(`durationTargetSec phải là số nguyên 8..120, nhận "${String(p.durationTargetSec)}"`);
  }
  const sceneCount = p.sceneCount === undefined ? undefined : Number(p.sceneCount);
  if (sceneCount !== undefined && (!Number.isInteger(sceneCount) || sceneCount < 1 || sceneCount > 24)) {
    errors.push(`sceneCount phải là số nguyên 1..24, nhận "${String(p.sceneCount)}"`);
  }
  if (durationTargetSec !== undefined && sceneCount !== undefined &&
      Number.isFinite(durationTargetSec) && Number.isFinite(sceneCount) && sceneCount > 0 &&
      durationTargetSec / sceneCount < 1.5) {
    errors.push(`durationTargetSec/sceneCount = ${durationTargetSec}/${sceneCount} dưới 1.5s mỗi cảnh`);
  }

  // ── Sources ──
  const sources: GhiTopicSource[] = [];
  const sourceById = new Map<string, GhiTopicSource>();
  if (!Array.isArray(p.sources) || p.sources.length === 0) {
    errors.push("sources trống: gói GHI phải kèm nguồn truy vết được");
  } else {
    for (const raw of p.sources) {
      if (!isRecord(raw)) { errors.push("source không phải object"); continue; }
      const src: GhiTopicSource = {
        id: str(raw.id), title: str(raw.title), publisher: str(raw.publisher),
        url: typeof raw.url === "string" ? raw.url : "",
        accessedAt: str(raw.accessedAt), vintage: str(raw.vintage),
        kind: str(raw.kind) as GhiSourceKind,
        ...(raw.year !== undefined && Number.isFinite(Number(raw.year)) ? { year: Number(raw.year) } : {}),
      };
      if (!src.id) errors.push("source thiếu id");
      if (src.id && sourceById.has(src.id)) errors.push(`source id trùng: ${src.id}`);
      for (const field of ["title", "publisher", "accessedAt", "vintage"] as const) {
        if (!src[field]) errors.push(`source ${src.id || "?"} thiếu ${field}`);
      }
      if (src.kind !== "primary" && src.kind !== "secondary") {
        errors.push(`source ${src.id || "?"}: kind phải là primary|secondary, nhận "${str(raw.kind)}"`);
      }
      if (!src.url || /\s/.test(src.url)) {
        errors.push(`source ${src.id || "?"}: url trống hoặc chứa khoảng trắng: "${src.url}"`);
      } else {
        try {
          const u = new URL(src.url);
          if (u.protocol !== "https:") errors.push(`source ${src.id}: url phải là https, nhận "${src.url}"`);
        } catch {
          errors.push(`source ${src.id || "?"}: url không parse được: "${src.url}"`);
        }
      }
      if (src.id && !sourceById.has(src.id)) sourceById.set(src.id, src);
      sources.push(src);
    }
  }

  // ── Claims ──
  const claims: GhiTopicClaim[] = [];
  const claimIds = new Set<string>();
  const dataVintage = str(p.dataVintage);
  const packageMixedReason = str(p.mixedVintageReason);
  if (!Array.isArray(p.claims) || p.claims.length < 1 || p.claims.length > 8) {
    errors.push(`claims phải có 1..8 phần tử, nhận ${Array.isArray(p.claims) ? p.claims.length : "không phải mảng"}`);
  } else {
    for (const raw of p.claims) {
      if (!isRecord(raw)) { errors.push("claim không phải object"); continue; }
      const claim: GhiTopicClaim = {
        id: str(raw.id), text: str(raw.text),
        kind: str(raw.kind) as GhiClaimKind,
        topicBriefKind: str(raw.topicBriefKind) as TopicBriefClaimKind,
        confidence: Number(raw.confidence),
        sourceIds: strArray(raw.sourceIds),
        ...(raw.mustShowOnScreen !== undefined ? { mustShowOnScreen: raw.mustShowOnScreen === true } : {}),
        ...(raw.numeric !== undefined ? { numeric: raw.numeric === true } : {}),
        ...(str(raw.mixedVintageReason) ? { mixedVintageReason: str(raw.mixedVintageReason) } : {}),
      };
      if (!claim.id) errors.push("claim thiếu id");
      if (claim.id && claimIds.has(claim.id)) errors.push(`claim id trùng: ${claim.id}`);
      claimIds.add(claim.id);
      if (!claim.text) errors.push(`claim ${claim.id || "?"}: text trống`);
      if (!CLAIM_KINDS.has(claim.kind)) {
        errors.push(`claim ${claim.id || "?"}: kind phải là fact|inference|hypothesis|counterevidence, nhận "${str(raw.kind)}"`);
      }
      if (!TOPIC_BRIEF_KINDS.has(claim.topicBriefKind)) {
        errors.push(`claim ${claim.id || "?"}: topicBriefKind không hợp lệ: "${str(raw.topicBriefKind)}"`);
      }
      if (!(claim.confidence >= 0 && claim.confidence <= 1)) {
        errors.push(`claim ${claim.id || "?"}: confidence ngoài [0,1]: "${String(raw.confidence)}"`);
      }
      for (const sid of claim.sourceIds) {
        if (!sourceById.has(sid)) errors.push(`claim ${claim.id}: sourceId "${sid}" không tồn tại trong sources`);
      }
      if (claim.kind === "fact" && claim.sourceIds.length === 0) {
        errors.push(`claim ${claim.id}: fact bắt buộc có nguồn primary/secondary`);
      }
      if (claim.kind === "inference" && claim.sourceIds.length === 0) {
        warnings.push(`claim ${claim.id}: inference không nguồn — sẽ ghi unverifiable, không làm xương sống`);
      }
      // Vintage gate: claim số liệu dùng nguồn khác vintage chuẩn của gói
      // phải khai lý do rõ (claim hoặc package); trộn lặng lẽ bị chặn.
      const numeric = claim.numeric ?? /\d/.test(claim.text);
      const claimSources = claim.sourceIds.map((sid) => sourceById.get(sid)).filter(Boolean) as GhiTopicSource[];
      const offVintage = claimSources.filter((s) => dataVintage && s.vintage !== dataVintage);
      if (numeric && offVintage.length > 0 && !claim.mixedVintageReason && !packageMixedReason) {
        errors.push(
          `claim ${claim.id}: claim số liệu dùng nguồn khác vintage (${offVintage.map((s) => `${s.id}=${s.vintage}`).join(", ")}) ` +
          `so với dataVintage "${dataVintage}" mà không khai mixedVintageReason — trộn vintage bị chặn`
        );
      }
      if (numeric && offVintage.length > 0 && (claim.mixedVintageReason || packageMixedReason)) {
        warnings.push(`claim ${claim.id}: trộn vintage có khai báo — ${claim.mixedVintageReason || packageMixedReason}`);
      }
      claims.push(claim);
    }
  }
  if (claims.length > 0 && !claims.some((c) => c.kind === "fact" && c.sourceIds.length > 0)) {
    errors.push("gói phải có ít nhất một claim fact có nguồn làm xương sống");
  }

  // ── Falsifiers ──
  const falsifiers: GhiTopicFalsifier[] = [];
  if (!Array.isArray(p.falsifiers) || p.falsifiers.length === 0) {
    errors.push("falsifiers trống: gói GHI bắt buộc có ít nhất một falsifier (metric/threshold/horizon)");
  } else {
    const fIds = new Set<string>();
    for (const raw of p.falsifiers) {
      if (!isRecord(raw)) { errors.push("falsifier không phải object"); continue; }
      const f: GhiTopicFalsifier = {
        id: str(raw.id), statement: str(raw.statement), metric: str(raw.metric),
        threshold: str(raw.threshold), horizon: str(raw.horizon),
      };
      if (!f.id) errors.push("falsifier thiếu id");
      if (f.id && fIds.has(f.id)) errors.push(`falsifier id trùng: ${f.id}`);
      fIds.add(f.id);
      for (const field of ["statement", "metric", "threshold", "horizon"] as const) {
        if (!f[field]) errors.push(`falsifier ${f.id || "?"} thiếu ${field}`);
      }
      falsifiers.push(f);
    }
  }

  if (errors.length > 0) return { valid: false, errors, warnings, package: null };
  const pkg: GhiTopicPackage = {
    schemaVersion: GHI_TOPIC_PACKAGE_SCHEMA_VERSION,
    packageId, topic,
    language: language as "vi" | "en",
    domain: str(p.domain),
    ...(str(p.subdomain) ? { subdomain: str(p.subdomain) } : {}),
    ...(p.intent !== undefined ? { intent: str(p.intent) as TopicBriefIntent } : {}),
    coreIdea: str(p.coreIdea),
    learningObjective: str(p.learningObjective),
    hook: str(p.hook),
    payoff: str(p.payoff),
    visualMechanism: str(p.visualMechanism),
    eyePath,
    ...(durationTargetSec !== undefined ? { durationTargetSec } : {}),
    ...(sceneCount !== undefined ? { sceneCount } : {}),
    dataVintage,
    ...(packageMixedReason ? { mixedVintageReason: packageMixedReason } : {}),
    claims, sources, falsifiers,
    limitations: strArray(p.limitations),
    misconceptions: strArray(p.misconceptions),
    counterevidence: strArray(p.counterevidence),
    excludedConcepts: strArray(p.excludedConcepts),
  };
  return { valid: true, errors: [], warnings, package: pkg };
}

/** Parse fail-loud: ném `GHI_PACKAGE_INVALID: ...` liệt kê mọi lỗi. */
export function parseGhiTopicPackage(input: unknown): GhiTopicPackage {
  const v = validateGhiTopicPackage(input);
  if (!v.valid || !v.package) {
    throw new Error(`GHI_PACKAGE_INVALID: ${v.errors.join("; ")}`);
  }
  return v.package;
}

/** Hash ổn định của gói cho idempotency fingerprint (packageId + nội dung). */
export function ghiPackageFingerprint(input: unknown): string {
  const pkg = parseGhiTopicPackage(input);
  return crypto.createHash("sha256").update(JSON.stringify(pkg)).digest("hex");
}

function adaptedClaimConfidence(claim: GhiTopicClaim, sources: GhiTopicSource[]): number {
  if (sources.length === 0) return clamp01(Math.min(claim.confidence, 0.3));
  const bestSource = sources.some((s) => s.kind === "primary") ? 0.92 : 0.82;
  const kindFactor = claim.kind === "fact" ? 1
    : claim.kind === "inference" ? 0.78
    : claim.kind === "counterevidence" ? 0.65
    : 0.5; // hypothesis
  return clamp01(Math.min(0.9, claim.confidence * bestSource * kindFactor + 0.05));
}

/**
 * Map gói GHI đã validate → TopicBrief sourced_research/explainer_only.
 * Fact/inference có nguồn là "sourced" (confidence giảm theo kind);
 * hypothesis/counterevidence không nguồn là unverifiable, không lên hình
 * làm xương sống. Limitations/counterevidence giữ thành ambiguity
 * non-blocking + warnings, không nuốt mất.
 */
export function adaptGhiPackageToTopicBrief(
  input: unknown,
  opts: { jobId: string; now?: Date; rawTopic?: string }
): GhiAdaptedTopicBrief {
  const validation0 = validateGhiTopicPackage(input);
  const pkg = parseGhiTopicPackage(input);
  const sourceById = new Map(pkg.sources.map((s) => [s.id, s]));
  const warnings: string[] = validation0.warnings.map((w) => `GHI_PACKAGE: ${w}`);

  const claims: TopicBriefClaim[] = pkg.claims.map((claim) => {
    const sources = claim.sourceIds.map((sid) => sourceById.get(sid)!).filter(Boolean);
    const sourced = sources.length > 0 && claim.kind !== "hypothesis";
    const backbone = sourced && (claim.kind === "fact" || claim.kind === "inference");
    return {
      claimId: claim.id,
      text: claim.text,
      kind: claim.topicBriefKind,
      verifiability: sourced ? "sourced" : "unverifiable",
      evidenceRef: sourced ? claim.sourceIds.join("+") : null,
      sourceUrl: sources.find((s) => s.url)?.url ?? null,
      confidence: adaptedClaimConfidence(claim, sources),
      mustShowOnScreen: backbone && claim.mustShowOnScreen === true,
    };
  });
  if (!claims.some((c) => c.mustShowOnScreen)) {
    const firstFact = claims.find((c, i) => pkg.claims[i]!.kind === "fact" && c.verifiability === "sourced");
    if (firstFact) firstFact.mustShowOnScreen = true;
  }
  for (const [i, claim] of pkg.claims.entries()) {
    if (claim.kind === "hypothesis" || claim.kind === "counterevidence") {
      warnings.push(
        `GHI_PACKAGE: claim ${claim.id} là ${claim.kind} — không làm xương sống/mustShowOnScreen, chỉ giữ làm góc phản biện/giới hạn`
      );
      claims[i]!.mustShowOnScreen = false;
    }
  }

  const verified = claims.filter((c) => c.verifiability === "sourced");
  const verifiedRatio = claims.length ? verified.length / claims.length : 0;
  const avgVerifiedConfidence = verified.length
    ? verified.reduce((sum, c) => sum + c.confidence, 0) / verified.length
    : 0;
  const primaryRatio = pkg.sources.length
    ? pkg.sources.filter((s) => s.kind === "primary").length / pkg.sources.length
    : 0;
  // Confidence từ chất lượng thật: tỷ lệ claim có nguồn, confidence claim,
  // tỷ lệ nguồn primary. Không ghi cứng 0.97.
  const coverageConfidence = clamp01(
    0.3 + 0.35 * verifiedRatio * avgVerifiedConfidence + 0.15 * primaryRatio + 0.1 * verifiedRatio
  );

  const ambiguities: TopicBrief["ambiguities"] = [
    ...(pkg.limitations ?? []).map((q) => ({
      question: q,
      resolution: "Giới hạn đã khai báo trong gói GHI; không khẳng định vượt bằng chứng này.",
      blocking: false,
    })),
    ...(pkg.counterevidence ?? []).map((q) => ({
      question: `Phản chứng: ${q}`,
      resolution: "Đã ghi nhận góc phản biện; video phải giữ falsifier/giới hạn tương ứng.",
      blocking: false,
    })),
  ];
  for (const f of pkg.falsifiers) {
    warnings.push(`GHI_PACKAGE: falsifier ${f.id} — ${f.statement} (metric: ${f.metric}; ngưỡng: ${f.threshold}; hạn: ${f.horizon})`);
  }
  warnings.push(
    `GHI_PACKAGE: ${pkg.packageId} schema=${pkg.schemaVersion} vintage=${pkg.dataVintage} ` +
    `claims=${pkg.claims.length} sources=${pkg.sources.length} falsifiers=${pkg.falsifiers.length} ` +
    `hook="${pkg.hook}" payoff="${pkg.payoff}"`
  );

  const topicBrief: TopicBrief = {
    schemaVersion: TOPIC_BRIEF_SCHEMA_VERSION,
    jobId: opts.jobId,
    rawTopic: opts.rawTopic?.trim() || pkg.topic,
    normalizedTopic: pkg.topic,
    language: pkg.language,
    intent: pkg.intent ?? (/\d/.test(pkg.topic) ? "number_story" : "explain_concept"),
    domain: pkg.domain,
    subdomain: pkg.subdomain ?? "",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: pkg.learningObjective,
    coreIdea: pkg.coreIdea,
    claims,
    misconceptions: (pkg.misconceptions ?? []).slice(0, 5),
    excludedConcepts: (pkg.excludedConcepts ?? []).slice(0, 8),
    ambiguities,
    representationCandidates: [
      { kind: "chart", feasibility: 0.8, reason: `Cơ chế hình ảnh GHI: ${pkg.visualMechanism}` },
      { kind: "diagram", feasibility: 0.7, reason: `Đường mắt GHI: ${pkg.eyePath.join(" → ")}` },
      { kind: "concept_explainer", feasibility: 0.65, reason: "Explainer thoại + caption (Format C), đường hạ cấp an toàn cho chủ đề general có nguồn." },
    ],
    coverage: {
      mode: "sourced_research",
      confidence: coverageConfidence,
      downgrade: "explainer_only",
      downgradeReason:
        "Chủ đề từ gói GHI ngoài curated/executable: chỉ làm explainer (Format C) dựa trên claim có nguồn + falsifier đã khai; không mô phỏng chính xác giả tạo, không khẳng định ngoài nguồn/vintage của gói.",
    },
    provenance: [
      {
        sourceId: `ghi:${pkg.packageId}`,
        kind: "ghi_topic_package",
        label: `GHI topic package ${pkg.packageId} (${pkg.schemaVersion}, dataVintage=${pkg.dataVintage})`,
        consulted: true,
        title: pkg.topic,
        url: null,
      },
      ...pkg.sources.map((s) => ({
        sourceId: s.id,
        kind: `ghi_source:${s.kind}`,
        label: `${s.publisher} — ${s.title} (vintage=${s.vintage}, accessed=${s.accessedAt})`,
        consulted: true,
        title: s.title,
        url: s.url,
        year: s.year ?? null,
      })),
    ],
    createdAt: (opts.now ?? new Date()).toISOString(),
  };
  const validation = validateTopicBrief(topicBrief);
  return {
    topicBrief,
    validation,
    createRequest: {
      topic: pkg.topic,
      language: pkg.language,
      durationTargetSec: pkg.durationTargetSec ?? 90,
      sceneCount: pkg.sceneCount ?? 15,
    },
    warnings,
  };
}

/**
 * Gói COFER mẫu đã kiểm tra 2026-12-15 (GHI @ 6bc1590) — dùng làm
 * fixture test + ví dụ trong docs/GHI_TOPIC_PACKAGE.md. Số liệu nói
 * khoảng 0,8–0,9 điểm/năm giai đoạn 2024Q1–2026Q2, không phải hằng số.
 */
export const GHI_COFER_EXAMPLE_PACKAGE: GhiTopicPackage = {
  schemaVersion: GHI_TOPIC_PACKAGE_SCHEMA_VERSION,
  packageId: "ghi-cofer-usd-erosion-2026q2",
  topic: "Vì sao đô la vẫn chiếm 56,7% dự trữ ngoại hối toàn cầu nhưng đang mòn khoảng 0,8–0,9 điểm phần trăm mỗi năm khi loại bỏ biến động tỷ giá?",
  language: "vi",
  domain: "economics",
  subdomain: "international_reserves",
  intent: "number_story",
  coreIdea: "Khóa mạng lưới giữ đô la ở mức đa số dự trữ, trong khi xói mòn chủ động chậm làm tỷ trọng giảm dần sau khi loại bỏ định giá tỷ giá.",
  learningObjective: "Người xem phân biệt được biến động tỷ trọng dự trữ do định giá tỷ giá với xói mòn chủ động, và biết falsifier của luận điểm mòn chậm.",
  hook: "100 đồng dự trữ toàn cầu, 57 đồng là đô la — nhưng ngôi vương đang mòn.",
  payoff: "Đô la chưa mất ngôi, nhưng sau khi bóc lớp tỷ giá nó mòn khoảng 0,8–0,9 điểm phần trăm mỗi năm trong 2024Q1–2026Q2.",
  visualMechanism: "Cân hai lớp: lớp định giá tỷ giá làm kim nhảy mạnh từng quý, lớp nắm giữ thật chỉ trượt chậm; hai đường headline/hằng tỷ giá tách nhau trên biểu đồ.",
  eyePath: [
    "con số 56,7% lớn ở trên",
    "euro 20,6% ở dưới để thấy khoảng cách",
    "đường headline rơi mạnh 2025Q2",
    "bóc lớp tỷ giá 92% sang phải",
    "đường hằng tỷ giá 58,62 xuống 56,52 chạy chéo xuống",
    "ổ khóa mạng lưới ở tâm",
    "falsifier hai chiều ở dưới",
  ],
  durationTargetSec: 90,
  sceneCount: 15,
  dataVintage: "cofer-2026q2-revised-2026-09-30",
  claims: [
    {
      id: "c1_usd_share_2026q2",
      text: "Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu ở 2026Q2, giảm từ 57,18% ở 2026Q1; euro chiếm 20,60%.",
      kind: "fact", topicBriefKind: "quantity", confidence: 0.95,
      sourceIds: ["imf_cofer_2026q2"], mustShowOnScreen: true,
    },
    {
      id: "c2_fx_valuation_2025q2",
      text: "Ở 2025Q2 tỷ trọng đô la giảm 57,79% xuống 56,32% nhưng nếu tỷ giá không đổi chỉ giảm 0,12 điểm phần trăm, tức tỷ giá giải thích khoảng 92% cú giảm quý đó.",
      kind: "fact", topicBriefKind: "quantity", confidence: 0.9,
      sourceIds: ["imf_cofer_2025q2"],
      mixedVintageReason: "Chuỗi allocated cũ chỉ minh họa hiệu ứng định giá của riêng quý 2025Q2, không trộn vào chuỗi headline đã sửa 2026Q2.",
    },
    {
      id: "c3_constant_fx_erosion",
      text: "Ở hằng tỷ giá, tỷ trọng đô la giảm 58,62% ở 2024Q1 xuống 56,52% ở 2026Q2, tương đương khoảng 0,8–0,9 điểm phần trăm mỗi năm trong giai đoạn này.",
      kind: "inference", topicBriefKind: "quantity", confidence: 0.8,
      sourceIds: ["balance_of_power_constant_fx"], mustShowOnScreen: true,
    },
    {
      id: "c4_network_lockin_level",
      text: "Khóa mạng lưới giải thích mức còn cao của đô la: vẫn hơn một nửa dự trữ và gấp khoảng 2,75 lần euro.",
      kind: "inference", topicBriefKind: "mechanism", confidence: 0.75,
      sourceIds: ["imf_cofer_2026q2"],
    },
    {
      id: "c5_gold_diversification",
      text: "Ngân hàng trung ương mua ròng 863,3 tấn vàng năm 2025 sau 1.092,4 tấn năm 2024, gợi ý đa dạng hóa chậm; vàng nằm ngoài COFER nên không tự chứng minh tỷ trọng đô la giảm vì vàng.",
      kind: "inference", topicBriefKind: "causal", confidence: 0.7,
      sourceIds: ["wgc_central_bank_gold_2025"],
      mixedVintageReason: "Số mua vàng WGC theo năm 2024–2025 là bằng chứng phụ ngoài COFER, không trộn vào chuỗi tỷ trọng COFER 2026Q2.",
    },
    {
      id: "c6_counterevidence",
      text: "Tỷ trọng hằng tỷ giá từng quay lên trong 2024Q4–2025Q2 và tốc độ mòn nhạy điểm đầu-cuối, nên 0,8–0,9 điểm/năm không phải hằng số dài hạn.",
      kind: "counterevidence", topicBriefKind: "comparison", confidence: 0.8,
      sourceIds: ["balance_of_power_constant_fx"],
    },
  ],
  sources: [
    {
      id: "imf_cofer_2026q2",
      title: "IMF Data Brief: Currency Composition of Official Foreign Exchange Reserves, 2026Q2",
      publisher: "IMF", url: "https://data.imf.org/en/news/imf-data-brief-september-30",
      accessedAt: "2026-12-15", vintage: "cofer-2026q2-revised-2026-09-30", kind: "primary", year: 2026,
    },
    {
      id: "imf_cofer_2025q2",
      title: "IMF Data Brief: Currency Composition of Official Foreign Exchange Reserves, 2025Q2",
      publisher: "IMF", url: "https://data.imf.org/en/news/october%201%202025%20cofer",
      accessedAt: "2026-12-15", vintage: "cofer-2025q2-allocated-2025-10-01", kind: "primary", year: 2025,
    },
    {
      id: "balance_of_power_constant_fx",
      title: "The dollar's share of reserves, with exchange rates held constant (IMF COFER + BIS calculations)",
      publisher: "Balance of Power",
      url: "https://balanceofpower.lwilsesamson.com/cycle/dollar-reserve-share-constant-rates",
      accessedAt: "2026-12-15", vintage: "cofer-2026q2-revised-2026-09-30", kind: "secondary", year: 2026,
    },
    {
      id: "wgc_central_bank_gold_2025",
      title: "Gold Demand Trends Full Year 2025: Central banks",
      publisher: "World Gold Council",
      url: "https://www.gold.org/goldhub/research/gold-demand-trends/gold-demand-trends-full-year-2025/central-banks",
      accessedAt: "2026-12-15", vintage: "wgc-gdt-fy2025", kind: "primary", year: 2026,
    },
  ],
  falsifiers: [
    {
      id: "f1_erosion_stops",
      statement: "Xói mòn chậm bị bác bỏ theo hướng dừng mòn nếu tỷ trọng hằng tỷ giá quay lên trên 58% và giữ ít nhất 4 quý.",
      metric: "COFER USD share at constant exchange rates",
      threshold: ">58% sustained 4 quarters",
      horizon: "mỗi quý COFER mới",
    },
    {
      id: "f2_fast_flip",
      statement: "Xói mòn chậm bị bác bỏ theo hướng lật nhanh nếu tỷ trọng hằng tỷ giá giảm hơn 2 điểm phần trăm mỗi năm trong 2 năm liên tiếp.",
      metric: "COFER USD share at constant exchange rates, annual change",
      threshold: "<-2pp/year for 2 consecutive years",
      horizon: "2 năm liên tiếp",
    },
  ],
  limitations: [
    "Chuỗi hằng tỷ giá là tính toán thứ cấp từ COFER+BIS; IMF không công bố chuỗi hằng tỷ giá chính thức.",
    "Khoảng 10–11% dự trữ được IMF suy đoán cấu thành tiền tệ từ phương pháp 2025Q3.",
    "Tốc độ 0,8–0,9 điểm/năm nhạy điểm đầu-cuối của giai đoạn 2024Q1–2026Q2, không phải hằng số dài hạn.",
  ],
  misconceptions: [
    "Tỷ trọng đô la giảm một quý mạnh nghĩa là ngân hàng trung ương bán tháo đô la — phần lớn có thể chỉ là định giá tỷ giá.",
    "Đô la mòn chậm nghĩa là sắp mất ngôi — mức 56,7% vẫn là đa số tuyệt đối.",
  ],
  counterevidence: [
    "Tỷ trọng hằng tỷ giá quay lên 56,94% ở 2024Q4 lên 57,41% ở 2025Q2 trước khi giảm tiếp.",
  ],
  excludedConcepts: ["dự đoán giá vàng", "khuyến nghị đầu tư", "phi đô la hóa hoàn toàn"],
};
