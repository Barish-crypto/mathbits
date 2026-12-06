import { proxyToBackend } from "@/lib/backend";

export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/content/plan", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
