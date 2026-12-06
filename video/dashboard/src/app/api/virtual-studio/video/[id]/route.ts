import { resolveBackendUrl } from "@/lib/backend";

function resolveBackendToken(): string | undefined {
  return (
    process.env.BACKEND_API_TOKEN ||
    process.env.API_BEARER_TOKEN ||
    process.env.BOOTSTRAP_API_TOKEN ||
    undefined
  );
}

/** Streams Virtual Studio MP4 via backend GET /api/virtual-studio/video/:id */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(context.params);
  const id = encodeURIComponent(params.id);
  const headers = new Headers();
  const token = resolveBackendToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const base = await resolveBackendUrl();
    const res = await fetch(`${base}/api/virtual-studio/video/${id}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text();
      return new Response(text || JSON.stringify({ error: "video unavailable" }), {
        status: res.status,
        headers: { "Content-Type": res.headers.get("Content-Type") || "application/json" },
      });
    }
    return new Response(res.body, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 502 }
    );
  }
}
