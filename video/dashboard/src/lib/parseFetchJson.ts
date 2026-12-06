/** Safe text→JSON parse for dashboard fetch helpers (HTML/proxy errors). */

export async function parseFetchJson<T = unknown>(
  res: Response
): Promise<{ ok: boolean; status: number; data: T; raw: string }> {
  const raw = await res.text();
  let data: T;
  try {
    data = (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    throw new Error(raw?.trim() || `HTTP ${res.status}`);
  }
  return { ok: res.ok, status: res.status, data, raw };
}
