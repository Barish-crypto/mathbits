import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/pause — owner/admin global pause. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/pause", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
