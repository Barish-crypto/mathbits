import fs from "node:fs";
import path from "node:path";
import { KnowledgeStore } from "../../knowledge/store.js";

export interface VideoResearchPackage {
  package_id: string;
  topic: string;
  verified_claims: Array<{ claim_id: string; statement: string; status: string }>;
  contested_claims: Array<{ claim_id: string; statement: string; status: string }>;
  hypotheses: string[];
  simplifications: string[];
  sources: Array<{ source_id: string; title: string; url: string | null; consulted: boolean }>;
  unsupported_warnings: string[];
  knowledge_store_path: string | null;
  researched: boolean;
}

/** Load an existing M3 knowledge package directory — never invents sources. */
export function loadKnowledgeResearchPackage(
  packageDir: string,
  topic: string
): VideoResearchPackage {
  const storePath = path.join(packageDir, "knowledge-store.json");
  if (!fs.existsSync(storePath)) {
    return {
      package_id: "none",
      topic,
      verified_claims: [],
      contested_claims: [],
      hypotheses: [],
      simplifications: ["No knowledge package found — research not conducted"],
      sources: [],
      unsupported_warnings: ["RESEARCH_NOT_CONDUCTED"],
      knowledge_store_path: null,
      researched: false,
    };
  }

  const store = new KnowledgeStore(packageDir);
  const snap = store.snapshot;
  const verified = snap.claims
    .filter((c) => c.status === "SUPPORTED")
    .map((c) => ({ claim_id: c.claim_id, statement: c.statement, status: c.status }));
  const contested = snap.claims
    .filter((c) => c.status === "CONTESTED" || c.status === "REFUTED")
    .map((c) => ({ claim_id: c.claim_id, statement: c.statement, status: c.status }));
  const insufficient = snap.claims.filter((c) => c.status === "INSUFFICIENT_EVIDENCE");

  let packageId = path.basename(packageDir);
  const manifestPath = path.join(packageDir, "package-manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { package_id?: string };
      if (m.package_id) packageId = m.package_id;
    } catch {
      /* keep basename */
    }
  }

  return {
    package_id: packageId,
    topic,
    verified_claims: verified,
    contested_claims: contested,
    hypotheses: [],
    simplifications: [
      "Educational narration may simplify recurrence tree visuals",
      "Stable merge described for ≤ left-preference implementations",
    ],
    sources: snap.sources.map((s) => ({
      source_id: s.source_id,
      title: s.title,
      url: s.url,
      consulted: s.consulted,
    })),
    unsupported_warnings: insufficient.map(
      (c) => `Insufficient evidence: ${c.claim_id}`
    ),
    knowledge_store_path: storePath,
    researched: true,
  };
}
