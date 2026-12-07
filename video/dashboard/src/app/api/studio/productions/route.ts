import { proxyToBackend } from "../../../../lib/backend";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  return proxyToBackend(`/api/studio/productions${qs ? `?${qs}` : ""}`);
}
