import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/autopilot/policy");
}

export async function POST(req: Request) {
  const body = await req.text();
  return proxyToBackend("/api/autopilot/policy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
