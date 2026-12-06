import { proxyToBackend } from "@/lib/backend";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.text();
  return proxyToBackend(`/api/virtual-studio/scene/${encodeURIComponent(id)}/render`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
