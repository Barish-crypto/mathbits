import { BaseAgent } from "./base.js";
import { AgentContext, Metadata } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { classifyTopicDomain } from "./trendHunter.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { getSharedRevenueMode } from "../m811/revenueMode.js";

/** Append Revenue Mode funnel CTA (path 1) to Growth description when enabled. */
export function appendFunnelCtaToGrowthDescription(
  description: string,
  vi: boolean
): { description: string; extraTags: string[] } {
  try {
    const pack = getSharedRevenueMode().buildFunnelCaptionPack(vi ? "vi" : "en");
    if (!pack.enabled) return { description, extraTags: [] };
    const already = description.toLowerCase().includes("link in bio") || description.includes("link trong bio");
    const next = already
      ? description
      : truncateWordBoundary(`${description.trim()} ${pack.ctaLine}`.trim(), 280);
    return { description: next, extraTags: pack.hashtags };
  } catch {
    return { description, extraTags: [] };
  }
}

/** Viral STEM short formats that bias TikTok title/hashtag packaging. */
export type GrowthContentFormat = "explainer" | "myth_vs_fact" | "quiz_reveal" | "surprising_number";

export interface GrowthOptimizerInput {
  topic: string;
  script: string;
  platform: string;
  language?: string;
  /** Optional viral content format — biases fallback title + hashtag mix. */
  contentFormat?: GrowthContentFormat;
  /** M17.1 Prompt Intelligence growth/metadata craft hint. */
  promptHints?: { growthHint?: string };
}

/** Format-specific TikTok tags (Vietnamese-first) prepended before domain tags. */
export function viralFormatHashtags(format: GrowthContentFormat | undefined, vi: boolean): string[] {
  if (format === "myth_vs_fact") {
    return vi
      ? ["#LamTuongVsSuThat", "#SuThatNguoc", "#STEMViral", "#hocnhanh"]
      : ["#MythVsFact", "#ScienceMyth", "#STEMViral", "#learnontiktok"];
  }
  if (format === "quiz_reveal") {
    return vi
      ? ["#ThuThach2Giay", "#DoanDapAn", "#STEMViral", "#hocnhanh"]
      : ["#TwoSecondQuiz", "#QuizReveal", "#STEMViral", "#learnontiktok"];
  }
  if (format === "surprising_number") {
    return vi
      ? ["#MotConSo", "#STEMShock", "#STEMViral", "#hocnhanh"]
      : ["#ShockingNumber", "#STEMShock", "#STEMViral", "#learnontiktok"];
  }
  return [];
}

function isViralGrowthFormat(
  format: GrowthContentFormat | undefined
): format is "myth_vs_fact" | "quiz_reveal" | "surprising_number" {
  return format === "myth_vs_fact" || format === "quiz_reveal" || format === "surprising_number";
}

/** Punchy fallback title for viral formats (≤70 chars after truncate). */
export function buildViralFallbackTitle(topic: string, format: GrowthContentFormat | undefined, vi: boolean): string {
  const curated = findCuratedStemSpec(topic);
  const effectiveFormat = (format ?? curated?.contentFormat) as GrowthContentFormat | undefined;
  const hook = (curated?.hookNarration || curated?.viralHookLines?.[0] || "").trim();
  if (hook && isViralGrowthFormat(effectiveFormat)) {
    // Prefer the ≤2s curated hook as the TikTok title seed (truncate later).
    return hook;
  }
  if (effectiveFormat === "myth_vs_fact") {
    return vi
      ? `${topic}: lầm tưởng bị lật trong 90s`
      : `${topic}: myth busted in 90s`;
  }
  if (effectiveFormat === "quiz_reveal") {
    return vi
      ? `${topic}: thử thách 2 giây — đáp án bất ngờ`
      : `${topic}: 2-second quiz — surprising reveal`;
  }
  if (effectiveFormat === "surprising_number") {
    return vi
      ? `${topic}: một con số khiến bạn giật mình`
      : `${topic}: one number that shocks`;
  }
  return "";
}

/**
 * Prefer curated ≤2s hook as TikTok title when LLM title drifts off the hook.
 * Non-viral formats return the truncated LLM title (or empty).
 */
export function resolveViralGrowthTitle(
  topic: string,
  format: GrowthContentFormat | undefined,
  vi: boolean,
  llmTitle?: string
): string {
  const viralTitle = buildViralFallbackTitle(topic, format, vi);
  const llm = truncateWordBoundary(String(llmTitle || "").trim(), 70);
  if (!viralTitle) return llm;
  const hook = (findCuratedStemSpec(topic)?.hookNarration || "").trim();
  if (hook && llm && !llm.toLowerCase().includes(hook.toLowerCase().slice(0, 16))) {
    return truncateWordBoundary(viralTitle, 70);
  }
  return llm || truncateWordBoundary(viralTitle, 70);
}

/** Caption/description seed for viral formats — hook-first for post_ready + TikTok paste. */
export function buildViralFallbackDescription(
  topic: string,
  format: GrowthContentFormat | undefined,
  vi: boolean,
  scriptLead?: string
): string {
  const curated = findCuratedStemSpec(topic);
  const effectiveFormat = (format ?? curated?.contentFormat) as GrowthContentFormat | undefined;
  if (!isViralGrowthFormat(effectiveFormat)) return "";
  const hook = (curated?.hookNarration || curated?.viralHookLines?.[0] || "").trim();
  const curatedPunch = (curated?.viralHookLines?.[1] || "").trim();
  const defaultPunch =
    effectiveFormat === "myth_vs_fact"
      ? vi
        ? "Lật lầm tưởng STEM trong ≈ 18 giây."
        : "STEM myth busted in ≈ 90s."
      : effectiveFormat === "quiz_reveal"
        ? vi
          ? "Thử thách 2 giây — đáp án bất ngờ."
          : "2-second quiz — surprising reveal."
        : vi
          ? "Một con số khiến bạn nhìn STEM khác đi."
          : "One number that reframes STEM.";
  const punch =
    curatedPunch && curatedPunch.toLowerCase() !== hook.toLowerCase() ? curatedPunch : defaultPunch;
  const lead = hook || punch;
  const rawLead = String(scriptLead || "").replace(/\s+/g, " ").trim();
  // Drop RetentionEngine filler ("…: ba giây nữa…") and title echos that clutter TikTok captions.
  const scrubbedLead = rawLead
    .replace(/:[^.?!]*ba giây nữa bạn sẽ nhìn khác đi\.?/giu, "")
    .replace(/Save this to review[\s\S]*$/iu, "")
    .replace(/Lưu lại để ôn tập[\s\S]*$/iu, "")
    .replace(/\s+/g, " ")
    .trim();
  const tail =
    scrubbedLead &&
    !scrubbedLead.toLowerCase().startsWith(lead.toLowerCase().slice(0, Math.min(12, lead.length)))
      ? truncateWordBoundary(scrubbedLead, 120)
      : punch;
  if (tail && tail.toLowerCase() !== lead.toLowerCase()) {
    return truncateWordBoundary(`${lead} ${tail}`, 260);
  }
  return truncateWordBoundary(lead, 260);
}

/** Cover/thumbnail brief biased to viral format (single subject, high contrast, no text clutter). */
export function buildViralThumbnailConcept(
  topic: string,
  format: GrowthContentFormat | undefined,
  vi: boolean
): string {
  const curated = findCuratedStemSpec(topic);
  const effectiveFormat = (format ?? curated?.contentFormat) as GrowthContentFormat | undefined;
  const hook = (curated?.viralHookLines?.[0] || "").trim();
  if (effectiveFormat === "myth_vs_fact") {
    return vi
      ? `Cover 9:16 tương phản myth vs sự thật${hook ? ` — “${hook}”` : ""}; 1 chủ thể STEM, không chữ dày`
      : `9:16 myth-vs-fact contrast cover${hook ? ` — "${hook}"` : ""}; one STEM subject, minimal text`;
  }
  if (effectiveFormat === "quiz_reveal") {
    return vi
      ? `Cover 9:16 thử thách 2s${hook ? ` — “${hook}”` : ""}; khung hỏi đáp rõ, 1 chủ thể`
      : `9:16 2s-quiz cover${hook ? ` — "${hook}"` : ""}; clear question frame, one subject`;
  }
  if (effectiveFormat === "surprising_number") {
    return vi
      ? `Cover 9:16 hero số sốc${hook ? ` — “${hook}”` : ""}; số lớn nổi bật, nền tối tương phản`
      : `9:16 shocking-number hero cover${hook ? ` — "${hook}"` : ""}; big numeral, high contrast`;
  }
  return vi
    ? `Thumbnail trực quan, nổi bật chủ thể chính của ${topic}`
    : `Clean visual thumbnail highlighting the core mechanism of ${topic}`;
}

/** Prefer format-biased cover brief when LLM thumbnail is soft/generic. */
export function resolveViralThumbnailConcept(
  topic: string,
  format: GrowthContentFormat | undefined,
  vi: boolean,
  llmConcept?: string
): string {
  const effectiveFormat = (format ?? findCuratedStemSpec(topic)?.contentFormat) as
    | GrowthContentFormat
    | undefined;
  const viral = buildViralThumbnailConcept(topic, effectiveFormat, vi);
  const llm = String(llmConcept || "").trim();
  if (!isViralGrowthFormat(effectiveFormat)) return llm || viral;
  if (!llm) return viral;
  const looksViral = /9:16|myth|quiz|số sốc|shock|thử thách|sự thật|surprising|hook|vertical/i.test(llm);
  return looksViral ? llm : viral;
}

export interface GrowthOptimizerOutput {
  metadata: Metadata;
}

/** Sanitize and deduplicate hashtags (Unicode-safe, no punctuation/spaces, always #-prefixed). */
export function sanitizeHashtags(rawTags: string[], fallbackTags: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];

  for (const raw of [...rawTags, ...fallbackTags]) {
    const stripped = String(raw || "")
      .replace(/^#+/, "")
      .replace(/[^\p{L}\p{N}_]+/gu, "")
      .slice(0, 28);
    if (stripped.length < 2) continue;
    const tag = `#${stripped}`;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(tag);
    if (clean.length >= 6) break;
  }
  return clean;
}

/** Truncate text cleanly on a word boundary within maxLen. */
export function truncateWordBoundary(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  const cut = normalized.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace >= Math.floor(maxLen * 0.6) ? cut.slice(0, lastSpace) : cut).trim();
}

export class GrowthOptimizerAgent extends BaseAgent<GrowthOptimizerInput, GrowthOptimizerOutput> {
  name = "GrowthOptimizerAgent";
  version = "1.5.4";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(
    input: GrowthOptimizerInput,
    ctx: AgentContext
  ): Promise<GrowthOptimizerOutput> {
    const vi = (input.language || "vi").toLowerCase().startsWith("vi");
    const curated = findCuratedStemSpec(input.topic);
    const format = (input.contentFormat ??
      curated?.contentFormat ??
      "explainer") as GrowthContentFormat;
    const craft = input.promptHints?.growthHint
      ? `\nCraft guidance (sanitized): ${input.promptHints.growthHint.slice(0, 360)}`
      : "";
    const formatHint =
      format === "myth_vs_fact"
        ? vi
          ? "\nĐịnh dạng: myth_vs_fact — title mở bằng lầm tưởng bị lật; hashtag gồm #LamTuongVsSuThat."
          : "\nFormat: myth_vs_fact — open title with myth bust; include #MythVsFact."
        : format === "quiz_reveal"
          ? vi
            ? "\nĐịnh dạng: quiz_reveal — title dạng thử thách 2 giây + đáp án; hashtag gồm #ThuThach2Giay."
            : "\nFormat: quiz_reveal — title as 2s quiz + reveal; include #TwoSecondQuiz."
          : format === "surprising_number"
            ? vi
              ? "\nĐịnh dạng: surprising_number — title dẫn bằng con số sốc; hashtag gồm #MotConSo #STEMShock."
              : "\nFormat: surprising_number — lead title with the shocking number; include #ShockingNumber #STEMShock."
            : "";
    const prompt = vi
      ? `Metadata đăng ${input.platform} cho video về "${input.topic}".
Script: ${input.script.slice(0, 400)}${craft}${formatHint}
JSON thuần:
{"metadata":{"title":"≤70 ký tự, hấp dẫn","description":"1-2 câu","hashtags":["#tag1","#tag2","#tag3","#tag4","#tag5"],"thumbnailConcept":"mô tả thumbnail sáng, 1 chủ thể"}}
Hashtag mix: niche + broad. Không spam.`
      : `Write ${input.platform} metadata for a video about "${input.topic}".
Script: ${input.script.slice(0, 400)}${craft}${formatHint}
Pure JSON:
{"metadata":{"title":"≤70 chars, punchy","description":"1-2 sentences","hashtags":["#tag1","#tag2","#tag3","#tag4","#tag5"],"thumbnailConcept":"bright thumbnail, one subject"}}
Mix niche + broad tags. No spam.`;

    const fallbackTags = this.defaultTags(input.topic, vi, format);

    const live = await freeAgentChat(prompt, { label: "GrowthOptimizerAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ metadata?: Metadata } | Metadata>(live.content);
      const meta =
        parsed && "metadata" in (parsed as object)
          ? (parsed as { metadata: Metadata }).metadata
          : (parsed as Metadata | null);
      if (meta?.title && meta?.description) {
        ctx.logger("info", "GrowthOptimizerAgent used free LLM", { provider: live.provider });
        const llmDescription = truncateWordBoundary(String(meta.description), 260);
        const viralDescription = buildViralFallbackDescription(
          input.topic,
          format,
          vi,
          input.script
        );
        // Viral shorts: prefer hook-led caption when LLM drifts off the curated hook.
        const hook = (findCuratedStemSpec(input.topic)?.hookNarration || "").trim();
        const description =
          viralDescription && hook && !llmDescription.toLowerCase().includes(hook.toLowerCase().slice(0, 16))
            ? viralDescription
            : llmDescription;
        const withFunnel = appendFunnelCtaToGrowthDescription(description, vi);
        return {
          metadata: {
            title: resolveViralGrowthTitle(input.topic, format, vi, String(meta.title)),
            description: withFunnel.description,
            hashtags: sanitizeHashtags(
              [
                ...(Array.isArray(meta.hashtags) ? meta.hashtags.map(String) : []),
                ...withFunnel.extraTags,
              ],
              fallbackTags
            ),
            thumbnailConcept: resolveViralThumbnailConcept(
              input.topic,
              format,
              vi,
              String(meta.thumbnailConcept || "")
            ),
          },
        };
      }
    }

    const viralTitle = buildViralFallbackTitle(input.topic, format, vi);
    const domain = classifyTopicDomain(input.topic);
    const title = truncateWordBoundary(
      viralTitle ||
        (domain === "general"
          ? vi
            ? `${input.topic} — điểm cốt lõi cần biết`
            : `${input.topic} — key insight worth saving`
          : vi
            ? `${input.topic}: trực quan hóa trong 30s`
            : `${input.topic}: visual intuition in 30s`),
      70
    );
    const scriptLead = truncateWordBoundary(input.script, 140);
    const viralDescription = buildViralFallbackDescription(
      input.topic,
      format,
      vi,
      input.script
    );
    const baseDescription = viralDescription
      ? viralDescription
      : truncateWordBoundary(
          vi ? `${input.topic}. ${scriptLead}` : `${input.topic}. ${scriptLead}`,
          260
        );
    const withFunnel = appendFunnelCtaToGrowthDescription(baseDescription, vi);
    return {
      metadata: {
        title,
        description: withFunnel.description,
        hashtags: sanitizeHashtags([...fallbackTags, ...withFunnel.extraTags], fallbackTags),
        thumbnailConcept: buildViralThumbnailConcept(input.topic, format, vi),
      },
    };
  }

  private defaultTags(topic: string, vi: boolean, format: GrowthContentFormat = "explainer"): string[] {
    const domain = classifyTopicDomain(topic);
    const domainTags: Record<ReturnType<typeof classifyTopicDomain>, string[]> = {
      algorithm_cs: vi
        ? ["#thuattoan", "#laptrinh", "#khoahocmaytinh", "#hocnhanh"]
        : ["#algorithms", "#computerscience", "#coding", "#learnontiktok"],
      mathematics: vi
        ? ["#toanhoc", "#trucquanhoa", "#kienthuc", "#hocnhanh"]
        : ["#mathematics", "#mathvisual", "#stem", "#learnontiktok"],
      physics_astro: vi
        ? ["#vatly", "#khoahoc", "#vutru", "#hocnhanh"]
        : ["#physics", "#science", "#astronomy", "#learnontiktok"],
      biology: vi
        ? ["#sinhhoc", "#khoahoc", "#kienthuc", "#hocnhanh"]
        : ["#biology", "#science", "#stem", "#learnontiktok"],
      chemistry: vi
        ? ["#hoahoc", "#khoahoc", "#kienthuc", "#hocnhanh"]
        : ["#chemistry", "#science", "#stem", "#learnontiktok"],
      economics: vi
        ? ["#kinhte", "#taichinh", "#dola", "#hocnhanh"]
        : ["#economics", "#finance", "#dollar", "#learnontiktok"],
      general: vi
        ? ["#kienthuc", "#shorts", "#tiktokvietnam", "#hocnhanh"]
        : ["#tips", "#shorts", "#fyp", "#learnontiktok"],
    };

    const topicSlug = topic.replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 24) || "MathBits";
    const formatTags = viralFormatHashtags(format, vi);
    return sanitizeHashtags(
      [`#${topicSlug}`, ...formatTags, ...domainTags[domain], "#MathBits"],
      ["#MathBits", "#STEM", "#Education"]
    );
  }
}
