/**
 * Filesystem scene store — save / reopen structured 3D scenes.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { VirtualScene } from "./types.js";
import { VirtualWorldEngine } from "../engines/worldEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, "../../..");

export function defaultSceneRoot(): string {
  return path.join(SERVER_ROOT, "data", "virtual_scenes");
}

function scenePath(id: string, root = defaultSceneRoot()): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  if (!safe) throw new Error("invalid_scene_id");
  return path.join(root, `${safe}.json`);
}

export function saveVirtualScene(scene: VirtualScene, root = defaultSceneRoot()): string {
  const eng = new VirtualWorldEngine();
  const v = eng.validate(scene);
  if (!v.ok) throw new Error(`scene_invalid:${v.errors.join(",")}`);
  fs.mkdirSync(root, { recursive: true });
  const updated: VirtualScene = { ...scene, updatedAt: new Date().toISOString() };
  const fp = scenePath(updated.id, root);
  fs.writeFileSync(fp, JSON.stringify(updated, null, 2), "utf8");
  return fp;
}

export function loadVirtualScene(id: string, root = defaultSceneRoot()): VirtualScene {
  const fp = scenePath(id, root);
  if (!fs.existsSync(fp)) throw new Error(`scene_not_found:${id}`);
  const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as VirtualScene;
  if (raw.version !== "m19.1") throw new Error("scene_bad_version");
  return raw;
}

export function listVirtualScenes(root = defaultSceneRoot()): Array<{
  id: string;
  name: string;
  updatedAt: string;
  mode: string;
  path: string;
}> {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const fp = path.join(root, f);
      try {
        const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as VirtualScene;
        return {
          id: raw.id,
          name: raw.name,
          updatedAt: raw.updatedAt,
          mode: raw.mode,
          path: fp,
        };
      } catch {
        return null;
      }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}
