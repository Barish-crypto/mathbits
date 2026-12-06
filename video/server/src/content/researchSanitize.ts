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

/** Short display label for hooks (avoid stuffing full long titles). */
export function shortTopicLabel(topic: string, maxWords = 8): string {
  const words = (topic || "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return words.slice(0, maxWords).join(" ");
}
