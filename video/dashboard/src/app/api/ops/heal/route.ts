import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/heal — bounded SelfHealingEngine actions (label mocked). */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/heal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
