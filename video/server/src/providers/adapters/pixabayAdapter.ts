/**
 * Official Pixabay API adapter (free key).
 * Docs: https://pixabay.com/api/docs/ — no scraping.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { withRetryAndTimeout } from "../providerUtils.js";
import { getPixabayApiKey } from "../providerKeyFiles.js";
import type { AssetAttribution } from "../../visual/types.js";
import { clampPerPage, type StockCandidate, type StockSearchOptions } from "./stockCandidate.js";

export interface PixabayPhotoResult {
  localPath: string;
  provider: "pixabay";
  attribution: AssetAttribution;
  photoId: string;
  width: number;
  height: number;
}

export function isPixabayConfigured(): boolean {
  return !!getPixabayApiKey();
}

export function pixabayDailySoftCap(): number {
  return positiveIntOr(process.env.PIXABAY_DAILY_SOFT_CAP, 90);
}

export async function pixabayHealth(): Promise<{ ok: boolean; error?: string }> {
  const apiKey = getPixabayApiKey();
  if (!apiKey) return { ok: false, error: "PIXABAY_API_KEY missing" };
  try {
    const key = encodeURIComponent(apiKey);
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
  opts?: {
    orientation?: "vertical" | "horizontal" | "all";
    /** Prefer Nth hit for per-scene diversity (M15.1). */
    hitIndex?: number;
    excludeIds?: Set<string> | string[];
  }
): Promise<PixabayPhotoResult> {
  const apiKey = getPixabayApiKey();
  if (!apiKey) throw new Error("PIXABAY_API_KEY not configured");
  const key = encodeURIComponent(apiKey);
  const q = encodeURIComponent(query.slice(0, 80).replace(/\s+/g, " ").trim());
  const orientation = opts?.orientation || "vertical";
  const searchUrl = `https://pixabay.com/api/?key=${key}&q=${q}&image_type=photo&orientation=${orientation}&safesearch=true&per_page=10`;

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
      const exclude = new Set(
        [...(opts?.excludeIds || [])].map(String).filter(Boolean)
      );
      const hits = data.hits || [];
      const hitRaw = opts?.hitIndex ?? 0;
      const start = Math.max(
        0,
        typeof hitRaw === "number" && Number.isFinite(hitRaw) ? Math.floor(hitRaw) : 0
      );
      let hit =
        hits.slice(start).find((h) => !exclude.has(String(h.id))) ||
        hits.find((h) => !exclude.has(String(h.id))) ||
        hits[0];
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
      retries: positiveIntOr(process.env.PIXABAY_RETRIES, 1),
      timeoutMs: positiveIntOr(process.env.PIXABAY_TIMEOUT_MS, 45_000),
      label: "pixabay:search",
    }
  );
}

interface PixabayApiHit {
  id: number;
  pageURL: string;
  tags?: string;
  largeImageURL?: string;
  webformatURL?: string;
  imageWidth: number;
  imageHeight: number;
  user: string;
  user_id: number;
}

/** Map one Pixabay API hit to a metadata-only candidate (no download). */
export function pixabayHitToCandidate(hit: PixabayApiHit, query?: string, rank?: number): StockCandidate | null {
  const downloadUrl = hit?.largeImageURL || hit?.webformatURL;
  if (!hit || hit.id == null || !downloadUrl) return null;
  return {
    provider: "pixabay",
    photoId: String(hit.id),
    metadataText: String(hit.tags || "").replace(/\s+/g, " ").trim(),
    width: Number(hit.imageWidth) || 0,
    height: Number(hit.imageHeight) || 0,
    downloadUrl,
    sourceUrl: hit.pageURL,
    author: hit.user,
    authorUrl: `https://pixabay.com/users/${encodeURIComponent(hit.user)}-${hit.user_id}/`,
    license: "Pixabay Content License",
    licenseUrl: "https://pixabay.com/service/license-summary/",
    query,
    rank,
  };
}

const PIXABAY_ORIENTATION: Record<NonNullable<StockSearchOptions["orientation"]>, string> = {
  portrait: "vertical",
  landscape: "horizontal",
  square: "all",
};

/** Search Pixabay and return candidate metadata without downloading any image. */
export async function pixabaySearchCandidates(query: string, opts?: StockSearchOptions): Promise<StockCandidate[]> {
  const apiKey = getPixabayApiKey();
  if (!apiKey) throw new Error("PIXABAY_API_KEY not configured");
  const key = encodeURIComponent(apiKey);
  const q = encodeURIComponent(query.slice(0, 80).replace(/\s+/g, " ").trim());
  const orientation = PIXABAY_ORIENTATION[opts?.orientation || "portrait"] || "vertical";
  const perPage = clampPerPage(opts?.perPage, 3, 200);
  const searchUrl = `https://pixabay.com/api/?key=${key}&q=${q}&image_type=photo&orientation=${orientation}&safesearch=true&per_page=${perPage}`;
  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(searchUrl, { signal });
      if (res.status === 429) throw new Error("Pixabay HTTP 429 rate limit");
      if (!res.ok) throw new Error(`Pixabay search HTTP ${res.status}`);
      const data = (await res.json()) as { hits?: PixabayApiHit[] };
      const out: StockCandidate[] = [];
      (data.hits || []).forEach((h, i) => {
        const c = pixabayHitToCandidate(h, query, i);
        if (c) out.push(c);
      });
      return out;
    },
    {
      retries: positiveIntOr(process.env.PIXABAY_RETRIES, 1),
      timeoutMs: positiveIntOr(process.env.PIXABAY_TIMEOUT_MS, 45_000),
      label: "pixabay:candidates",
    }
  );
}
