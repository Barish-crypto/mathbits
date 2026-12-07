import { proxyToBackend } from "../../../../lib/backend";

export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/production-qa/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
