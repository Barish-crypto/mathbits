import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../lib/backend";

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.search || "";
  return proxyToBackend(`/api/create/jobs${qs}`, { method: "GET" });
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/create/jobs", { method: "POST", body });
}
