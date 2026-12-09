import { proxyToBackend } from "../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/v1", { method: "GET" });
}
