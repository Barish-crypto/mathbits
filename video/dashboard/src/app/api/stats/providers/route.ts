import { proxyToBackend } from "../../../../lib/backend";

/** Alias of /api/providers/status for smoke checklist + discoverability. */
export async function GET() {
  return proxyToBackend("/api/stats/providers");
}
