import { proxyToBackend } from "../../../../../../lib/backend";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string; action: string }> | { id: string; action: string } }
) {
  const params = await Promise.resolve(ctx.params);
  const body = await req.text();
  return proxyToBackend(`/api/distribution/approvals/${params.id}/${params.action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
