import { proxyToBackend } from "../../../../lib/backend";

export async function GET(request: Request) {
  const qs = new URL(request.url).searchParams.toString();
  return proxyToBackend(`/api/creator-studio/series${qs ? `?${qs}` : ""}`);
}

export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/creator-studio/series", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
