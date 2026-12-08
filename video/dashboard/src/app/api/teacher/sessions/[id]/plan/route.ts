import { proxyToBackend } from "@/lib/backend";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(ctx.params);
  const body = await request.text();
  return proxyToBackend(`/api/teacher/sessions/${encodeURIComponent(params.id)}/plan`, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}
