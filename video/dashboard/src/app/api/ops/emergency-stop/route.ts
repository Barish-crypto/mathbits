import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/emergency-stop — owner/admin kill-switch. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/emergency-stop", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
