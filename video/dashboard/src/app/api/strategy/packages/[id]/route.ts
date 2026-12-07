import { proxyToBackend } from "../../../../../lib/backend";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  return proxyToBackend(`/api/strategy/packages/${params.id}`);
}
