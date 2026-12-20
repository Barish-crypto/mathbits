/**
 * Làn C (v3) — cổng phòng tái phát hai bệnh họ vacuum-fall:
 *
 * 1. Brief cũ còn "bi sắt": họ vacuum đã thống nhất vật nặng duy nhất là
 *    búa (thí nghiệm Apollo 15, hook curated "Búa hay lông rơi trước?"),
 *    nhưng brief dựng từ dữ liệu cũ vẫn mang "Bi sắt 10 kg hay lông vũ
 *    rơi trước?" trong learningObjective/misconceptions/claim, làm plan
 *    trộn búa (payoff/cover/element) với bi sắt (hook/caption). Brief
 *    như vậy phải bị chặn để dựng lại sạch, không render tiếp.
 * 2. Lộ đáp án trước payoff: hook/caption đăng/comment prompt (và
 *    endingChoice — bề mặt comment/loop cuối video) chứa mệnh đề đáp án
 *    "cùng lúc" / "chạm đất cùng lúc" / "B =" thì người xem biết kết quả
 *    trước mốc payoff, open loop chết. Câu hỏi sạch đã thống nhất là
 *    "Búa hay lông rơi trước?" / "Bạn đoán lông vũ hay búa chạm đất
 *    trước?" — không cần nhắc "cùng lúc" ở bề mặt trước payoff, kể cả
 *    dạng câu hỏi ("rơi cùng lúc?" vẫn gợi thẳng đáp án).
 *
 * Phạm vi chặt theo họ vacuum-fall (isVacuumFallRelevant dùng chung với
 * sceneGraph): chủ đề bi sắt thật ngoài họ này (con lắc bi sắt...) hay
 * "B =" của từ trường không bị chặn oan. Ngoại lệ duy nhất cho "cùng
 * lúc" là setup thả vật ("thả lông vũ và búa cùng lúc trong chân
 * không. Vật nào chạm đất trước?") — đó là điều kiện thí nghiệm, không
 * phải kết quả; mệnh đề chạm/rơi cùng lúc thì luôn là đáp án.
 *
 * Module thuần cấu trúc (không import designPlan/topicBrief) để cả
 * validateTopicBrief và validateDesignPlan nối vào mà không vòng lặp.
 */
import { isVacuumFallRelevant } from "./sceneGraph.js";

function fold(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d")
    .replace(/_/g, " ");
}

/** Vật nặng cũ của họ vacuum (dạng fold): bi sắt/thép, iron ball. */
const STALE_HEAVY_OBJECT =
  /\b(?:bi sat|bi thep|qua bi(?: sat| thep)?|vien bi(?: sat| thep)?|iron ball)\b/;

/**
 * Mệnh đề đáp án vacuum (dạng fold): chạm/tiếp đất cùng lúc/đồng thời,
 * rơi cùng lúc/đồng thời/cùng nhịp/song song/nhanh bằng nhau, gia tốc
 * bằng nhau. Luôn là lộ đáp án ở bề mặt trước payoff, kể cả khi có
 * "thả" ở phía trước câu.
 */
const ANSWER_PHRASES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  {
    pattern:
      /\bcham (?:mat )?dat cung (?:mot )?(?:luc|khoanh khac|tich tac)\b|\bcham cat cung (?:mot )?(?:luc|tich tac)\b/,
    label: "chạm đất cùng lúc",
  },
  {
    pattern: /\b(?:cham dat|tiep dat|roi) dong thoi\b|\bdong thoi (?:cham|tiep) dat\b/,
    label: "chạm đất đồng thời",
  },
  {
    pattern: /\broi cung (?:mot )?(?:luc|nhip)\b|\bcung luc cham\b/,
    label: "rơi cùng lúc",
  },
  { pattern: /\broi (?:song song|nhanh bang nhau|cung nhip)\b/, label: "rơi song song/cùng nhịp" },
  { pattern: /\bgia toc (?:bang nhau|cua hai vat bang nhau)\b/, label: "gia tốc bằng nhau" },
];

/** "cùng lúc" trần (dạng fold), xét ngoại lệ setup thả vật riêng. */
const BARE_SAME_TIME = /\bcung (?:mot )?(?:luc|khoanh khac|tich tac)\b/g;
/** Động từ setup ngay trước "cùng lúc": thả/buông/xuất phát cùng lúc. */
const SETUP_BEFORE_SAME_TIME =
  /\b(?:tha|buong|buong tay|xuat phat|bat dau roi)\b[^.!?]{0,30}$/;

/** "B =" định nghĩa đáp án đúng (dạng fold; "búa" fold thành "bua" nên không dính). */
const ANSWER_KEY_B = /(?:^|[^a-z0-9])b\s*=/;

export interface VacuumBriefLike {
  rawTopic?: string;
  normalizedTopic?: string;
  subdomain?: string;
  learningObjective?: string;
  coreIdea?: string;
  misconceptions?: string[];
  claims?: Array<{ text?: string; localizedText?: string }>;
}

function briefContext(brief: VacuumBriefLike): string {
  return [
    brief.rawTopic ?? "",
    brief.normalizedTopic ?? "",
    brief.subdomain ?? "",
    brief.learningObjective ?? "",
    brief.coreIdea ?? "",
    ...(brief.misconceptions ?? []),
    ...(brief.claims ?? []).flatMap((c) => [c.text ?? "", c.localizedText ?? ""]),
  ].join(" ");
}

/** Brief có thuộc họ vacuum-fall (vật nặng thống nhất là búa) không. */
export function isVacuumHammerFamilyBrief(brief: VacuumBriefLike): boolean {
  return isVacuumFallRelevant(fold(briefContext(brief)));
}

function staleObjectError(surface: string, text: string): string {
  return (
    `VACUUM_STALE_IRON_BALL: ${surface} chứa "bi sắt" ("${text.trim()}") — ` +
    `họ vacuum đã thống nhất vật nặng là búa (Apollo 15), dựng lại brief/hook ` +
    `bằng búa, không trộn bi sắt với búa trong cùng video`
  );
}

/**
 * Brief cũ chứa "bi sắt" trong trường chảy xuống plan (learningObjective,
 * coreIdea, misconceptions, claim). rawTopic/normalizedTopic là nguyên
 * văn người dùng hỏi và excludedConcepts/provenance là truy vết — không
 * quét, để brief sạch vẫn ghi được nguồn gốc chủ đề.
 */
export function vacuumBriefStaleObjectIssues(brief: VacuumBriefLike): string[] {
  if (!isVacuumHammerFamilyBrief(brief)) return [];
  const fields: Array<[string, string]> = [
    ["learningObjective", brief.learningObjective ?? ""],
    ["coreIdea", brief.coreIdea ?? ""],
    ...(brief.misconceptions ?? []).map(
      (text, i) => [`misconceptions[${i}]`, text] as [string, string]
    ),
    ...(brief.claims ?? []).flatMap((claim, i) => [
      [`claims[${i}].text`, claim.text ?? ""] as [string, string],
      [`claims[${i}].localizedText`, claim.localizedText ?? ""] as [string, string],
    ]),
  ];
  return fields
    .filter(([, text]) => STALE_HEAVY_OBJECT.test(fold(text)))
    .map(([surface, text]) => staleObjectError(surface, text));
}

export interface PrePayoffSurface {
  /** Tên bề mặt trong thông điệp lỗi: hook/captionPost/loopOrCommentPrompt/endingChoice. */
  label: string;
  text: string;
}

/**
 * Lộ đáp án/bi sắt cũ trên các bề mặt người xem thấy trước payoff
 * (caption đăng và comment prompt thấy ngay khi mở video, hook ở frame
 * đầu). Chỉ xét khi ngữ cảnh thuộc họ vacuum-fall; payoff text được
 * đưa vào ngữ cảnh nhận diện họ nhưng bản thân payoff không bị quét —
 * đáp án thuộc về payoff.
 */
export function vacuumPrePayoffLeakIssues(input: {
  contextText: string;
  surfaces: PrePayoffSurface[];
}): string[] {
  if (!isVacuumFallRelevant(fold(input.contextText))) return [];
  const issues: string[] = [];
  for (const surface of input.surfaces) {
    const text = String(surface.text || "");
    if (!text.trim()) continue;
    const folded = fold(text);
    if (STALE_HEAVY_OBJECT.test(folded)) {
      issues.push(staleObjectError(surface.label, text));
    }
    if (ANSWER_KEY_B.test(folded)) {
      issues.push(
        `ANSWER_LEAK_BEFORE_PAYOFF: ${surface.label} chứa "B =" ("${text.trim()}") — ` +
          `không định nghĩa đáp án đúng ở hook/caption/comment trước payoff, ` +
          `chỉ hỏi "Búa hay lông rơi trước?" rồi để payoff trả lời`
      );
    }
    const phrase = ANSWER_PHRASES.find(({ pattern }) => pattern.test(folded));
    if (phrase) {
      issues.push(
        `ANSWER_LEAK_BEFORE_PAYOFF: ${surface.label} chứa "${phrase.label}" ` +
          `("${text.trim()}") — đáp án chỉ xuất hiện ở payoff, hook/caption/` +
          `comment trước payoff chỉ được hỏi vật nào chạm đất trước`
      );
      continue;
    }
    for (const match of folded.matchAll(BARE_SAME_TIME)) {
      const before = folded.slice(Math.max(0, match.index - 40), match.index);
      if (SETUP_BEFORE_SAME_TIME.test(before)) continue;
      issues.push(
        `ANSWER_LEAK_BEFORE_PAYOFF: ${surface.label} chứa "cùng lúc" ` +
          `("${text.trim()}") — đáp án chỉ xuất hiện ở payoff, hook/caption/` +
          `comment trước payoff chỉ được hỏi vật nào chạm đất trước ` +
          `(setup "thả ... cùng lúc" thì được)`
      );
      break;
    }
  }
  return issues;
}

export interface VacuumPlanLike {
  hook?: { text?: string };
  payoff?: { text?: string };
  captionPost?: { text?: string };
  loopOrCommentPrompt?: string;
  endingChoice?: { text?: string } | null;
}

/** Nối vào validateDesignPlan: quét hook/caption đăng/comment prompt/endingChoice. */
export function vacuumPlanSurfaceIssues(
  plan: VacuumPlanLike,
  brief: VacuumBriefLike
): string[] {
  return vacuumPrePayoffLeakIssues({
    contextText: `${briefContext(brief)} ${plan.payoff?.text ?? ""}`,
    surfaces: [
      { label: "hook", text: plan.hook?.text ?? "" },
      { label: "captionPost", text: plan.captionPost?.text ?? "" },
      { label: "loopOrCommentPrompt", text: plan.loopOrCommentPrompt ?? "" },
      { label: "endingChoice", text: plan.endingChoice?.text ?? "" },
    ],
  });
}
