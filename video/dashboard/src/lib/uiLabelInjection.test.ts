/**
 * Guard: UI labels must stay verbatim — no keyword-replacement injection.
 *
 * A past "honesty" sweep rewrote dashboard copy by prefixing labels with
 * "Valid 9:16 CREATE" / "CREATE <noun>" / "Valid CREATE" (e.g. the nav
 * read "Valid 9:16 CREATE · M8.11 one-button" and the hero "CREATE picks
 * a Valid 9:16 CREATE topic"). This test fails if that injected phrasing
 * reappears anywhere in dashboard source, and pins a few labels to their
 * plain wording. CREATE itself stays legal as the button/flow name
 * ("press CREATE", "CREATE job", "CREATE started").
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  formatCreateAudioLabel,
  formatCreateContentFormatLabel,
  formatCreateJobStateLabel,
  formatCreatePipelineStageLabel,
} from "./createUiLabels.js";
import { PRIMARY, QUICK_ACCESS_HUB } from "./navGroups.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(here, "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

// Injected label decorations. Test files are excluded above because the
// guard patterns themselves (and doesNotMatch assertions) name the phrase.
const INJECTED: Array<{ re: RegExp; why: string }> = [
  { re: /Valid 9:16 CREATE/, why: "injected 'Valid 9:16 CREATE' label prefix" },
  { re: /\b(?:Valid|Invalid) CREATE\b/, why: "injected 'Valid/Invalid CREATE' label" },
  { re: /`CREATE \$\{/, why: "label template prefixed with CREATE" },
  {
    re: /["'`]CREATE (?:Voice|Music|TikTok|MP4|M8\.8|Pixabay|Cover|Subtitles|Audio|Quality|Offline|OpenAI|Anthropic|Grok|Gemini|FFmpeg|Remotion|TTS)\b/,
    why: "CREATE prefixed onto a plain noun label",
  },
];

describe("UI labels are verbatim (no keyword-replacement injection)", () => {
  it("dashboard source contains no injected CREATE label phrasing", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(srcRoot)) {
      const text = fs.readFileSync(file, "utf8");
      for (const { re, why } of INJECTED) {
        const m = text.match(re);
        if (m) {
          offenders.push(
            `${path.relative(srcRoot, file)}: ${why} — matched ${JSON.stringify(m[0])}`
          );
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("nav and hub labels are plain", () => {
    assert.deepEqual(
      PRIMARY.map((l) => l.label),
      ["Home", "CREATE"]
    );
    for (const item of QUICK_ACCESS_HUB) {
      assert.doesNotMatch(item.label, /Valid 9:16/);
      assert.doesNotMatch(item.description, /Valid 9:16/);
    }
  });

  it("label helpers return plain wording without CREATE prefixes", () => {
    assert.equal(formatCreateAudioLabel({}), "Music Only · No Voice");
    assert.equal(
      formatCreateAudioLabel({ audioMode: "voice_and_music" }),
      "Voice + Music"
    );
    assert.equal(formatCreateContentFormatLabel("myth_vs_fact"), "Myth vs Fact");
    assert.equal(formatCreateJobStateLabel("QUEUED"), "Queued");
    assert.equal(
      formatCreatePipelineStageLabel("RENDERING"),
      "Render · 60 FPS · Voice+Music"
    );
  });
});
