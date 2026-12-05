import { proxyToBackend } from "../../../../../lib/backend";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(context.params);
  const id = params.id;
  if (!id) {
    return Response.json({ error: "Missing render job id" }, { status: 400 });
  }
  return proxyToBackend(`/api/render-jobs/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    body: "{}",
  });
}
