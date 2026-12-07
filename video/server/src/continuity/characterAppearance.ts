/**
 * CharacterAppearance — text descriptors + optional reference hash.
 * visualSimilarityScore is always null; vision → UNAVAILABLE.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { CharacterAppearance, EvidenceStatus } from "./types.js";

export interface CharacterAppearanceInput {
  characterId: string;
  description: string;
  outfit?: string;
  palette?: string[];
  distinguishingFeatures?: string[];
  referencePath?: string;
}

export function appearanceDescriptorHash(parts: {
  description: string;
  outfit?: string;
  palette: string[];
  features: string[];
}): string {
  const payload = [
    parts.description.trim().toLowerCase(),
    (parts.outfit || "").trim().toLowerCase(),
    parts.palette.map((p) => p.trim().toLowerCase()).join(","),
    parts.features.map((f) => f.trim().toLowerCase()).join(","),
  ].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 24);
}

export function fileReferenceHash(filePath: string): string | undefined {
  try {
    if (!fs.existsSync(filePath)) return undefined;
    const st = fs.statSync(filePath);
    const fd = fs.openSync(filePath, "r");
    try {
      const head = Buffer.alloc(Math.min(4096, st.size));
      fs.readSync(fd, head, 0, head.length, 0);
      const tailLen = Math.min(4096, st.size);
      const tail = Buffer.alloc(tailLen);
      if (st.size > 0) fs.readSync(fd, tail, 0, tailLen, Math.max(0, st.size - tailLen));
      return createHash("sha256")
        .update(`${st.size}|${st.mtimeMs}|`)
        .update(head)
        .update(tail)
        .digest("hex")
        .slice(0, 24);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return undefined;
  }
}

export class CharacterAppearanceEngine {
  build(input: CharacterAppearanceInput): CharacterAppearance {
    const description = (input.description || "").trim() || "unspecified appearance";
    const palette = (input.palette || []).map((p) => p.trim()).filter(Boolean);
    const features = (input.distinguishingFeatures || [])
      .map((f) => f.trim())
      .filter(Boolean);
    const appearanceHash = appearanceDescriptorHash({
      description,
      outfit: input.outfit,
      palette,
      features,
    });
    let referenceHash: string | undefined;
    let refStatus: EvidenceStatus = "ESTIMATED";
    if (input.referencePath?.trim()) {
      referenceHash = fileReferenceHash(input.referencePath.trim());
      refStatus = referenceHash ? "PARTIALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE";
    }
    return {
      characterId: input.characterId,
      description,
      outfit: input.outfit?.trim() || undefined,
      palette,
      distinguishingFeatures: features,
      appearanceHash,
      referencePath: input.referencePath?.trim() || undefined,
      referenceHash,
      visualSimilarityStatus: "UNAVAILABLE",
      visualSimilarityScore: null,
      status: refStatus,
      sources: ["character_appearance_engine", "metadata_hash", "no_vision_provider"],
    };
  }
}
