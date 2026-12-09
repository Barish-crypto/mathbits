import { NextRequest } from "next/server";
import { proxyBinaryToBackend } from "../../../../../../lib/backend";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const range = req.headers.get("range");
  return proxyBinaryToBackend(`/api/create/jobs/${encodeURIComponent(id)}/video`, {
    method: "GET",
    headers: range ? { Range: range } : undefined,
  });
}
