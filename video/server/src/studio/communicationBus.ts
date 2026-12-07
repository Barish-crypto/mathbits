/**
 * CommunicationBus — typed messages between responsibility groups.
 */
import { randomUUID } from "node:crypto";
import type { BusMessage, ResponsibilityGroup, StudioProduction } from "./types.js";

export class CommunicationBus {
  publish(
    production: StudioProduction,
    msg: {
      fromGroup: ResponsibilityGroup | "system";
      toGroup: ResponsibilityGroup | "broadcast";
      kind: string;
      payload?: Record<string, unknown>;
    }
  ): BusMessage {
    const entry: BusMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      at: new Date().toISOString(),
      fromGroup: msg.fromGroup,
      toGroup: msg.toGroup,
      kind: msg.kind,
      payload: msg.payload || {},
      productionId: production.id,
    };
    production.messages.push(entry);
    // Cap memory growth
    if (production.messages.length > 500) {
      production.messages.splice(0, production.messages.length - 500);
    }
    return entry;
  }

  list(production: StudioProduction, filter?: { kind?: string; group?: ResponsibilityGroup }): BusMessage[] {
    return production.messages.filter((m) => {
      if (filter?.kind && m.kind !== filter.kind) return false;
      if (
        filter?.group &&
        m.fromGroup !== filter.group &&
        m.toGroup !== filter.group &&
        m.toGroup !== "broadcast"
      ) {
        return false;
      }
      return true;
    });
  }
}
