/**
 * General-topic research cho Autonomous Universal Education Creator (lát cắt 5).
 *
 * Mục tiêu: mở rộng "hiểu đúng chủ đề bất kỳ" ngoài curated/executable bằng
 * research có nguồn thật, KHÔNG hạ chuẩn evidence gate:
 *  - Nguồn: OpenAlex + Crossref + Europe PMC (API công khai miễn phí, không cần key,
 *    polite pool) và local corpus nếu caller cấp. RESEARCH_LIVE=0 tắt mạng.
 *  - Claim chỉ được coi là "sourced" khi truy được tới nguồn thật đã truy xuất
 *    (sourceId + tiêu đề + DOI/URL). Claim số liệu bắt buộc số phải xuất hiện
 *    trong abstract/excerpt của nguồn được trích.
 *  - Đối chiếu chéo: claim được nguồn độc lập thứ hai ủng hộ mới là
 *    "corroborated"; nguồn mâu thuẫn về cùng một số liệu → "conflicting",
 *    bị loại khỏi xương sống và kéo confidence xuống.
 *  - LLM (chỉ freeAgentChat — FreeLLM đã cấu hình, không provider trả phí)
 *    được đề xuất claim diễn đạt lại, nhưng validator xác định kiểm tra
 *    sourceId tồn tại và số liệu khớp nguồn; không đạt thì bỏ, dùng đường
 *    trích xuất xác định từ abstract.
 *  - Thiếu bằng chứng → status insufficient/unavailable, TopicBrief giữ
 *    refuse/needs_clarification trung thực. Không bịa nguồn, không bịa claim.
 */
import { extractJson, freeAgentChat } from "../agents/freeLlmAssist.js";
import { logger } from "../utils/logger.js";
import { numbersIn } from "./numbers.js";

export type GeneralResearchProvider = "openalex" | "crossref" | "europepmc" | "local_corpus";
export type GeneralResearchStatus = "sufficient" | "insufficient" | "conflicting" | "unavailable";
export type GeneralClaimSupport = "corroborated" | "single_source" | "conflicting" | "unsupported";

export interface GeneralResearchSource {
  sourceId: string;
  provider: GeneralResearchProvider;
  title: string;
  doi: string | null;
  url: string | null;
  year: number | null;
  authors: string[];
  venue: string | null;
  /** article / review / book-chapter / dataset / unknown … */
  workType: string;
  citedByCount: number | null;
  abstract: string;
  /** 0..1 độ khớp với chủ đề (token overlap tiêu đề+abstract). */
  relevance: number;
  /** 0..1 chất lượng nguồn (loại công trình, trích dẫn, có abstract/DOI). */
  quality: number;
  retrievedAt: string;
}

export interface GeneralClaimCorroboration {
  sourceId: string;
  provider: GeneralResearchProvider;
  doi: string | null;
  url: string | null;
  /** Trích đoạn nguyên văn (một câu) từ abstract nguồn thứ hai hỗ trợ cùng claim. */
  excerpt: string;
  /** Tỉ lệ thuật ngữ nội dung của claim xuất hiện trong chính excerpt đó. */
  overlapRatio: number;
  sharedTerms: string[];
  /** Chất lượng/loại nguồn corroborator (preprint trọng lượng thấp, ghi thẳng). */
  sourceQuality: number;
  workType: string;
}

export interface GeneralClaimConflict {
  sourceId: string;
  provider: GeneralResearchProvider;
  doi: string | null;
  url: string | null;
  /** Trích đoạn nguyên văn (một câu) từ nguồn mâu thuẫn với claim. */
  excerpt: string;
  reason: "numeric_mismatch" | "polarity_mismatch" | "direction_mismatch";
  claimNumbers: string[];
  excerptNumbers: string[];
  overlapRatio: number;
  sharedTerms: string[];
  sourceQuality: number;
  workType: string;
}

export interface GeneralResearchClaim {
  text: string;
  kind: "definition" | "mechanism" | "quantity" | "causal" | "historical" | "comparison";
  evidenceSourceIds: string[];
  support: GeneralClaimSupport;
  confidence: number;
  numericValues: string[];
  /**
   * Bằng chứng excerpt cùng-claim ủng hộ claim. Có thể tồn tại song song
   * với conflicts[] (v6): khi đó support="conflicting" — claim tranh chấp
   * không làm xương sống, nhưng cả hai phía bằng chứng đều được ghi, không
   * phía nào bị nuốt.
   */
  corroboration?: GeneralClaimCorroboration[];
  /** Bằng chứng mâu thuẫn (số liệu/cực tính/chiều), ghi song song v6. */
  conflicts?: GeneralClaimConflict[];
}

export interface GeneralResearchResult {
  schemaVersion: "general-research.v1";
  topic: string;
  domain: string;
  subdomain: string;
  queries: string[];
  status: GeneralResearchStatus;
  /** 0..1 — tính từ chất lượng/độ khớp nguồn, đối chiếu chéo, mâu thuẫn. */
  confidence: number;
  sources: GeneralResearchSource[];
  claims: GeneralResearchClaim[];
  /** Nguồn chính để hiện UI/provenance (tối đa 3, đã xếp hạng). */
  primarySources: Array<{
    sourceId: string;
    provider: GeneralResearchProvider;
    title: string;
    doi: string | null;
    url: string | null;
    year: number | null;
  }>;
  reasons: string[];
  providersConsulted: string[];
  providersFailed: string[];
  llmAssisted: boolean;
  createdAt: string;
}

export interface GeneralSourceFetcher {
  provider: GeneralResearchProvider;
  fetchSources(query: string, limit: number): Promise<GeneralResearchSource[]>;
}

export interface GeneralResearchOptions {
  language?: string;
  /** Inject fetcher cho test (fixture, không mạng thật). */
  fetchers?: GeneralSourceFetcher[];
  /** Inject LLM synthesis cho test; mặc định freeAgentChat khi đã cấu hình. */
  llmSynthesize?: ((prompt: string) => Promise<string | null>) | null;
  /** Tắt LLM synthesis tường minh (mặc định bật khi FreeLLM cấu hình). */
  disableLlm?: boolean;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "how", "why", "what",
  "cua", "va", "cho", "voi", "trong", "nhung", "cac", "mot", "khi", "duoc", "la", "ve",
  "giai", "thich", "video", "chu", "de",
]);

export function foldText(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

function tokens(text: string): string[] {
  return foldText(text).split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP.has(t));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}

/** Phân loại domain general bằng từ khoá vi/en; không khớp → "general". */
export function classifyGeneralDomain(topic: string): { domain: string; subdomain: string } {
  const f = foldText(topic);
  const rules: Array<[string, string, RegExp]> = [
    // Kinh tế trước khoa học: từ mơ hồ ("bien dong", "mang luoi", "toan cau",
    // "phan tram") từng kéo chủ đề đô la sang geography/mathematics/chemistry.
    ["economics", "economics", /\b(cofer|imf|quy tien te|ngan hang the gioi|world bank|stablecoin|no cong|public debt|do la|dollar|usd|du tru ngoai hoi|ngoai hoi|foreign exchange reserves?|currency composition|ty gia|ty trong|lam phat|kinh te|thi truong tai chinh|thi truong|cung cau|tien te|ngan hang|co phieu|trai phieu|chung khoan|lai suat|inflation|econom|finance|tai chinh|market|supply|demand|money|exchange rate|reserve currency|central bank|gdp|recession)/],
    ["physics", "mechanics", /\b(luc|chuyen dong|van toc|gia toc|trong luc|newton|nang luong|song am|song dien|quang hoc|dien tu|nhiet|ap suat|bau troi|anh sang|tan xa|force|motion|gravity|energy|wave|optics|thermo|rayleigh|scattering)/],
    ["astronomy", "planetary", /\b(trai dat|mat troi|mat trang|hanh tinh|vu tru|ngoi sao|thien van|nam nhuan|earth|sun|moon|planet|universe|star|orbit)/],
    ["biology", "life_science", /\b(dna|gen|te bao|quang hop|tien hoa|vi khuan|virus|protein|co the|bo nao|trai tim|mach mau|cell|gene|evolution|photosynthesis|brain)/],
    ["chemistry", "chemistry", /\b(phan ung|nguyen tu|phan tu|lien ket hoa|axit|bazo|hoa hoc|atom|molecule|chemical|reaction|acid|thang do ph|ph scale)/],
    ["mathematics", "mathematics", /\b(toan hoc|dao ham|tich phan|xac suat|hinh hoc|dai so|so nguyen|phan so|math|derivative|probability|geometry|algebra)/],
    ["computer_science", "ai", /\b(mang no ron|tri tue nhan tao|may hoc|du lieu|phan mem|internet|may tinh|neural|machine learning|artificial intelligence|computer|software|algorithm|thuat toan)/],
    ["history", "history", /\b(lich su|de che|chien tranh|the ky|co dai|history|empire|war|century|ancient)/],
    ["geography", "geography", /\b(dia ly|khi hau|song ngoi|nui|bien ca|chau luc|geography|climate|river|ocean|continent)/],
    ["health", "general_health", /\b(suc khoe|dinh duong|giac ngu|tap the duc|vitamin|health|nutrition|sleep|exercise)/],
    ["psychology", "psychology", /\b(tam ly|hanh vi|tri nho|cam xuc|psycholog|behavior|memory|emotion)/],
    ["environment", "environment", /\b(moi truong|bien doi khi hau|o nhiem|tai che|environment|pollution|recycling|carbon)/],
  ];
  for (const [domain, subdomain, re] of rules) {
    if (re.test(f)) return { domain, subdomain };
  }
  return { domain: "general", subdomain: "general" };
}

/** Query truy xuất: giữ chủ đề gốc + bản rút gọn bỏ từ hỏi. */
export function buildResearchQueries(topic: string): string[] {
  const clean = topic.replace(/\s+/g, " ").trim().slice(0, 200);
  const stripped = clean
    .replace(/^(vì sao|tại sao|làm thế nào|giải thích( về)?|how does|how do|why does|why do|what is)\s+/i, "")
    .trim();
  const out = [clean];
  if (stripped && stripped.toLowerCase() !== clean.toLowerCase()) out.push(stripped);
  return out;
}

function relevanceOf(topic: string, title: string, abstract: string): number {
  const topicTokens = [...new Set(tokens(topic))];
  if (!topicTokens.length) return 0;
  const titleTokens = new Set(tokens(title));
  const abstractTokens = new Set(tokens(abstract));
  let score = 0;
  for (const t of topicTokens) {
    if (titleTokens.has(t)) score += 1;
    else if (abstractTokens.has(t)) score += 0.6;
  }
  return clamp01(score / topicTokens.length);
}

function qualityOf(s: {
  provider: GeneralResearchProvider;
  workType: string;
  citedByCount: number | null;
  doi: string | null;
  abstract: string;
  year: number | null;
}): number {
  let q = 0.35;
  const type = s.workType.toLowerCase();
  if (/review|meta/.test(type)) q += 0.2;
  else if (/article|journal/.test(type)) q += 0.15;
  else if (/book|chapter/.test(type)) q += 0.1;
  else if (/dataset|preprint|posted/.test(type)) q += 0.02;
  if (s.doi) q += 0.1;
  if (s.abstract.trim().length >= 200) q += 0.15;
  else if (s.abstract.trim().length >= 60) q += 0.07;
  if ((s.citedByCount ?? 0) >= 100) q += 0.15;
  else if ((s.citedByCount ?? 0) >= 10) q += 0.08;
  else if ((s.citedByCount ?? 0) >= 1) q += 0.03;
  if (s.provider === "local_corpus") q += 0.05;
  return clamp01(q);
}


function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 40 && s.length <= 320);
}

function claimKindOf(text: string): GeneralResearchClaim["kind"] {
  if (/\d/.test(text)) return "quantity";
  const f = foldText(text);
  if (/\b(because|due to|causes?|leads? to|vi |do |dan den|gay ra)\b/.test(f)) return "causal";
  if (/\b(than|compared|versus|vs|hon|so voi)\b/.test(f)) return "comparison";
  if (/\b(century|year|history|the ky|lich su|nam \d)\b/.test(f)) return "historical";
  if (/\b(is defined|refers to|la |dinh nghia)\b/.test(f)) return "definition";
  return "mechanism";
}

/**
 * Đối chiếu chéo xác định (v5, sửa theo QA Paul vòng 4): claim chỉ là
 * "corroborated" khi MỘT CÂU cụ thể trong abstract nguồn độc lập thứ hai
 * hỗ trợ cùng mệnh đề — excerpt nguyên văn được lưu kèm để QA kiểm chứng.
 * Chồng lấp token trên toàn abstract (khớp chủ đề) KHÔNG còn đủ: các thuật
 * ngữ phải cùng xuất hiện trong một câu, đạt ngưỡng tỉ lệ + số thuật ngữ
 * tối thiểu, và mọi số liệu của claim phải có trong chính câu đó.
 * Không đạt → giữ single_source, ghi thẳng, không thổi phồng.
 */
const GENERIC_TERMS = new Set([
  "instead", "generally", "however", "importantly", "notably", "using", "used", "uses",
  "study", "studies", "analysis", "evidence", "findings", "results", "result", "show",
  "shows", "shown", "suggests", "suggest", "argue", "argues", "observe", "observed",
  "examine", "examines", "data", "paper", "article", "research", "approach", "based",
  "also", "more", "most", "much", "many", "often", "well", "within", "across", "among",
  "recent", "period", "level", "role", "importance", "important", "become", "becomes",
]);

function stemToken(t: string): string {
  let w = t;
  if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}i`;
  else if (w.length > 6 && w.endsWith("ation")) w = w.slice(0, -5);
  else if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s")) w = w.slice(0, -1);
  // diversify/diversification, reserve/reserves, purchase/purchases …
  const canon: Record<string, string> = {
    diversify: "diversif", diversific: "diversif", reserve: "reserv",
    purchase: "purchas", country: "countri", crisis: "crisi", crises: "crisi",
    reduce: "reduc", reduction: "reduc", accumulate: "accumul", accumulation: "accumul",
    holding: "hold", holdings: "hold",
    // Bất quy tắc chiều (v7, QA Paul vòng 6): shrank/shrink cùng stem vị ngữ.
    shrank: "shrink", shrunk: "shrink", sank: "sink", sunk: "sink",
    leapt: "leap", rose: "ris", risen: "ris", fell: "fall", fallen: "fall",
    grew: "grow", grown: "grow",
  };
  return canon[w] ?? w;
}

function contentTerms(text: string): Set<string> {
  return new Set(tokens(text).filter((t) => !GENERIC_TERMS.has(t)).map(stemToken));
}

function excerptSentences(text: string): string[] {
  // Bảo vệ viết tắt (U.S., e.g. …) khỏi bị cắt câu giữa chừng; khôi phục
  // nguyên văn trong excerpt trả về.
  const protectedText = text
    .replace(/\s+/g, " ")
    .replace(/\b(U\.S\.|U\.K\.|e\.g\.|i\.e\.|Dr\.|Mr\.|Mrs\.|vs\.)/g, (m) =>
      m.replace(/\./g, "\u0001")
    );
  return protectedText
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.replace(/\u0001/g, ".").trim())
    .filter((x) => x.length >= 30 && x.length <= 700);
}

const IRREGULAR_VERBS = new Set([
  "rose", "risen", "fell", "fallen", "grew", "grown", "became", "led", "held",
  "stood", "kept", "brought", "took", "gave", "made", "saw", "went", "came",
]);

// Lexicon chiều mở rộng (v7, QA Paul vòng 6): gồm dạng quá khứ bất quy tắc
// (shrank/sank/leapt…) mà regex stem ^shrink không khớp, và động từ chiều
// thường gặp ngoài danh sách v6 (dipped/contracted/eased…).
const DIRECTION_UP =
  /^(ris|rose|risen|increas|grow|grew|grown|climb|surg|jump|rais|expand|higher|soar|leap|leapt|spik|rall|rebound|recover|gain|advanc|appreciat|strengthen|doubl|tripl|accelerat|escalat|swell|swollen|mount|lift|boost|hike|peak|skyrocket|balloon|vault)/;
const DIRECTION_DOWN =
  /^(fall|fell|fallen|drop|declin|decreas|reduc|lower|shrink|shrank|shrunk|plung|slid|cut|dip|contract|eas|slip|retreat|weaken|soften|narrow|trim|pare|shed|los|lost|tumbl|sank|sunk|sink|dwindl|ebbed|wan|subsid|depress|diminish|lessen|slash|halv|slump|sag|erod|melt|plummet|crash|crater)/;
// Chiều tiếng Việt (đã fold dấu): tăng/vọt/leo vs giảm/sụt/tụt/rơi/xuống.
// "len/ha" quá mơ hồ (lên/hạ trong ngữ cảnh khác) nên không đưa vào.
const DIRECTION_UP_VN = new Set(["tang", "vot", "leo"]);
const DIRECTION_DOWN_VN = new Set(["giam", "sut", "tut", "roi", "xuong"]);

/** Chiều biến động nêu trong text: "up" và/hoặc "down" (v6+v7, cổng chiều). */
function directionsIn(text: string): Set<"up" | "down"> {
  const out = new Set<"up" | "down">();
  for (const t of tokens(text)) {
    if (DIRECTION_UP.test(t) || DIRECTION_UP_VN.has(t)) out.add("up");
    if (DIRECTION_DOWN.test(t) || DIRECTION_DOWN_VN.has(t)) out.add("down");
  }
  return out;
}

// Chỉ động từ ít mơ hồ danh từ: "holdings/target/account" là danh từ trong
// claim research, tính là vị ngữ sẽ nới cổng (probe v6 bắt được, đã loại).
const VERB_STEMS = new Set([
  "reach", "dominat", "reflect", "represent", "remain", "keep", "make",
  "take", "give", "buy", "sell", "accumul", "diversif", "scatter",
  "redirect", "explain",
]);

function isVerbToken(t: string): boolean {
  return (
    /(ing|ed)$/.test(t) ||
    IRREGULAR_VERBS.has(t) ||
    DIRECTION_UP.test(t) ||
    DIRECTION_DOWN.test(t) ||
    // V8 (QA Paul vong 7, muc A): lexicon chieu VN phai vao isVerbToken,
    // neu khong "khong giam" khong dua "giam" vao negatedPredicates va
    // excerpt "dang giam" corroborate menh de nguoc (hoi quy do v7).
    DIRECTION_UP_VN.has(t) ||
    DIRECTION_DOWN_VN.has(t) ||
    VERB_STEMS.has(stemToken(t))
  );
}

/** Thuật ngữ vị ngữ của claim (-ing/-ed, bất quy tắc, chiều, động từ lõi). */
function claimVerbStems(text: string): Set<string> {
  return new Set(
    tokens(text)
      .filter((t) => isVerbToken(t))
      .filter((t) => !GENERIC_TERMS.has(t))
      .map(stemToken)
  );
}

const NEGATION_CUES = new Set([
  "not", "no", "never", "without", "none", "nothing", "nobody", "nowhere",
  "neither", "nor", "hardly", "scarcely",
  // Tiếng Việt đã fold dấu: không / chẳng / chưa.
  "khong", "chang", "chua",
]);

// Phủ định cấu trúc không cue word (v7, QA Paul vòng 6): "fail to reduce",
// "absence of reducing", "refrain from reducing", "lack of", "avoid",
// "unable to", "refuse to" đều phủ định vị ngữ theo sau.
const STRUCTURAL_NEGATION =
  /^(fail|fails|failed|failing|failure|absence|absent|lack|lacks|lacked|lacking|refrain|refrains|refrained|refraining|avoid|avoids|avoided|avoiding|unable|refuse|refuses|refused|refusing|neglect|neglects|neglected|neglecting|stop|stops|stopped|stopping|cease|ceases|ceased|ceasing|omit|omits|omitted|omitting|abstain|abstains|abstained|abstaining|desist|desists|desisted|desisting|quit|quits|quitting|ngung)$/;
// "declined to reduce" la phu dinh cau truc, nhung "declined to 863" la
// dong tu chieu thuong: chi tinh cue khi sau "to" la vi ngu (v8, muc B).
function isDeclineToCue(words: string[], i: number): boolean {
  return (
    /^declin/.test(words[i]) &&
    words[i + 1] === "to" &&
    !!words[i + 2] &&
    isVerbToken(words[i + 2])
  );
}
// Từ nối mở mệnh đề mới: phạm vi phủ định dừng tại biên mệnh đề (v7),
// thay trần cứng 6 từ của v6 (vừa lọt khi chen mệnh đề phụ dài, vừa chặn
// oan kiểu "not dollar sales, rose …" khi phạm vi tràn qua dấu phẩy).
const CLAUSE_BOUNDARY_WORDS = new Set([
  "but", "however", "although", "though", "yet", "whereas", "while",
  "because", "since", "when", "where", "which", "who", "whom", "whose",
  "if", "unless", "until", "before", "after", "therefore", "thus",
  "hence", "meanwhile",
]);

/**
 * Token thô giữ thứ tự, kèm dấu biên mệnh đề "," / ";" như token riêng
 * (tokens() lọc mất not/no và dấu câu). Đoạn chen giữa hai dấu phẩy
 * (parenthetical, không chứa số/chiều) được loại trước khi quét phạm vi:
 * "are not, despite repeated official statements over many years, reducing"
 * → "are not reducing" (v7, bypass B8 của Paul).
 */
function rawWords(text: string): string[] {
  let folded = foldText(text)
    .replace(/[’]/g, "'")
    .replace(/n't\b/g, " not")
    .replace(/\bcannot\b/g, "can not");
  folded = folded.replace(/([a-z]+),([^,;]{1,200}),/g, (m, prev: string, seg: string) => {
    const segWords = seg.split(/[^a-z0-9]+/).filter(Boolean);
    const hasDigitOrDirection =
      /\d/.test(seg) ||
      segWords.some(
        (w) =>
          DIRECTION_UP.test(w) ||
          DIRECTION_DOWN.test(w) ||
          DIRECTION_UP_VN.has(w) ||
          DIRECTION_DOWN_VN.has(w)
      );
    // V8 (muc C): parenthetical ngay sau cue phu dinh ("are not, after
    // purchases rose to 863 tonnes in 2024, reducing") phai loai ke ca khi
    // chua so/chieu, neu khong pham vi dung o dau phay dau va vi ngu thoat.
    if (NEGATION_CUES.has(prev) || STRUCTURAL_NEGATION.test(prev) || !hasDigitOrDirection) {
      return `${prev} `;
    }
    return m;
  });
  return folded
    .replace(/([,;])/g, " $1 ")
    .split(/[^a-z0-9,;]+/)
    .filter(Boolean);
}

interface PolarityProfile {
  hasNegation: boolean;
  /** Stem vị ngữ trong phạm vi phủ định (tới biên mệnh đề, trần 15 từ). */
  negatedPredicates: Set<string>;
  /** Mọi stem nội dung trong phạm vi phủ định. */
  negatedTerms: Set<string>;
}

function polarityOf(text: string): PolarityProfile {
  const words = rawWords(text);
  const negatedPredicates = new Set<string>();
  const negatedTerms = new Set<string>();
  let hasNegation = false;
  // Phu dinh kep (v8, muc E): cue thuong ngay truoc cue cau truc
  // ("not failing to reduce", "never fails to reduce", "not unable to
  // reduce", "khong ngung giam") huy nhau — menh de theo sau la khang
  // dinh, khong chan oan excerpt ung ho dung.
  const cancelled = new Set<number>();
  words.forEach((w, i) => {
    if (!NEGATION_CUES.has(w)) return;
    for (let j = i + 1; j <= Math.min(i + 2, words.length - 1); j++) {
      if (words[j] === "," || words[j] === ";" || CLAUSE_BOUNDARY_WORDS.has(words[j])) break;
      if (STRUCTURAL_NEGATION.test(words[j])) {
        cancelled.add(i);
        cancelled.add(j);
        break;
      }
    }
  });
  words.forEach((w, i) => {
    if (cancelled.has(i)) return;
    const structural = STRUCTURAL_NEGATION.test(w) || isDeclineToCue(words, i);
    if (!NEGATION_CUES.has(w) && !structural) return;
    if (w === "not" && words[i + 1] === "only") return; // "not only …" không phủ định mệnh đề
    hasNegation = true;
    // Pham vi theo bien menh de (v7+v8, muc C): quet toi dau phay/cham
    // phay hoac tu noi mo menh de moi, KHONG tran so tu — tran 15 tu cua
    // v7 lot khi khoang phu dinh-vi ngu dai hon ma khong co bien menh de.
    for (const next of words.slice(i + 1)) {
      if (next === "," || next === ";" || CLAUSE_BOUNDARY_WORDS.has(next)) break;
      if (next.length < 3 || STOP.has(next)) continue;
      negatedTerms.add(stemToken(next));
      if (isVerbToken(next) && !GENERIC_TERMS.has(next)) {
        negatedPredicates.add(stemToken(next));
      }
    }
  });
  // Phu dinh sau vi ngu (v8, muc C): "Reducing dollar holdings … is not
  // what most countries are doing" — vi ngu dung truoc copula+not bi phu
  // dinh du cue nam sau no. Chi danh dau vi ngu gan copula nhat trong
  // cung menh de de khong tran sang vi ngu khac.
  const COPULA = new Set(["is", "are", "was", "were", "be", "been", "being", "am"]);
  words.forEach((w, i) => {
    if (!COPULA.has(w)) return;
    if (words[i + 1] !== "not" && words[i + 1] !== "never") return;
    if (cancelled.has(i + 1)) return;
    for (let j = i - 1; j >= 0 && i - j <= 10; j--) {
      if (words[j] === "," || words[j] === ";" || CLAUSE_BOUNDARY_WORDS.has(words[j])) break;
      if (isVerbToken(words[j]) && !GENERIC_TERMS.has(words[j])) {
        hasNegation = true;
        negatedPredicates.add(stemToken(words[j]));
        negatedTerms.add(stemToken(words[j]));
        break;
      }
    }
  });
  return { hasNegation, negatedPredicates, negatedTerms };
}

/**
 * Cổng cực tính (v6, QA Paul vòng 5): excerpt bỏ "not" không được
 * corroborate mệnh đề ngược. Lệch cực tính khi vị ngữ chung bị phủ định
 * ở đúng một phía, hoặc một phía có phủ định chạm thuật ngữ chung còn
 * phía kia không có phủ định nào.
 */
function polarityMismatch(
  claimPol: PolarityProfile,
  excerptPol: PolarityProfile,
  shared: string[]
): boolean {
  const sharedSet = new Set(shared);
  for (const stem of sharedSet) {
    if (claimPol.negatedPredicates.has(stem) !== excerptPol.negatedPredicates.has(stem)) {
      return true;
    }
  }
  if (claimPol.hasNegation !== excerptPol.hasNegation) {
    // Chỉ stem vị ngữ/chiều bị phủ định mới tính lệch cực tính (v7): phủ
    // định chạm danh từ chủ đề ("not dollar sales, rose …") không chặn oan
    // excerpt ủng hộ đúng mệnh đề.
    const negated = claimPol.hasNegation
      ? claimPol.negatedPredicates
      : excerptPol.negatedPredicates;
    if (shared.some((t) => negated.has(t))) return true;
  }
  return false;
}

function crossCheckClaims(
  claims: GeneralResearchClaim[],
  sources: GeneralResearchSource[]
): GeneralResearchClaim[] {
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  return claims.map((claim) => {
    const primary = claim.evidenceSourceIds[0] ? byId.get(claim.evidenceSourceIds[0]) : undefined;
    const claimTerms = contentTerms(claim.text);
    const verbStems = claimVerbStems(claim.text);
    const claimPol = polarityOf(claim.text);
    const claimDirs = directionsIn(claim.text);
    const corroboration: GeneralClaimCorroboration[] = [];
    const conflicts: GeneralClaimConflict[] = [];
    for (const other of sources) {
      if (primary && other.sourceId === primary.sourceId) continue;
      if (primary?.doi && other.doi && primary.doi === other.doi) continue;
      let best: GeneralClaimCorroboration | null = null;
      const bestConflictByReason = new Map<GeneralClaimConflict["reason"], GeneralClaimConflict>();
      const recordConflict = (
        reason: GeneralClaimConflict["reason"],
        sentence: string,
        overlapRatio: number,
        shared: string[],
        sentNumbers: string[]
      ) => {
        const prev = bestConflictByReason.get(reason);
        if (prev && prev.overlapRatio >= overlapRatio) return;
        bestConflictByReason.set(reason, {
          sourceId: other.sourceId,
          provider: other.provider,
          doi: other.doi,
          url: other.url,
          excerpt: sentence,
          reason,
          claimNumbers: [...claim.numericValues],
          excerptNumbers: [...new Set(sentNumbers)],
          overlapRatio: Number(overlapRatio.toFixed(3)),
          sharedTerms: [...shared].sort(),
          sourceQuality: other.quality,
          workType: other.workType,
        });
      };
      for (const sentence of excerptSentences(other.abstract)) {
        const sentTerms = contentTerms(sentence);
        const shared = [...claimTerms].filter((t) => sentTerms.has(t));
        const overlapRatio = claimTerms.size ? shared.length / claimTerms.size : 0;
        const sentNumbers = numbersIn(sentence);
        const allNumbersPresent =
          claim.numericValues.length === 0 ||
          claim.numericValues.every((n) => sentNumbers.includes(n));
        // Cùng mệnh đề chứ không chỉ cùng danh từ chủ đề: excerpt phải chia
        // sẻ thuật ngữ vị ngữ của claim (vd reducing/reduced). Claim không
        // có vị ngữ nhận diện được thì đòi overlap cao hơn hẳn. V6 (QA Paul
        // vòng 5): claim SỐ LIỆU cũng qua cổng vị ngữ như claim thường —
        // bỏ sharesPredicate=true mặc định, đủ số nhưng chiều ngược
        // (rose/fell cùng 863) không còn qua.
        const sharesPredicate =
          verbStems.size > 0
            ? shared.some((t) => verbStems.has(t))
            : overlapRatio >= 0.5;
        const overlapOk =
          (shared.length >= 4 && overlapRatio >= 0.3) ||
          (shared.length >= 3 && overlapRatio >= 0.5);
        // Cổng cực tính + chiều (v6): mệnh đề ngược không corroborate,
        // và được ghi là bằng chứng mâu thuẫn thay vì bị bỏ qua lặng lẽ.
        const polMismatch = polarityMismatch(claimPol, polarityOf(sentence), shared);
        const sentDirs = directionsIn(sentence);
        const dirMismatch =
          claimDirs.size > 0 &&
          sentDirs.size > 0 &&
          ![...claimDirs].some((d) => sentDirs.has(d));
        // Fail-closed chieu (v8, muc D): claim co chieu ma excerpt khong
        // co chieu nhan dien duoc thi KHONG corroborate — dong tu chieu
        // ngoai lexicon (slumped/skyrocketed truoc v8) tung lot nho vi ngu
        // phu "accumulated" ganh cong. Chi ap dung khi claim co chieu;
        // claim khong chieu giu nguyen. Khong ghi conflict: cong khong
        // biet excerpt nguoc hay xuoi, chi tu choi tinh ung ho.
        const dirFailClosed = claimDirs.size > 0 && sentDirs.size === 0;
        const supports =
          allNumbersPresent &&
          sharesPredicate &&
          overlapOk &&
          !polMismatch &&
          !dirMismatch &&
          !dirFailClosed;
        if (supports && (!best || overlapRatio > best.overlapRatio)) {
          best = {
            sourceId: other.sourceId,
            provider: other.provider,
            doi: other.doi,
            url: other.url,
            excerpt: sentence,
            overlapRatio: Number(overlapRatio.toFixed(3)),
            sharedTerms: [...shared].sort(),
            sourceQuality: other.quality,
            workType: other.workType,
          };
        }
        if (allNumbersPresent && sharesPredicate && overlapOk && polMismatch) {
          recordConflict("polarity_mismatch", sentence, overlapRatio, shared, sentNumbers);
        }
        if (allNumbersPresent && overlapOk && dirMismatch) {
          recordConflict("direction_mismatch", sentence, overlapRatio, shared, sentNumbers);
        }
        // Mâu thuẫn số liệu ở cấp câu: cùng mệnh đề (overlap cao) nhưng số khác.
        const unsharedClaim = claim.numericValues.filter((n) => !sentNumbers.includes(n));
        const unsharedSent = sentNumbers.filter((n) => !claim.numericValues.includes(n));
        if (
          claim.numericValues.length > 0 &&
          unsharedClaim.length > 0 &&
          unsharedSent.length > 0 &&
          overlapRatio >= 0.55
        ) {
          recordConflict("numeric_mismatch", sentence, overlapRatio, shared, sentNumbers);
        }
      }
      if (best) corroboration.push(best);
      conflicts.push(...bestConflictByReason.values());
    }
    const top = corroboration
      .sort((a, b) => b.overlapRatio - a.overlapRatio || b.sourceQuality - a.sourceQuality)
      .slice(0, 2);
    const topConflicts = conflicts
      .sort((a, b) => b.overlapRatio - a.overlapRatio || b.sourceQuality - a.sourceQuality)
      .slice(0, 3);
    // V6: conflicting ghi SONG SONG với corroboration, không bị nuốt.
    // Claim vừa có ủng hộ vừa có mâu thuẫn là claim tranh chấp:
    // support="conflicting" (loại khỏi xương sống, kéo confidence xuống)
    // nhưng corroboration[] vẫn giữ nguyên để QA thấy cả hai phía.
    if (topConflicts.length > 0) {
      return {
        ...claim,
        support: "conflicting" as const,
        evidenceSourceIds: [...new Set([...claim.evidenceSourceIds, ...top.map((c) => c.sourceId)])],
        ...(top.length ? { corroboration: top } : {}),
        conflicts: topConflicts,
        confidence: clamp01(claim.confidence * 0.4),
      };
    }
    if (top.length > 0) {
      return {
        ...claim,
        support: "corroborated" as const,
        evidenceSourceIds: [...new Set([...claim.evidenceSourceIds, ...top.map((c) => c.sourceId)])],
        corroboration: top,
        // Preprint/nguồn chất lượng thấp cho boost nhỏ hơn, không ngang journal.
        confidence: clamp01(claim.confidence + 0.15 * Math.max(...top.map((c) => c.sourceQuality))),
      };
    }
    return { ...claim, support: claim.support === "corroborated" ? ("single_source" as const) : claim.support };
  });
}

function extractDeterministicClaims(
  topic: string,
  sources: GeneralResearchSource[]
): GeneralResearchClaim[] {
  const topicTokens = new Set(tokens(topic));
  const candidates: Array<{ claim: GeneralResearchClaim; score: number }> = [];
  for (const source of sources) {
    for (const sentence of sentencesOf(source.abstract)) {
      const sTokens = new Set(tokens(sentence));
      const overlap = [...topicTokens].filter((t) => sTokens.has(t)).length;
      const overlapRatio = topicTokens.size ? overlap / topicTokens.size : 0;
      if (overlapRatio < 0.25 && source.relevance < 0.4 && !/\d/.test(sentence)) continue;
      const score = overlapRatio * 0.6 + source.relevance * 0.2 + source.quality * 0.2;
      candidates.push({
        score,
        claim: {
          text: sentence,
          kind: claimKindOf(sentence),
          evidenceSourceIds: [source.sourceId],
          support: "single_source",
          confidence: clamp01(0.35 + 0.35 * source.quality + 0.2 * source.relevance),
          numericValues: [...new Set(numbersIn(sentence))],
        },
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const out: GeneralResearchClaim[] = [];
  const seen = new Set<string>();
  for (const { claim } of candidates) {
    const key = foldText(claim.text).slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(claim);
    if (out.length >= 6) break;
  }
  return out;
}

/**
 * LLM chỉ diễn đạt lại claim từ nguồn đã truy xuất. Validator: sourceId phải
 * tồn tại, mọi số trong claim phải xuất hiện trong abstract nguồn trích.
 * Không đạt → bỏ claim đó. Trả null khi LLM không khả dụng.
 */
async function synthesizeClaimsWithLlm(
  topic: string,
  sources: GeneralResearchSource[],
  synthesize: (prompt: string) => Promise<string | null>
): Promise<GeneralResearchClaim[] | null> {
  const catalog = sources
    .slice(0, 6)
    .map((s) => `[${s.sourceId}] ${s.title} (${s.year ?? "n.d."})\n${s.abstract.slice(0, 900)}`)
    .join("\n\n");
  const prompt = [
    "Bạn là trợ lý nghiên cứu. Chỉ dùng các nguồn dưới đây, không dùng kiến thức ngoài.",
    `Chủ đề: ${topic}`,
    "Trả về JSON duy nhất: {\"claims\":[{\"text\":\"...\",\"kind\":\"definition|mechanism|quantity|causal|historical|comparison\",\"evidenceSourceIds\":[\"...\"]}]}",
    "Tối đa 4 claim, mỗi claim một ý, tiếng Việt dễ hiểu. Mọi số liệu phải có nguyên văn trong nguồn trích. Không bịa nguồn.",
    catalog,
  ].join("\n\n");
  let raw: string | null = null;
  try {
    raw = await synthesize(prompt);
  } catch {
    return null;
  }
  if (!raw) return null;
  const parsed = extractJson<{ claims?: Array<Record<string, unknown>> }>(raw);
  if (!parsed?.claims?.length) return null;
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  const out: GeneralResearchClaim[] = [];
  for (const item of parsed.claims.slice(0, 4)) {
    const text = typeof item.text === "string" ? item.text.trim() : "";
    const ids = Array.isArray(item.evidenceSourceIds)
      ? item.evidenceSourceIds.filter((x): x is string => typeof x === "string" && byId.has(x))
      : [];
    if (!text || text.length < 20 || ids.length === 0) continue;
    const nums = [...new Set(numbersIn(text))];
    const citedText = ids.map((id) => `${byId.get(id)!.title} ${byId.get(id)!.abstract}`).join(" ");
    const citedNumbers = numbersIn(citedText);
    if (nums.some((n) => !citedNumbers.includes(n))) continue;
    const kindRaw = typeof item.kind === "string" ? item.kind : "mechanism";
    const kind = (["definition", "mechanism", "quantity", "causal", "historical", "comparison"].includes(kindRaw)
      ? kindRaw
      : "mechanism") as GeneralResearchClaim["kind"];
    const bestQuality = Math.max(...ids.map((id) => byId.get(id)!.quality));
    const bestRelevance = Math.max(...ids.map((id) => byId.get(id)!.relevance));
    out.push({
      text,
      kind: nums.length ? "quantity" : kind,
      evidenceSourceIds: ids,
      support: "single_source", // corroborated chỉ do crossCheck excerpt cùng-claim quyết định (v5)
      confidence: clamp01(0.35 + 0.35 * bestQuality + 0.2 * bestRelevance),
      numericValues: nums,
    });
  }
  return out.length ? out : null;
}

function abstractFromInvertedIndex(index: Record<string, number[]> | null | undefined): string {
  if (!index) return "";
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const pos of positions) words.push([pos, word]);
  }
  return words.sort((a, b) => a[0] - b[0]).map(([, w]) => w).join(" ");
}

async function fetchJson(url: string, timeoutMs = 12_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "MathBits-EducationCreator/1.0 (research; polite pool)",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const doi = raw.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase();
  return doi || null;
}

export function createOpenAlexFetcher(env: NodeJS.ProcessEnv = process.env): GeneralSourceFetcher {
  return {
    provider: "openalex",
    async fetchSources(query, limit) {
      const mailto = (env.RESEARCH_CONTACT_EMAIL || "").trim();
      const params = new URLSearchParams({
        search: query,
        "per-page": String(Math.min(10, Math.max(1, limit))),
        select: "id,title,doi,publication_year,type,cited_by_count,authorships,primary_location,abstract_inverted_index",
      });
      if (mailto) params.set("mailto", mailto);
      const data = (await fetchJson(`https://api.openalex.org/works?${params}`)) as {
        results?: Array<Record<string, any>>;
      };
      const now = new Date().toISOString();
      return (data.results ?? []).map((w, i) => {
        const title = String(w.title ?? "").trim();
        const abstract = abstractFromInvertedIndex(w.abstract_inverted_index);
        const doi = normalizeDoi(w.doi);
        const source: GeneralResearchSource = {
          sourceId: `openalex:${String(w.id ?? i).split("/").pop()}`,
          provider: "openalex",
          title,
          doi,
          url: doi ? `https://doi.org/${doi}` : (typeof w.id === "string" ? w.id : null),
          year: typeof w.publication_year === "number" ? w.publication_year : null,
          authors: Array.isArray(w.authorships)
            ? w.authorships.slice(0, 4).map((a: any) => String(a?.author?.display_name ?? "")).filter(Boolean)
            : [],
          venue: w.primary_location?.source?.display_name ?? null,
          workType: String(w.type ?? "unknown"),
          citedByCount: typeof w.cited_by_count === "number" ? w.cited_by_count : null,
          abstract,
          relevance: 0,
          quality: 0,
          retrievedAt: now,
        };
        source.quality = qualityOf(source);
        return source;
      }).filter((s) => s.title);
    },
  };
}

export function createCrossrefFetcher(env: NodeJS.ProcessEnv = process.env): GeneralSourceFetcher {
  return {
    provider: "crossref",
    async fetchSources(query, limit) {
      const mailto = (env.RESEARCH_CONTACT_EMAIL || "").trim();
      const params = new URLSearchParams({
        "query.bibliographic": query,
        rows: String(Math.min(10, Math.max(1, limit))),
        select: "DOI,title,author,published,container-title,type,is-referenced-by-count,abstract,URL",
      });
      if (mailto) params.set("mailto", mailto);
      const data = (await fetchJson(`https://api.crossref.org/works?${params}`)) as {
        message?: { items?: Array<Record<string, any>> };
      };
      const now = new Date().toISOString();
      return (data.message?.items ?? []).map((w, i) => {
        const title = String(Array.isArray(w.title) ? w.title[0] ?? "" : w.title ?? "").trim();
        const abstract = String(w.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const doi = normalizeDoi(w.DOI);
        const year =
          w.published?.["date-parts"]?.[0]?.[0] ??
          w["published-print"]?.["date-parts"]?.[0]?.[0] ??
          w["published-online"]?.["date-parts"]?.[0]?.[0] ??
          null;
        const source: GeneralResearchSource = {
          sourceId: `crossref:${doi ?? i}`,
          provider: "crossref",
          title,
          doi,
          url: doi ? `https://doi.org/${doi}` : (typeof w.URL === "string" ? w.URL : null),
          year: typeof year === "number" ? year : null,
          authors: Array.isArray(w.author)
            ? w.author.slice(0, 4).map((a: any) => [a?.given, a?.family].filter(Boolean).join(" ")).filter(Boolean)
            : [],
          venue: Array.isArray(w["container-title"]) ? w["container-title"][0] ?? null : null,
          workType: String(w.type ?? "unknown"),
          citedByCount: typeof w["is-referenced-by-count"] === "number" ? w["is-referenced-by-count"] : null,
          abstract,
          relevance: 0,
          quality: 0,
          retrievedAt: now,
        };
        source.quality = qualityOf(source);
        return source;
      }).filter((s) => s.title);
    },
  };
}

/**
 * Europe PMC (API công khai, không cần key) — đưa vào production ở v5 theo
 * QA Paul vòng 4 (trước đây chỉ inject trong probe). Preprint (source PPR /
 * pubType preprint) được ghi workType="preprint" để quality thấp và QA thấy
 * trọng lượng nguồn khi corroboration dùng tới nó.
 */
export function createEuropePmcFetcher(env: NodeJS.ProcessEnv = process.env): GeneralSourceFetcher {
  void env;
  return {
    provider: "europepmc",
    async fetchSources(query, limit) {
      const params = new URLSearchParams({
        query,
        format: "json",
        pageSize: String(Math.min(10, Math.max(1, limit))),
        resultType: "core",
      });
      // Europe PMC đôi khi chậm >12s: timeout dài hơn + thử lại 1 lần.
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`;
      let data: { resultList?: { result?: Array<Record<string, any>> } };
      try {
        data = (await fetchJson(url, 20_000)) as typeof data;
      } catch {
        data = (await fetchJson(url, 20_000)) as typeof data;
      }
      const now = new Date().toISOString();
      return (data.resultList?.result ?? []).map((w, i) => {
        const title = String(w.title ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const abstract = String(w.abstractText ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const doi = normalizeDoi(typeof w.doi === "string" ? w.doi : null);
        const pubTypes: string[] = Array.isArray(w.pubTypeList?.pubType)
          ? w.pubTypeList.pubType.map(String)
          : [];
        const isPreprint =
          String(w.source ?? "").toUpperCase() === "PPR" ||
          pubTypes.some((t) => /preprint/i.test(t));
        const yearNum = Number(w.pubYear);
        const source: GeneralResearchSource = {
          sourceId: `europepmc:${String(w.id ?? i)}`,
          provider: "europepmc",
          title,
          doi,
          url: doi ? `https://doi.org/${doi}` : `https://europepmc.org/article/${w.source ?? "MED"}/${w.id ?? i}`,
          year: Number.isFinite(yearNum) && yearNum > 0 ? yearNum : null,
          authors: Array.isArray(w.authorList?.author)
            ? w.authorList.author.slice(0, 4).map((a: any) => String(a?.fullName ?? "")).filter(Boolean)
            : String(w.authorString ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4),
          venue: w.journalInfo?.journal?.title ?? (isPreprint ? "Preprints (Europe PMC PPR)" : null),
          workType: isPreprint ? "preprint" : (pubTypes[0] ?? "article"),
          citedByCount: typeof w.citedByCount === "number" ? w.citedByCount : null,
          abstract,
          relevance: 0,
          quality: 0,
          retrievedAt: now,
        };
        source.quality = qualityOf(source);
        return source;
      }).filter((s) => s.title);
    },
  };
}

export function defaultGeneralFetchers(env: NodeJS.ProcessEnv = process.env): GeneralSourceFetcher[] {
  if ((env.RESEARCH_LIVE || "").trim() === "0") return [];
  return [createOpenAlexFetcher(env), createCrossrefFetcher(env), createEuropePmcFetcher(env)];
}

/**
 * Chạy research general cho một chủ đề. Không bao giờ throw vì mạng/provider:
 * lỗi được ghi vào providersFailed và status phản ánh trung thực.
 */
export async function conductGeneralResearch(
  topic: string,
  options: GeneralResearchOptions = {}
): Promise<GeneralResearchResult> {
  const env = options.env ?? process.env;
  const now = options.now ?? new Date();
  const { domain, subdomain } = classifyGeneralDomain(topic);
  const queries = buildResearchQueries(topic);
  const fetchers = options.fetchers ?? defaultGeneralFetchers(env);
  const reasons: string[] = [];
  const providersConsulted: string[] = [];
  const providersFailed: string[] = [];

  if (fetchers.length === 0) {
    reasons.push("Research live đang tắt (RESEARCH_LIVE=0) và không có local corpus được cấp; không có nguồn để kiểm chứng.");
    return {
      schemaVersion: "general-research.v1",
      topic, domain, subdomain, queries,
      status: "unavailable", confidence: 0,
      sources: [], claims: [], primarySources: [],
      reasons, providersConsulted, providersFailed,
      llmAssisted: false, createdAt: now.toISOString(),
    };
  }

  const collected: GeneralResearchSource[] = [];
  for (const fetcher of fetchers) {
    providersConsulted.push(fetcher.provider);
    try {
      const found = await fetcher.fetchSources(queries[queries.length - 1]!, 6);
      found.forEach((s, idx) => {
        // Provider đã xếp hạng theo query; chủ đề tiếng Việt gặp nguồn tiếng
        // Anh thì token overlap thấp dù nguồn đúng — dùng rank floor thận
        // trọng thay vì lọc mất nguồn tốt.
        const rankFloor = s.abstract.trim().length >= 200 ? Math.max(0.25, 0.5 - idx * 0.04) : 0;
        s.relevance = Math.max(relevanceOf(topic, s.title, s.abstract), rankFloor);
        if (!s.quality) s.quality = qualityOf(s);
        collected.push(s);
      });
    } catch (e) {
      providersFailed.push(fetcher.provider);
      logger.warn("generalResearch provider failed", {
        provider: fetcher.provider,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  // Khử trùng lặp theo DOI, giữ bản relevance cao hơn; lọc nguồn lạc đề.
  const byKey = new Map<string, GeneralResearchSource>();
  for (const s of collected) {
    const key = s.doi ? `doi:${s.doi}` : s.sourceId;
    const prev = byKey.get(key);
    if (!prev || s.relevance > prev.relevance) byKey.set(key, s);
  }
  const sources = [...byKey.values()]
    .filter((s) => s.relevance >= 0.2 && s.abstract.trim().length >= 60)
    .sort((a, b) => b.relevance * 0.6 + b.quality * 0.4 - (a.relevance * 0.6 + a.quality * 0.4))
    .slice(0, 8);

  if (sources.length === 0) {
    reasons.push(
      providersFailed.length === fetchers.length
        ? "Mọi provider research đều lỗi/không tới được; không có nguồn kiểm chứng."
        : "Không tìm thấy nguồn đủ khớp chủ đề và có abstract để trích claim."
    );
    return {
      schemaVersion: "general-research.v1",
      topic, domain, subdomain, queries,
      status: providersFailed.length === fetchers.length ? "unavailable" : "insufficient",
      confidence: 0, sources: [], claims: [], primarySources: [],
      reasons, providersConsulted, providersFailed,
      llmAssisted: false, createdAt: now.toISOString(),
    };
  }

  let llmAssisted = false;
  let claims: GeneralResearchClaim[] | null = null;
  if (!options.disableLlm) {
    const synthesize =
      options.llmSynthesize ??
      (async (prompt: string) => {
        const r = await freeAgentChat(prompt, { label: "general-research", requireJson: true });
        return r?.content ?? null;
      });
    claims = await synthesizeClaimsWithLlm(topic, sources, synthesize);
    llmAssisted = Boolean(claims);
  }
  if (!claims) {
    claims = extractDeterministicClaims(topic, sources);
  } else if (claims.length < 2) {
    // LLM cho quá ít claim hợp lệ: bổ sung trích xuất xác định từ abstract,
    // vẫn qua cùng cổng đối chiếu chéo bên dưới.
    const seenText = new Set(claims.map((c) => foldText(c.text).slice(0, 80)));
    for (const extra of extractDeterministicClaims(topic, sources)) {
      if (!seenText.has(foldText(extra.text).slice(0, 80))) claims.push(extra);
      if (claims.length >= 4) break;
    }
  }
  claims = crossCheckClaims(claims, sources);

  const usable = claims.filter((c) => c.support === "corroborated" || c.support === "single_source");
  const corroborated = usable.filter((c) => c.support === "corroborated");
  const conflicting = claims.filter((c) => c.support === "conflicting");
  const independentSources = new Set(
    usable.flatMap((c) => c.evidenceSourceIds)
  ).size;
  const avgQuality = sources.reduce((sum, s) => sum + s.quality, 0) / sources.length;
  const avgRelevance = sources.reduce((sum, s) => sum + s.relevance, 0) / sources.length;
  const confidence = clamp01(
    0.3 * avgQuality +
      0.25 * avgRelevance +
      0.25 * (usable.length ? corroborated.length / usable.length : 0) +
      0.2 * Math.min(1, independentSources / 3) -
      0.15 * conflicting.length
  );

  let status: GeneralResearchStatus;
  if (conflicting.length > 0 && corroborated.length === 0) {
    status = "conflicting";
    reasons.push("Nguồn mâu thuẫn về số liệu cốt lõi và không có claim nào được đối chiếu chéo ủng hộ; không dựng video trên bằng chứng tranh chấp.");
  } else if (usable.length >= 2 && independentSources >= 2 && confidence >= 0.5) {
    status = "sufficient";
    reasons.push(
      `${usable.length} claim có nguồn (${corroborated.length} được đối chiếu chéo), ${independentSources} nguồn độc lập — đủ cho explainer_only.`
    );
  } else {
    status = "insufficient";
    reasons.push(
      `Bằng chứng chưa đủ: ${usable.length} claim dùng được, ${independentSources} nguồn độc lập, confidence ${confidence}. Cần tối thiểu 2 claim, 2 nguồn độc lập, confidence ≥0.5.`
    );
  }
  if (conflicting.length > 0 && status === "sufficient") {
    reasons.push(`${conflicting.length} claim mâu thuẫn đã bị loại khỏi xương sống.`);
  }
  const disputed = conflicting.filter((c) => (c.corroboration?.length ?? 0) > 0);
  if (disputed.length > 0) {
    reasons.push(
      `${disputed.length} claim vừa có excerpt ủng hộ vừa có bằng chứng mâu thuẫn (conflicts[] ghi song song, không bị nuốt) — xếp conflicting, không làm xương sống.`
    );
  }

  return {
    schemaVersion: "general-research.v1",
    topic, domain, subdomain, queries,
    status, confidence,
    sources,
    claims,
    primarySources: sources.slice(0, 3).map((s) => ({
      sourceId: s.sourceId, provider: s.provider, title: s.title,
      doi: s.doi, url: s.url, year: s.year,
    })),
    reasons, providersConsulted, providersFailed,
    llmAssisted, createdAt: now.toISOString(),
  };
}
