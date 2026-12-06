/**
 * M17 list pagination — clamp limit/offset for unbounded SELECT * endpoints.
 */
import { nonNegativeIntOr, positiveIntOr } from "../utils/finiteNumber.js";

export type PageParams = {
  limit: number;
  offset: number;
};

export type PageResult<T> = {
  items: T[];
  limit: number;
  offset: number;
  returned: number;
  /** True when caller should request offset+limit for more (returned === limit). */
  hasMore: boolean;
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export function parsePageParams(
  query: Record<string, unknown> | undefined | null,
  opts?: { defaultLimit?: number; maxLimit?: number }
): PageParams {
  const defaultLimit = positiveIntOr(opts?.defaultLimit, DEFAULT_LIMIT);
  const maxLimit = positiveIntOr(opts?.maxLimit, MAX_LIMIT);
  const rawLimit = query?.limit;
  const rawOffset = query?.offset;
  let limit = defaultLimit;
  if (rawLimit != null && String(rawLimit).trim() !== "") {
    limit = positiveIntOr(rawLimit, defaultLimit);
  }
  limit = Math.min(maxLimit, Math.max(1, limit));
  const offset = Math.max(0, nonNegativeIntOr(rawOffset, 0));
  return { limit, offset };
}

export function slicePage<T>(rows: T[], page: PageParams): PageResult<T> {
  const items = rows.slice(page.offset, page.offset + page.limit);
  return {
    items,
    limit: page.limit,
    offset: page.offset,
    returned: items.length,
    hasMore: page.offset + items.length < rows.length,
  };
}

/** Prefer SQL LIMIT/OFFSET when querying SQLite directly. */
export function sqlLimitOffset(page: PageParams): { sql: string; params: number[] } {
  return { sql: " LIMIT ? OFFSET ?", params: [page.limit, page.offset] };
}
