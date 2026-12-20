import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { pythonNumpySkipReason, resolvePythonInterpreter } from "./pythonRuntime.js";

import { formatTikTokHashtagsLine } from "../m811/autonomousCreator.js";
import { runM31TikTokIntegration } from "../m811/tiktokIntegration.js";
import { AUTONOMOUS_CURATED_CATALOG, conductAutonomousResearch } from "../m811/topicAndResearch.js";
import { runScientificFactCheck } from "../m811/unifiedContentVerifier.js";
import { estimateSpokenSec } from "../agents/agentHelpers.js";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import {
  CURATED_STEM_REGISTRY,
  findCuratedStemSpec,
  resolveCuratedDiagramLabels,
  resolveCuratedDiagramType,
  type CuratedDiagramType,
} from "../m87/curatedStemRegistry.js";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { resolveDomainTheme } from "./motionGraphics.js";
import { buildSemanticExperiencePlan } from "../m87/templatesAndPlanner.js";
import { localizeMetricLabel, localizeSceneContent, localizeTopicTitle, splitViralVietnameseCues } from "./videoLocalization.js";
import {
  getViralHookLines,
  renderViralMotionVideoOnly,
  resolveExperienceContentFormat,
  resolveViralVisualMode,
  shouldUseSimulationStatPills,
} from "./viralMotionBridge.js";
import {
  buildSceneVoiceoverText,
  buildTransitionSfxFilter,
  resolveViralBgmDuckVolume,
  resolveViralTtsRatePercent,
} from "./videoExporter.js";

const PROJECTILE_RE = /projectile|ném xiên|nem xien|free\s*fall|rơi tự do|roi tu do|trajectory|quỹ đạo ném|trọng trường|gravity/i;
const SORT_RE = /sort|sắp xếp|sap xep/i;
const CALCULUS_RE = /calculus|derivative|integral|đạo hàm|dao ham|tích phân|tich phan|giải tích|giai tich/i;

describe("M8.9 — viral visual routing never borrows an unrelated visual", () => {
  it("Special Relativity (physics, no dedicated visual) uses the neutral concept stage, not projectile", () => {
    assert.equal(resolveViralVisualMode("Special Relativity Time Dilation", "Special Relativity Time Dilation", "physics").visualMode, "concept");
  });

  it("Explicit projectile topics keep the physics projectile visual", () => {
    assert.equal(resolveViralVisualMode("Projectile Motion Launch Angle", "Projectile Motion", "physics").visualMode, "physics");
    assert.equal(resolveViralVisualMode("Ném xiên", "Ném xiên", "physics").visualMode, "physics");
  });

  it("Bloom Filter (algorithms, no dedicated visual) never falls back to merge-sort bars", () => {
    assert.equal(resolveViralVisualMode("Bloom Filter Probabilistic Set", "Bloom Filter", "algorithms").visualMode, "concept");
  });

  it("Huffman / Trie / Knapsack (algorithms) use concept, while explicit sorts keep sorting", () => {
    for (const t of ["Huffman Coding Compression", "Trie Prefix Tree", "Knapsack Dynamic Programming"]) {
      assert.equal(resolveViralVisualMode(t, t, "algorithms").visualMode, "concept", t);
    }
    assert.equal(resolveViralVisualMode("QuickSort", "QuickSort", "algorithms").visualMode, "sorting");
  });

  it("Euler Identity (mathematics) uses concept, while real calculus keeps the calculus visual", () => {
    assert.equal(resolveViralVisualMode("Euler Identity Beautiful Equation", "Euler Identity", "mathematics").visualMode, "concept");
    assert.equal(resolveViralVisualMode("Calculus Derivatives", "Calculus", "mathematics").visualMode, "mathematics");
  });

  it("Domain visuals are kept only for topics that really match them", () => {
    assert.equal(resolveViralVisualMode("Bitcoin Proof of Work", "Bitcoin", "cryptography").visualMode, "cryptography");
    assert.equal(resolveViralVisualMode("Diffie-Hellman Key Exchange", "Diffie-Hellman", "cryptography").visualMode, "concept");
    assert.equal(resolveViralVisualMode("Neural Network Forward Propagation", "Neural Network", "ai").visualMode, "ai");
    assert.equal(resolveViralVisualMode("K-Means Clustering", "K-Means", "ai").visualMode, "concept");
    assert.equal(resolveViralVisualMode("ATP Synthase Energy Factory", "ATP Synthase", "biology").visualMode, "concept");
  });

  it("REGRESSION m811_job_1796950865956_402205: Neuron Action Potential gets 3 curated scenes and dedicated action_potential visual", () => {
    const topic = "Neuron Action Potential";
    assert.equal(resolveViralVisualMode(topic, topic, "biology").visualMode, "action_potential");
    const plan = buildSemanticExperiencePlan(topic);
    assert.equal(plan.domain, "biology");
    assert.equal(plan.scenes.length, 3);
    assert.deepEqual(
      plan.scenes.map((s) => s.sceneKey),
      ["action_potential_resting", "action_potential_depolarization", "action_potential_myelin"]
    );
    const text = JSON.stringify(plan.scenes);
    assert.match(text, /-70 mV/);
    assert.match(text, /-55 mV/);
    assert.match(text, /\+40 mV/);
  });

  it("REGRESSION m811_job_1796951131079_2794dd: Gravitational Lensing & non-Bohr Chemistry never get Solar System/Kepler or Bohr/pH scripts or visuals", () => {
    const lensing = "Gravitational Lensing Spacetime";
    assert.equal(resolveViralVisualMode(lensing, lensing, "astronomy").visualMode, "concept");
    const lensingPlan = buildSemanticExperiencePlan(lensing);
    const fakeLensingExp = {
      topic: lensing,
      title: lensingPlan.title,
      domain: "astronomy",
      scenes: lensingPlan.scenes,
    } as any;
    for (let i = 0; i < lensingPlan.scenes.length; i++) {
      const loc = localizeSceneContent(
        {
          sceneId: `sc-${i}`,
          title: lensingPlan.scenes[i]!.title,
          purpose: lensingPlan.scenes[i]!.purpose,
          conceptsCovered: lensingPlan.scenes[i]!.concepts,
          durationSec: 6,
          subtitleCues: [],
        } as any,
        fakeLensingExp,
        i,
        "vi"
      );
      const blob = `${loc.title} ${loc.purpose} ${loc.subtitleCues.map((c) => c.text).join(" ")}`.toLowerCase();
      assert.doesNotMatch(blob, /kepler|sao thủy|hệ mặt trời|cận nhật/, `Lensing scene ${i} hijacked by Solar System script: ${blob}`);
    }

    const catalyst = "Catalyst Activation Energy";
    assert.equal(resolveViralVisualMode(catalyst, catalyst, "chemistry").visualMode, "concept");
    assert.equal(resolveViralVisualMode("Solar System Planetary Orbits", "Solar System", "astronomy").visualMode, "astronomy");
    assert.equal(resolveViralVisualMode("Atomic Structure and pH Scale", "Atomic Structure", "chemistry").visualMode, "chemistry");
  });

  it("REGRESSION m811_job_1796951989549_174acd: concept stage renders end-to-end via viralMotionRenderer.py (never crashes/falls back to legacy FFmpeg)", async (t) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m89-concept-e2e-"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Catalyst Activation Energy" });
      const destMp4 = path.join(tmpDir, "viral_concept.mp4");
      // Python renderer needs numpy+Pillow; skip explicitly when the
      // environment lacks them (CI), run for real when present.
      const numpySkip = pythonNumpySkipReason();
      if (numpySkip) return t.skip(numpySkip);
      const ok = await renderViralMotionVideoOnly({
        experience: exp,
        sceneSnapshots: null,
        sceneDurs: [1, 1],
        width: 540,
        height: 960,
        fps: 15,
        bitrateKbps: 1200,
        tempDir: tmpDir,
        destVideoPath: destMp4,
        timeoutMs: 60_000,
      });
      assert.equal(ok, true, "renderViralMotionVideoOnly must succeed for concept visual mode");
      assert.ok(fs.existsSync(destMp4) && fs.statSync(destMp4).size > 5000, "Output MP4 must exist and be non-empty");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("REGRESSION m811_job_1796952438213_6ce4f1: ALL 66 catalog topics produce >=3 curated scenes with real Vietnamese content and ZERO generic boilerplate", () => {
    const genericOffenders: string[] = [];
    const boilerplateOffenders: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const plan = buildSemanticExperiencePlan(entry.topic);
      if (plan.scenes.length < 3 || plan.scenes.some((s) => s.sceneKey === "gen_concept_intro" || s.sceneKey === "gen_interactive_lab")) {
        genericOffenders.push(`${entry.topic} (${plan.scenes.length} scenes: ${plan.scenes.map((s) => s.sceneKey).join(",")})`);
        continue;
      }
      const fakeExp = {
        topic: entry.topic,
        title: plan.title,
        domain: plan.domain,
        scenes: plan.scenes,
      } as any;
      for (let i = 0; i < plan.scenes.length; i++) {
        const sc = plan.scenes[i]!;
        const loc = localizeSceneContent(
          {
            sceneId: `sc-${i}`,
            sceneKey: sc.sceneKey,
            title: sc.title,
            purpose: sc.purpose,
            conceptsCovered: sc.concepts,
            durationSec: sc.durationSec,
            subtitleCues: [],
          } as any,
          fakeExp,
          i,
          "vi"
        );
        const blob = `${loc.title} ${loc.purpose} ${loc.subtitleCues.map((c) => c.text).join(" ")}`;
        if (/qua mô hình tính toán trực quan|điều chỉnh các tham số của|khảo sát tham số trực tiếp/i.test(blob)) {
          boilerplateOffenders.push(`${entry.topic} scene ${i}: ${blob.slice(0, 100)}`);
        }
      }
    }
    assert.deepEqual(genericOffenders, [], `Catalog topics still hitting 2-scene generic fallback:\n${genericOffenders.join("\n")}`);
    assert.deepEqual(boilerplateOffenders, [], `Catalog topics still emitting generic boilerplate:\n${boilerplateOffenders.join("\n")}`);
  });

  it("Invariant over the whole catalog: physics/sorting/calculus visuals only for matching topics", () => {
    const offenders: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const { visualMode } = resolveViralVisualMode(entry.topic, entry.topic, entry.domain);
      if (visualMode === "physics" && !PROJECTILE_RE.test(entry.topic)) offenders.push(`${entry.topic} -> physics`);
      if (visualMode === "sorting" && !SORT_RE.test(entry.topic)) offenders.push(`${entry.topic} -> sorting`);
      if (visualMode === "mathematics" && !CALCULUS_RE.test(entry.topic)) offenders.push(`${entry.topic} -> mathematics`);
    }
    assert.deepEqual(offenders, [], `Unrelated visual leakage:\n${offenders.join("\n")}`);
  });

  it("All 44 animated STEM diagram archetypes render cleanly with motion in both 9:16 and 16:9, and every curated topic maps 1-to-1 to a dedicated archetype", (t) => {
    const validTypes = new Set<CuratedDiagramType>([
      "tree_nodes",
      "concept_map",
      "trie_prefix",
      "merkle_hash",
      "ring_hash",
      "lagrange_orbits",
      "unit_circle",
      "einstein_lens",
      "bell_curve",
      "activation_curve",
      "loss_valley",
      "wave_pulse",
      "doppler_rings",
      "light_clock",
      "meissner_levitation",
      "cmb_skymap",
      "clusters",
      "diffusion_denoise",
      "q_gridworld",
      "mandelbrot_set",
      "crypto_exchange",
      "elliptic_curve",
      "zkp_cave",
      "three_doors",
      "dart_circle",
      "grid_kernel",
      "dp_table",
      "bloom_bits",
      "molecular_rotor",
      "hydrogen_lattice",
      "ribosome_mrna",
      "epigenetic_switch",
      "battery_cell",
      "electrolysis_cell",
      "nuclear_fusion",
      "airflow_foil",
      "pulsar_beam",
      "vein_skin",
      "body_heat",
      "mirror_reflection",
      "birthday_pairs",
      "orbit_gravity",
      "pressure_phase",
      "wave_medium",
      "body_sense",
      "scale_pairs",
      "material_state",
    ]);
    const seenDiagramTypes = new Map<CuratedDiagramType, string>();
    for (const spec of CURATED_STEM_REGISTRY) {
      const dt = resolveCuratedDiagramType(spec);
      assert.ok(validTypes.has(dt), `Curated topic ${spec.id} resolved invalid diagramType: ${dt}`);
      const isViralCompact =
        spec.contentFormat === "myth_vs_fact" ||
        spec.contentFormat === "quiz_reveal" ||
        spec.contentFormat === "surprising_number";
      if (!isViralCompact) {
        assert.ok(
          !seenDiagramTypes.has(dt),
          `Curated topic ${spec.id} shares diagramType ${dt} with ${seenDiagramTypes.get(dt)} — every explainer STEM topic must have a dedicated archetype`,
        );
        seenDiagramTypes.set(dt, spec.id);
      }
      if (spec.id === "monty_hall") {
        assert.equal(dt, "three_doors", "Monty Hall must use three_doors archetype, never crypto_exchange");
      }
      if (spec.id === "doppler_effect") {
        assert.equal(dt, "doppler_rings", "Doppler must use doppler_rings wavefront archetype, never a 1D sine wave_pulse");
      }
      if (spec.id === "monte_carlo_pi") {
        assert.equal(dt, "dart_circle", "Monte Carlo Pi must use dart_circle archetype");
      }
      if (spec.id === "gradient_descent") {
        assert.equal(dt, "loss_valley", "Gradient Descent must use convex loss_valley archetype, never bell_curve");
      }
      if (spec.id === "mandelbrot_fractal") {
        assert.equal(dt, "mandelbrot_set", "Mandelbrot Set must use real mandelbrot_set archetype");
      }
      if (spec.id === "euler_identity") {
        assert.equal(dt, "unit_circle", "Euler Identity must use complex plane unit_circle archetype");
      }
      if (spec.id === "lagrange_points") {
        assert.equal(dt, "lagrange_orbits", "Lagrange Points must use lagrange_orbits archetype");
      }
      if (spec.id === "hydrogen_bonding") {
        assert.equal(dt, "hydrogen_lattice", "Hydrogen Bonding must use hydrogen_lattice archetype");
      }
      if (spec.id === "special_relativity") {
        assert.equal(dt, "light_clock", "Special Relativity must use light_clock archetype");
      }
      if (spec.id === "superconductivity") {
        assert.equal(dt, "meissner_levitation", "Superconductivity must use meissner_levitation archetype");
      }
      if (spec.id === "cosmic_microwave_background") {
        assert.equal(dt, "cmb_skymap", "CMB must use Planck cmb_skymap archetype");
      }
      if (spec.id === "diffusion_models") {
        assert.equal(dt, "diffusion_denoise", "Diffusion Models must use diffusion_denoise archetype");
      }
      if (spec.id === "q_learning") {
        assert.equal(dt, "q_gridworld", "Q-Learning must use q_gridworld archetype");
      }
      if (spec.id === "elliptic_curve_crypto") {
        assert.equal(dt, "elliptic_curve", "ECC must use elliptic_curve archetype");
      }
      if (spec.id === "zero_knowledge_proof") {
        assert.equal(dt, "zkp_cave", "ZKP must use zkp_cave archetype");
      }
      if (spec.id === "bloom_filter") {
        assert.equal(dt, "bloom_bits", "Bloom Filter must use bloom_bits archetype");
      }
      if (spec.id === "catalyst_activation") {
        assert.equal(dt, "activation_curve", "Catalyst Activation must use activation_curve archetype, never bell_curve");
      }
      if (spec.id === "knapsack_dp") {
        assert.equal(dt, "dp_table", "0/1 Knapsack DP must use dp_table archetype, never CNN grid_kernel");
      }
      if (spec.id === "trie_autocomplete") {
        assert.equal(dt, "trie_prefix", "Trie Autocomplete must use trie_prefix archetype");
      }
      if (spec.id === "merkle_tree") {
        assert.equal(dt, "merkle_hash", "Merkle Tree must use merkle_hash archetype");
      }
      if (spec.id === "neutron_star_pulsar") {
        assert.equal(dt, "pulsar_beam", "Neutron Star Pulsar must use pulsar_beam archetype, never airflow_foil");
      }
      if (spec.id === "gravitational_lensing") {
        assert.equal(dt, "einstein_lens", "Gravitational Lensing must use einstein_lens archetype");
      }
      if (spec.id === "solid_state_battery") {
        assert.equal(dt, "battery_cell", "Solid-State Battery must use battery_cell archetype");
      }
      if (spec.id === "electrolysis_water") {
        assert.equal(dt, "electrolysis_cell", "Water Electrolysis must use electrolysis_cell archetype");
      }
      if (spec.id === "nuclear_fusion") {
        assert.equal(dt, "nuclear_fusion", "Nuclear Fusion must use nuclear_fusion archetype");
      }
      if (spec.id === "mrna_vaccine") {
        assert.equal(dt, "ribosome_mrna", "mRNA Vaccine must use ribosome_mrna archetype, never DNA biology hijack");
      }
      if (spec.id === "epigenetics") {
        assert.equal(dt, "epigenetic_switch", "Epigenetics must use epigenetic_switch archetype, never DNA biology hijack");
      }
      if (spec.id === "cnn_convolution") {
        assert.equal(dt, "grid_kernel", "CNN Convolution must use grid_kernel archetype");
      }
    }

    const pyCheck = [
      "import sys, numpy as np",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "fonts = v.build_fonts(1.0)",
      "accent = (34, 211, 238)",
      "archetypes = ('tree_nodes', 'concept_map', 'trie_prefix', 'merkle_hash', 'ring_hash', 'lagrange_orbits', 'unit_circle', 'einstein_lens', 'bell_curve', 'activation_curve', 'loss_valley', 'wave_pulse', 'doppler_rings', 'light_clock', 'meissner_levitation', 'cmb_skymap', 'clusters', 'diffusion_denoise', 'q_gridworld', 'mandelbrot_set', 'crypto_exchange', 'elliptic_curve', 'zkp_cave', 'three_doors', 'dart_circle', 'grid_kernel', 'dp_table', 'bloom_bits', 'molecular_rotor', 'hydrogen_lattice', 'ribosome_mrna', 'epigenetic_switch', 'battery_cell', 'electrolysis_cell', 'nuclear_fusion', 'airflow_foil', 'pulsar_beam', 'vein_skin', 'body_heat', 'orbit_gravity', 'pressure_phase', 'wave_medium', 'body_sense', 'scale_pairs', 'material_state')",
      "for (W, H, rect) in ((1080, 1920, (52, 420, 1028, 1290)), (1920, 1080, (70, 260, 1180, 960))):",
      "    for dt in archetypes:",
      "        for sc_i in ((0, 2) if dt == 'three_doors' else (0,)):",
      "            frames = []",
      "            for step in (0.15, 0.55, 0.85):",
      "                im = Image.new('RGB', (W, H), (8, 12, 24))",
      "                dr = ImageDraw.Draw(im)",
      "                meta = {'diagramType': dt, 'conceptCards': ['Buoc 1: Khoi tao', 'Buoc 2: Xu ly luong', 'Buoc 3: Ket qua toi uu']}",
      "                v.draw_concept_stage(dr, rect, step * 6.0, step, sc_i, accent, fonts, meta)",
      "                frames.append(np.asarray(im.crop(rect), dtype=np.float32))",
      "            d1 = float(np.mean(np.abs(frames[1] - frames[0])))",
      "            d2 = float(np.mean(np.abs(frames[2] - frames[1])))",
      "            assert max(d1, d2) > 0.25, f'{dt} sc={sc_i} ({W}x{H}) static frame delta too low: {d1:.3f}, {d2:.3f}'",
      "print('OK_ALL_ARCHETYPES')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 45_000 });
    assert.match(out, /OK_ALL_ARCHETYPES/);
  });

  it("REGRESSION m811_job_1796953642814_58765a: Monty Hall gets Vietnamese cover title and ZERO Calculus/domain caption hijacks across M31 TikTok integration", async () => {
    const titleVi = localizeTopicTitle("Monty Hall Probability Paradox", "Monty Hall Probability Paradox", "vi");
    assert.equal(titleVi, "Nghịch lý Xác suất Monty Hall");

    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Monty Hall Probability Paradox" });
    const m31 = await runM31TikTokIntegration({
      experience: exp,
      research: null,
      locale: "vi",
    });
    const desc = m31.distribution.tiktokMetadata.description;
    assert.doesNotMatch(desc, /f'\(x\)|đạo hàm|tích phân|∫x\^2/i, `Monty Hall TikTok caption hijacked by Calculus: ${desc}`);
    assert.match(desc, /Monty Hall|cửa|2\/3|50\/50/i, `Expected authentic Monty Hall TikTok caption, got: ${desc}`);
  });

  it("CATALOG-WIDE GUARDRAIL (66/66): zero English cover titles, zero M31 TikTok caption hijacks, and zero Pillow .notdef tofu glyphs", async (t) => {
    const composer = new M87ExperienceComposerEngine();
    const titleIssues: string[] = [];
    const captionIssues: string[] = [];

    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const exp = await composer.composeFromTopic({ topic: entry.topic });
      const titleVi = localizeTopicTitle(exp.title, entry.topic, "vi");
      const tLow = entry.topic.toLowerCase();

      // Must be localized into Vietnamese (not raw English passthrough)
      if (titleVi === entry.topic || (/^[A-Za-z0-9\s\-&:+/()]+$/.test(titleVi) && !/sao neutron/i.test(titleVi))) {
        titleIssues.push(`UNLOCALIZED_TITLE: ${entry.topic} => ${titleVi}`);
      }
      if (/bohr|thang đo ph/i.test(titleVi) && !/atomic|ph\b|bohr/.test(tLow)) {
        titleIssues.push(`TITLE_BOHR_HIJACK: ${entry.topic} => ${titleVi}`);
      }
      if (/nhân đôi dna|dịch mã gen/i.test(titleVi) && !/dna/.test(tLow)) {
        titleIssues.push(`TITLE_DNA_HIJACK: ${entry.topic} => ${titleVi}`);
      }

      const m31 = await runM31TikTokIntegration({
        experience: exp,
        research: null,
        locale: "vi",
      });
      const desc = m31.distribution.tiktokMetadata.description;
      if (/f'\(x\)|∫x\^2/i.test(desc) && !/calculus|derivative|integral/.test(tLow)) {
        captionIssues.push(`CAP_CALC_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
      if (/sao hỏa|ném xiên/i.test(desc) && !/projectile/.test(tLow)) {
        captionIssues.push(`CAP_PROJ_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
      if (/bohr|thang đo ph/i.test(desc) && !/atomic|ph\b|bohr/.test(tLow)) {
        captionIssues.push(`CAP_BOHR_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
      if (/bitcoin|sha-?256/i.test(desc) && !/bitcoin/.test(tLow)) {
        captionIssues.push(`CAP_BTC_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
      if (/sao mộc|kepler/i.test(desc) && !/solar|kepler/.test(tLow)) {
        captionIssues.push(`CAP_SOLAR_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
      if (/nhân đôi dna|bộ ba codon/i.test(desc) && !/dna/.test(tLow)) {
        captionIssues.push(`CAP_DNA_HIJACK: ${entry.topic} => ${desc.split("\n")[0]}`);
      }
    }

    assert.deepEqual(titleIssues, [], `Cover/title localization defects:\n${titleIssues.join("\n")}`);
    assert.deepEqual(captionIssues, [], `TikTok M31 caption hijack defects:\n${captionIssues.join("\n")}`);

    // Verify ZERO Pillow .notdef tofu glyphs across all rendered strings in registry, localization & renderer
    const tofuCheck = [
      "import sys, pathlib",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "fonts = v.build_fonts(1.0)",
      "files = ['src/m87/curatedStemRegistry.ts', 'src/m89/viralMotionRenderer.py', 'src/m89/videoLocalization.ts', 'src/m89/viralMotionBridge.ts']",
      "raw = ''",
      "for fp in files:",
      "    for line in pathlib.Path(fp).read_text(encoding='utf-8').splitlines():",
      "        s = line.strip()",
      "        if s.startswith('//') or s.startswith('#') or s.startswith('*'): continue",
      "        raw += line",
      "chars = sorted(set(ch for ch in raw if ord(ch) > 127))",
      "for k in ('bold_sm', 'reg_sm', 'mono_xs'):",
      "    f = fonts[k]",
      "    notdef = bytes(f.getmask('\\uffff'))",
      "    bad = [(c, hex(ord(c))) for c in chars if bytes(f.getmask(c)) == notdef]",
      "    assert not bad, f'Tofu glyphs found in {k}: {bad}'",
      "print('OK_ZERO_TOFU_GLYPHS')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const tofuOut = execFileSync(resolvePythonInterpreter(), ["-c", tofuCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 30_000 });
    assert.match(tofuOut, /OK_ZERO_TOFU_GLYPHS/);
  });

  it("TikTok post_ready hashtag formatter always prefixes every tag with #", () => {
    assert.equal(
      formatTikTokHashtagsLine(["MathBits", "#ThuatToan", "  STEM  ", ""]),
      "#MathBits #ThuatToan #STEM"
    );
    assert.equal(formatTikTokHashtagsLine([]), "#MathBits");
    assert.equal(formatTikTokHashtagsLine(undefined), "#MathBits");
  });

  it("CATALOG-WIDE SUBTITLE & PILL HYGIENE (66/66): zero dangling ,;: cue endings, all cues <= 68 chars, all curated statPills <= 20 chars", async () => {
    const composer = new M87ExperienceComposerEngine();
    const cueIssues: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const exp = await composer.composeFromTopic({ topic: entry.topic });
      for (let i = 0; i < exp.scenes.length; i++) {
        const loc = localizeSceneContent(exp.scenes[i]!, exp, i, "vi");
        for (const c of loc.subtitleCues ?? []) {
          const t = c.text.trim();
          if (/[,;:]$/.test(t)) cueIssues.push(`DANGLING_PUNCT(${entry.topic} s${i}): ${t}`);
          if (t.length > 68) cueIssues.push(`LONG_CUE(${t.length} ${entry.topic} s${i}): ${t}`);
        }
      }
    }
    const pillIssues: string[] = [];
    for (const spec of CURATED_STEM_REGISTRY) {
      for (const [k, v] of spec.statPills) {
        if (v.length > 20) pillIssues.push(`LONG_PILL(${v.length} ${spec.id}): ${k}=${v}`);
      }
    }
    assert.deepEqual(cueIssues, [], `Subtitle hygiene defects:\n${cueIssues.join("\n")}`);
    assert.deepEqual(pillIssues, [], `Stat pill length defects:\n${pillIssues.join("\n")}`);
  });

  it("CATALOG-WIDE RESEARCH PROVENANCE GUARDRAIL (66/66): conductAutonomousResearch never leaks Bitcoin/Calculus/Projectile/Bohr/Kepler/DNA facts onto unrelated topics", () => {
    const leaks: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const sem = buildM810SemanticTruth(entry.topic, "vi");
      const res = conductAutonomousResearch(sem);
      const blob = (res.establishedFacts ?? []).join(" | ");
      const tLow = entry.topic.toLowerCase();
      if ((res.establishedFacts?.length ?? 0) < 2) {
        leaks.push(`FEW_FACTS(${entry.topic})`);
      }
      if (/80-byte block header|bitcoin proof of work/i.test(blob) && !/bitcoin/.test(tLow)) {
        leaks.push(`RES_BTC_LEAK(${entry.topic})`);
      }
      if (/simpson'?s rule|f'\(x0\)/i.test(blob) && !/calculus|derivative|integral/.test(tLow)) {
        leaks.push(`RES_CALC_LEAK(${entry.topic})`);
      }
      if (/r = \(v0\^2 sin\(2 theta\)\)/i.test(blob) && !/projectile/.test(tLow)) {
        leaks.push(`RES_PROJ_LEAK(${entry.topic})`);
      }
      if (/neutral carbon atom \(z = 6\)/i.test(blob) && !/atomic|ph\b|bohr/.test(tLow)) {
        leaks.push(`RES_BOHR_LEAK(${entry.topic})`);
      }
      if (/kepler'?s second law.*jupiter/i.test(blob) && !/solar|kepler/.test(tLow)) {
        leaks.push(`RES_SOLAR_LEAK(${entry.topic})`);
      }
      if (/okazaki fragments|helicase unwinds/i.test(blob) && !/dna/.test(tLow)) {
        leaks.push(`RES_DNA_LEAK(${entry.topic})`);
      }
    }
    assert.deepEqual(leaks, [], `Research provenance domain leaks:\n${leaks.join("\n")}`);
  });

  it("CATALOG-WIDE M8.10 SEMANTIC TRUTH & DIAGRAM LABELS GUARDRAIL (66/66): zero Bohr/domain hijacks and every curated topic has Vietnamese diagram labels", () => {
    const semIssues: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const sem = buildM810SemanticTruth(entry.topic, "vi");
      const blob = [...sem.coreConcepts, ...(sem.relevantScientificModels ?? [])].join(" | ");
      const tLow = entry.topic.toLowerCase();
      if (/bohr atomic shells|logarithmic ph scale/i.test(blob) && !/atomic|ph\b|bohr/.test(tLow)) {
        semIssues.push(`SEM_BOHR_HIJACK(${entry.topic}): ${blob.slice(0, 80)}`);
      }
      if (sem.domain !== entry.domain) {
        semIssues.push(`SEM_DOMAIN_MISMATCH(${entry.topic}): expected=${entry.domain} got=${sem.domain}`);
      }
    }
    assert.deepEqual(semIssues, [], `M8.10 semantic truth defects:\n${semIssues.join("\n")}`);

    for (const spec of CURATED_STEM_REGISTRY) {
      const lbls = resolveCuratedDiagramLabels(spec);
      assert.ok(lbls && lbls[0].length > 3 && lbls[1].length > 3, `Missing diagramLabels for curated topic ${spec.id}`);
    }
  });

  it("CATALOG-WIDE ZERO-TRUNCATION TYPOGRAPHY GUARDRAIL (66/66): zero purpose/hook/title/stage-footer overflows at 9:16 content_w=929, and zero card/pill/KEY overflows", async (t) => {
    const composer = new M87ExperienceComposerEngine();
    const purposes: Array<{ topic: string; sceneIdx: number; purpose: string }> = [];
    const hooks: Array<{ topic: string; lines: string[] }> = [];
    const titles: Array<{ topic: string; sceneIdx: number; title: string }> = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const exp = await composer.composeFromTopic({ topic: entry.topic });
      hooks.push({ topic: entry.topic, lines: getViralHookLines(exp.topic, exp.title, "vi") });
      const curatedSpec = findCuratedStemSpec(entry.topic);
      if (curatedSpec) {
        assert.ok(
          exp.scenes[0]?.sceneId.includes("curated_"),
          `Curated topic "${entry.topic}" (${curatedSpec.id}) was hijacked in M8.7 planner by ${exp.scenes[0]?.sceneId} (${exp.title})`
        );
        const vm = resolveViralVisualMode(exp.topic, exp.title, exp.domain);
        assert.equal(
          vm.visualMode,
          "concept",
          `Curated topic "${entry.topic}" (${curatedSpec.id}) was hijacked in resolveViralVisualMode by "${vm.visualMode}"`
        );
        const loc0 = localizeSceneContent(exp.scenes[0]!, exp, 0, "vi");
        assert.equal(
          loc0.purpose,
          curatedSpec.scenes[0].purpose,
          `Curated topic "${entry.topic}" (${curatedSpec.id}) purpose was hijacked in localizeSceneContent: got "${loc0.purpose}"`
        );
      }
      for (let i = 0; i < exp.scenes.length; i++) {
        const loc = localizeSceneContent(exp.scenes[i]!, exp, i, "vi");
        purposes.push({ topic: entry.topic, sceneIdx: i, purpose: loc.purpose });
        titles.push({ topic: entry.topic, sceneIdx: i, title: loc.title });
      }
    }
    const curatedPayload = CURATED_STEM_REGISTRY.map((s) => ({
      id: s.id,
      keyFormula: s.keyFormula,
      statPills: s.statPills,
      cards: s.scenes.flatMap((sc) => sc.cards),
    }));
    const pyCheck = [
      "import ast, sys, json",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "im = Image.new('RGB', (1080, 1920)); dr = ImageDraw.Draw(im); f = v.build_fonts(1.0)",
      "payload = json.loads(sys.stdin.read())",
      "over = []",
      "for h in payload['hooks']:",
      "    lines = h['lines']",
      "    joined = ' '.join(' '.join(lines).split())",
      "    hl, hf = v.fit_headline(dr, joined, 929, f['hook'].size)",
      "    if ' '.join(hl) != joined or len(hl) > 3 or hf.size < 42:",
      "        over.append(f\"HOOK_OVER({h['topic']}): {len(hl)} lines font {hf.size}\")",
      "for t in payload['titles']:",
      "    if t['sceneIdx'] == 0: continue",
      "    joined_t = ' '.join(t['title'].split())",
      "    tl, tf = v.fit_headline(dr, joined_t, 929, f['hook'].size)",
      "    if ' '.join(tl) != joined_t or len(tl) > 3 or tf.size < 42:",
      "        over.append(f\"TITLE_OVER({t['topic']}#s{t['sceneIdx']}): {len(tl)} lines font {tf.size}\")",
      "for item in payload['purposes']:",
      "    joined_p = ' '.join(item['purpose'].split())",
      "    pl, pf = v.fit_text_block(dr, joined_p, 929, f['reg_sm'].size, min_size=26, max_lines=2, candidates=v.REG_FONTS)",
      "    if ' '.join(pl) != joined_p or len(pl) > 2:",
      "        over.append(f\"PURP_OVER({item['topic']}#s{item['sceneIdx']}): {len(pl)} lines\")",
      "for s in payload['curated']:",
      "    kl, kf = v.fit_text_block(dr, s['keyFormula'], 889, f['mono_sm'].size, min_size=20, max_lines=2, candidates=v.MONO_FONTS)",
      "    if ' '.join(kl) != ' '.join(s['keyFormula'].split()) or len(kl) > 2:",
      "        over.append(f\"KEY_OVER({s['id']})\")",
      "    for _, val in s['statPills']:",
      "        if dr.textbbox((0, 0), val, font=f['bold_md'])[2] > 889:",
      "            over.append(f\"PILL_OVER({s['id']}): {val}\")",
      "    for card in s['cards']:",
      "        cl, cf = v._fit_label_lines(dr, card, f, 700, max_lines=2)",
      "        if ' '.join(cl) != ' '.join(card.split()):",
      "            over.append(f\"CARD_OVER({s['id']}): {card}\")",
      "# Guard all stage footer/header string literals in viralMotionRenderer.py against 9:16 stage width (>855px at mono_xs)",
      "src_py = open('src/m89/viralMotionRenderer.py', encoding='utf-8').read()",
      "tree = ast.parse(src_py)",
      "doclines = {n.body[0].value.lineno for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.Module)) and n.body and isinstance(n.body[0], ast.Expr) and isinstance(n.body[0].value, ast.Constant)}",
      "for n in ast.walk(tree):",
      "    if isinstance(n, ast.Constant) and isinstance(n.value, str) and n.lineno not in doclines:",
      "        s_val = n.value.strip()",
      "        if len(s_val) >= 60 and '\\n' not in s_val and not s_val.startswith(('^', 'C:\\\\', '/')):",
      "            if dr.textbbox((0, 0), s_val, font=f['mono_xs'])[2] > 855:",
      "                over.append(f'STAGE_STR_OVER(L{n.lineno}): {s_val[:48]}')",
      "assert not over, 'Typography overflows: ' + '; '.join(over[:10])",
      "print('OK_ZERO_TRUNCATION_66')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], {
      cwd: process.cwd(),
      input: JSON.stringify({ purposes, hooks, titles, curated: curatedPayload }),
      encoding: "utf8",
      timeout: 30_000,
    });
    assert.match(out, /OK_ZERO_TRUNCATION_66/);
  });

  it("CLASSIC STAGE MOTION GUARDRAIL (31 stages x 3 scenes x 9:16 & 16:9 = 186 renders): zero crashes and zero frozen/static frames", (t) => {
    const pyCheck = [
      "import sys, numpy as np",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "fonts = v.build_fonts(1.0)",
      "accent = (34, 211, 238)",
      "ev_q = v.build_sorting_events('quick_sort', [72, 34, 88, 19, 61, 45, 93, 27])",
      "ev_m = v.build_sorting_events('merge_sort', [72, 34, 88, 19, 61, 45, 93, 27])",
      "ev_b = v.build_sorting_events('bubble_sort', [72, 34, 88, 19, 61, 45, 93, 27])",
      "modes = [",
      "    ('sorting_quick', lambda dr, r, t, tn, si: v.draw_sorting_stage(dr, r, t, tn, (si + tn) / 3.0, si, 'quick_sort', ev_q, accent, fonts)),",
      "    ('sorting_merge', lambda dr, r, t, tn, si: v.draw_sorting_stage(dr, r, t, tn, (si + tn) / 3.0, si, 'merge_sort', ev_m, accent, fonts)),",
      "    ('sorting_bubble', lambda dr, r, t, tn, si: v.draw_sorting_stage(dr, r, t, tn, (si + tn) / 3.0, si, 'bubble_sort', ev_b, accent, fonts)),",
      "    ('ai', lambda dr, r, t, tn, si: v.draw_neural_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('binary_search', lambda dr, r, t, tn, si: v.draw_binary_search_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('cryptography', lambda dr, r, t, tn, si: v.draw_crypto_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('physics', lambda dr, r, t, tn, si: v.draw_physics_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('action_potential', lambda dr, r, t, tn, si: v.draw_action_potential_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('biology', lambda dr, r, t, tn, si: v.draw_dna_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('mathematics', lambda dr, r, t, tn, si: v.draw_calculus_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('astar', lambda dr, r, t, tn, si: v.draw_astar_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('chemistry', lambda dr, r, t, tn, si: v.draw_chemistry_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('astronomy', lambda dr, r, t, tn, si: v.draw_astronomy_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('genetic', lambda dr, r, t, tn, si: v.draw_genetic_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('photosynthesis', lambda dr, r, t, tn, si: v.draw_photosynthesis_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('newton', lambda dr, r, t, tn, si: v.draw_newton_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('fourier', lambda dr, r, t, tn, si: v.draw_fourier_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('pendulum', lambda dr, r, t, tn, si: v.draw_pendulum_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('idealgas', lambda dr, r, t, tn, si: v.draw_idealgas_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('blackhole', lambda dr, r, t, tn, si: v.draw_blackhole_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('bayes', lambda dr, r, t, tn, si: v.draw_bayes_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('pagerank', lambda dr, r, t, tn, si: v.draw_pagerank_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('dijkstra', lambda dr, r, t, tn, si: v.draw_dijkstra_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('fibonacci', lambda dr, r, t, tn, si: v.draw_fibonacci_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('crispr', lambda dr, r, t, tn, si: v.draw_crispr_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('quantum', lambda dr, r, t, tn, si: v.draw_quantum_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('doubleslit', lambda dr, r, t, tn, si: v.draw_doubleslit_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('transformer', lambda dr, r, t, tn, si: v.draw_transformer_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('gametheory', lambda dr, r, t, tn, si: v.draw_gametheory_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('chaos', lambda dr, r, t, tn, si: v.draw_chaos_stage(dr, r, t, tn, si, accent, fonts)),",
      "    ('rsa', lambda dr, r, t, tn, si: v.draw_rsa_stage(dr, r, t, tn, si, accent, fonts)),",
      "]",
      "failures = []",
      "for (W, H, rect) in ((1080, 1920, (52, 420, 1028, 1290)), (1920, 1080, (70, 260, 1180, 960))):",
      "    for name, fn in modes:",
      "        for si in (0, 1, 2):",
      "            frames = []",
      "            for step in (0.15, 0.55, 0.85):",
      "                im = Image.new('RGB', (W, H), (8, 12, 24))",
      "                dr = ImageDraw.Draw(im)",
      "                fn(dr, rect, step * 6.0, step, si)",
      "                frames.append(np.asarray(im.crop(rect), dtype=np.float32))",
      "            d1 = float(np.mean(np.abs(frames[1] - frames[0])))",
      "            d2 = float(np.mean(np.abs(frames[2] - frames[1])))",
      "            if max(d1, d2) <= 0.25:",
      "                failures.append(f'{name} sc={si} {W}x{H}: d1={d1:.3f} d2={d2:.3f}')",
      "assert not failures, 'Classic stage motion failures: ' + '; '.join(failures[:10])",
      "print('OK_ALL_186_CLASSIC_STAGES')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 60_000 });
    assert.match(out, /OK_ALL_186_CLASSIC_STAGES/);
  });

  it("CATALOG-WIDE STAT-PILL ANTI-HIJACK & LOCALIZATION GUARDRAIL (66/66): zero raw English telemetry keys and zero kinematics/pendulum/A* statPill hijacks", async () => {
    const composer = new M87ExperienceComposerEngine();
    const offenders: string[] = [];
    const RAW_EN_KEY_RE = /^(BALANCEDEQUATION|ATOMCONSERVATION|GLUCOSEMOLAR|CODINGSTRAND|COMPLEMENTARYSTRAND|MRNA5TO3|ANALYTICALVACUUM|FORCEFRICTION|FORCENET|FINALX|FINALF|HPLUSMOLARITY|PRESSUREKPA|PRESSUREATM|SMALLANGLEPERIOD|MEASUREDPERIOD|ANHARMONIC)/i;
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const exp = await composer.composeFromTopic({ topic: entry.topic });
      const vm = resolveViralVisualMode(exp.topic, exp.title, exp.domain).visualMode;
      const sess = exp.activeControllerSessionId
        ? exp.controllerSessions[exp.activeControllerSessionId]
        : Object.values(exp.controllerSessions)[0];
      const outs = sess?.outputs ?? {};
      const keys = Object.keys(outs).slice(0, 3);
      if (shouldUseSimulationStatPills(vm, keys.length)) {
        const labels = keys.map((k) => localizeMetricLabel(k, "vi"));
        for (const lbl of labels) {
          if (RAW_EN_KEY_RE.test(lbl.replace(/[^a-z0-9]/gi, ""))) {
            offenders.push(`RAW_EN(${vm}/${entry.topic}): ${lbl}`);
          }
          if (/THỜI GIAN|VỊ TRÍ|VẬN TỐC/i.test(lbl) && vm !== "physics") {
            offenders.push(`KINEMATICS_HIJACK(${vm}/${entry.topic}): ${lbl}`);
          }
          if (/TẬP MỞ|TẬP ĐÓNG/i.test(lbl) && vm !== "astar") {
            offenders.push(`ASTAR_HIJACK(${vm}/${entry.topic}): ${lbl}`);
          }
          if (/THẾ HỆ|THÍCH NGHI/i.test(lbl) && vm !== "genetic") {
            offenders.push(`GENETIC_HIJACK(${vm}/${entry.topic}): ${lbl}`);
          }
        }
      }
    }
    assert.deepEqual(offenders, [], `Stat-pill telemetry leaks/hijacks:\n${offenders.join("\n")}`);
  });

  it("NATURAL VIETNAMESE & ENGLISH SYNONYM ROUTING GUARDRAIL: real user phrasings never fall into 2-scene generic boilerplate or broken '& ' cues", async () => {
    const composer = new M87ExperienceComposerEngine();
    const cases: Array<[string, string]> = [
      ["SHA-256 Cryptographic Hash and Blockchain", "cryptography"],
      ["Hàm băm SHA-256 và Blockchain", "cryptography"],
      ["Rối lượng tử là gì", "quantum"],
      ["Thí nghiệm hai khe ánh sáng", "doubleslit"],
      ["Lỗ đen vũ trụ và chân trời sự kiện", "blackhole"],
      ["Tỉ lệ vàng và dãy Fibonacci", "fibonacci"],
      ["Sắp xếp nổi bọt Bubble Sort", "sorting"],
      ["Sắp xếp nhanh Quick Sort", "sorting"],
      ["Quá trình quang hop ở thực vật", "photosynthesis"],
      ["Định luật Newton về chuyển động", "newton"],
      ["Hệ Mặt Trời và quỹ đạo hành tinh", "astronomy"],
      ["Merkle Tree Blockchain", "concept"],
      ["Consistent Hashing Ring", "concept"],
    ];
    for (const [query, expectedMode] of cases) {
      const exp = await composer.composeFromTopic({ topic: query });
      assert.ok(exp.scenes.length >= 3, `Query "${query}" fell into generic <3-scene boilerplate (${exp.scenes.length} scenes)`);
      assert.ok(
        !exp.scenes.some((s) => /gen_concept_intro|gen_interactive_lab/.test(s.sceneId)),
        `Query "${query}" hit generic boilerplate sceneIds: ${exp.scenes.map((s) => s.sceneId).join(", ")}`
      );
      const vm = resolveViralVisualMode(exp.topic, exp.title, exp.domain).visualMode;
      assert.equal(vm, expectedMode, `Query "${query}" expected visualMode=${expectedMode}, got ${vm}`);
    }
    // Subtitle splitter never produces a cue starting with a dangling '& '
    const cues = splitViralVietnameseCues(
      "Điều chỉnh các tham số của Hàm băm mật mã SHA-256 & Hiệu ứng tuyết lở để kiểm chứng giả thuyết.",
      6,
      68
    );
    assert.ok(cues.length >= 2);
    for (const c of cues) {
      assert.ok(!/^[&/]/.test(c.text), `Cue must never start with dangling connector: "${c.text}"`);
    }
  });

  it("KNAPSACK DP SCIENTIFIC ACCURACY, ATOMIC BIG-O HIGHLIGHTING & DP_TABLE BACKTRACKING REGRESSION", async (t) => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Dynamic Programming Knapsack" });
    assert.equal(exp.scenes.length, 3);
    const localized = exp.scenes.map((sc, i) => localizeSceneContent(sc, exp, i, "vi"));
    const allText = localized.map((l) => `${l.title} ${l.purpose} ${l.subtitleCues.map((c) => c.text).join(" ")}`).join(" | ");

    // Scientific accuracy: 2^50 ≈ 1.13e15 ops (~13 days at 10^9 ops/s), never exaggerated as "hàng triệu năm"
    assert.ok(!/hàng triệu năm/i.test(allText), `Knapsack 2^50 must not exaggerate as 'hàng triệu năm': ${allText}`);
    assert.ok(/1 triệu tỷ/i.test(allText), `Knapsack script should state > 1 triệu tỷ phép thử accurately`);
    assert.ok(/O\(N·W\)/.test(allText), `Knapsack Scene 3 script should use atomic O(N·W) notation`);
    assert.ok(!/O\(N nhân W\)/.test(allText), `Knapsack Scene 3 must not split O(N nhân W) across highlight tokens`);

    // Cue splitter must never leave dangling Vietnamese connectors like 'rồi' at end of any cue
    for (const l of localized) {
      for (const c of l.subtitleCues) {
        assert.ok(!/\s(?:rồi|hoặc|hay|và|nhưng|nên|vì|mà)$/i.test(c.text.trim()), `Dangling cue ending: "${c.text}"`);
      }
    }
    const splitCheck = splitViralVietnameseCues(
      "Quy hoạch động lập bảng dp[i][w]: bỏ qua món i, hoặc cho vào túi rồi cộng giá trị phần sức chứa còn lại!",
      6,
      68
    );
    for (const c of splitCheck) {
      assert.ok(!/\srồi$/i.test(c.text.trim()), `Splitter must not end a cue on 'rồi': "${c.text}"`);
    }

    // Verify Python renderer atomic Big-O tokenization, unbalanced-paren rejection, and 3-scene dp_table progression + backtracking
    const rendererPath = path.resolve(process.cwd(), "src", "m89", "viralMotionRenderer.py");
    const pyScript = [
      "import importlib.util, numpy as np",
      "from PIL import Image, ImageDraw",
      `spec = importlib.util.spec_from_file_location('vmr', r'${rendererPath}')`,
      "vmr = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(vmr)",
      "assert not vmr.is_emphasis_word('O(N'), 'Unbalanced paren half-token O(N must not highlight'",
      "assert vmr.is_emphasis_word('O(N·W)'), 'O(N·W) must highlight'",
      "assert vmr.is_emphasis_word('O(n log n)'), 'O(n log n) must highlight'",
      "assert vmr.is_emphasis_word('dp[i][w]:'), 'dp[i][w] must highlight'",
      "toks = vmr.tokenize_caption_line('giảm xuống O(N·W) và O(n log n) nhờ bảng dp[i][w]:')",
      "assert 'O(N·W)' in toks and 'O(n log n)' in toks and 'dp[i][w]:' in toks, f'Bad tokens: {toks}'",
      "fonts = {k: vmr.load_font(vmr.MONO_FONTS if 'mono' in k else vmr.BOLD_FONTS, sz) for k, sz in [('mono_sm', 22), ('mono_xs', 18), ('bold_xs', 24)]}",
      "imgs = []",
      "for s_idx, tn in [(0, 0.5), (1, 0.85), (2, 0.35), (2, 0.85)]:",
      "    im = Image.new('RGB', (960, 460), (8, 13, 28))",
      "    d = ImageDraw.Draw(im)",
      "    vmr._draw_stem_diagram(d, (20, 20, 940, 440), 'dp_table', s_idx * 6.0 + tn * 6.0, tn, s_idx, (56, 189, 248), fonts)",
      "    imgs.append(np.asarray(im, dtype=np.int16))",
      "for a, b in [(0, 1), (1, 2), (2, 3)]:",
      "    diff = float(np.abs(imgs[a] - imgs[b]).mean())",
      "    assert diff > 0.25, f'dp_table stages {a} vs {b} must visually progress (diff={diff:.3f})'",
      "print('DP_TABLE_AND_HIGHLIGHT_OK')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyScript], { encoding: "utf-8", timeout: 30000 });
    assert.ok(out.includes("DP_TABLE_AND_HIGHLIGHT_OK"), `Unexpected Python QA output: ${out}`);
  });

  it("DOPPLER PHYSICS ACCURACY & DOPPLER_RINGS WAVEFRONT REGRESSION: correct ∓ sign, no 'chứng minh Big Bang' redshift overclaim, 2D wavefronts + Mach cone + blue/red shift, no orphan caption word", async (t) => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Doppler Effect Sound Waves" });
    assert.equal(exp.scenes.length, 3);
    const curated = findCuratedStemSpec("Doppler Effect Sound Waves");
    assert.ok(curated, "Doppler must resolve to a curated STEM spec");
    const allCards = curated!.scenes.flatMap((s) => s.cards).join(" | ");
    const allText = [curated!.keyFormula, ...curated!.scenes.map((s) => `${s.title} ${s.purpose} ${s.script}`), allCards].join(" | ");

    assert.ok(/\(v \+ v_o\)\s*\/\s*\(v - v_s\)/.test(allText), "Approaching Doppler formula must be f' = f(v + v_o)/(v - v_s)");
    assert.ok(/\(v - v_o\)\s*\/\s*\(v \+ v_s\)/.test(allText), "Receding Doppler formula must be f' = f(v - v_o)/(v + v_s)");
    assert.ok(!/\(v ± v_o\) \/ \(v ± v_s\)/.test(allText), "Doppler formula must not repeat ± in the denominator (sign error)");
    assert.ok(!/chứng minh Big Bang/i.test(allText), "Redshift must not be overclaimed as proof of Big Bang");
    assert.ok(/không gian/i.test(allText), "Galaxy redshift must be attributed to expanding space");
    assert.equal(resolveCuratedDiagramType(curated!), "doppler_rings");

    const localized = exp.scenes.map((sc, i) => localizeSceneContent(sc, exp, i, "vi"));
    for (const l of localized) {
      for (const c of l.subtitleCues) {
        assert.ok(!/[,;:]$/.test(c.text.trim()), `Dangling punctuation cue: "${c.text}"`);
        assert.ok(c.text.length <= 68, `Cue too long: "${c.text}"`);
      }
    }

    const pyCheck = [
      "import importlib.util, numpy as np",
      "from PIL import Image, ImageDraw",
      `spec = importlib.util.spec_from_file_location('vmr', r'${path.resolve(process.cwd(), "src", "m89", "viralMotionRenderer.py")}')`,
      "vmr = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(vmr)",
      "fonts = vmr.build_fonts(1.0)",
      "accent = (34, 211, 238)",
      "def render(sc, t):",
      "    im = Image.new('RGB', (1080, 520), (8, 12, 24))",
      "    dr = ImageDraw.Draw(im)",
      "    vmr._draw_stem_diagram(dr, (40, 20, 1040, 440), 'doppler_rings', t, t / 6.0, sc, accent, fonts)",
      "    return np.asarray(im, dtype=np.int16)",
      "f0, f1, f2 = render(0, 3.1), render(0, 3.6), render(1, 3.1)",
      "assert float(np.abs(f0 - f1).mean()) > 0.2, 'doppler_rings must animate wavefronts'",
      "gold = (250, 204, 21)",
      "gold_px = int(((np.abs(f2[..., 0] - gold[0]) < 40) & (np.abs(f2[..., 1] - gold[1]) < 40) & (np.abs(f2[..., 2] - gold[2]) < 40)).sum())",
      "assert gold_px > 60, f'Scene 2 supersonic Mach cone (gold) missing: {gold_px}'",
      "s2 = render(2, 3.1)",
      "blue_px = int(((s2[..., 2] > 200) & (s2[..., 0] < 140)).sum())",
      "red_px = int(((s2[..., 0] > 200) & (s2[..., 2] < 150)).sum())",
      "assert blue_px > 40 and red_px > 40, f'Scene 3 blueshift/redshift halves missing: blue={blue_px} red={red_px}'",
      "text = 'phát hiện vũ trụ đang giãn nở nhờ dịch chuyển đỏ!'",
      "d = ImageDraw.Draw(Image.new('RGB', (10, 10)))",
      "full_w = d.textbbox((0, 0), text, font=fonts['bold_xs'])[2]",
      "lines = vmr.wrap_lines_exact(d, text, fonts['bold_xs'], int(full_w * 0.62), max_lines=2)",
      "assert ' '.join(lines) == text, f'Caption words dropped: {lines}'",
      "assert len(lines) == 1 or len(lines[-1].split()) >= 2, f'Orphan single-word caption line: {lines}'",
      "print('DOPPLER_RINGS_OK')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 45_000 });
    assert.match(out, /DOPPLER_RINGS_OK/);
  });

  it("CATALOG-WIDE DOMAIN BADGE GUARDRAIL (66/66) & CONSISTENT HASHING 3-SCENE RING_HASH REGRESSION", async (t) => {
    const badgeMismatches: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const th = resolveDomainTheme(entry.domain, entry.topic, "vi");
      if (th.badgeKey !== entry.domain) {
        badgeMismatches.push(`${entry.topic}: expected=${entry.domain} got=${th.badgeKey} (${th.badge})`);
      }
    }
    assert.deepEqual(badgeMismatches, [], `Domain badge mismatches:\n${badgeMismatches.join("\n")}`);

    // Consistent Hashing math precision & non-crypto badge
    const chTheme = resolveDomainTheme("algorithms", "Consistent Hashing Load Balancing", "vi");
    assert.equal(chTheme.badgeKey, "algorithms");
    assert.equal(chTheme.badge, "THUẬT TOÁN");
    const chSpec = findCuratedStemSpec("Consistent Hashing Load Balancing");
    assert.ok(chSpec);
    const chBlob = [chSpec!.keyFormula, ...chSpec!.scenes.map((s) => `${s.purpose} ${s.script} ${s.cards.join(" ")}`)].join(" | ");
    assert.ok(/75%/.test(chBlob), "Consistent Hashing Scene 1 must state 75% remapping for %4 -> %3");
    assert.ok(!/hơn 90%/.test(chBlob), "Consistent Hashing Scene 1 must not overclaim '>90%' next to %4 -> %3");
    assert.ok(!/đúng 1\/N/.test(chBlob), "Consistent Hashing Scene 2 must say average ~1/N, not exact 1/N");

    // Verify 3 distinct visual scenes in ring_hash (Scene 0 %N chaos, Scene 1 S2 failover, Scene 2 12 VNodes + load bars)
    const rendererPath = path.resolve(process.cwd(), "src", "m89", "viralMotionRenderer.py");
    const pyScript = [
      "import importlib.util, numpy as np",
      "from PIL import Image, ImageDraw",
      `spec = importlib.util.spec_from_file_location('vmr', r'${rendererPath}')`,
      "vmr = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(vmr)",
      "fonts = vmr.build_fonts(1.0)",
      "imgs = []",
      "for sc_i, tn in [(0, 0.7), (1, 0.75), (2, 0.7)]:",
      "    im = Image.new('RGB', (960, 460), (8, 13, 28))",
      "    dr = ImageDraw.Draw(im)",
      "    vmr._draw_stem_diagram(dr, (20, 20, 940, 440), 'ring_hash', sc_i * 6.0 + tn * 6.0, tn, sc_i, (34, 211, 238), fonts)",
      "    imgs.append(np.asarray(im, dtype=np.int16))",
      "for a, b in [(0, 1), (1, 2), (0, 2)]:",
      "    diff = float(np.abs(imgs[a] - imgs[b]).mean())",
      "    assert diff > 0.35, f'ring_hash scenes {a} vs {b} must visually progress (diff={diff:.3f})'",
      "print('RING_HASH_3SCENE_OK')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyScript], { encoding: "utf-8", timeout: 30000 });
    assert.match(out, /RING_HASH_3SCENE_OK/);
  });

  it("BATCH 7-ARCHETYPE 3-SCENE PROGRESSION GUARDRAIL: airflow_foil, bell_curve, clusters, loss_valley, grid_kernel, crypto_exchange & molecular_rotor progress visually across all 3 scenes", (t) => {
    const rendererPath = path.resolve(process.cwd(), "src", "m89", "viralMotionRenderer.py");
    const pyScript = [
      "import importlib.util, numpy as np",
      "from PIL import Image, ImageDraw",
      `spec = importlib.util.spec_from_file_location('vmr', r'${rendererPath}')`,
      "vmr = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(vmr)",
      "fonts = vmr.build_fonts(1.0)",
      "for dt in ('airflow_foil', 'bell_curve', 'clusters', 'loss_valley', 'grid_kernel', 'crypto_exchange', 'molecular_rotor'):",
      "    imgs = []",
      "    for sc_i in (0, 1, 2):",
      "        im = Image.new('RGB', (960, 460), (8, 13, 28))",
      "        dr = ImageDraw.Draw(im)",
      "        vmr._draw_stem_diagram(dr, (20, 20, 940, 440), dt, sc_i * 6.0 + 3.0, 0.55, sc_i, (34, 211, 238), fonts)",
      "        imgs.append(np.asarray(im, dtype=np.int16))",
      "    d01 = float(np.abs(imgs[0] - imgs[1]).mean())",
      "    d12 = float(np.abs(imgs[1] - imgs[2]).mean())",
      "    d02 = float(np.abs(imgs[0] - imgs[2]).mean())",
      "    assert d01 > 0.20 and d12 > 0.20 and d02 > 0.20, f'{dt} scenes not distinct: d01={d01:.3f} d12={d12:.3f} d02={d02:.3f}'",
      "print('ALL_7_UPGRADED_ARCHETYPES_3SCENE_OK')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyScript], { encoding: "utf-8", timeout: 45000 });
    assert.match(out, /ALL_7_UPGRADED_ARCHETYPES_3SCENE_OK/);
  });

  it("REGRESSION m811_job_1796986771019_1b23b0: Superconductivity 3-scene meissner_levitation progression, continuous motion, clean Tc typography & non-orphan Vietnamese wrap", (t) => {
    const spec = findCuratedStemSpec("Superconductivity Zero Resistance");
    assert.ok(spec, "Expected superconductivity curated STEM spec");
    const blob = [spec!.keyFormula, ...spec!.scenes.map((s) => `${s.title} ${s.purpose} ${s.script} ${s.cards.join(" ")}`)].join(" | ");
    assert.ok(!/\bT_c\b/.test(blob), "Superconductivity text must use clean 'Tc', not raw ASCII 'T_c'");
    assert.ok(!/\bB_trong\b/.test(blob), "Superconductivity text must not expose raw ASCII 'B_trong'");
    assert.ok(/loại II/i.test(blob), "Superconductivity Scene 2 must clarify Type-II flux pinning");
    assert.ok(/603 km\/h/.test(blob), "Superconductivity Scene 3 must cite 603 km/h SCMaglev record");

    const rendererPath = path.resolve(process.cwd(), "src", "m89", "viralMotionRenderer.py");
    const pyScript = [
      "import importlib.util, numpy as np",
      "from PIL import Image, ImageDraw",
      `spec = importlib.util.spec_from_file_location('vmr', r'${rendererPath}')`,
      "vmr = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(vmr)",
      "fonts = vmr.build_fonts(1.0)",
      "def render(sc_i, t_sec):",
      "    im = Image.new('RGB', (960, 460), (8, 13, 28))",
      "    dr = ImageDraw.Draw(im)",
      "    vmr._draw_stem_diagram(dr, (20, 20, 940, 440), 'meissner_levitation', t_sec, (t_sec % 6.0) / 6.0, sc_i, (34, 211, 238), fonts)",
      "    return np.asarray(im, dtype=np.int16)",
      "s0, s1, s2 = render(0, 2.5), render(1, 8.5), render(2, 14.5)",
      "for name, a, b in [('0-1', s0, s1), ('1-2', s1, s2), ('0-2', s0, s2)]:",
      "    d = float(np.abs(a - b).mean())",
      "    assert d > 0.35, f'meissner_levitation scenes {name} not visually distinct (diff={d:.3f})'",
      "# Verify continuous intra-scene motion (eliminates freeze frames)",
      "for sc_i, t0, t1 in [(0, 1.0, 2.5), (1, 7.0, 8.5), (2, 13.0, 14.5)]:",
      "    dm = float(np.abs(render(sc_i, t0) - render(sc_i, t1)).mean())",
      "    assert dm > 0.12, f'meissner_levitation scene {sc_i} looks frozen (motion={dm:.3f})'",
      "# Verify Vietnamese compound-word caption wrap doesn't split 'tới / hạn Tc'",
      "d_tmp = ImageDraw.Draw(Image.new('RGB', (10, 10)))",
      "cap = 'Khi làm lạnh vật liệu siêu dẫn dưới nhiệt độ tới hạn Tc'",
      "cap_font = vmr.load_font(vmr.BOLD_FONTS, 38)",
      "lines = vmr.wrap_lines_exact(d_tmp, cap, cap_font, 860, max_lines=2)",
      "assert ' '.join(lines) == cap, f'Words dropped: {lines}'",
      "assert len(lines) == 2 and not lines[0].endswith('tới') and len(lines[1].split()) >= 3, f'Bad orphan/compound wrap: {lines}'",
      "print('SUPERCONDUCTIVITY_REGRESSION_OK')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyScript], { encoding: "utf-8", timeout: 45000 });
    assert.match(out, /SUPERCONDUCTIVITY_REGRESSION_OK/);
  });

  it("astronomy curated specs sharing viral diagrams avoid ASCII '~' before digits", () => {
    for (const id of ["neutron_star_pulsar", "cosmic_microwave_background"]) {
      const spec = CURATED_STEM_REGISTRY.find((s) => s.id === id);
      assert.ok(spec, `missing curated spec ${id}`);
      const blob = JSON.stringify(spec);
      assert.ok(!/~\d/.test(blob), `${id} still has ASCII '~' before a digit (use ≈)`);
    }
  });

  it("doppler curated spec avoids ASCII '~' before 343 m/s (shared with viral sound-speed short)", () => {
    const spec = CURATED_STEM_REGISTRY.find((s) => s.id === "doppler_effect");
    assert.ok(spec, "missing doppler_effect");
    const blob = JSON.stringify(spec);
    assert.ok(!/~\s*343/.test(blob), "doppler_effect still uses ASCII '~343' (use ≈ 343)");
    assert.match(blob, /≈\s*343/);
  });

  it("atp_synthase curated spec avoids ASCII '~' before digits (shared biology with viral heart short)", () => {
    const spec = CURATED_STEM_REGISTRY.find((s) => s.id === "atp_synthase");
    assert.ok(spec, "missing atp_synthase");
    const blob = JSON.stringify(spec);
    assert.ok(!/~\d/.test(blob), "atp_synthase still has ASCII '~' before a digit (use ≈)");
    assert.match(blob, /≈\s*100 vòng/);
    assert.match(blob, /≈\s*50 kg ATP/);
  });

  it("VIRAL FORMATS STATIC AUDIT (39 topics: 16 myth + 11 quiz + 12 number): <=2s hook, zero ASCII '~' before numbers, zero unlocalized English labels, and Skill 12 scientific_fact_check pass", () => {
    const mythSpecs = CURATED_STEM_REGISTRY.filter((s) => s.contentFormat === "myth_vs_fact");
    const quizSpecs = CURATED_STEM_REGISTRY.filter((s) => s.contentFormat === "quiz_reveal");
    const numberSpecs = CURATED_STEM_REGISTRY.filter((s) => s.contentFormat === "surprising_number");
    // 16, not 17: duplicate heat_loss_head_myth (old concept_map copy) removed;
    // the body_heat spec is the single entry. Registry ids must stay unique.
    assert.equal(new Set(CURATED_STEM_REGISTRY.map((s) => s.id)).size, CURATED_STEM_REGISTRY.length, "curated registry ids must be unique");
    assert.equal(mythSpecs.length, 16, "Expected 16 myth_vs_fact curated STEM specs");
    assert.equal(quizSpecs.length, 11, "Expected 11 quiz_reveal curated STEM specs");
    assert.equal(numberSpecs.length, 12, "Expected 12 surprising_number curated STEM specs");
    const viralSpecs = [...mythSpecs, ...quizSpecs, ...numberSpecs];
    for (const spec of viralSpecs) {
      assert.equal(spec.scenes.length, 3, `${spec.id}: viral curated specs must be exactly 3 scenes`);
    }

    const issSpec = findCuratedStemSpec("ISS Microgravity Myth");
    assert.ok(issSpec, "Expected iss_microgravity_myth curated spec");
    assert.equal(issSpec!.id, "iss_microgravity_myth");
    assert.equal(issSpec!.contentFormat, "myth_vs_fact");
    assert.equal(resolveCuratedDiagramType(issSpec), "orbit_gravity"); // 90s cluster upgrade: no curated concept_map left
    assert.equal(resolveViralVisualMode("ISS Microgravity Myth", "ISS Microgravity Myth", "astronomy").visualMode, "concept");

    const hookLines = getViralHookLines("ISS Microgravity Myth", "ISS Microgravity Myth", "vi");
    assert.deepEqual(hookLines, issSpec!.viralHookLines);

    const asciiTildeBeforeNumRe = /~(?=\s*[-+]?\d)/;
    const unlocalizedEnglishRe =
      /\b(microgravity|weightlessness|gravity|orbital\s+speed|free\s+fall|altitude|scene|step|myth|fact|quiz|reveal)\b/i;

    for (const spec of viralSpecs) {
      // 1. Hook narration within <= 2.0 seconds
      assert.ok(spec.hookNarration && spec.hookNarration.trim().length > 0, `${spec.id}: missing hookNarration`);
      const hookSec = estimateSpokenSec(spec.hookNarration!, 3.2);
      assert.ok(
        hookSec <= 2.0,
        `${spec.id}: hookNarration "${spec.hookNarration}" takes ${hookSec}s (> 2.0s budget)`
      );
      assert.ok(
        spec.scenes[0].script.startsWith(spec.hookNarration!),
        `${spec.id}: Scene 1 script must open with hookNarration`
      );

      // 2. Mobile-safe 2-line viralHookLines (<= 34 chars each)
      assert.ok(spec.viralHookLines && spec.viralHookLines.length === 2, `${spec.id}: missing 2-line viralHookLines`);
      for (const line of spec.viralHookLines!) {
        assert.ok(line.length <= 34, `${spec.id}: viralHookLines line exceeds 34 chars (${line.length}): "${line}"`);
      }

      // 3. Zero ASCII '~' before numbers & zero unlocalized English labels
      const labels = resolveCuratedDiagramLabels(spec) ?? [];
      const allTexts = [
        spec.keyFormula,
        spec.hookNarration!,
        ...spec.viralHookLines!,
        ...labels,
        ...spec.statPills.flatMap(([k, v]) => [k, v]),
        ...spec.scenes.flatMap((sc) => [sc.title, sc.purpose, sc.script, ...sc.cards]),
      ];
      for (const txt of allTexts) {
        assert.ok(
          !asciiTildeBeforeNumRe.test(txt),
          `${spec.id}: ASCII '~' before number forbidden in "${txt}"`
        );
        assert.ok(
          !unlocalizedEnglishRe.test(txt),
          `${spec.id}: unlocalized English label found in "${txt}"`
        );
      }

      // 4. Skill 12 scientific_fact_check must pass with 0 High or Medium issues
      const semantic = buildM810SemanticTruth(spec.id.replace(/_/g, " "), "vi");
      const research = conductAutonomousResearch(semantic);
      const sciIssues = runScientificFactCheck({
        topic: semantic.normalizedTopic,
        domain: spec.domain,
        narrationTexts: spec.scenes.map((sc) => sc.script),
        statPills: spec.statPills.map(([label, value]) => ({ label, value })),
        claims: research.establishedFacts,
      });
      const blocking = sciIssues.filter((i) => i.severity === "High" || i.severity === "Medium");
      assert.deepEqual(
        blocking,
        [],
        `${spec.id}: scientific_fact_check reported issues: ${blocking.map((i) => i.message).join("; ")}`
      );
    }

    // 5. Voiceover & procedural SFX helper checks (Round 2)
    const sfxFilter = buildTransitionSfxFilter([6, 6, 6]);
    assert.ok(sfxFilter && sfxFilter.includes("adelay=6000|6000") && sfxFilter.includes("adelay=12000|12000"));
    assert.equal(buildTransitionSfxFilter([6]), null);
    const viralSfx = buildTransitionSfxFilter([6, 6, 6], { contentFormat: "myth_vs_fact" });
    assert.ok(viralSfx && viralSfx.includes("frequency=520") && viralSfx.includes("volume=0.28"));
    const quizSfx = buildTransitionSfxFilter([6, 6, 6], { contentFormat: "quiz_reveal" });
    assert.ok(quizSfx && quizSfx.includes("frequency=440") && quizSfx.includes("volume=0.3"));
    const numberSfx = buildTransitionSfxFilter([6, 6, 6], { contentFormat: "surprising_number" });
    assert.ok(numberSfx && numberSfx.includes("frequency=392") && numberSfx.includes("volume=0.3"));
    assert.ok(sfxFilter && !sfxFilter.includes("frequency=520"));
    assert.equal(resolveViralTtsRatePercent("myth_vs_fact"), 16);
    assert.equal(resolveViralTtsRatePercent("quiz_reveal"), 20);
    assert.equal(resolveViralTtsRatePercent("surprising_number"), 18);
    assert.equal(resolveViralTtsRatePercent("explainer"), 12);
    assert.equal(resolveViralTtsRatePercent(undefined), 12);
    assert.equal(resolveViralBgmDuckVolume("quiz_reveal"), 0.14);
    assert.equal(resolveViralBgmDuckVolume("surprising_number"), 0.15);
    assert.equal(resolveViralBgmDuckVolume("myth_vs_fact"), 0.16);
    assert.equal(resolveViralBgmDuckVolume("explainer"), 0.22);
    assert.equal(resolveExperienceContentFormat("ISS Microgravity Myth"), "myth_vs_fact");
    assert.equal(resolveExperienceContentFormat("Vacuum Fall Feather vs Hammer Quiz"), "quiz_reveal");
    assert.equal(resolveExperienceContentFormat("Honeybee Wingbeat 230 Hz Number"), "surprising_number");
    assert.equal(resolveExperienceContentFormat("Huffman Coding Compression"), "explainer");
    const voPlan = buildSemanticExperiencePlan("ISS Microgravity Myth");
    const voText = buildSceneVoiceoverText(
      { topic: "ISS Microgravity Myth", title: voPlan.title, domain: "astronomy", scenes: voPlan.scenes } as any,
      "vi"
    );
    assert.ok(voText.includes("Không trọng lực trên ISS? SAI!"));
    const numberVo = buildSceneVoiceoverText(
      {
        topic: "Honeybee Wingbeat 230 Hz Number",
        title: "Honeybee Wingbeat",
        domain: "biology",
        scenes: [{ title: "x", purpose: "y", script: "generic" }],
      } as any,
      "vi"
    );
    assert.ok(/230|nhịp\/giây|Hz/i.test(numberVo), `Expected curated bee scripts in VO, got: ${numberVo.slice(0, 120)}`);
  });
});
