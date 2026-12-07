import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _req: Request,
  ctx: { params: { id: string } }
) {
  return proxyToBackend(`/api/continuity/packages/${encodeURIComponent(ctx.params.id)}`);
}
