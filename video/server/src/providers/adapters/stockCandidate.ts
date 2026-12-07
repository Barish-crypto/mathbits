/**
 * Stock search candidate (metadata only, nothing downloaded yet) shared by the
 * Pexels/Pixabay candidate search functions and shot-level asset resolution.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { withRetryAndTimeout } from "../providerUtils.js";

export type StockProvider = "pexels" | "pixabay";
export type StockOrientation = "portrait" | "landscape" | "square";

export interface StockCandidate {
  provider: StockProvider;
  photoId: string;
  /** Pexels `alt` (falls back to the photo-page slug); Pixabay `tags`. Never contains the author name. */
  metadataText: string;
  width: number;
  height: number;
  downloadUrl: string;
  sourceUrl: string;
  author: string;
  authorUrl: string;
  license: string;
  licenseUrl: string;
  /** Query that produced this candidate. */
  query?: string;
  /** 0-based position in the provider's result list. */
  rank?: number;
}

export interface StockSearchOptions {
  perPage?: number;
  orientation?: StockOrientation;
}

export function stockCandidateId(c: Pick<StockCandidate, "provider" | "photoId">): string {
  return `${c.provider}:${c.photoId}`;
}

export function clampPerPage(value: number | undefined, min: number, max: number, fallback = 15): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

/** Download only the chosen candidate. */
export async function downloadStockCandidate(
  c: Pick<StockCandidate, "provider" | "photoId" | "downloadUrl">,
  outPath: string
): Promise<{ localPath: string; bytes: number }> {
  if (!c.downloadUrl) throw new Error(`${c.provider}:${c.photoId} has no download URL`);
  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(c.downloadUrl, { signal });
      if (res.status === 429) throw new Error(`${c.provider} download HTTP 429 rate limit`);
      if (!res.ok) throw new Error(`${c.provider} download HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1000) throw new Error(`${c.provider} tiny payload`);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      logger.info("Stock candidate saved", { outPath, bytes: buf.length, id: `${c.provider}:${c.photoId}` });
      return { localPath: outPath, bytes: buf.length };
    },
    {
      retries: positiveIntOr(process.env.STOCK_DOWNLOAD_RETRIES, 1),
      timeoutMs: positiveIntOr(process.env.STOCK_DOWNLOAD_TIMEOUT_MS, 45_000),
      label: `${c.provider}:download`,
    }
  );
}
