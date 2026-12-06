const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:3000";

/** Prefer explicit token; falls back to bootstrap token file/env set by nightly restart. */
function resolveBackendToken(): string | undefined {
  return (
    process.env.BACKEND_API_TOKEN ||
    process.env.API_BEARER_TOKEN ||
    process.env.BOOTSTRAP_API_TOKEN ||
    undefined
  );
}

export async function proxyToBackend(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const url = `${BACKEND_URL}${path}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = resolveBackendToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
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
    const loopbackHint =
      /127\.0\.0\.1:3000|localhost:3000/i.test(BACKEND_URL)
        ? " If Cursor is holding 127.0.0.1:3000, set BACKEND_URL to the LAN IP (MO-DASHBOARD.bat does this automatically)."
        : "";
    return Response.json(
      {
        error: `Backend unreachable at ${BACKEND_URL}: ${message}.${loopbackHint}`,
        backend: BACKEND_URL,
      },
      { status: 502 }
    );
  }
}

export { BACKEND_URL };
