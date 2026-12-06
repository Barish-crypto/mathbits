import { proxyToBackend } from "@/lib/backend";

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const id = encodeURIComponent(context.params.id);
  return proxyToBackend(`/api/brands/${id}`);
}
