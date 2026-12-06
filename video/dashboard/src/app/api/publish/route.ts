import { proxyToBackend } from "@/lib/backend";

/** Proxies POST /api/publish — free_only / dryRun never posts to TikTok. */
export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/publish", { method: "POST", body });
}
