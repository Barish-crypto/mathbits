import { proxyToBackend } from "../../../../lib/backend";

export async function GET(req: Request) {
  const qs = new URL(req.url).searchParams.toString();
  return proxyToBackend(`/api/distribution/variants${qs ? `?${qs}` : ""}`);
}

export async function POST(req: Request) {
  const body = await req.text();
  return proxyToBackend("/api/distribution/variants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
