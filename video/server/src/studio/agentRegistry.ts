/**
 * Studio AgentRegistry — coordination view over the canonical 12-agent catalog.
 * NOT a 13th BaseAgent system.
 */
import {
  AGENT_CATALOG,
  expectedAgentCount,
  getAgentByClassName,
  listAgentClassNames,
  type AgentCatalogEntry,
} from "../agents/agentRegistry.js";
import {
  assertStudioNoThirteenthAgent,
  GROUP_OWNER_AGENT,
  STUDIO_AGENT_MAP,
} from "./agentMapping.js";
import type { ResponsibilityGroup } from "./types.js";

export class StudioAgentRegistry {
  constructor() {
    assertStudioNoThirteenthAgent();
  }

  count(): number {
    return expectedAgentCount();
  }

  list(): readonly AgentCatalogEntry[] {
    return AGENT_CATALOG;
  }

  classNames(): string[] {
    return listAgentClassNames();
  }

  ownerForGroup(group: ResponsibilityGroup): string {
    return GROUP_OWNER_AGENT[group];
  }

  resolve(className: string): AgentCatalogEntry | undefined {
    return getAgentByClassName(className);
  }

  mapping(): Record<string, string> {
    return { ...STUDIO_AGENT_MAP };
  }

  /** Responsibility groups that map onto existing engines (not BaseAgent subclasses). */
  responsibilityGroups(): ResponsibilityGroup[] {
    return ["research", "creative", "continuity", "rendering", "qa_recovery", "learning"];
  }
}
