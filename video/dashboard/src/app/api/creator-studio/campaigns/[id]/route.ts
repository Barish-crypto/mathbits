import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _request: Request,
  ctx: { params: { id: string } }
) {
  return proxyToBackend(`/api/creator-studio/campaigns/${encodeURIComponent(ctx.params.id)}`);
}
