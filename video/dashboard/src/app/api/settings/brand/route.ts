import { proxyToBackend } from "@/lib/backend";

export async function GET() {
  return proxyToBackend("/api/settings/brand");
}

export async function PUT(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/settings/brand", {
    method: "PUT",
    body,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(request: Request) {
  const body = await request.text();
  return proxyToBackend("/api/settings/brand", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
