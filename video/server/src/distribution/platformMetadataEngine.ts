/**
 * M28 PlatformMetadataEngine — derive per-platform copy from local creative/strategy inputs.
 * Never invent engagement. Soft length limits only (remote enforcement UNKNOWN).
 */
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import type { DistributionPlatformId, PlatformMetadata } from "./types.js";

export interface MetadataInput {
  topic?: string;
  title?: string;
  hook?: string;
  description?: string;
  hashtags?: string[];
  creativePackageId?: string;
  strategyPackageId?: string;
}

function cleanTag(raw: string): string | null {
  const t = String(raw || "")
    .replace(/^#/, "")
    .replace(/[^\p{L}\p{N}_]/gu, "")
    .slice(0, 40);
  return t ? t : null;
}

function deriveHashtags(input: MetadataInput, max: number): string[] {
  const fromInput = (input.hashtags || []).map(cleanTag).filter(Boolean) as string[];
  const topicWords = String(input.topic || "")
    .split(/\s+/)
    .map(cleanTag)
    .filter((t): t is string => t != null && t.length > 2);
  const merged = [...fromInput, ...topicWords, "shorts", "video"];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of merged) {
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export class PlatformMetadataEngine {
  buildForPlatform(platform: DistributionPlatformId, input: MetadataInput): PlatformMetadata {
    const cap = platformCapabilityRegistry.get(platform);
    const titleMax = cap?.titleMaxChars ?? 100;
    const descMax = cap?.descriptionMaxChars ?? 2000;
    const tagMax = cap?.hashtagMaxCount ?? 5;

    const baseTitle = String(input.title || input.hook || input.topic || "Untitled").trim();
    const baseDesc = String(
      input.description || input.hook || input.topic || ""
    ).trim();

    if (!baseTitle && !baseDesc) {
      return {
        platform,
        title: "Untitled",
        description: "",
        hashtags: [],
        truncated: false,
        sources: [],
        status: "INSUFFICIENT_EVIDENCE",
        spendCents: 0,
      };
    }

    const title =
      baseTitle.length > titleMax ? `${baseTitle.slice(0, Math.max(0, titleMax - 1))}…` : baseTitle;
    const description =
      baseDesc.length > descMax ? `${baseDesc.slice(0, Math.max(0, descMax - 1))}…` : baseDesc;
    const hashtags = deriveHashtags(input, tagMax);
    const sources: string[] = [];
    if (input.creativePackageId) sources.push(`creative:${input.creativePackageId}`);
    if (input.strategyPackageId) sources.push(`strategy:${input.strategyPackageId}`);
    if (input.topic) sources.push("topic");
    if (input.hook) sources.push("hook");

    return {
      platform,
      title,
      description,
      hashtags,
      truncated: title !== baseTitle || description !== baseDesc,
      sources,
      status: "DERIVED",
      spendCents: 0,
    };
  }

  buildAll(
    platforms: DistributionPlatformId[],
    input: MetadataInput
  ): PlatformMetadata[] {
    return platforms.map((p) => this.buildForPlatform(p, input));
  }
}

export const platformMetadataEngine = new PlatformMetadataEngine();
