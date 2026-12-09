import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/m5/status", { method: "GET" });
}
