/**
 * M6.9 — Real-Time Event Subscription Engine (Phase H).
 *
 * Features:
 * - All 19 canonical platform event types (JOB_CREATED .. QC_COMPLETED)
 * - Authenticated & ownership-filtered SSE streaming (`text/event-stream`)
 * - Monotonic sequence IDs with `Last-Event-ID` / `?after=` cursor recovery
 * - Bounded in-memory ring buffer (default 500 events) + subscriber cap (backpressure)
 * - Heartbeats (default 15s), duplicate tolerance via event_id, clean disconnect cleanup
 * - Reliable polling fallback via `listEventsSince`
 * - ZERO fake progress generation — every event originates from real persisted backend actions
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthUser } from "../security/authMiddleware.js";

export const M69_EVENT_TYPES = [
  "JOB_CREATED",
  "JOB_STAGE_CHANGED",
  "JOB_PROGRESS_UPDATED",
  "JOB_PAUSED",
  "JOB_RESUMED",
  "JOB_CANCELLED",
  "JOB_COMPLETED",
  "JOB_FAILED",
  "WORKFLOW_NODE_STARTED",
  "WORKFLOW_NODE_COMPLETED",
  "WORKER_HEALTH_CHANGED",
  "RESOURCE_PRESSURE_CHANGED",
  "INCIDENT_CREATED",
  "INCIDENT_UPDATED",
  "RECOVERY_STARTED",
  "RECOVERY_COMPLETED",
  "ARTIFACT_REGISTERED",
  "ARTIFACT_VERIFIED",
  "QC_COMPLETED",
] as const;

export type M69RealtimeEventType = (typeof M69_EVENT_TYPES)[number];

export interface M69RealtimeEvent {
  event_id: string;
  sequence: number;
  type: M69RealtimeEventType;
  timestamp: string;
  owner_id: string | null;
  job_id: string | null;
  workflow_id: string | null;
  artifact_id: string | null;
  incident_id: string | null;
  correlation_id: string | null;
  payload: Record<string, unknown>;
}

interface Subscriber {
  id: string;
  user: AuthUser | undefined;
  jobIdFilter: string | null;
  typesFilter: Set<M69RealtimeEventType> | null;
  res: ServerResponse;
  heartbeatTimer: NodeJS.Timeout;
  droppedCount: number;
  connectedAt: string;
}

export class M69RealtimeEventBus {
  private readonly maxBuffer: number;
  private readonly maxSubscribers: number;
  private readonly heartbeatMs: number;
  private sequence = 0;
  private readonly buffer: M69RealtimeEvent[] = [];
  private readonly seenIds = new Set<string>();
  private readonly subscribers = new Map<string, Subscriber>();
  private subscriberSeq = 0;

  constructor(opts?: {
    maxBuffer?: number;
    maxSubscribers?: number;
    heartbeatMs?: number;
  }) {
    this.maxBuffer = Math.max(20, opts?.maxBuffer ?? 500);
    this.maxSubscribers = Math.max(4, opts?.maxSubscribers ?? 64);
    this.heartbeatMs = Math.max(1000, opts?.heartbeatMs ?? 15_000);
  }

  /** Publish a real backend event. Duplicate event_ids are ignored idempotently. */
  publish(input: {
    event_id?: string;
    type: M69RealtimeEventType;
    owner_id?: string | null;
    job_id?: string | null;
    workflow_id?: string | null;
    artifact_id?: string | null;
    incident_id?: string | null;
    correlation_id?: string | null;
    payload?: Record<string, unknown>;
  }): M69RealtimeEvent {
    if (input.event_id && this.seenIds.has(input.event_id)) {
      const existing = this.buffer.find((e) => e.event_id === input.event_id);
      if (existing) return existing;
    }
    this.sequence += 1;
    const seq = this.sequence;
    const eventId = input.event_id || `ev-${seq}`;
    const event: M69RealtimeEvent = {
      event_id: eventId,
      sequence: seq,
      type: input.type,
      timestamp: new Date().toISOString(),
      owner_id: input.owner_id ?? null,
      job_id: input.job_id ?? null,
      workflow_id: input.workflow_id ?? null,
      artifact_id: input.artifact_id ?? null,
      incident_id: input.incident_id ?? null,
      correlation_id: input.correlation_id ?? null,
      payload: input.payload ?? {},
    };

    this.buffer.push(event);
    this.seenIds.add(eventId);
    while (this.buffer.length > this.maxBuffer) {
      const removed = this.buffer.shift();
      if (removed) this.seenIds.delete(removed.event_id);
    }

    // Fan-out to eligible SSE subscribers with backpressure check
    for (const sub of this.subscribers.values()) {
      if (!this.canSeeEvent(sub.user, event)) continue;
      if (sub.jobIdFilter && event.job_id !== sub.jobIdFilter) continue;
      if (sub.typesFilter && !sub.typesFilter.has(event.type)) continue;
      this.writeSseFrame(sub, event);
    }
    return event;
  }

  /** Ownership-enforced visibility filter. */
  canSeeEvent(user: AuthUser | undefined, event: M69RealtimeEvent): boolean {
    if (!user) return false;
    if (user.role === "admin") return true;
    // System-wide events with no specific owner_id (health/pressure/worker) are visible to authenticated users
    if (!event.owner_id) return true;
    return event.owner_id === user.id;
  }

  /** Polling fallback & Last-Event-ID replay. */
  listEventsSince(opts: {
    user: AuthUser | undefined;
    afterSequence?: number;
    afterEventId?: string | null;
    jobId?: string | null;
    types?: M69RealtimeEventType[];
    limit?: number;
  }): {
    events: M69RealtimeEvent[];
    latestSequence: number;
    hasMore: boolean;
    truncated: boolean;
  } {
    let minSeq = typeof opts.afterSequence === "number" && Number.isFinite(opts.afterSequence)
      ? opts.afterSequence
      : 0;
    if (opts.afterEventId) {
      const m = opts.afterEventId.match(/^ev-(\d+)$/);
      if (m) {
        minSeq = Math.max(minSeq, Number(m[1]));
      } else {
        const hit = this.buffer.find((e) => e.event_id === opts.afterEventId);
        if (hit) minSeq = Math.max(minSeq, hit.sequence);
      }
    }
    const oldestBufferedSeq = this.buffer.length > 0 ? this.buffer[0]!.sequence : this.sequence;
    const truncated = minSeq > 0 && minSeq < oldestBufferedSeq - 1;

    const typeSet = opts.types && opts.types.length > 0 ? new Set(opts.types) : null;
    const limit = Math.min(Math.max(1, opts.limit ?? 100), 250);

    const eligible = this.buffer.filter((e) => {
      if (e.sequence <= minSeq) return false;
      if (!this.canSeeEvent(opts.user, e)) return false;
      if (opts.jobId && e.job_id !== opts.jobId) return false;
      if (typeSet && !typeSet.has(e.type)) return false;
      return true;
    });

    const sliced = eligible.slice(0, limit);
    return {
      events: sliced,
      latestSequence: this.sequence,
      hasMore: eligible.length > sliced.length,
      truncated,
    };
  }

  /** Open an authenticated SSE connection with replay, heartbeat, backpressure & cleanup. */
  openSseStream(opts: {
    req: IncomingMessage;
    res: ServerResponse;
    user: AuthUser;
    lastEventId?: string | null;
    jobId?: string | null;
    types?: M69RealtimeEventType[];
  }): { ok: true; subscriberId: string } | { ok: false; status: number; reason: string } {
    if (this.subscribers.size >= this.maxSubscribers) {
      return {
        ok: false,
        status: 503,
        reason: `Max real-time SSE subscribers (${this.maxSubscribers}) reached — use /api/v1/events polling fallback`,
      };
    }

    const { req, res, user } = opts;
    const subId = `sub-${++this.subscriberSeq}`;

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "X-API-Version": "v1",
    });

    // Send connected comment + retry directive
    res.write(`retry: 3000\n`);
    res.write(`: connected subscriber=${subId} latestSeq=${this.sequence}\n\n`);

    const typesFilter = opts.types && opts.types.length > 0 ? new Set(opts.types) : null;
    const heartbeatTimer = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        this.removeSubscriber(subId);
        return;
      }
      try {
        res.write(`: heartbeat ${new Date().toISOString()} seq=${this.sequence}\n\n`);
      } catch {
        this.removeSubscriber(subId);
      }
    }, this.heartbeatMs);
    heartbeatTimer.unref?.();

    const sub: Subscriber = {
      id: subId,
      user,
      jobIdFilter: opts.jobId ?? null,
      typesFilter,
      res,
      heartbeatTimer,
      droppedCount: 0,
      connectedAt: new Date().toISOString(),
    };
    this.subscribers.set(subId, sub);

    // Replay missed events if Last-Event-ID was supplied
    if (opts.lastEventId) {
      const replay = this.listEventsSince({
        user,
        afterEventId: opts.lastEventId,
        jobId: opts.jobId,
        types: opts.types,
        limit: 100,
      });
      for (const ev of replay.events) {
        this.writeSseFrame(sub, ev);
      }
    }

    const cleanup = () => this.removeSubscriber(subId);
    req.on("close", cleanup);
    req.on("error", cleanup);
    res.on("close", cleanup);
    res.on("error", cleanup);

    return { ok: true, subscriberId: subId };
  }

  private writeSseFrame(sub: Subscriber, event: M69RealtimeEvent): void {
    if (sub.res.writableEnded || sub.res.destroyed) {
      this.removeSubscriber(sub.id);
      return;
    }
    // Backpressure guard: if socket write buffer is saturated, drop oldest frame instead of OOMing
    if (sub.res.writableNeedDrain && sub.res.writableLength > 64 * 1024) {
      sub.droppedCount += 1;
      return;
    }
    try {
      const frame =
        `id: ${event.event_id}\n` +
        `event: ${event.type}\n` +
        `data: ${JSON.stringify(event)}\n\n`;
      sub.res.write(frame);
    } catch {
      this.removeSubscriber(sub.id);
    }
  }

  removeSubscriber(subId: string): void {
    const sub = this.subscribers.get(subId);
    if (!sub) return;
    clearInterval(sub.heartbeatTimer);
    this.subscribers.delete(subId);
  }

  getStats(): {
    bufferedEvents: number;
    maxBuffer: number;
    latestSequence: number;
    activeSubscribers: number;
    maxSubscribers: number;
    heartbeatMs: number;
  } {
    return {
      bufferedEvents: this.buffer.length,
      maxBuffer: this.maxBuffer,
      latestSequence: this.sequence,
      activeSubscribers: this.subscribers.size,
      maxSubscribers: this.maxSubscribers,
      heartbeatMs: this.heartbeatMs,
    };
  }

  /** For clean test teardown. */
  closeAllSubscribers(): void {
    for (const [id, sub] of this.subscribers.entries()) {
      clearInterval(sub.heartbeatTimer);
      try {
        if (!sub.res.writableEnded) sub.res.end();
      } catch {
        /* ignore */
      }
      this.subscribers.delete(id);
    }
  }
}

let sharedBus: M69RealtimeEventBus | null = null;
export function getSharedM69RealtimeBus(): M69RealtimeEventBus {
  if (!sharedBus) sharedBus = new M69RealtimeEventBus();
  return sharedBus;
}
