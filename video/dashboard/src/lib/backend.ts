import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  authFailureNeedsRemint,
  isJwtExpiredOrStale,
} from "./backendAuth";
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
  return Array.from(new Set(ips));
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
  return Array.from(new Set(out));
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
export function resolveBackendToken(): string | undefined {
  return (
    process.env.BACKEND_API_TOKEN ||
    process.env.API_BEARER_TOKEN ||
    process.env.BOOTSTRAP_API_TOKEN ||
    undefined
  );
}

function persistBackendToken(token: string): void {
  process.env.BACKEND_API_TOKEN = token;
  const file =
    process.env.NIGHTLY_API_TOKEN_FILE?.trim() ||
    path.resolve(process.cwd(), "..", "server", "data", ".nightly_api_token");
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${token}\n`, "utf8");
  } catch {
    /* best-effort — env update alone unblocks the running FE */
  }
}

function clearStaleBackendTokenEnv(): void {
  delete process.env.BACKEND_API_TOKEN;
  delete process.env.API_BEARER_TOKEN;
  delete process.env.BOOTSTRAP_API_TOKEN;
}

let remintInFlight: Promise<string | undefined> | null = null;

/** Mint a fresh local demo JWT via POST /api/auth/token (no Authorization). */
export async function remintBackendToken(base: string): Promise<string | undefined> {
  if (!remintInFlight) {
    remintInFlight = (async () => {
      try {
        const res = await fetch(`${base.replace(/\/$/, "")}/api/auth/token`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: "user-1", role: "owner" }),
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return undefined;
        const data = (await res.json()) as { token?: unknown };
        if (typeof data.token !== "string" || data.token.length < 10) return undefined;
        persistBackendToken(data.token);
        return data.token;
      } catch {
        return undefined;
      } finally {
        remintInFlight = null;
      }
    })();
  }
  return remintInFlight;
}

/** Return a non-stale Bearer token; remint when JWT exp is past/near. */
export async function ensureBackendToken(base: string): Promise<string | undefined> {
  const current = resolveBackendToken();
  if (current && !isJwtExpiredOrStale(current)) return current;
  if (current) clearStaleBackendTokenEnv();
  return remintBackendToken(base);
}

function responseFromBackend(text: string, res: Response): Response {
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
}

async function fetchBackend(
  base: string,
  apiPath: string,
  init: RequestInit | undefined,
  token: string | undefined,
  allowRemintRetry: boolean
): Promise<Response> {
  const url = `${base}${apiPath}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  // Never forward a caller Authorization for remint; for normal calls attach our token.
  if (!headers.has("Authorization") && token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const text = await res.text();
  if (allowRemintRetry && authFailureNeedsRemint(res.status, text)) {
    clearStaleBackendTokenEnv();
    const fresh = await remintBackendToken(base);
    if (fresh && fresh !== token) {
      const retryHeaders = new Headers(init?.headers);
      if (init?.body && !retryHeaders.has("Content-Type")) {
        retryHeaders.set("Content-Type", "application/json");
      }
      retryHeaders.set("Authorization", `Bearer ${fresh}`);
      const retry = await fetch(url, { ...init, headers: retryHeaders, cache: "no-store" });
      return responseFromBackend(await retry.text(), retry);
    }
  }
  return responseFromBackend(text, res);
}

export async function proxyToBackend(
  apiPath: string,
  init?: RequestInit
): Promise<Response> {
  const base = await resolveBackendUrl();
  const token = await ensureBackendToken(base);

  try {
    return await fetchBackend(base, apiPath, init, token, true);
  } catch (e) {
    // Drop sticky cache and retry LAN if loopback failed hard (Cursor occupying :3000)
    clearBackendUrlCache();
    const primary = resolveConfiguredBackendUrl();
    if (/127\.0\.0\.1:3000|localhost:3000/i.test(base) || /127\.0\.0\.1:3000|localhost:3000/i.test(primary)) {
      for (const alt of lanBackendCandidates(primary)) {
        try {
          const altToken = await ensureBackendToken(alt);
          const res = await fetchBackend(alt, apiPath, init, altToken, true);
          cache = rememberBackendUrl(cache, alt, true, Date.now());
          return res;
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

/** Stream binary media/files from backend without UTF-8 text corruption. */
export async function proxyBinaryToBackend(
  apiPath: string,
  init?: RequestInit,
  overrideHeaders?: Record<string, string>
): Promise<Response> {
  const base = await resolveBackendUrl();
  const token = await ensureBackendToken(base);
  const url = `${base}${apiPath}`;

  const doFetch = async (authToken: string | undefined): Promise<Response> => {
    const headers = new Headers(init?.headers);
    if (!headers.has("Authorization") && authToken) {
      headers.set("Authorization", `Bearer ${authToken}`);
    }
    return fetch(url, { ...init, headers, cache: "no-store" });
  };

  try {
    let res = await doFetch(token);
    if (res.status === 401) {
      const errText = await res.text();
      if (authFailureNeedsRemint(res.status, errText)) {
        clearStaleBackendTokenEnv();
        const fresh = await remintBackendToken(base);
        if (fresh && fresh !== token) {
          res = await doFetch(fresh);
        }
      } else {
        return new Response(errText, {
          status: res.status,
          headers: { "Content-Type": res.headers.get("Content-Type") || "application/json" },
        });
      }
    }

    if (!res.ok) {
      const errText = await res.text();
      return new Response(errText || JSON.stringify({ error: "Binary asset unavailable" }), {
        status: res.status,
        headers: { "Content-Type": res.headers.get("Content-Type") || "application/json" },
      });
    }

    const outHeaders = new Headers();
    for (const h of [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
      "content-disposition",
      "cache-control",
    ]) {
      const v = res.headers.get(h);
      if (v) outHeaders.set(h, v);
    }
    if (!outHeaders.has("content-type")) {
      outHeaders.set("content-type", "application/octet-stream");
    }
    if (overrideHeaders) {
      for (const [k, v] of Object.entries(overrideHeaders)) {
        outHeaders.set(k, v);
      }
    }

    return new Response(res.body, {
      status: res.status,
      headers: outHeaders,
    });
  } catch (e) {
    return Response.json(
      { error: `Backend binary stream unreachable at ${base}: ${e instanceof Error ? e.message : String(e)}` },
      { status: 502 }
    );
  }
}

/** Sync export for callers that only need the configured string (e.g. video stream). */
export const BACKEND_URL = resolveConfiguredBackendUrl();
