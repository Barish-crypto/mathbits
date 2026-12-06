import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/emergency-clear — clear emergency stop flag. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/emergency-clear", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
