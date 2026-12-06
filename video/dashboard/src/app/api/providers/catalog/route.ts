import { proxyToBackend } from "../../../../lib/backend";

/** Proxy provider catalog for smoke checklist + settings discoverability. */
export async function GET() {
  return proxyToBackend("/api/providers/catalog");
}
