/** Safe text→JSON parse for dashboard fetch helpers (HTML/proxy errors). */

export type ParsedFetchJson<T> = T & {
  ok: boolean;
  status: number;
  data: T;
  raw: string;
};

/**
 * Returns both:
 * - modern shape: `{ ok, status, data, raw }`
 * - legacy compatibility: payload fields also on the top level (for older pages
 *   that treated the return value as the JSON body itself)
 */
export async function parseFetchJson<T = unknown>(res: Response): Promise<ParsedFetchJson<T>> {
  const raw = await res.text();
  let data: T;
  try {
    data = (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    throw new Error(raw?.trim() || `HTTP ${res.status}`);
  }
  const meta = { ok: res.ok, status: res.status, data, raw };
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    return Object.assign({}, data as object, meta) as ParsedFetchJson<T>;
  }
  return meta as ParsedFetchJson<T>;
}
