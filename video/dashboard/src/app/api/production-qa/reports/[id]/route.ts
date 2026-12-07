import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(ctx.params);
  return proxyToBackend(`/api/production-qa/reports/${params.id}`);
}
