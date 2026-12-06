import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../lib/backend";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.toString();
  return proxyToBackend(q ? `/api/jobs?${q}` : "/api/jobs");
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/jobs", { method: "POST", body });
}
