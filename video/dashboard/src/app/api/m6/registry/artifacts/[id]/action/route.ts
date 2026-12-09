import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../../lib/backend";

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const body = await req.text();
  return proxyToBackend(`/api/m6/registry/artifacts/${encodeURIComponent(context.params.id)}/action`, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
