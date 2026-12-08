import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pickLocalTrendMusic, resolveTrendEpicMusic } from "../src/audio/musicLibrary.ts";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "data", "_viz_probe", "epic_bed.mp3");
fs.mkdirSync(path.dirname(out), { recursive: true });
const picked = pickLocalTrendMusic();
const r = await resolveTrendEpicMusic(out, 8);
console.log(
  JSON.stringify({
    picked,
    provider: r.provider,
    mood: r.mood,
    title: r.attribution.title,
    bytes: fs.statSync(r.localPath).size,
    path: r.localPath,
  })
);
