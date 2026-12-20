import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { attributionForLocalMusic, pickLocalTrendMusic } from "./musicLibrary.js";

describe("license gate lane12", () => {
  it("unknown local track is not commercial-use and never picked", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mb-license-"));
    try {
      // Highest-scoring name, but no attribution catalog entry.
      fs.writeFileSync(path.join(tmp, "epic_trend_viral_unknown.mp3"), "x");
      const attr = attributionForLocalMusic(path.join(tmp, "epic_trend_viral_unknown.mp3"));
      assert.equal(attr.commercialUse, false);
      assert.equal(pickLocalTrendMusic(tmp), null);

      // A catalogued Pixabay track in the same dir is picked instead.
      const pix = path.join(tmp, "pixabay");
      fs.mkdirSync(pix);
      fs.writeFileSync(path.join(pix, "pixabay_calm_123456.mp3"), "y");
      fs.writeFileSync(
        path.join(pix, "ATTRIBUTION.json"),
        JSON.stringify({
          provider: "pixabay",
          license: "Pixabay Content License",
          licenseUrl: "https://pixabay.com/service/license-summary/",
          tracks: [
            {
              id: "123456",
              file: "pixabay_calm_123456.mp3",
              title: "Calm",
              author: "Pixabay creator",
            },
          ],
        })
      );
      const picked = pickLocalTrendMusic(tmp);
      assert.ok(picked && picked.includes("pixabay_calm_123456.mp3"), `picked ${picked}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
