import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/analysis/experiments");
}

export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/analysis/experiments", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
