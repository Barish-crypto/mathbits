import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/distribution/calendar");
}

export async function POST(req: Request) {
  const body = await req.text();
  return proxyToBackend("/api/distribution/calendar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
