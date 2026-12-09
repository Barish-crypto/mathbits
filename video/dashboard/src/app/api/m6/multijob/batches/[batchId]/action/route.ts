import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../../lib/backend";

export async function POST(req: NextRequest, ctx: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await ctx.params;
  const body = await req.text();
  return proxyToBackend(`/api/m6/multijob/batches/${encodeURIComponent(batchId)}/action`, { method: "POST", body });
}
