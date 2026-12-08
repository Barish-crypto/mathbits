/**
 * Live probe: Epidemic MCP search + resolveEpidemicTrackFile.
 * Key from EPIDEMIC_SOUND_MCP_API_KEY or data/.epidemic_mcp_api_key only.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveEpidemicTrackFile, isEpidemicConfigured } from "../src/audio/epidemicMcp.js";

if (!isEpidemicConfigured()) {
  console.error("No Epidemic MCP key — set EPIDEMIC_SOUND_MCP_API_KEY or data/.epidemic_mcp_api_key");
  process.exit(1);
}

const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "epidemic-probe-"));
const got = await resolveEpidemicTrackFile({
  terms: ["epic cinematic trailer orchestral"],
  cacheDir,
});
console.log(
  got
    ? {
        title: got.recording.title,
        artist: got.recording.artist,
        id: got.recording.id,
        quality: got.quality,
        bytes: fs.statSync(got.localPath).size,
        path: got.localPath,
      }
    : "no track"
);
