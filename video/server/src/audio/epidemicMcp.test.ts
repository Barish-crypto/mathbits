import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  epidemicAttribution,
  isEpidemicConfigured,
  resolveEpidemicTrackFile,
  type EpidemicRecording,
} from "./epidemicMcp.js";

describe("epidemicMcp", () => {
  it("builds attribution for hq vs preview", () => {
    const rec: EpidemicRecording = {
      id: "82694463-df11-3a97-9a7b-d8a23bcd6106",
      title: "Flow of the River",
      artist: "Experia",
    };
    const hq = epidemicAttribution(rec, "hq");
    assert.equal(hq.provider, "epidemic_sound");
    assert.equal(hq.commercialUse, true);
    assert.equal(hq.author, "Experia");
    assert.match(hq.sourceUrl || "", /epidemicsound\.com/);

    const preview = epidemicAttribution(rec, "preview");
    assert.equal(preview.commercialUse, false);
    assert.match(preview.license, /preview/i);
  });

  it("isEpidemicConfigured reflects key hydration without throwing", () => {
    assert.equal(typeof isEpidemicConfigured(), "boolean");
  });

  it("resolveEpidemicTrackFile returns a cached mp3 when key is present", async () => {
    if (!isEpidemicConfigured()) {
      return; // skip offline CI without key file
    }
    const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "epidemic-cache-"));
    const got = await resolveEpidemicTrackFile({
      terms: ["epic cinematic trailer"],
      cacheDir,
    });
    assert.ok(got, "expected Epidemic track");
    assert.ok(fs.existsSync(got!.localPath));
    assert.ok(fs.statSync(got!.localPath).size > 2000);
    assert.ok(got!.recording.id);
    assert.ok(got!.quality === "hq" || got!.quality === "preview");
  });
});
