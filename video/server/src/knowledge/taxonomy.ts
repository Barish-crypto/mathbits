/**
 * Data-driven universal taxonomy loader.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TaxonomyDocument, TaxonomyDomain, TaxonomyTopic } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TAXONOMY_PATH = path.join(HERE, "data", "taxonomy.json");

let cached: TaxonomyDocument | null = null;

export function loadTaxonomy(force = false): TaxonomyDocument {
  if (cached && !force) return cached;
  const raw = fs.readFileSync(TAXONOMY_PATH, "utf8");
  const doc = JSON.parse(raw) as TaxonomyDocument;
  if (!Array.isArray(doc.domains) || doc.domains.length < 12) {
    throw new Error("taxonomy.json must declare at least 12 domains");
  }
  cached = doc;
  return doc;
}

export function listDomains(): TaxonomyDomain[] {
  return loadTaxonomy().domains;
}

export function getDomain(domainId: string): TaxonomyDomain | null {
  return listDomains().find((d) => d.id === domainId) ?? null;
}

export function findTopicsByQuery(query: string): Array<{
  domain: TaxonomyDomain;
  subdomainId: string;
  topic: TaxonomyTopic;
}> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: Array<{ domain: TaxonomyDomain; subdomainId: string; topic: TaxonomyTopic }> = [];
  for (const domain of listDomains()) {
    if (
      domain.title.toLowerCase().includes(q) ||
      domain.summary.toLowerCase().includes(q) ||
      domain.id.includes(q)
    ) {
      for (const sub of domain.subdomains) {
        for (const topic of sub.topics) {
          hits.push({ domain, subdomainId: sub.id, topic });
        }
      }
      continue;
    }
    for (const sub of domain.subdomains) {
      for (const topic of sub.topics) {
        const hay = `${sub.title} ${topic.title} ${topic.knowledgeObjectIds.join(" ")}`.toLowerCase();
        if (hay.includes(q)) hits.push({ domain, subdomainId: sub.id, topic });
      }
    }
  }
  return hits;
}

export function taxonomyPath(): string {
  return TAXONOMY_PATH;
}
