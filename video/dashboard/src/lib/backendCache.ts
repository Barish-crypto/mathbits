/** Pure helpers for BACKEND_URL sticky-cache policy. */

/** Re-probe at least this often so LAN/Cursor port fights can heal. */
export const BACKEND_URL_CACHE_TTL_MS = 30_000;

export type BackendUrlCache = {
  url: string | null;
  cachedAtMs: number;
  probedOk: boolean;
};

export function emptyBackendUrlCache(): BackendUrlCache {
  return { url: null, cachedAtMs: 0, probedOk: false };
}

/** Only successful probes are sticky; failed primary must not poison the cache. */
export function shouldReuseCachedBackendUrl(
  cache: BackendUrlCache,
  nowMs: number,
  ttlMs = BACKEND_URL_CACHE_TTL_MS
): boolean {
  if (!cache.url || !cache.probedOk) return false;
  if (!Number.isFinite(cache.cachedAtMs) || cache.cachedAtMs <= 0) return false;
  if (!Number.isFinite(nowMs) || !Number.isFinite(ttlMs) || ttlMs < 0) return false;
  return nowMs - cache.cachedAtMs < ttlMs;
}

export function rememberBackendUrl(
  cache: BackendUrlCache,
  url: string,
  probedOk: boolean,
  nowMs: number
): BackendUrlCache {
  return {
    url,
    probedOk,
    cachedAtMs: probedOk ? nowMs : 0,
  };
}

export function clearBackendUrlCacheState(): BackendUrlCache {
  return emptyBackendUrlCache();
}
