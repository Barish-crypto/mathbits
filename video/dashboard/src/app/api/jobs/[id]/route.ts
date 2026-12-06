import { proxyToBackend } from "../../../../lib/backend";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(context.params);
  const id = encodeURIComponent(params.id);
  return proxyToBackend(`/api/jobs/${id}`);
}
