import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.search || "";
  return proxyToBackend(`/api/m6/observability/incidents${qs}`, { method: "GET" });
}
