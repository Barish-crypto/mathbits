/**
 * Official Pixabay API adapter (free key).
 * Docs: https://pixabay.com/api/docs/ — no scraping.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { withRetryAndTimeout, isUsableSecret } from "../providerUtils.js";
import type { AssetAttribution } from "../../visual/types.js";

export interface PixabayPhotoResult {
  localPath: string;
  provider: "pixabay";
  attribution: AssetAttribution;
  photoId: string;
  width: number;
  height: number;
}

export function isPixabayConfigured(): boolean {
  return isUsableSecret(process.env.PIXABAY_API_KEY);
}

export function pixabayDailySoftCap(): number {
  const n = Number(process.env.PIXABAY_DAILY_SOFT_CAP || 90);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 90;
}

export async function pixabayHealth(): Promise<{ ok: boolean; error?: string }> {
  if (!isPixabayConfigured()) return { ok: false, error: "PIXABAY_API_KEY missing" };
  try {
    const key = encodeURIComponent(process.env.PIXABAY_API_KEY!.trim());
    const res = await fetch(`https://pixabay.com/api/?key=${key}&q=nature&image_type=photo&per_page=3`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return { ok: false, error: `auth ${res.status}` };
    }
    return { ok: res.ok || res.status === 429 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function pixabaySearchAndDownload(
  query: string,
  outPath: string,
  opts?: { orientation?: "vertical" | "horizontal" | "all" }
): Promise<PixabayPhotoResult> {
  if (!isPixabayConfigured()) throw new Error("PIXABAY_API_KEY not configured");
  const key = encodeURIComponent(process.env.PIXABAY_API_KEY!.trim());
  const q = encodeURIComponent(query.slice(0, 80).replace(/\s+/g, "+"));
  const orientation = opts?.orientation || "vertical";
  const searchUrl = `https://pixabay.com/api/?key=${key}&q=${q}&image_type=photo&orientation=${orientation}&safesearch=true&per_page=5`;

  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(searchUrl, { signal });
      if (res.status === 429) throw new Error("Pixabay HTTP 429 rate limit");
      if (!res.ok) throw new Error(`Pixabay search HTTP ${res.status}`);
      const data = (await res.json()) as {
        hits?: Array<{
          id: number;
          pageURL: string;
          largeImageURL?: string;
          webformatURL?: string;
          imageWidth: number;
          imageHeight: number;
          user: string;
          user_id: number;
        }>;
      };
      const hit = data.hits?.[0];
      if (!hit) throw new Error("Pixabay empty results");
      const imgUrl = hit.largeImageURL || hit.webformatURL;
      if (!imgUrl) throw new Error("Pixabay missing image URL");

      const imgRes = await fetch(imgUrl, { signal });
      if (!imgRes.ok) throw new Error(`Pixabay download HTTP ${imgRes.status}`);
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 1000) throw new Error("Pixabay tiny payload");
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);

      const attribution: AssetAttribution = {
        provider: "pixabay",
        author: hit.user,
        authorUrl: `https://pixabay.com/users/${encodeURIComponent(hit.user)}-${hit.user_id}/`,
        sourceUrl: hit.pageURL,
        license: "Pixabay Content License",
        licenseUrl: "https://pixabay.com/service/license-summary/",
        photoId: String(hit.id),
        fetchedAt: new Date().toISOString(),
      };

      logger.info("Pixabay photo saved", { outPath, bytes: buf.length, id: hit.id });
      return {
        localPath: outPath,
        provider: "pixabay" as const,
        attribution,
        photoId: String(hit.id),
        width: hit.imageWidth,
        height: hit.imageHeight,
      };
    },
    {
      retries: Number(process.env.PIXABAY_RETRIES || 1),
      timeoutMs: Number(process.env.PIXABAY_TIMEOUT_MS || 45_000),
      label: "pixabay:search",
    }
  );
}
