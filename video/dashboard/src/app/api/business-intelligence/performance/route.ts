import { proxyToBackend } from "../../../../lib/backend";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const qs = url.searchParams.toString();
  return proxyToBackend(`/api/business-intelligence/performance${qs ? `?${qs}` : ""}`);
}
