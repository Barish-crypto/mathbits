/**
 * Skill 15 Singularity Mode — durable config contract (hard rails + optional soft brakes).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { isGrokVisionQaEnabled, isXaiVisionPaidEnabled } from "./grokVisionQa.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CONFIG_PATH = path.join(ROOT, ".evolution", "singularity", "config.json");

describe("Skill 15 Singularity config (hard rails)", () => {
  it("config.json encodes aggressive closed-loop, hard rails, and kill switch", () => {
    assert.ok(fs.existsSync(CONFIG_PATH), `Missing ${CONFIG_PATH}`);
    const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as {
      mode: string;
      profile: string;
      armed: boolean;
      softBrakes?: boolean;
      intervalSeconds: number;
      improvementsPerWave: number;
      forbidden: string[];
      priorityTargets: string[];
      costPolicy: { paidGrokXaiDefault: string; requireExplicitPaidFlag: string; preferFreeTools: boolean };
      revenuePolicy: { mode: string; stripeLiveCharges: boolean };
      killSwitchPhrases: string[];
      honestLabel: string;
      closedLoop?: { enabled?: boolean; scoreThreshold?: number };
    };

    assert.equal(cfg.mode, "singularity-real");
    assert.equal(cfg.profile, "singularity_real");
    assert.equal(typeof cfg.armed, "boolean");
    assert.equal(cfg.softBrakes, false);
    assert.ok(cfg.intervalSeconds >= 60 && cfg.intervalSeconds <= 180, `intervalSeconds=${cfg.intervalSeconds}`);
    const liveCfg = cfg as {
      ollamaModel?: string;
      hermes?: { model?: string; fallbackModel?: string };
    };
    const liveModel = liveCfg.ollamaModel || liveCfg.hermes?.model || "";
    // Live loop pins 7b (VRAM-safe); 27b is opt-in only when Hermes idle / VRAM free
    assert.equal(liveCfg.ollamaModel, "qwen2.5-coder:7b");
    assert.equal(liveCfg.hermes?.model, "qwen2.5-coder:7b");
    assert.equal(liveCfg.hermes?.fallbackModel, "qwen2.5-coder:7b");
    if (/27b/i.test(liveModel)) {
      assert.ok(cfg.intervalSeconds >= 180, `27b loop needs intervalSeconds≥180, got ${cfg.intervalSeconds}`);
    } else {
      assert.ok(cfg.intervalSeconds >= 90 && cfg.intervalSeconds <= 120, `7b loop prefers 90–120s, got ${cfg.intervalSeconds}`);
    }
    assert.ok(cfg.improvementsPerWave >= 3, `improvementsPerWave=${cfg.improvementsPerWave} should be dense (≥3)`);
    assert.ok(cfg.improvementsPerWave <= 5);
    assert.equal(cfg.closedLoop?.enabled, true);
    assert.ok((cfg.closedLoop?.scoreThreshold ?? 99) <= 20, "aggressive scoreThreshold ≤20");
    assert.match(cfg.honestLabel, /Valid 9:16 CREATE/i);
    assert.match(cfg.honestLabel, /no soft brakes|aggressive closed-loop/i);
    assert.match(cfg.honestLabel, /NOT Skynet|NOT unbounded/i);
    assert.ok(cfg.forbidden.includes("C:/Project/trade"));
    assert.ok(cfg.forbidden.includes("paid spend"));
    assert.ok(cfg.forbidden.some((f) => /M811_XAI_VISION_PAID/i.test(f)));
    assert.ok(cfg.forbidden.includes("remove kill switch"));
    assert.ok(cfg.priorityTargets.includes("viral_visual_atoms_engage"));
    assert.ok(cfg.priorityTargets.includes("tiktok_publish_reliability"));
    assert.ok(cfg.priorityTargets.includes("agent_suite_reliability"));
    assert.ok(cfg.priorityTargets.includes("revenue_mode_1_plus_3"));
    assert.ok(cfg.priorityTargets.includes("free_local_qa_layout"));
    assert.equal(cfg.priorityTargets[0], "viral_visual_atoms_engage");
    assert.equal(cfg.priorityTargets[1], "agent_suite_reliability");
    assert.ok(
      cfg.priorityTargets.indexOf("viral_visual_atoms_engage") <
        cfg.priorityTargets.indexOf("agent_suite_reliability"),
      "Visual Atoms should rank above agent_suite in upgraded plan"
    );
    assert.ok(
      cfg.priorityTargets.indexOf("agent_suite_reliability") <
        cfg.priorityTargets.indexOf("tiktok_publish_reliability"),
      "agent_suite (complexity + rails) ranks above tiktok publish for self-improve"
    );
    assert.equal(cfg.costPolicy.paidGrokXaiDefault, "off");
    assert.match(cfg.costPolicy.requireExplicitPaidFlag, /M811_XAI_VISION_PAID=1/);
    assert.equal(cfg.costPolicy.preferFreeTools, true);
    assert.equal(cfg.revenuePolicy.mode, "funnel+saas");
    assert.equal(cfg.revenuePolicy.stripeLiveCharges, false);
    assert.ok(cfg.killSwitchPhrases.includes("tạm dừng"));
    assert.ok(cfg.killSwitchPhrases.includes("stop singularity"));
  });

  it("runtime cost gate matches singularity costPolicy (paid Grok off by default)", () => {
    const prevPaid = process.env.M811_XAI_VISION_PAID;
    const prevGrok = process.env.M811_GROK_VISION_QA;
    const prevLocal = process.env.LOCAL_VISION_FALLBACK;
    const prevKey = process.env.XAI_API_KEY;
    try {
      delete process.env.M811_XAI_VISION_PAID;
      delete process.env.M811_GROK_VISION_QA;
      delete process.env.LOCAL_VISION_FALLBACK;
      process.env.XAI_API_KEY = "xai-should-not-auto-enable";
      assert.equal(isXaiVisionPaidEnabled(), false);
      assert.equal(isGrokVisionQaEnabled(), false);
    } finally {
      if (prevPaid === undefined) delete process.env.M811_XAI_VISION_PAID;
      else process.env.M811_XAI_VISION_PAID = prevPaid;
      if (prevGrok === undefined) delete process.env.M811_GROK_VISION_QA;
      else process.env.M811_GROK_VISION_QA = prevGrok;
      if (prevLocal === undefined) delete process.env.LOCAL_VISION_FALLBACK;
      else process.env.LOCAL_VISION_FALLBACK = prevLocal;
      if (prevKey === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = prevKey;
    }
  });

  it("loop script exists for aggressive singularity ticks", () => {
    const loopScript = path.join(ROOT, ".evolution", "singularity", "singularity-loop.ps1");
    assert.ok(fs.existsSync(loopScript), `Missing ${loopScript}`);
    const body = fs.readFileSync(loopScript, "utf8");
    assert.match(body, /armed/);
    assert.match(body, /singularityCli\.ts plan-apply/);
    assert.match(body, /tạm dừng|kill/);
    assert.match(body, /wave_diffs/);
    assert.match(body, /SINGULARITY_OLLAMA_MODEL/);
    assert.match(body, /ollamaModel/);
  });
});
