import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../lib/backend";

export async function GET() {
  return proxyToBackend("/api/render-jobs");
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/api/render-jobs", { method: "POST", body });
}
