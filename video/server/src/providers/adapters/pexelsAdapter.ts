/**
 * Official Pexels Photos API adapter (free key).
 * Docs: https://www.pexels.com/api/ — no scraping.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { withRetryAndTimeout } from "../providerUtils.js";
import { getPexelsApiKey } from "../providerKeyFiles.js";
import type { AssetAttribution } from "../../visual/types.js";

export interface PexelsPhotoResult {
  localPath: string;
  provider: "pexels";
  attribution: AssetAttribution;
  photoId: string;
  width: number;
  height: number;
}

export function isPexelsConfigured(): boolean {
  return !!getPexelsApiKey();
}

export function pexelsDailySoftCap(): number {
  return positiveIntOr(process.env.PEXELS_DAILY_SOFT_CAP, 180);
}

export async function pexelsHealth(): Promise<{ ok: boolean; error?: string }> {
  const apiKey = getPexelsApiKey();
  if (!apiKey) return { ok: false, error: "PEXELS_API_KEY missing" };
  try {
    const res = await fetch("https://api.pexels.com/v1/search?query=nature&per_page=1", {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: `auth ${res.status}` };
    return { ok: res.ok || res.status === 429 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function pexelsSearchAndDownload(
  query: string,
  outPath: string,
  opts?: { orientation?: "portrait" | "landscape" | "square" }
): Promise<PexelsPhotoResult> {
  const apiKey = getPexelsApiKey();
  if (!apiKey) throw new Error("PEXELS_API_KEY not configured");
  const q = encodeURIComponent(query.slice(0, 80));
  const orientation = opts?.orientation || "portrait";
  const searchUrl = `https://api.pexels.com/v1/search?query=${q}&per_page=5&orientation=${orientation}`;

  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(searchUrl, {
        headers: { Authorization: apiKey },
        signal,
      });
      if (res.status === 429) throw new Error("Pexels HTTP 429 rate limit");
      if (!res.ok) throw new Error(`Pexels search HTTP ${res.status}`);
      const data = (await res.json()) as {
        photos?: Array<{
          id: number;
          width: number;
          height: number;
          url: string;
          photographer: string;
          photographer_url: string;
          src: { large2x?: string; large?: string; portrait?: string; original?: string };
        }>;
      };
      const photo = data.photos?.[0];
      if (!photo) throw new Error("Pexels empty results");
      const imgUrl =
        photo.src.portrait || photo.src.large2x || photo.src.large || photo.src.original;
      if (!imgUrl) throw new Error("Pexels missing image URL");

      const imgRes = await fetch(imgUrl, { signal });
      if (!imgRes.ok) throw new Error(`Pexels download HTTP ${imgRes.status}`);
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 1000) throw new Error("Pexels tiny payload");
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);

      const attribution: AssetAttribution = {
        provider: "pexels",
        author: photo.photographer,
        authorUrl: photo.photographer_url,
        sourceUrl: photo.url,
        license: "Pexels License (free to use)",
        licenseUrl: "https://www.pexels.com/license/",
        photoId: String(photo.id),
        fetchedAt: new Date().toISOString(),
      };

      logger.info("Pexels photo saved", { outPath, bytes: buf.length, id: photo.id });
      return {
        localPath: outPath,
        provider: "pexels" as const,
        attribution,
        photoId: String(photo.id),
        width: photo.width,
        height: photo.height,
      };
    },
    {
      retries: positiveIntOr(process.env.PEXELS_RETRIES, 1),
      timeoutMs: positiveIntOr(process.env.PEXELS_TIMEOUT_MS, 45_000),
      label: "pexels:search",
    }
  );
}
