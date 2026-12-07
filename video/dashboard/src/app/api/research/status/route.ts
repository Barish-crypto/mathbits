import { proxyToBackend } from "@/lib/backend";

export async function GET() {
  return proxyToBackend("/api/research/status");
}
