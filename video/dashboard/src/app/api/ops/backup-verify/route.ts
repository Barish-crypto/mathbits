import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/ops/backup-verify — SQLite integrity_check gate. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/ops/backup-verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
