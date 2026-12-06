import { pollinationsHealth, pollinationsGenerateImage } from "../src/providers/adapters/pollinationsAdapter.js";
import path from "node:path";
import fs from "node:fs";

async function main() {
  const h = await pollinationsHealth();
  console.log(JSON.stringify({ health: h }));
  if (!h.ok) process.exit(0);
  const out = path.resolve("C:/Project/video/server/data/testassets/pollinations_probe.png");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  try {
    const r = await pollinationsGenerateImage(
      "bright sunny desk with coffee cup, vertical photo, vivid colors, no black",
      out
    );
    console.log(JSON.stringify({ ok: true, bytes: fs.statSync(r.localPath).size, path: r.localPath }));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }));
  }
}

main();
