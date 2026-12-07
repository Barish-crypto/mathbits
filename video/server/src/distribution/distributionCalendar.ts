/**
 * M28 DistributionCalendar — local schedule only; never auto-publishes.
 */
import { randomUUID } from "node:crypto";
import {
  listCalendarEntries,
  loadCalendarEntry,
  saveCalendarEntry,
} from "./store.js";
import type {
  CalendarEntry,
  CalendarEntryStatus,
  DistributionPlatformId,
} from "./types.js";

export interface ScheduleInput {
  platform: DistributionPlatformId;
  scheduledAt: string;
  title: string;
  notes?: string;
  variantPackageId?: string;
  variantId?: string;
  status?: CalendarEntryStatus;
}

function parseIsoOrThrow(raw: string): string {
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) {
    throw new Error(`Invalid scheduledAt: ${raw}`);
  }
  return d.toISOString();
}

export class DistributionCalendar {
  list(limit = 80) {
    return listCalendarEntries(limit);
  }

  get(id: string): CalendarEntry | null {
    return loadCalendarEntry(id);
  }

  schedule(input: ScheduleInput): CalendarEntry {
    const platform = input.platform;
    if (!platform) throw new Error("platform is required");
    const title = String(input.title || "").trim();
    if (!title) throw new Error("title is required");
    const now = new Date().toISOString();
    const entry: CalendarEntry = {
      id: randomUUID(),
      platform,
      variantPackageId: input.variantPackageId,
      variantId: input.variantId,
      scheduledAt: parseIsoOrThrow(input.scheduledAt),
      status: input.status || "scheduled",
      title,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
      publishedLive: false,
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveCalendarEntry(entry);
    return entry;
  }

  updateStatus(id: string, status: CalendarEntryStatus, approvalId?: string): CalendarEntry {
    const existing = loadCalendarEntry(id);
    if (!existing) throw new Error(`Calendar entry not found: ${id}`);
    const next: CalendarEntry = {
      ...existing,
      status,
      approvalId: approvalId ?? existing.approvalId,
      updatedAt: new Date().toISOString(),
      publishedLive: false,
      fabricatedMetrics: false,
      spendCents: 0,
    };
    saveCalendarEntry(next);
    return next;
  }
}

export const distributionCalendar = new DistributionCalendar();
