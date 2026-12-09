import { NextRequest } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const variantId = req.nextUrl.searchParams.get("variantId");
  const qs = variantId ? `?variantId=${encodeURIComponent(variantId)}` : "";
  const range = req.headers.get("range");
  return proxyToBackend(`/api/m45/jobs/${encodeURIComponent(id)}/video${qs}`, {
    method: "GET",
    headers: range ? { Range: range } : undefined,
  });
}
