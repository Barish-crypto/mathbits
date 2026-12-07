/**
 * CharacterIdentity — stable characterId + voice lock (metadata-only).
 */
import { createHash } from "node:crypto";
import type { CharacterIdentity, EvidenceStatus } from "./types.js";

export interface CharacterIdentityInput {
  name: string;
  description?: string;
  role?: string;
  voiceId?: string;
  aliases?: string[];
  seedTopic?: string;
}

export function stableCharacterId(name: string, seedTopic = ""): string {
  const key = `${name.trim().toLowerCase()}|${seedTopic.trim().toLowerCase()}`;
  return `char_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

export class CharacterIdentityEngine {
  build(input: CharacterIdentityInput): CharacterIdentity {
    const name = (input.name || "").trim() || "Subject";
    const characterId = stableCharacterId(name, input.seedTopic || "");
    const hasVoice = Boolean(input.voiceId?.trim());
    const status: EvidenceStatus = hasVoice ? "PARTIALLY_VERIFIED" : "ESTIMATED";
    return {
      characterId,
      name,
      aliases: (input.aliases || []).map((a) => a.trim()).filter(Boolean),
      role: (input.role || "subject").trim() || "subject",
      voiceId: input.voiceId?.trim() || undefined,
      status,
      sources: ["character_identity_engine", "deterministic_id"],
    };
  }
}
