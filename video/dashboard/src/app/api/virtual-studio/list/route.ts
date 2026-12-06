import { proxyToBackend } from "@/lib/backend";

/** Proxies GET /api/virtual-studio/outputs (folder named list — `outputs/` is gitignored). */
export async function GET() {
  return proxyToBackend("/api/virtual-studio/outputs");
}
