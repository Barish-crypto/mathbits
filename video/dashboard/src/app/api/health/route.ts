import { proxyToBackend } from "@/lib/backend";

/** Proxies GET /health — version / commit / branch stamp for stale-BE detection. */
export async function GET() {
  return proxyToBackend("/health");
}
