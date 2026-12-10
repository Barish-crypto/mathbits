import type { NextRequest } from "next/server";
import { proxyToBackend } from "./backend";

export interface CatchAllRouteContext {
  params: Promise<{ path?: string[] }>;
}

/**
 * Build a safe backend path from a fixed API prefix (e.g. "/api/creator-studio"),
 * Next.js catch-all path segments, and optional query string ("?a=1" or "a=1").
 * Throws on path-traversal segments ("." or "..").
 */
export function buildBackendProxyPath(
  prefix: string,
  segments: readonly string[] | undefined,
  search = ""
): string {
  const cleanPrefix = `/${prefix.replace(/^\/+|\/+$/g, "")}`;
  const safeSegments: string[] = [];
  for (const raw of segments ?? []) {
    const seg = String(raw);
    if (!seg) continue;
    if (seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\")) {
      throw new Error(`Invalid proxy path segment: ${seg}`);
    }
    safeSegments.push(encodeURIComponent(seg));
  }
  const suffix = safeSegments.length > 0 ? `/${safeSegments.join("/")}` : "";
  const normalizedQs = search
    ? search.startsWith("?")
      ? search
      : `?${search}`
    : "";
  return `${cleanPrefix}${suffix}${normalizedQs}`;
}

function pickForwardHeaders(req: NextRequest, includeJsonContentType: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers["Content-Type"] = req.headers.get("content-type") || "application/json";
  }
  const corr = req.headers.get("x-correlation-id");
  if (corr) headers["X-Correlation-Id"] = corr;
  const idemp = req.headers.get("idempotency-key");
  if (idemp) headers["Idempotency-Key"] = idemp;
  return headers;
}

/**
 * Factory for thin Next.js App Router BFF catch-all proxy routes
 * (`/api/<domain>/[...path]/route.ts`) that pass JSON requests 1-to-1
 * to the backend via `proxyToBackend` (preserving JWT auth, reminting,
 * LAN fallback, query strings, and correlation headers).
 */
export function createBackendProxyHandlers(prefix: string) {
  const handle = async (
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    req: NextRequest,
    context: CatchAllRouteContext
  ): Promise<Response> => {
    const resolved = await context.params;
    let target: string;
    try {
      target = buildBackendProxyPath(prefix, resolved?.path, req.nextUrl.search || "");
    } catch (err) {
      return new Response(
        JSON.stringify({
          error: err instanceof Error ? err.message : "Invalid path",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (method === "GET" || method === "DELETE") {
      const headers = pickForwardHeaders(req, false);
      return proxyToBackend(target, {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      });
    }

    let body: string | undefined;
    try {
      body = await req.text();
    } catch {
      body = undefined;
    }

    return proxyToBackend(target, {
      method,
      headers: pickForwardHeaders(req, true),
      body: body ?? "",
    });
  };

  return {
    GET: (req: NextRequest, ctx: CatchAllRouteContext) => handle("GET", req, ctx),
    POST: (req: NextRequest, ctx: CatchAllRouteContext) => handle("POST", req, ctx),
    PUT: (req: NextRequest, ctx: CatchAllRouteContext) => handle("PUT", req, ctx),
    PATCH: (req: NextRequest, ctx: CatchAllRouteContext) => handle("PATCH", req, ctx),
    DELETE: (req: NextRequest, ctx: CatchAllRouteContext) => handle("DELETE", req, ctx),
  };
}
