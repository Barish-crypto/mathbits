const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:3000";

export async function proxyToBackend(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const url = `${BACKEND_URL}${path}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  try {
    const res = await fetch(url, { ...init, headers, cache: "no-store" });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("Content-Type") || "application/json",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json(
      {
        error: `Backend unreachable at ${BACKEND_URL}: ${message}`,
        backend: BACKEND_URL,
      },
      { status: 502 }
    );
  }
}

export { BACKEND_URL };
