import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../../lib/backend";

export async function POST(req: NextRequest, ctx: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await ctx.params;
  const body = await req.text();
  return proxyToBackend(`/api/m6/multijob/jobs/${encodeURIComponent(jobId)}/action`, { method: "POST", body });
}
