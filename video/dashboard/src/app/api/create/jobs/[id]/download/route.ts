import { NextRequest } from "next/server";
import { proxyBinaryToBackend } from "../../../../../../lib/backend";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const safeId = id.replace(/[^a-zA-Z0-9._-]/g, "_");
  return proxyBinaryToBackend(
    `/api/create/jobs/${encodeURIComponent(id)}/download`,
    { method: "GET" },
    {
      "Content-Disposition": `attachment; filename="mathbits-${safeId}.mp4"`,
      "Cache-Control": "no-store",
    }
  );
}
