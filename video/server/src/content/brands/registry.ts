/**
 * Brand pack registry — list / get for dashboard + API.
 */
import type { BrandHookStyle, ChannelBrandPack } from "./types.js";
import { XAM_NHUNG_CO_TAM, pickXamNicheTopic } from "./xamNhungCoTam.js";
import { SONG_NGAM_KINH_TE } from "./songNgamKinhTe.js";

const BRANDS: ChannelBrandPack[] = [XAM_NHUNG_CO_TAM, SONG_NGAM_KINH_TE];

export type BrandSummary = Pick<
  ChannelBrandPack,
  "id" | "displayName" | "language" | "tagline" | "visualStyleHint"
> & {
  nicheCount: number;
  hookCount: number;
  scriptTemplateCount: number;
};

export function listBrandPacks(): ChannelBrandPack[] {
  return [...BRANDS];
}

export function listBrandSummaries(): BrandSummary[] {
  return BRANDS.map((b) => ({
    id: b.id,
    displayName: b.displayName,
    language: b.language,
    tagline: b.tagline,
    visualStyleHint: b.visualStyleHint,
    nicheCount: b.niches.length,
    hookCount: b.hooks.length,
    scriptTemplateCount: b.scriptTemplates.length,
  }));
}

/** Sample topics, preferred niche first, then the rest of the brand. */
export function brandTopicCandidates(opts: {
  brandId?: string;
  nicheId?: string | null;
}): string[] {
  const brand = getBrandPack(opts.brandId || "xam-nhung-co-tam");
  if (!brand) return [];
  const nicheId = (opts.nicheId || "").trim();
  const preferred = nicheId
    ? brand.niches.find((n) => n.id === nicheId)?.sampleTopics ?? []
    : [];
  const rest = brand.niches
    .filter((n) => n.id !== nicheId)
    .flatMap((n) => n.sampleTopics);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const topic of [...preferred, ...rest]) {
    const t = (topic || "").trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export function getBrandPack(id: string): ChannelBrandPack | null {
  const key = (id || "").trim().toLowerCase();
  if (!key) return null;
  return BRANDS.find((b) => b.id === key) || null;
}

export function buildBrandStyleHint(opts: {
  brandId?: string;
  nicheId?: string;
  hookStyle?: string;
  scriptTemplateId?: string;
  fallback?: string;
}): string {
  const brand = opts.brandId ? getBrandPack(opts.brandId) : null;
  if (!brand) {
    return opts.fallback || "faceless vertical bright";
  }
  const parts = [brand.id, brand.visualStyleHint];
  if (opts.nicheId) parts.push(`niche:${opts.nicheId}`);
  if (opts.hookStyle) parts.push(`hook:${opts.hookStyle}`);
  if (opts.scriptTemplateId) parts.push(`template:${opts.scriptTemplateId}`);
  return parts.join(" ");
}

/** Resolve topic from niche sample bank when user left topic blank. */
export function resolveBrandTopic(opts: {
  brandId?: string;
  nicheId?: string;
  topic?: string;
  sampleIndex?: number;
}): string | null {
  const topic = (opts.topic || "").trim();
  if (topic) return topic;
  const brand = opts.brandId ? getBrandPack(opts.brandId) : null;
  if (!brand) return null;
  if (brand.id === "xam-nhung-co-tam") {
    if (opts.nicheId) {
      const niche = brand.niches.find((n) => n.id === opts.nicheId);
      if (niche?.sampleTopics?.length) {
        const raw = opts.sampleIndex;
        const i =
          typeof raw === "number" && Number.isFinite(raw)
            ? ((Math.trunc(raw) % niche.sampleTopics.length) + niche.sampleTopics.length) %
              niche.sampleTopics.length
            : 0;
        return niche.sampleTopics[i]!;
      }
    }
    const raw = opts.sampleIndex;
    return pickXamNicheTopic(typeof raw === "number" && Number.isFinite(raw) ? raw : 0);
  }
  const niche = opts.nicheId ? brand.niches.find((n) => n.id === opts.nicheId) : brand.niches[0];
  return niche?.sampleTopics?.[0] || null;
}

export function parseBrandHintTokens(styleHint?: string): {
  brandId: string | null;
  nicheId: string | null;
  hookStyle: BrandHookStyle | null;
  scriptTemplateId: string | null;
} {
  const h = styleHint || "";
  const niche = h.match(/niche:([a-z0-9_-]+)/i)?.[1] || null;
  const hook = h.match(/hook:([a-z0-9_]+)/i)?.[1] || null;
  const template = h.match(/template:([a-z0-9_-]+)/i)?.[1] || null;
  const brand =
    BRANDS.find(
      (b) =>
        h.toLowerCase().includes(b.id) ||
        h.toLowerCase().includes(b.displayName.toLowerCase())
    )?.id || null;
  const hookStyle = (["xam_mo", "doi_lap", "tu_thu", "cau_hoi", "list_nhanh"] as BrandHookStyle[]).includes(
    hook as BrandHookStyle
  )
    ? (hook as BrandHookStyle)
    : null;
  return {
    brandId: brand,
    nicheId: niche,
    hookStyle,
    scriptTemplateId: template,
  };
}
