/**
 * WorldIdentity — stable worldId + theme/era/tone rules.
 */
import { createHash } from "node:crypto";
import type { EvidenceStatus, WorldIdentity } from "./types.js";

export interface WorldIdentityInput {
  name?: string;
  theme?: string;
  era?: string;
  tone?: string;
  rules?: string[];
  seedTopic: string;
}

export function stableWorldId(seedTopic: string, name = ""): string {
  const key = `${seedTopic.trim().toLowerCase()}|${name.trim().toLowerCase()}`;
  return `world_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

function inferTheme(topic: string): string {
  if (/space|futur|cyber|ai|robot/i.test(topic)) return "futuristic";
  if (/forest|ocean|nature|wildlife/i.test(topic)) return "nature";
  if (/school|study|learn|educat/i.test(topic)) return "educational";
  if (/product|unbox|desk|gadget/i.test(topic)) return "product";
  return "general";
}

export class WorldIdentityEngine {
  build(input: WorldIdentityInput): WorldIdentity {
    const seedTopic = (input.seedTopic || "").trim() || "untitled";
    const theme = (input.theme || inferTheme(seedTopic)).trim();
    const name = (input.name || `${theme} world`).trim();
    const worldId = stableWorldId(seedTopic, name);
    const status: EvidenceStatus = input.theme ? "PARTIALLY_VERIFIED" : "ESTIMATED";
    return {
      worldId,
      name,
      theme,
      era: (input.era || "contemporary").trim(),
      tone: (input.tone || "neutral").trim(),
      rules: (input.rules || [
        "Keep location and prop IDs stable across scenes",
        "Do not invent visual similarity scores",
        "2D assets are not 3D continuity proofs",
      ]).map((r) => r.trim()).filter(Boolean),
      status,
      sources: ["world_identity_engine", "deterministic_id"],
    };
  }
}
