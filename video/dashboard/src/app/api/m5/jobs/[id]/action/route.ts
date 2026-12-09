import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.text();
  return proxyToBackend(`/api/m5/jobs/${encodeURIComponent(id)}/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body || "{}",
  });
}
