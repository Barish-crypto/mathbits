import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return proxyToBackend(`/api/m6/templates/v2/${encodeURIComponent(id)}`, { method: "GET" });
}
