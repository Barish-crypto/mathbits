import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _request: Request,
  ctx: { params: { id: string } }
) {
  return proxyToBackend(`/api/creator-studio/projects/${encodeURIComponent(ctx.params.id)}`);
}

export async function PATCH(
  request: Request,
  ctx: { params: { id: string } }
) {
  const body = await request.text();
  return proxyToBackend(`/api/creator-studio/projects/${encodeURIComponent(ctx.params.id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
