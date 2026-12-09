import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.searchParams.toString();
  return proxyToBackend(`/api/m6/registry/artifacts${qs ? `?${qs}` : ""}`, { method: "GET" });
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/m6/registry/artifacts", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
