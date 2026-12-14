/**
 * Bản địa hóa claim sourced tiếng Anh → tiếng Việt (lát cắt 6).
 *
 * Claim từ general research (OpenAlex/Crossref) là tiếng Anh; narration/
 * overlay/caption tiếng Việt không được đọc nguyên văn tiếng Anh, nhưng cũng
 * không được bịa bản dịch. Đường duy nhất: free LLM đã cấu hình
 * (freeAgentChat, không provider trả phí) dịch, validator xác định kiểm tra
 * số liệu và thuật ngữ khóa giữ nguyên. Không có LLM hoặc bản dịch không
 * qua validator → giữ nguyên văn, đánh dấu unlocalized trong brief/QA/
 * provenance để người xem biết video chưa bản địa hóa.
 */
import { extractJson, freeAgentChat } from "../agents/freeLlmAssist.js";
import type { TopicBrief, TopicBriefClaim } from "./topicBrief.js";

export interface ClaimLocalizationSummary {
  status: "not_needed" | "localized" | "partial" | "unlocalized";
  targetLanguage: string;
  method: "free_llm_validated" | "none";
  localizedClaimIds: string[];
  unlocalizedClaimIds: string[];
  notes: string[];
}

export type ClaimLocalizerFn = (
  claims: Array<{ claimId: string; text: string }>
) => Promise<Array<{ claimId: string; text: string }> | null>;

const EN_STOPWORDS = new Set([
  "the", "and", "of", "to", "in", "is", "are", "with", "for", "that", "this",
  "from", "by", "on", "as", "an", "be", "or", "it", "its", "than", "more",
]);
const VI_DIACRITICS = /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

export function looksEnglish(text: string): boolean {
  if (VI_DIACRITICS.test(text)) return false;
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length < 4) return false;
  const stop = words.filter((w) => EN_STOPWORDS.has(w)).length;
  return stop >= 2 && stop / words.length >= 0.08;
}

function numbersNormalized(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)*/g) ?? [])
    .map((n) => n.replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."))
    .sort();
}

/** Thuật ngữ khóa phải giữ nguyên: acronym, tên riêng viết hoa, đơn vị kèm số. */
export function keyTermsOf(text: string): string[] {
  const terms = new Set<string>();
  for (const m of text.match(/\b[A-Z]{2,}(?:-[A-Z0-9]+)?\b/g) ?? []) terms.add(m);
  for (const m of text.match(/(?<![.!?]\s|^)\b[A-Z][a-z]{2,}\b/g) ?? []) terms.add(m);
  for (const m of text.match(/\d+(?:[.,]\d+)?\s?(?:nm|µm|mm|cm|km|kg|g|mg|s|ms|hz|khz|mhz|ghz|%|°c|k|pa|j|w|v|a)\b/gi) ?? []) {
    terms.add(m.replace(/\s+/g, ""));
  }
  return [...terms];
}

export function validateLocalizedClaim(original: string, localized: string): string[] {
  const errors: string[] = [];
  const clean = localized.replace(/\s+/g, " ").trim();
  if (!clean) return ["bản dịch rỗng"];
  if (clean.length > original.length * 2.2 + 40) errors.push("bản dịch dài bất thường so với gốc");
  if (clean.length < Math.min(20, original.length * 0.3)) errors.push("bản dịch ngắn bất thường so với gốc");
  const a = numbersNormalized(original);
  const b = numbersNormalized(clean);
  if (a.join("|") !== b.join("|")) {
    errors.push(`số liệu thay đổi: gốc [${a.join(", ")}] vs dịch [${b.join(", ")}]`);
  }
  const folded = clean.toLowerCase().replace(/\s+/g, "");
  for (const term of keyTermsOf(original)) {
    if (!folded.includes(term.toLowerCase().replace(/\s+/g, ""))) {
      errors.push(`thuật ngữ khóa "${term}" không còn trong bản dịch`);
    }
  }
  if (!VI_DIACRITICS.test(clean) && looksEnglish(clean)) {
    errors.push("bản dịch vẫn là tiếng Anh");
  }
  return errors;
}

async function freeLlmLocalizer(
  claims: Array<{ claimId: string; text: string }>
): Promise<Array<{ claimId: string; text: string }> | null> {
  const prompt = [
    "Dịch các claim khoa học tiếng Anh sau sang tiếng Việt tự nhiên cho lời dẫn video ngắn.",
    "Quy tắc bắt buộc: giữ nguyên mọi con số, đơn vị, acronym và tên riêng; không thêm thông tin; không bỏ ý; mỗi claim dịch độc lập.",
    'Trả về JSON duy nhất: {"translations":[{"claimId":"...","text":"..."}]}',
    JSON.stringify(claims),
  ].join("\n");
  const r = await freeAgentChat(prompt, { label: "claim-localization", requireJson: true });
  if (!r) return null;
  const parsed = extractJson<{ translations?: Array<{ claimId: string; text: string }> }>(r.content);
  return Array.isArray(parsed?.translations) ? parsed.translations : null;
}

/**
 * Bản địa hóa claim sourced tiếng Anh trong brief (mutate bản sao, trả brief
 * mới + summary). Chỉ claim sourced mới dịch: claim executable/canonical đã
 * là tiếng Việt từ engine/rule nội bộ. Không LLM → unlocalized trung thực.
 */
export async function localizeSourcedClaims(
  brief: TopicBrief,
  opts?: { targetLanguage?: string; localizer?: ClaimLocalizerFn }
): Promise<{ brief: TopicBrief; summary: ClaimLocalizationSummary }> {
  const target = (opts?.targetLanguage ?? brief.language ?? "vi").toLowerCase();
  const candidates = brief.claims.filter(
    (c) => c.verifiability === "sourced" && looksEnglish(c.text) && !c.localizedText
  );
  if (!target.startsWith("vi") || candidates.length === 0) {
    return {
      brief,
      summary: {
        status: "not_needed",
        targetLanguage: target,
        method: "none",
        localizedClaimIds: [],
        unlocalizedClaimIds: [],
        notes: [target.startsWith("vi") ? "Không có claim sourced tiếng Anh cần bản địa hóa." : `Ngôn ngữ đích ${target}, không bản địa hóa sang tiếng Việt.`],
      },
    };
  }
  const localizer = opts?.localizer ?? freeLlmLocalizer;
  let translations: Array<{ claimId: string; text: string }> | null = null;
  try {
    translations = await localizer(candidates.map((c) => ({ claimId: c.claimId, text: c.text })));
  } catch {
    translations = null;
  }
  const byId = new Map((translations ?? []).map((t) => [t.claimId, t.text]));
  const localizedClaimIds: string[] = [];
  const unlocalizedClaimIds: string[] = [];
  const notes: string[] = [];
  const claims: TopicBriefClaim[] = brief.claims.map((claim) => {
    if (!candidates.some((c) => c.claimId === claim.claimId)) return claim;
    const translated = byId.get(claim.claimId);
    if (!translated) {
      unlocalizedClaimIds.push(claim.claimId);
      return claim;
    }
    const errors = validateLocalizedClaim(claim.text, translated);
    if (errors.length > 0) {
      unlocalizedClaimIds.push(claim.claimId);
      notes.push(`${claim.claimId}: bản dịch bị validator loại (${errors.join("; ")}), giữ nguyên văn.`);
      return claim;
    }
    localizedClaimIds.push(claim.claimId);
    return { ...claim, localizedText: translated.replace(/\s+/g, " ").trim() };
  });
  if (!translations) {
    notes.push("Free LLM chưa cấu hình/không trả lời: claim sourced giữ nguyên tiếng Anh, đánh dấu chưa bản địa hóa.");
  }
  const summary: ClaimLocalizationSummary = {
    status:
      localizedClaimIds.length === 0
        ? "unlocalized"
        : unlocalizedClaimIds.length === 0
          ? "localized"
          : "partial",
    targetLanguage: target,
    method: localizedClaimIds.length > 0 ? "free_llm_validated" : "none",
    localizedClaimIds,
    unlocalizedClaimIds,
    notes,
  };
  return { brief: { ...brief, claims, localization: summary }, summary };
}

/** Text hiển thị/đọc cho claim: bản địa hóa nếu có, không thì nguyên văn. */
export function claimDisplayText(claim: TopicBriefClaim): string {
  return claim.localizedText?.trim() || claim.text;
}
