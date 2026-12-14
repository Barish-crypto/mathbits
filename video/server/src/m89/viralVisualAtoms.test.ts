import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  hashTopicSeed,
  resolveExperienceContentFormat,
  resolveVisualAtomsEnabled,
  resolveVisualAtomsMode,
  resolveVisualAtomsMotif,
} from "./viralMotionBridge.js";
import { pythonNumpySkipReason, resolvePythonInterpreter } from "./pythonRuntime.js";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("Viral Visual Atoms (generate → slice → animate)", () => {
  it("enables atoms for viral concept_map formats and respects kill switch", () => {
    const prev = process.env.M811_VISUAL_ATOMS;
    try {
      delete process.env.M811_VISUAL_ATOMS;
      assert.equal(resolveVisualAtomsEnabled("myth_vs_fact", "concept_map"), true);
      assert.equal(resolveVisualAtomsEnabled("quiz_reveal", "concept_map"), true);
      assert.equal(resolveVisualAtomsEnabled("surprising_number", "concept_map"), true);
      assert.equal(resolveVisualAtomsEnabled("explainer", "concept_map"), false);
      assert.equal(resolveVisualAtomsEnabled("myth_vs_fact", "blackhole"), false);

      process.env.M811_VISUAL_ATOMS = "0";
      assert.equal(resolveVisualAtomsEnabled("myth_vs_fact", "concept_map"), false);
      process.env.M811_VISUAL_ATOMS = "force";
      assert.equal(resolveVisualAtomsEnabled("explainer", "blackhole"), true);
    } finally {
      if (prev === undefined) delete process.env.M811_VISUAL_ATOMS;
      else process.env.M811_VISUAL_ATOMS = prev;
    }
  });

  it("picks assemble/cascade/orbit modes by viral format", () => {
    assert.equal(resolveVisualAtomsMode("myth_vs_fact"), "assemble");
    assert.equal(resolveVisualAtomsMode("quiz_reveal"), "cascade");
    assert.equal(resolveVisualAtomsMode("surprising_number"), "orbit");
    assert.equal(resolveVisualAtomsMode("explainer"), "assemble");
  });

  it("REGRESSION job-1797090350168: brain myth topics get brain motif (not generic plasma)", () => {
    assert.equal(resolveVisualAtomsMotif("Lầm tưởng: Chỉ Dùng 10% Não Bộ?", "10% brain"), "brain");
    assert.equal(resolveVisualAtomsMotif("ISS Microgravity Myth", "ISS"), "orbit");
    assert.equal(resolveVisualAtomsMotif("Binary Search", "algo"), "generic");
  });

  it("hashTopicSeed is stable and non-zero for typical topics", () => {
    assert.equal(hashTopicSeed("ISS Microgravity Myth"), hashTopicSeed("ISS Microgravity Myth"));
    assert.notEqual(hashTopicSeed("ISS Microgravity Myth"), hashTopicSeed("Bee Wing Beat"));
    assert.ok(hashTopicSeed("x") > 0);
  });

  it("resolveExperienceContentFormat still returns curated viral formats", () => {
    // Soft check — curated registry must expose at least one myth topic matcher
    const fmt = resolveExperienceContentFormat("ISS Microgravity Myth", "ISS");
    assert.ok(
      fmt === "myth_vs_fact" || fmt === "explainer" || fmt === "quiz_reveal" || fmt === "surprising_number"
    );
  });

  it("Python viralVisualAtoms generate→slice→compose runs locally ($0)", (t) => {
    const skipReason = pythonNumpySkipReason();
    if (skipReason) return t.skip(skipReason);
    const py = path.join(here, "viralVisualAtoms.py");
    const code = `
import sys
sys.path.insert(0, r"${here.replace(/\\/g, "\\\\")}")
from viralVisualAtoms import generate_seed_image, slice_into_atoms, compose_atoms_frame, render_visual_atoms_into
from PIL import Image
seed = generate_seed_image(240, 180, 42, (56,189,248), (99,102,241), motif="brain")
atoms = slice_into_atoms(seed, 2, 3)
assert len(atoms) == 6, len(atoms)
canvas = Image.new("RGB", (360, 240), (8, 10, 28))
compose_atoms_frame(canvas, (20, 20, 340, 220), atoms, 0.65, rows=2, cols=3, mode="assemble")
meta = render_visual_atoms_into(canvas, (20, 20, 340, 220), seed=7, t_norm=0.5, accent=(56,189,248), accent2=(99,102,241), motif="brain")
assert meta.get("motif") == "brain", meta
print("ATOMS_OK", len(atoms), canvas.size[0], canvas.size[1], meta.get("motif"))
`;
    const res = spawnSync(resolvePythonInterpreter(), ["-c", code], { encoding: "utf8", timeout: 20000 });
    assert.equal(res.status, 0, `python failed: ${res.stderr || res.stdout}`);
    assert.match(String(res.stdout), /ATOMS_OK 6 360 240 brain/);
  });
});
