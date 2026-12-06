import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { withRetryAndTimeout } from "../providerUtils.js";

export interface PollinationsImageResult {
  localPath: string;
  url: string;
  provider: "pollinations";
  mode: "real";
}

export function getPollinationsBaseUrl(): string {
  return (process.env.POLLINATIONS_BASE_URL || "https://image.pollinations.ai").replace(/\/$/, "");
}

export async function pollinationsHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    const url = `${getPollinationsBaseUrl()}/prompt/ping?width=64&height=64&nologo=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    return { ok: res.ok };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function pollinationsGenerateImage(
  prompt: string,
  outPath: string,
  opts?: { width?: number; height?: number }
): Promise<PollinationsImageResult> {
  const widthRaw = opts?.width ?? 768;
  const heightRaw = opts?.height ?? 1344; // ~9:16
  const width =
    typeof widthRaw === "number" && Number.isFinite(widthRaw) && widthRaw > 0
      ? Math.floor(widthRaw)
      : 768;
  const height =
    typeof heightRaw === "number" && Number.isFinite(heightRaw) && heightRaw > 0
      ? Math.floor(heightRaw)
      : 1344;
  const encoded = encodeURIComponent(prompt.slice(0, 400));
  const url = `${getPollinationsBaseUrl()}/prompt/${encoded}?width=${width}&height=${height}&nologo=true`;

  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) throw new Error("Pollinations returned tiny payload");
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      logger.info("Pollinations image saved", { outPath, bytes: buf.length });
      return {
        localPath: outPath,
        url,
        provider: "pollinations" as const,
        mode: "real" as const,
      };
    },
    {
      retries: positiveIntOr(process.env.POLLINATIONS_RETRIES, 2),
      timeoutMs: positiveIntOr(process.env.POLLINATIONS_TIMEOUT_MS, 60_000),
      label: "pollinations:image",
    }
  );
}
