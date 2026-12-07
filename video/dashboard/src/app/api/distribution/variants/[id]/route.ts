import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(ctx.params);
  return proxyToBackend(`/api/distribution/variants/${params.id}`);
}
