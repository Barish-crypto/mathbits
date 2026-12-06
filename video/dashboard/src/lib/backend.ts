import os from "node:os";
import {
  clearBackendUrlCacheState,
  emptyBackendUrlCache,
  rememberBackendUrl,
  shouldReuseCachedBackendUrl,
  type BackendUrlCache,
} from "./backendCache";

const DEFAULT_BACKEND = "http://127.0.0.1:3000";

function resolveConfiguredBackendUrl(): string {
  return (process.env.BACKEND_URL || DEFAULT_BACKEND).replace(/\/$/, "");
}

function discoverLanIpv4(): string[] {
  const ips: string[] = [];
  const tip = process.env.LAN_IP?.trim();
  if (tip) ips.push(tip);
  try {
    const ifaces = os.networkInterfaces();
    for (const entries of Object.values(ifaces)) {
      for (const e of entries || []) {
        if (e.family !== "IPv4" || e.internal) continue;
        if (/^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(e.address)) {
          ips.push(e.address);
        }
      }
    }
  } catch {
    /* ignore */
  }
  return [...new Set(ips)];
}

/**
 * When Cursor (or another process) holds 127.0.0.1:3000, the real BE often
 * listens on 0.0.0.0:3000 and is reachable via LAN IP. MO-DASHBOARD.bat sets
 * BACKEND_URL accordingly; this fallback covers FE started without that env.
 */
function lanBackendCandidates(primary: string): string[] {
  const out: string[] = [];
  if (!/127\.0\.0\.1:3000|localhost:3000/i.test(primary)) return out;
  const lan = (process.env.BACKEND_LAN_URL || "").replace(/\/$/, "");
  if (lan) out.push(lan);
  for (const ip of discoverLanIpv4()) {
    out.push(`http://${ip}:3000`);
  }
  return [...new Set(out)];
}

let cache: BackendUrlCache = emptyBackendUrlCache();

async function probeBackend(base: string): Promise<boolean> {
  try {
    const res = await fetch(`${base}/health`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Test / ops helper — drop sticky URL so next resolve re-probes. */
export function clearBackendUrlCache(): void {
  cache = clearBackendUrlCacheState();
}

/** Resolve a reachable BACKEND_URL (loopback → LAN fallback). TTL cache; only OK probes stick. */
export async function resolveBackendUrl(): Promise<string> {
  const now = Date.now();
  if (shouldReuseCachedBackendUrl(cache, now) && cache.url) {
    return cache.url;
  }
  const primary = resolveConfiguredBackendUrl();
  if (await probeBackend(primary)) {
    cache = rememberBackendUrl(cache, primary, true, now);
    return primary;
  }
  for (const alt of lanBackendCandidates(primary)) {
    if (alt === primary) continue;
    if (await probeBackend(alt)) {
      cache = rememberBackendUrl(cache, alt, true, now);
      return alt;
    }
  }
  // Do NOT sticky-cache a failed primary — next call can discover LAN again.
  cache = rememberBackendUrl(cache, primary, false, now);
  return primary;
}

/** Prefer explicit token; falls back to bootstrap token file/env set by nightly restart. */
function resolveBackendToken(): string | undefined {
  return (
    process.env.BACKEND_API_TOKEN ||
    process.env.API_BEARER_TOKEN ||
    process.env.BOOTSTRAP_API_TOKEN ||
    undefined
  );
}

export async function proxyToBackend(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = await resolveBackendUrl();
  const url = `${base}${path}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = resolveBackendToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    const res = await fetch(url, { ...init, headers, cache: "no-store" });
    const text = await res.text();
    const contentType = res.headers.get("Content-Type") || "application/json; charset=utf-8";
    return new Response(text, {
      status: res.status,
      headers: {
        "Content-Type": /charset=/i.test(contentType)
          ? contentType
          : contentType.includes("json")
            ? "application/json; charset=utf-8"
            : contentType,
      },
    });
  } catch (e) {
    // Drop sticky cache and retry LAN if loopback failed hard (Cursor occupying :3000)
    clearBackendUrlCache();
    const primary = resolveConfiguredBackendUrl();
    if (/127\.0\.0\.1:3000|localhost:3000/i.test(base) || /127\.0\.0\.1:3000|localhost:3000/i.test(primary)) {
      for (const alt of lanBackendCandidates(primary)) {
        try {
          const retryUrl = `${alt}${path}`;
          const res = await fetch(retryUrl, { ...init, headers, cache: "no-store" });
          cache = rememberBackendUrl(cache, alt, true, Date.now());
          const text = await res.text();
          const contentType = res.headers.get("Content-Type") || "application/json; charset=utf-8";
          return new Response(text, {
            status: res.status,
            headers: {
              "Content-Type": /charset=/i.test(contentType)
                ? contentType
                : contentType.includes("json")
                  ? "application/json; charset=utf-8"
                  : contentType,
            },
          });
        } catch {
          /* try next */
        }
      }
    }
    const message = e instanceof Error ? e.message : String(e);
    const loopbackHint =
      /127\.0\.0\.1:3000|localhost:3000/i.test(primary)
        ? " If Cursor is holding 127.0.0.1:3000, set BACKEND_URL (or BACKEND_LAN_URL / LAN_IP) to the LAN IP — MO-DASHBOARD.bat does this automatically."
        : "";
    return Response.json(
      {
        error: `Backend unreachable at ${base}: ${message}.${loopbackHint}`,
        backend: base,
      },
      { status: 502 }
    );
  }
}

/** Sync export for callers that only need the configured string (e.g. video stream). */
export const BACKEND_URL = resolveConfiguredBackendUrl();
