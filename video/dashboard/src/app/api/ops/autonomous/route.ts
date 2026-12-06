import { proxyToBackend } from "@/lib/backend";

/** Proxies GET /api/ops/autonomous — real-data ops dashboard snapshot. */
export async function GET() {
  return proxyToBackend("/api/ops/autonomous");
}
