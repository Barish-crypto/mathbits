import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/m45/jobs", { method: "GET" });
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/m45/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
