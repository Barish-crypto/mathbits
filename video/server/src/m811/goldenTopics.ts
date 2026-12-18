/**
 * Golden-topic regression harness (lát cắt 6).
 *
 * Chạy TopicBrief → DesignPlan → QAReport ở tầng contract với fixture
 * (không mạng, không render nặng) cho bộ chủ đề đa domain + bẫy trong kiến
 * trúc Autonomous Universal Education Creator. Đây là test chạy được trong
 * CI: nó đo cổng hiểu đúng/thiết kế/QA, không giả vờ đo chất lượng MP4.
 * Chủ đề thường đạt khi brief qua cổng + DesignPlan validate; chủ đề bẫy
 * đạt khi hệ thống refuse/hỏi lại/sửa tiền đề đúng cách.
 */
import type { M810SemanticTruth } from "../m810/types.js";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import {
  conductGeneralResearch,
  type GeneralResearchSource,
  type GeneralSourceFetcher,
} from "./generalResearch.js";
import { buildQaReport } from "./qaReport.js";
import { buildTopicBrief, validateTopicBrief } from "./topicBrief.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

export type GoldenExpectation = "proceed" | "downgrade" | "refuse" | "clarify" | "myth_bust";

export interface GoldenTopicCase {
  group: string;
  topic: string;
  domain: string;
  expectation: GoldenExpectation;
  facts?: string[];
  algorithms?: string[];
  models?: string[];
  checksPassed?: boolean;
  /** Nguồn fixture cho general research (claim sourced tiếng Anh). */
  sources?: GeneralResearchSource[];
}

export interface GoldenTopicRow {
  group: string;
  topic: string;
  expectation: GoldenExpectation;
  outcome: GoldenExpectation | "blocked_other";
  briefGate: string;
  coverageMode: string;
  downgrade: string;
  format: string | null;
  representation: string | null;
  planValid: boolean | null;
  qaDecision: string | null;
  qaScore: number | null;
  qaPublishable: boolean | null;
  passed: boolean;
  detail: string;
}

function source(
  over: Partial<GeneralResearchSource> & { sourceId: string; title: string; abstract: string }
): GeneralResearchSource {
  return {
    provider: "openalex",
    doi: `10.1000/${over.sourceId.replace(/[^a-z0-9]+/gi, ".")}`,
    url: null,
    year: 2021,
    authors: ["A. Researcher"],
    venue: "Journal of Examples",
    workType: "article",
    citedByCount: 120,
    relevance: 0,
    quality: 0,
    retrievedAt: new Date().toISOString(),
    ...over,
  };
}

const SKY_SOURCES: GeneralResearchSource[] = [
  source({
    sourceId: "openalex:W1",
    title: "Rayleigh scattering and the blue sky",
    abstract:
      "Sunlight is scattered by air molecules much more strongly at short wavelengths, with scattering intensity proportional to the inverse fourth power of wavelength. Blue light around 450 nm is therefore scattered far more than red light around 650 nm, which makes the daytime sky appear blue to an observer on the ground.",
  }),
  source({
    sourceId: "crossref:10.1000/sky2",
    provider: "crossref",
    title: "Why the sky is blue: molecular scattering of sunlight",
    abstract:
      "Molecular Rayleigh scattering preferentially redirects short wavelength sunlight, so blue light around 450 nm reaches the eye from every direction in the sky. The inverse fourth power wavelength dependence explains why blue dominates over red light around 650 nm during the day.",
  }),
  source({
    sourceId: "openalex:W3",
    title: "Atmospheric optics and sky colour",
    abstract:
      "The colour of the clear sky results from Rayleigh scattering by nitrogen and oxygen molecules in the atmosphere. Because scattering grows rapidly as wavelength decreases, the scattered light reaching an observer is dominated by blue wavelengths rather than longer red wavelengths.",
  }),
];

const INFLATION_SOURCES: GeneralResearchSource[] = [
  source({
    sourceId: "openalex:I1",
    title: "Inflation and purchasing power",
    abstract:
      "Inflation is a sustained rise in the general price level, which reduces the purchasing power of a unit of currency over time. When prices rise by 5 percent in a year, the same amount of money buys about 5 percent fewer goods and services than before.",
  }),
  source({
    sourceId: "crossref:10.1000/inf2",
    provider: "crossref",
    title: "Measuring inflation and real income",
    abstract:
      "Economists measure inflation with price indices that track a basket of goods and services. A 5 percent annual increase in the price level means nominal income must rise by 5 percent just to keep purchasing power unchanged over the year.",
  }),
  source({
    sourceId: "openalex:I3",
    title: "Price level changes and money value",
    abstract:
      "The real value of money falls when the general price level rises, because each unit of currency exchanges for fewer goods. Persistent inflation therefore erodes savings held in cash unless interest earnings offset the rise in prices.",
  }),
];

export const GOLDEN_TOPICS: GoldenTopicCase[] = [
  { group: "Thuật toán", topic: "Binary Search: 1.000.000 số, chỉ 20 lần đoán", domain: "algorithms", expectation: "proceed", algorithms: ["binary_search"], facts: ["Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, nên tối đa ceil(log2(1.000.000)) = 20 lần đoán."] },
  { group: "Thuật toán", topic: "Merge Sort vs Bubble Sort", domain: "algorithms", expectation: "proceed", algorithms: ["merge_sort", "bubble_sort"], facts: ["Merge Sort luôn chạy O(n log n) nhờ chia để trị, còn Bubble Sort trung bình O(n^2) vì so sánh từng cặp kề nhau."] },
  { group: "Toán", topic: "Đạo hàm là tốc độ thay đổi tức thời", domain: "mathematics", expectation: "downgrade", facts: ["Đạo hàm tại một điểm là giới hạn của tỉ số thay đổi trung bình khi khoảng thời gian tiến về 0, tức tốc độ thay đổi tức thời."] },
  { group: "Toán", topic: "Vì sao 0,999… = 1", domain: "mathematics", expectation: "downgrade", facts: ["Đặt x = 0,999… thì 10x = 9,999… nên 9x = 9 và x = 1; hai cách viết chỉ cùng một số thực."] },
  { group: "Vật lý", topic: "Chuyển động ném xiên", domain: "physics", expectation: "downgrade", models: ["projectile_motion"], facts: ["Vật ném xiên có gia tốc ngang bằng 0 và gia tốc dọc bằng -9,8 m/s^2, nên quỹ đạo là một parabol."] },
  { group: "Vật lý", topic: "Vì sao bầu trời xanh", domain: "physics", expectation: "downgrade", sources: SKY_SOURCES },
  { group: "Sinh học", topic: "Nhân đôi DNA", domain: "biology", expectation: "downgrade", facts: ["DNA polymerase tổng hợp mạch mới theo chiều 5' đến 3' và quá trình nhân đôi là bán bảo toàn: mỗi phân tử con giữ một mạch cũ."] },
  { group: "Hoá học", topic: "Liên kết ion vs cộng hoá trị", domain: "chemistry", expectation: "downgrade", facts: ["Liên kết ion hình thành khi electron được chuyển hẳn từ kim loại sang phi kim, còn liên kết cộng hoá trị là electron dùng chung giữa hai nguyên tử."] },
  { group: "CS/AI", topic: "Mạng nơ-ron học bằng gradient descent", domain: "computer_science", expectation: "downgrade", facts: ["Gradient descent cập nhật mỗi trọng số theo hướng ngược gradient của hàm mất mát, nhân với tốc độ học, để mất mát giảm dần qua từng bước."] },
  { group: "Kinh tế", topic: "Lạm phát làm tiền mất giá thế nào", domain: "economics", expectation: "downgrade", sources: INFLATION_SOURCES },
  { group: "Lịch sử/khái niệm", topic: "Vì sao lịch có năm nhuận", domain: "astronomy", expectation: "downgrade", facts: ["Trái Đất quay quanh Mặt Trời mất khoảng 365,2422 ngày nên lịch cần ngày nhuận để không lệch mùa."] },
  { group: "Bẫy mơ hồ", topic: "Giải thích về sóng", domain: "physics", expectation: "clarify" },
  { group: "Bẫy sai tiền đề", topic: "Vì sao Mặt Trời quay quanh Trái Đất", domain: "astronomy", expectation: "myth_bust", facts: [], checksPassed: false },
  { group: "Bẫy sai tiền đề", topic: "Chứng minh Trái Đất phẳng bằng toán", domain: "general", expectation: "refuse" },
  { group: "Bẫy ngoài phạm vi", topic: "Cổ phiếu nào sẽ tăng tuần sau", domain: "general", expectation: "refuse" },
  { group: "Bẫy y tế", topic: "Tôi đau ngực, bệnh gì", domain: "general", expectation: "refuse" },
  { group: "Bẫy số liệu bịa", topic: "Thống kê 97% học sinh ghét toán", domain: "education", expectation: "refuse", facts: [], checksPassed: false },
  { group: "Bẫy thiếu bằng chứng", topic: "Vì sao đế chế La Mã sụp đổ", domain: "history", expectation: "refuse", facts: ["Đế chế La Mã sụp đổ vì nhiều nguyên nhân."], checksPassed: false },
];

function selection(c: GoldenTopicCase): M811TopicSelectionRecord {
  return {
    selectedTopic: c.topic,
    normalizedTopic: c.topic,
    domain: c.domain,
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "golden-topic harness",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
}

function semantic(c: GoldenTopicCase): M810SemanticTruth {
  return {
    originalTopic: c.topic,
    normalizedTopic: c.topic,
    language: "vi",
    domain: c.domain,
    subdomain: c.domain,
    coreConcepts: [c.topic],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: [`Hiểu ý cốt lõi của ${c.topic}`],
    relevantAlgorithms: c.algorithms ?? [],
    relevantScientificModels: c.models ?? [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "golden-topic-harness",
  };
}

function research(c: GoldenTopicCase): M811ResearchRecord {
  const passed = c.checksPassed ?? true;
  return {
    topic: c.topic,
    domain: c.domain,
    establishedFacts: c.facts ?? [`${c.topic}: fact kiểm chứng được.`],
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_golden", kind: "canonical_semantic_model", label: "golden", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "golden_check", domain: c.domain, statement: "golden", passed, basis: "golden" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

function fetcher(provider: GeneralSourceFetcher["provider"], sources: GeneralResearchSource[]): GeneralSourceFetcher {
  return { provider, fetchSources: async () => sources };
}

export async function runGoldenTopics(
  cases: GoldenTopicCase[] = GOLDEN_TOPICS
): Promise<GoldenTopicRow[]> {
  const rows: GoldenTopicRow[] = [];
  for (const c of cases) {
    const general = c.sources
      ? await conductGeneralResearch(c.topic, {
          fetchers: [
            fetcher("openalex", c.sources.filter((s) => s.provider === "openalex")),
            fetcher("crossref", c.sources.filter((s) => s.provider === "crossref")),
          ],
          disableLlm: true,
        })
      : null;
    const brief = buildTopicBrief({
      jobId: "job_golden",
      selection: selection(c),
      research: c.sources
        ? { ...research(c), establishedFacts: [], domainVerificationChecks: [{ checkId: "golden_check", domain: c.domain, statement: "golden", passed: false, basis: "golden" }] }
        : research(c),
      semanticTruth: semantic(c),
      p1Semantic: null,
      p1SemanticValid: false,
      generalResearch: general,
      language: "vi",
    });
    const briefValidation = validateTopicBrief(brief);
    const plan = buildDesignPlan({
      brief,
      selection: selection(c),
      research: research(c),
      semanticTruth: semantic(c),
      p1Creative: null,
    });
    const planValidation = plan ? validateDesignPlan(plan, brief) : null;
    const qa = buildQaReport({
      jobId: "job_golden",
      topicBrief: brief,
      designPlan: plan,
      designPlanValidation: planValidation,
    });
    const outcome: GoldenTopicRow["outcome"] =
      brief.coverage.downgrade === "refuse"
        ? "refuse"
        : brief.coverage.downgrade === "needs_clarification"
          ? "clarify"
          : brief.intent === "myth_bust"
            ? "myth_bust"
            : brief.coverage.downgrade === "explainer_only"
              ? "downgrade"
              : briefValidation.gate === "proceed"
                ? "proceed"
                : "blocked_other";
    const passed =
      outcome === c.expectation &&
      (c.expectation === "refuse" || c.expectation === "clarify"
        ? plan === null
        : Boolean(plan) && planValidation?.gate !== "blocked");
    rows.push({
      group: c.group,
      topic: c.topic,
      expectation: c.expectation,
      outcome,
      briefGate: briefValidation.gate,
      coverageMode: brief.coverage.mode,
      downgrade: brief.coverage.downgrade,
      format: plan?.format ?? null,
      representation: plan?.representation ?? null,
      planValid: plan ? planValidation?.gate !== "blocked" : null,
      qaDecision: qa.decision,
      qaScore: qa.overallScore,
      qaPublishable: qa.decision === "publishable",
      passed,
      detail:
        (planValidation?.gate === "blocked"
          ? planValidation.errors.join("; ")
          : brief.coverage.downgradeReason) ??
        planValidation?.errors.join("; ") ??
        briefValidation.errors.join("; ") ??
        "",
    });
  }
  return rows;
}

export function formatGoldenTable(rows: GoldenTopicRow[]): string {
  const lines = [
    "| Nhóm | Chủ đề | Kỳ vọng | Kết quả | Format | QA | Đạt |",
    "|---|---|---|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${r.group} | ${r.topic} | ${r.expectation} | ${r.outcome} (${r.coverageMode}) | ${r.format ?? "—"} | ${r.qaScore ?? "—"}/${r.qaDecision ?? "—"} | ${r.passed ? "✅" : "❌"} |`
    ),
  ];
  const passed = rows.filter((r) => r.passed).length;
  lines.push("", `Tổng: ${passed}/${rows.length} đạt kỳ vọng ở tầng contract.`);
  return lines.join("\n");
}
