import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get("jobId");
  const qs = jobId ? `?jobId=${encodeURIComponent(jobId)}` : "";
  return proxyToBackend(`/api/m6/workflows/executions${qs}`, { method: "GET" });
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/m6/workflows/executions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
