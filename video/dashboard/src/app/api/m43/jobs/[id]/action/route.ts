import { NextRequest, NextResponse } from "next/server";
import { proxyToBackend } from "../../../../../../lib/backend";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = (await req.json().catch(() => ({}))) as { action?: string };
  const action = parsed.action;
  if (action !== "start" && action !== "cancel" && action !== "resume") {
    return NextResponse.json({ error: "action must be start, cancel, or resume" }, { status: 400 });
  }
  return proxyToBackend(`/api/m43/jobs/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parsed),
  });
}
