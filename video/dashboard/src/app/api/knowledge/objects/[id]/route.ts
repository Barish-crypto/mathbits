import { proxyToBackend } from "@/lib/backend";

export async function GET(
  _req: Request,
  ctx: { params: { id: string } }
) {
  const id = encodeURIComponent(ctx.params.id || "");
  return proxyToBackend(`/api/knowledge/objects/${id}`);
}
