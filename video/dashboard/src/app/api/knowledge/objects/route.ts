import { proxyToBackend } from "@/lib/backend";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.toString();
  return proxyToBackend(`/api/knowledge/objects${q ? `?${q}` : ""}`);
}
