import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(_req: NextRequest, context: { params: { id: string } }) {
  return proxyToBackend(`/api/m6/workflows/executions/${encodeURIComponent(context.params.id)}`, {
    method: "GET",
  });
}
