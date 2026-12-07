import { proxyToBackend } from "../../../../lib/backend";

export async function GET(request: Request) {
  const qs = new URL(request.url).searchParams.toString();
  return proxyToBackend(`/api/creator-studio/storyboard${qs ? `?${qs}` : ""}`);
}
