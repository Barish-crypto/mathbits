import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../../lib/backend";

export async function GET(_req: NextRequest, context: { params: { id: string } }) {
  return proxyToBackend(`/api/m6/registry/artifacts/${encodeURIComponent(context.params.id)}/download`, {
    method: "GET",
  });
}
