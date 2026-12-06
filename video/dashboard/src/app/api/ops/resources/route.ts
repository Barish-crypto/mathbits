import { proxyToBackend } from "@/lib/backend";

/** Proxies GET /api/ops/resources — real freemem/rss/disk (auth via BACKEND_API_TOKEN). */
export async function GET() {
  return proxyToBackend("/api/ops/resources");
}
