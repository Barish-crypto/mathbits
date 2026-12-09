import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../../lib/backend";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.text();
  return proxyToBackend(
    `/api/m6/observability/incidents/${encodeURIComponent(id)}/transition`,
    { method: "POST", body }
  );
}
