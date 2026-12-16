/**
 * trendResearchGate — Issue #4 (Thảo lane): TrendHunter + Research là nguồn
 * sự thật TRƯỚC gate.
 *
 * Nguyên tắc trung thực:
 * - Trend score là điểm xếp hạng tính từ đặc trưng quan sát được của
 *   candidate (novelty so với producedTopics, specificity, hook, evidence,
 *   domain fit, source prior) — KHÔNG phải confidence hằng số, và không
 *   khẳng định "đang trending" khi không có nguồn trend thật. Candidate
 *   không có evidenceUrl thì evidence=0 và source ghi đúng nhãn nội bộ.
 * - Claim chỉ `verified` khi truy được tới sourceUrl (http/https) hoặc DOI
 *   thật. Nhãn nội bộ (freellm, curated_stem, local_niche_bank, các angle
 *   bank) KHÔNG phải citation: cấm verified, cấm mustShow.
 * - Claim mustShow thiếu nguồn truy được → downgrade rõ (mustShow=false +
 *   lý do). Claim số liệu bịa (số không có trong sourceText, hoặc mustShow
 *   số liệu không nguồn) → gate blocked.
 */

export interface TrendCandidateInput {
  topic: string;
  angle?: string;
  hook?: string;
  /** Nhãn nguồn candidate (queue/catalog/bank/url provider...). */
  source?: string;
  evidenceUrl?: string;
  domain?: string;
}

export interface TrendScoreBreakdown {
  novelty: number;
  specificity: number;
  hookStrength: number;
  evidence: number;
  domainFit: number;
  sourcePrior: number;
  total: number;
}

export interface RankedTrendCandidate {
  topic: string;
  angle: string;
  hook: string;
  domain: string;
  source: string;
  evidenceUrl?: string;
  scoreBreakdown: TrendScoreBreakdown;
  /** = scoreBreakdown.total (điểm xếp hạng, không phải xác suất đúng). */
  score: number;
}

export interface ResearchClaimInput {
  claimId?: string;
  text: string;
  kind?: string;
  /** Nhãn nguồn thô từ agent (freellm/curated_stem:.../local_niche_bank/url...). */
  sources?: string[];
  sourceUrl?: string | null;
  doi?: string | null;
  /** Văn bản nguồn để đối chiếu số liệu (abstract/trích đoạn). */
  sourceText?: string;
  support?: "corroborated" | "single_source" | "conflicting" | "unsupported";
  mustShowOnScreen?: boolean;
  /** Agent tự khai verified — gate kiểm lại, không tin. */
  claimedVerified?: boolean;
}

export interface GatedResearchClaim {
  claimId: string;
  text: string;
  kind: string;
  sourceUrl: string | null;
  doi: string | null;
  support: "corroborated" | "single_source" | "conflicting" | "unsupported";
  verifiability: "sourced" | "unverifiable";
  verified: boolean;
  mustShowOnScreen: boolean;
  downgraded: boolean;
  downgradeReason: string | null;
  sourceLabels: string[];
}

export interface ResearchGateResult {
  claims: GatedResearchClaim[];
  gate: "proceed" | "downgraded_proceed" | "blocked";
  blockedReasons: string[];
  downgrades: string[];
}

/** Nhãn nội bộ không bao giờ là citation. */
export const NON_CITATION_SOURCE_LABELS: readonly string[] = [
  "freellm",
  "freellmapi",
  "curated_stem",
  "local_niche_bank",
  "local_angle_bank",
  "viral_curated_bank",
  "viral_angle_bank",
  "domain_angle_bank",
  "seed_topic",
  "test",
];

export function isNonCitationSource(label: string): boolean {
  const l = label.trim().toLowerCase();
  return NON_CITATION_SOURCE_LABELS.some((b) => l === b || l.startsWith(`${b}:`) || l.startsWith(`${b}/`));
}

export function isTraceableSourceUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export function normalizeDoi(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const d = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:/i, "");
  return /^10\.\d{4,9}\/\S+$/.test(d) ? d : null;
}

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

/**
 * Domain economics/finance — COFER/IMF/dự trữ ngoại hối/tỷ trọng đồng tiền
 * phải là economics, không rơi general. Trả null nếu không khớp.
 */
export function classifyEconomicsDomain(topic: string): "economics" | null {
  const f = fold(topic);
  const re =
    /\b(cofer|imf|world bank|ngan hang the gioi|quy tien te|du tru ngoai hoi|ngoai hoi|reserve currency|foreign exchange reserves?|currency composition|ty trong (dong )?(do la|usd|euro|nhan dan te)|do la|dollar|usd|euro|stablecoin|lam phat|inflation|ty gia|exchange rate|lai suat|interest rate|ngan hang trung uong|central bank|fed|ecb|gdp|no cong|public debt|kinh te|economics?|tai chinh|finance|thi truong tai chinh|co phieu|trai phieu|chung khoan|stock market|bond market)\b/;
  return re.test(f) ? "economics" : null;
}

function tokens(text: string): Set<string> {
  return new Set(fold(text).split(/[^a-z0-9]+/).filter((t) => t.length >= 3));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number(n.toFixed(3))));

function sourcePriorOf(source: string, evidenceUrl?: string): number {
  if (evidenceUrl && isTraceableSourceUrl(evidenceUrl)) return 1;
  const s = source.toLowerCase();
  if (s.includes("user_topic_queue")) return 0.9;
  if (s.includes("saved_backlog") || s.includes("configured_series")) return 0.8;
  if (s.includes("curated")) return 0.75; // registry đã cài = khả thi render, không phải bằng chứng trend
  if (s.includes("catalog")) return 0.65;
  if (s.includes("brand_niche")) return 0.55;
  if (isNonCitationSource(s) || s.includes("bank")) return 0.35;
  if (s.includes("freellm")) return 0.25;
  return 0.45;
}

/** Chấm điểm 1 candidate từ đặc trưng quan sát được; không hằng số confidence. */
export function scoreTrendCandidate(
  cand: TrendCandidateInput,
  producedTopics: Array<{ topic: string }> = []
): TrendScoreBreakdown {
  const topic = cand.topic.trim();
  const hook = (cand.hook ?? cand.angle ?? topic).trim();
  const topicTokens = tokens(topic);
  let maxSim = 0;
  for (const p of producedTopics) maxSim = Math.max(maxSim, jaccard(topicTokens, tokens(p.topic)));
  const novelty = clamp01(1 - maxSim);

  const words = topic.split(/\s+/).filter(Boolean).length;
  const specificity = clamp01(
    Math.min(words, 12) / 12 * 0.6 +
      (/\d/.test(topic) ? 0.2 : 0) +
      (/[?:]|vs\b|so sanh|khac nhau/i.test(fold(topic)) ? 0.2 : 0)
  );
  const hookStrength = clamp01(
    (/\?/.test(hook) ? 0.35 : 0) +
      (/\d/.test(hook) ? 0.3 : 0) +
      (/\b(sai|false|myth|lam tuong|hieu nham|bat ngo|surprising|quiz|doan|why|tai sao|vi sao)\b/.test(fold(hook)) ? 0.35 : 0.1)
  );
  const evidence = cand.evidenceUrl && isTraceableSourceUrl(cand.evidenceUrl) ? 1 : 0;
  const domain = cand.domain ?? classifyEconomicsDomain(topic) ?? "general";
  const domainFit = domain === "general" ? 0.4 : 1;
  const sourcePrior = sourcePriorOf(cand.source ?? "candidate_pool", cand.evidenceUrl);
  const total = clamp01(
    novelty * 0.25 + specificity * 0.15 + hookStrength * 0.2 + evidence * 0.15 + domainFit * 0.1 + sourcePrior * 0.15
  );
  return { novelty, specificity, hookStrength, evidence, domainFit, sourcePrior, total };
}

/**
 * TrendHunter trước selection: nhận candidate pool + producedTopics,
 * trả rankedCandidates đã xếp hạng kèm scoreBreakdown + source/evidence.
 */
export function rankTrendCandidates(input: {
  candidatePool: TrendCandidateInput[];
  producedTopics?: Array<{ topic: string; normalizedTopic?: string; domain?: string }>;
  language?: string;
}): RankedTrendCandidate[] {
  const produced = input.producedTopics ?? [];
  const seen = new Set<string>();
  const out: RankedTrendCandidate[] = [];
  for (const cand of input.candidatePool) {
    const topic = cand.topic?.trim();
    if (!topic || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    const breakdown = scoreTrendCandidate(cand, produced);
    out.push({
      topic,
      angle: (cand.angle ?? topic).trim(),
      hook: (cand.hook ?? cand.angle ?? topic).trim(),
      domain: cand.domain ?? classifyEconomicsDomain(topic) ?? "general",
      source: cand.source ?? "candidate_pool",
      ...(cand.evidenceUrl && isTraceableSourceUrl(cand.evidenceUrl)
        ? { evidenceUrl: cand.evidenceUrl }
        : {}),
      scoreBreakdown: breakdown,
      score: breakdown.total,
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
}

/**
 * Research adapter gate: áp cho claim từ ResearchAgent / generalResearch / GHI
 * TRƯỚC validateTopicBrief. Cấm verified khi nguồn là nhãn nội bộ; mustShow
 * phải có sourceUrl/DOI truy được hoặc downgrade; số bịa → blocked.
 */
export function adaptResearchClaims(inputs: ResearchClaimInput[]): ResearchGateResult {
  const claims: GatedResearchClaim[] = [];
  const blockedReasons: string[] = [];
  const downgrades: string[] = [];

  inputs.forEach((input, i) => {
    const claimId = input.claimId ?? `claim_${i + 1}`;
    const labels = (input.sources ?? []).map(String);
    const urlFromLabels = labels.find((l) => isTraceableSourceUrl(l)) ?? null;
    const doiFromLabels = labels.map((l) => normalizeDoi(l)).find(Boolean) ?? null;
    const sourceUrl = isTraceableSourceUrl(input.sourceUrl) ? input.sourceUrl!.trim() : urlFromLabels;
    const doi = normalizeDoi(input.doi) ?? doiFromLabels;
    const traceable = Boolean(sourceUrl || doi);
    const onlyNonCitation = labels.length > 0 && labels.every(isNonCitationSource) && !traceable;
    const support = input.support ?? (traceable ? "single_source" : "unsupported");
    const verified = traceable && support !== "conflicting" && support !== "unsupported";
    let mustShow = Boolean(input.mustShowOnScreen);
    let downgraded = false;
    let downgradeReason: string | null = null;

    const nums = numbersIn(input.text);
    if (nums.length > 0 && input.sourceText) {
      const sourceNums = new Set(numbersIn(input.sourceText));
      const fabricated = nums.filter((n) => !sourceNums.has(n));
      if (fabricated.length > 0) {
        blockedReasons.push(
          `${claimId}: số liệu ${fabricated.join(", ")} không xuất hiện trong nguồn trích — claim bịa số, gate blocked`
        );
      }
    } else if (nums.length > 0 && mustShow && !traceable) {
      blockedReasons.push(
        `${claimId}: claim số liệu mustShow không có sourceUrl/DOI truy được — gate blocked (không hiện số không nguồn)`
      );
    }

    if (mustShow && !verified) {
      mustShow = false;
      downgraded = true;
      downgradeReason = onlyNonCitation
        ? `Nguồn ${labels.join(", ")} là nhãn nội bộ, không phải citation — downgrade mustShow=false, verified=false`
        : "Thiếu sourceUrl/DOI truy được — downgrade mustShow=false";
      downgrades.push(`${claimId}: ${downgradeReason}`);
    }
    if (input.claimedVerified && !verified && !downgraded) {
      downgraded = true;
      downgradeReason = "Agent tự khai verified nhưng nguồn không truy được — gate hạ verified=false";
      downgrades.push(`${claimId}: ${downgradeReason}`);
    }

    claims.push({
      claimId,
      text: input.text.trim(),
      kind: input.kind ?? (nums.length ? "quantity" : "mechanism"),
      sourceUrl: sourceUrl ?? null,
      doi: doi ?? null,
      support,
      verifiability: verified ? "sourced" : "unverifiable",
      verified,
      mustShowOnScreen: mustShow && verified,
      downgraded,
      downgradeReason,
      sourceLabels: labels,
    });
  });

  return {
    claims,
    gate: blockedReasons.length ? "blocked" : downgrades.length ? "downgraded_proceed" : "proceed",
    blockedReasons,
    downgrades,
  };
}
