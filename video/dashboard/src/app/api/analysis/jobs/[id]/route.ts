import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return proxyToBackend(`/api/analysis/jobs/${encodeURIComponent(id)}`);
}
