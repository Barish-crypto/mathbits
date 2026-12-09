import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(_req: NextRequest, context: { params: { jobId: string } }) {
  return proxyToBackend(`/api/m6/traceability/jobs/${encodeURIComponent(context.params.jobId)}`, {
    method: "GET",
  });
}
