import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/resume — owner/admin resume after pause. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/resume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
