import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/distribution/capabilities");
}
