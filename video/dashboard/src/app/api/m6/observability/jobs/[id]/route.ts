import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyToBackend(
    `/api/m6/observability/jobs/${encodeURIComponent(id)}`,
    { method: "GET" }
  );
}
