import { NextRequest } from "next/server";
import {
  ensureBackendToken,
  proxyBinaryToBackend,
  proxyToBackend,
  resolveBackendUrl,
} from "../../../../lib/backend";

export const dynamic = "force-dynamic";

function buildTargetPath(segments: string[], req: NextRequest): string {
  const safePath = segments.map((s) => encodeURIComponent(s)).join("/");
  const qs = req.nextUrl.search || "";
  return `/api/v1/${safePath}${qs}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const target = buildTargetPath(path, req);
  const last = path[path.length - 1] ?? "";

  // Stream binary media / artifact downloads without buffering large MP4s in memory
  if (last === "video" || last === "download") {
    const range = req.headers.get("range");
    return proxyBinaryToBackend(target, {
      method: "GET",
      headers: range ? { Range: range } : undefined,
    });
  }

  // Stream Server-Sent Events (/api/v1/events/stream) directly from backend with JWT auth
  if (path.length === 2 && path[0] === "events" && path[1] === "stream") {
    const base = await resolveBackendUrl();
    const token = await ensureBackendToken(base);
    const headers: Record<string, string> = { Accept: "text/event-stream" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const lastEventId = req.headers.get("last-event-id");
    if (lastEventId) headers["Last-Event-ID"] = lastEventId;

    try {
      const upstream = await fetch(`${base}${target}`, {
        method: "GET",
        headers,
        cache: "no-store",
        signal: req.signal,
      });
      if (!upstream.ok || !upstream.body) {
        const text = await upstream.text().catch(() => "");
        return new Response(text || JSON.stringify({ success: false, error: { code: "DEPENDENCY_UNAVAILABLE", message: "SSE stream unavailable" } }), {
          status: upstream.status || 502,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-API-Version": "v1",
        },
      });
    } catch (e) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "DEPENDENCY_UNAVAILABLE",
            message: e instanceof Error ? e.message : "SSE proxy error",
          },
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  const forwardHeaders: Record<string, string> = {};
  const corr = req.headers.get("x-correlation-id");
  if (corr) forwardHeaders["X-Correlation-Id"] = corr;
  const lastEvent = req.headers.get("last-event-id");
  if (lastEvent) forwardHeaders["Last-Event-ID"] = lastEvent;

  return proxyToBackend(target, {
    method: "GET",
    headers: Object.keys(forwardHeaders).length > 0 ? forwardHeaders : undefined,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const target = buildTargetPath(path, req);
  let body: string | undefined;
  try {
    body = await req.text();
  } catch {
    body = undefined;
  }
  const forwardHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const idemp = req.headers.get("idempotency-key");
  if (idemp) forwardHeaders["Idempotency-Key"] = idemp;
  const corr = req.headers.get("x-correlation-id");
  if (corr) forwardHeaders["X-Correlation-Id"] = corr;

  return proxyToBackend(target, {
    method: "POST",
    headers: forwardHeaders,
    body: body || "{}",
  });
}
