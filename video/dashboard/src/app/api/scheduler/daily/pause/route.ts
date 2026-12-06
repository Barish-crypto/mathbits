import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/scheduler/daily/pause — extends existing scheduler (no competitor). */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/scheduler/daily/pause", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
