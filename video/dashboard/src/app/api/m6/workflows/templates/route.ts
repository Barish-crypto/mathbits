import { proxyToBackend } from "../../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/m6/workflows/templates", { method: "GET" });
}
