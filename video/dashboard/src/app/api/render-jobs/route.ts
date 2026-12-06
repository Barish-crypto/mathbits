import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../lib/backend";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.toString();
  return proxyToBackend(q ? `/api/render-jobs?${q}` : "/api/render-jobs");
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/render-jobs", { method: "POST", body });
}
