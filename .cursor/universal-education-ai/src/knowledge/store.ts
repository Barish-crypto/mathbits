import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  KNOWLEDGE_SCHEMA_VERSION,
  type KnowledgeStoreSnapshot,
} from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KNOWLEDGE_PACKAGE_ROOT = path.resolve(HERE, "..", "..");
export const DEFAULT_KNOWLEDGE_DIR = path.join(KNOWLEDGE_PACKAGE_ROOT, "data", "knowledge");

export function emptySnapshot(ontology_version = "1.0.0"): KnowledgeStoreSnapshot {
  return {
    schema_version: KNOWLEDGE_SCHEMA_VERSION,
    ontology_version,
    ontology: [],
    nodes: [],
    edges: [],
    sources: [],
    evidence: [],
    claims: [],
    revisions: [],
    updated_at: new Date().toISOString(),
  };
}

/** Atomic JSON write: temp then rename. */
export function saveKnowledgeStore(
  snapshot: KnowledgeStoreSnapshot,
  dir = DEFAULT_KNOWLEDGE_DIR
): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "knowledge-store.json");
  const tmp = `${file}.${process.pid}.tmp`;
  const payload = { ...snapshot, updated_at: new Date().toISOString() };
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmp, file);
  return file;
}

export function loadKnowledgeStore(dir = DEFAULT_KNOWLEDGE_DIR): KnowledgeStoreSnapshot {
  const file = path.join(dir, "knowledge-store.json");
  if (!fs.existsSync(file)) return emptySnapshot();
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as KnowledgeStoreSnapshot;
  if (!raw.schema_version?.startsWith("1.")) {
    throw new Error(`Incompatible knowledge schema: ${raw.schema_version}`);
  }
  return raw;
}

export class KnowledgeStore {
  snapshot: KnowledgeStoreSnapshot;
  dir: string;

  constructor(dir = DEFAULT_KNOWLEDGE_DIR, snapshot?: KnowledgeStoreSnapshot) {
    this.dir = dir;
    this.snapshot = snapshot || loadKnowledgeStore(dir);
  }

  persist(): string {
    return saveKnowledgeStore(this.snapshot, this.dir);
  }

  touch(): void {
    this.snapshot.updated_at = new Date().toISOString();
  }
}
