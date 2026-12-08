/**
 * Seed data/music with a project-owned epic_trend bed for music_only free-produce.
 * Prefer this local file over on-the-fly lavfi when present.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderMoodMusic } from "../src/audio/musicLibrary.ts";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, "data", "music");
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, "epic_trend_mathbits.mp3");
const r = await renderMoodMusic(out, "epic_trend", 30);
const bytes = fs.statSync(r.localPath).size;
console.log(
  JSON.stringify({
    ok: bytes > 50_000,
    provider: r.provider,
    mood: r.mood,
    durationSec: r.durationSec,
    bytes,
    path: r.localPath,
  })
);
