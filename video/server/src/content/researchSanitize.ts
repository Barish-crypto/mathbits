/**
 * Keep research text voiceover-safe — strip writer meta / prompt leakage.
 */
const META_CUES =
  /\b(đưa 2[–-]3 mẹo|mỗi mẹo 1 hành động|kết bằng lời kêu gọi|tránh lý thuyết|tách thành 1 ý chính|1 bước làm ngay|give 2[–-]3 concrete tips|each one clear action|end with save\/follow|avoid long theory|one core idea and one (step|action)|json thuần|return pure json|voiceover script instructions)\b/i;

export function isMetaResearchText(text: string): boolean {
  return META_CUES.test(text || "");
}

/** Prefer claims; drop meta summary; never invent stats. */
export function researchForScripts(opts: {
  summary?: string;
  claims?: string[];
  topic: string;
  language: string;
}): string {
  const claims = (opts.claims || []).map((c) => c.trim()).filter((c) => c && !isMetaResearchText(c));
  if (claims.length) return claims.slice(0, 2).join(" ");

  const summary = (opts.summary || "").trim();
  if (summary && !isMetaResearchText(summary)) return summary.slice(0, 220);

  const vi = opts.language.toLowerCase().startsWith("vi");
  return vi
    ? `${opts.topic}: giữ một ý chính và một bước làm được ngay.`
    : `${opts.topic}: keep one core idea and one step you can try now.`;
}

/**
 * Short display label for hooks (avoid stuffing full long titles).
 * M15.1: prefer a noun-ish tail; never end on dangling fragments like "tiết".
 */
export function shortTopicLabel(topic: string, maxWords = 8): string {
  const cap =
    typeof maxWords === "number" && Number.isFinite(maxWords) && maxWords > 0
      ? Math.floor(maxWords)
      : 8;
  const words = (topic || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "chủ đề này";
  if (words.length <= cap) return words.join(" ");

  // Prefer leading brand/tool tokens when present (Cursor, ChatGPT, WASM…).
  // Skip regex/punctuation fragments (O(n, n)) and Vietnamese sentence starters
  // that only match /^[A-Z]/ because of capitalization.
  const leadProper = words.filter(
    (w) =>
      !/[()[\]{}.*+?^$|\\]/.test(w) &&
      (/^[A-Z]{2,}[A-Za-z0-9_-]*$/.test(w) ||
        /^[A-Z][a-z]+[A-Z]/.test(w) ||
        /^(ai|wasm|js|ts)$/i.test(w))
  );
  if (leadProper.length >= 2) return leadProper.slice(0, Math.min(cap, 5)).join(" ");

  let cut = words.slice(0, cap);
  // Drop dangling fragments that make hooks ungrammatical ("…tiết sai chỗ nào")
  const dangling = /^(tiết|giúp|cho|về|và|của|các|một|những|the|and|for|with)$/i;
  while (cut.length > 2 && dangling.test(cut[cut.length - 1])) cut = cut.slice(0, -1);
  return cut.join(" ");
}

export function upperFirst(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/**
 * Topic phrase for use inside a sentence: "Cách giữ laptop…" → "cách giữ laptop…".
 * Keeps names/acronyms ("Rule 24", "ChatGPT", "AI") whose casing carries meaning.
 */
export function midSentenceTopic(topic: string): string {
  const t = (topic || "").trim();
  const [first = "", second = ""] = t.split(/\s+/);
  const titleCase = /^\p{Lu}[\p{Ll}]+$/u.test(first);
  const followedByWord = /^[\p{Ll}]/u.test(second);
  return titleCase && followedByWord ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

/** Soft noun phrase for "bạn đang dùng X sai chỗ nào?" templates. */
export function hookTopicNoun(topic: string, maxWords = 5): string {
  const cap =
    typeof maxWords === "number" && Number.isFinite(maxWords) && maxWords > 0
      ? Math.floor(maxWords)
      : 5;
  const label = shortTopicLabel(topic, cap);
  // If still very long, keep first 4 words
  const words = label.split(/\s+/);
  return words.slice(0, Math.min(4, words.length)).join(" ");
}
