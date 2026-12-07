/**
 * Persist educational knowledge packages under data/knowledge/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { EducationalKnowledgePackage } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const KNOWLEDGE_DATA_ROOT = path.resolve(HERE, "../../data/knowledge");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(KNOWLEDGE_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export function saveKnowledgePackage(pkg: EducationalKnowledgePackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{ id: string; createdAt: string; query: string; knowledgeObjectId: string }> =
    [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: pkg.id,
      createdAt: pkg.createdAt,
      query: pkg.query,
      knowledgeObjectId: pkg.knowledgeObject.id,
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadKnowledgePackage(id: string): EducationalKnowledgePackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as EducationalKnowledgePackage;
  } catch {
    return null;
  }
}

export function listKnowledgePackageIndex(): Array<{
  id: string;
  createdAt: string;
  query: string;
  knowledgeObjectId: string;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      query: string;
      knowledgeObjectId: string;
    }>;
  } catch {
    return [];
  }
}
