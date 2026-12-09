import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.searchParams.toString();
  return proxyToBackend(`/api/m6/traceability/overview${qs ? `?${qs}` : ""}`, { method: "GET" });
}
