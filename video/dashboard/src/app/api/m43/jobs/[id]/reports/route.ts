import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyToBackend(`/api/m43/jobs/${encodeURIComponent(id)}/reports`, { method: "GET" });
}
