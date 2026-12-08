import crypto from "node:crypto";
import type { ConceptKind, OntologyNode } from "../types.js";
import type { KnowledgeStore } from "../store.js";

export const ONTOLOGY_VERSION = "1.0.0";

export const INITIAL_DOMAINS: Array<{ id: string; title: string; definition: string }> = [
  { id: "domain.mathematics", title: "Mathematics", definition: "Study of quantity, structure, space, and change." },
  { id: "domain.physics", title: "Physics", definition: "Study of matter, energy, and their interactions." },
  { id: "domain.chemistry", title: "Chemistry", definition: "Study of substances, composition, and reactions." },
  { id: "domain.biology", title: "Biology", definition: "Study of living organisms and life processes." },
  { id: "domain.computer_science", title: "Computer Science", definition: "Study of computation, algorithms, and information systems." },
  { id: "domain.artificial_intelligence", title: "Artificial Intelligence", definition: "Study of intelligent agents and machine learning systems." },
  { id: "domain.astronomy", title: "Astronomy", definition: "Study of celestial objects and the universe." },
  { id: "domain.earth_science", title: "Earth Science", definition: "Study of Earth systems and planetary processes." },
  { id: "domain.engineering", title: "Engineering", definition: "Application of science to design and build systems." },
  { id: "domain.medicine_life_sciences", title: "Medicine and Life Sciences", definition: "Health, clinical science, and life-science practice." },
  { id: "domain.neuroscience", title: "Neuroscience", definition: "Study of nervous systems and neural computation." },
  { id: "domain.psychology", title: "Psychology", definition: "Study of mind, behavior, and cognition." },
  { id: "domain.economics", title: "Economics", definition: "Study of production, distribution, and consumption." },
  { id: "domain.history", title: "History", definition: "Study of past human events and societies." },
  { id: "domain.geography", title: "Geography", definition: "Study of places, environments, and spatial relations." },
  { id: "domain.philosophy", title: "Philosophy", definition: "Study of fundamental questions of existence, knowledge, and values." },
  { id: "domain.social_sciences", title: "Social Sciences", definition: "Study of societies and social relationships." },
  { id: "domain.linguistics", title: "Linguistics", definition: "Scientific study of language." },
  { id: "domain.information_theory", title: "Information Theory", definition: "Mathematical study of information quantification and transmission." },
  { id: "domain.interdisciplinary_science", title: "Interdisciplinary Science", definition: "Cross-cutting scientific inquiry spanning multiple domains." },
];

export class OntologyError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "OntologyError";
  }
}

export function seedInitialDomains(store: KnowledgeStore): OntologyNode[] {
  const now = new Date().toISOString();
  const created: OntologyNode[] = [];
  for (const d of INITIAL_DOMAINS) {
    if (store.snapshot.ontology.some((n) => n.id === d.id)) continue;
    const node: OntologyNode = {
      id: d.id,
      kind: "Domain",
      title: d.title,
      definition: d.definition,
      parent_ids: [],
      domain_ids: [d.id],
      aliases: [],
      properties: {},
      ontology_version: ONTOLOGY_VERSION,
      created_at: now,
      updated_at: now,
    };
    store.snapshot.ontology.push(node);
    created.push(node);
  }
  store.snapshot.ontology_version = ONTOLOGY_VERSION;
  store.touch();
  return created;
}

export function registerOntologyNode(
  store: KnowledgeStore,
  input: {
    id?: string;
    kind: ConceptKind;
    title: string;
    definition: string;
    parent_ids?: string[];
    domain_ids?: string[];
    aliases?: string[];
    properties?: Record<string, unknown>;
  }
): OntologyNode {
  if (!input.title.trim() || !input.definition.trim()) {
    throw new OntologyError("title and definition required", "SCHEMA");
  }
  for (const p of input.parent_ids || []) {
    if (!store.snapshot.ontology.some((n) => n.id === p)) {
      throw new OntologyError(`Unknown parent ${p}`, "INVALID_REF");
    }
  }
  for (const d of input.domain_ids || []) {
    if (!store.snapshot.ontology.some((n) => n.id === d && n.kind === "Domain")) {
      // Allow self-registration of Domain
      if (!(input.kind === "Domain" && (input.id === d || !input.id))) {
        throw new OntologyError(`Unknown domain ${d}`, "INVALID_REF");
      }
    }
  }

  const id =
    input.id ||
    `${input.kind.toLowerCase()}.${input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")}.${crypto.randomBytes(2).toString("hex")}`;

  if (store.snapshot.ontology.some((n) => n.id === id)) {
    throw new OntologyError(`Duplicate ontology id ${id}`, "DUPLICATE");
  }

  const now = new Date().toISOString();
  const node: OntologyNode = {
    id,
    kind: input.kind,
    title: input.title.trim(),
    definition: input.definition.trim(),
    parent_ids: input.parent_ids || [],
    domain_ids:
      input.kind === "Domain"
        ? [id]
        : input.domain_ids && input.domain_ids.length
          ? input.domain_ids
          : [],
    aliases: input.aliases || [],
    properties: input.properties || {},
    ontology_version: store.snapshot.ontology_version || ONTOLOGY_VERSION,
    created_at: now,
    updated_at: now,
  };
  store.snapshot.ontology.push(node);
  store.touch();
  return node;
}

export function getOntologyNode(store: KnowledgeStore, id: string): OntologyNode | undefined {
  return store.snapshot.ontology.find((n) => n.id === id);
}

export function listDomains(store: KnowledgeStore): OntologyNode[] {
  return store.snapshot.ontology.filter((n) => n.kind === "Domain");
}

export function findByAliasOrTitle(store: KnowledgeStore, q: string): OntologyNode[] {
  const n = q.toLowerCase();
  return store.snapshot.ontology.filter(
    (o) =>
      o.title.toLowerCase().includes(n) ||
      o.aliases.some((a) => a.toLowerCase().includes(n)) ||
      o.id.toLowerCase().includes(n)
  );
}

/** Extensible domain registration without redesign. */
export function registerDomain(
  store: KnowledgeStore,
  title: string,
  definition: string,
  aliases: string[] = []
): OntologyNode {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  return registerOntologyNode(store, {
    id: `domain.${slug}`,
    kind: "Domain",
    title,
    definition,
    aliases,
  });
}
