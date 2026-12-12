/**
 * Skill 15 Singularity Mode — durable config contract (braked / cost-aware).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { isGrokVisionQaEnabled, isXaiVisionPaidEnabled } from "./grokVisionQa.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CONFIG_PATH = path.join(ROOT, ".evolution", "singularity", "config.json");

describe("Skill 15 Singularity config (braked)", () => {
  it("config.json encodes Safe Fast brakes, costPolicy, and revenuePolicy", () => {
    assert.ok(fs.existsSync(CONFIG_PATH), `Missing ${CONFIG_PATH}`);
    const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as {
      mode: string;
      profile: string;
      armed: boolean;
      intervalSeconds: number;
      improvementsPerWave: number;
      forbidden: string[];
      priorityTargets: string[];
      costPolicy: { paidGrokXaiDefault: string; requireExplicitPaidFlag: string; preferFreeTools: boolean };
      revenuePolicy: { mode: string; stripeLiveCharges: boolean };
      killSwitchPhrases: string[];
      honestLabel: string;
    };

    assert.equal(cfg.mode, "singularity-real");
    assert.equal(cfg.profile, "singularity_real");
    assert.equal(typeof cfg.armed, "boolean"); // kill switch may leave armed=false
    assert.equal(cfg.intervalSeconds, 180);
    assert.equal(cfg.improvementsPerWave, 1);
    assert.equal((cfg as { closedLoop?: { enabled?: boolean } }).closedLoop?.enabled, true);
    assert.match(cfg.honestLabel, /Valid 9:16 CREATE/i);
    assert.match(cfg.honestLabel, /NOT unbounded/i);
    assert.ok(cfg.forbidden.includes("C:/Project/trade"));
    assert.ok(cfg.forbidden.includes("paid spend"));
    assert.ok(cfg.forbidden.some((f) => /M811_XAI_VISION_PAID/i.test(f)));
    assert.ok(cfg.priorityTargets.includes("viral_visual_atoms_engage"));
    assert.ok(cfg.priorityTargets.includes("revenue_mode_1_plus_3"));
    assert.ok(cfg.priorityTargets.includes("free_local_qa_layout"));
    assert.equal(cfg.priorityTargets[0], "viral_visual_atoms_engage");
    assert.equal(cfg.costPolicy.paidGrokXaiDefault, "off");
    assert.match(cfg.costPolicy.requireExplicitPaidFlag, /M811_XAI_VISION_PAID=1/);
    assert.equal(cfg.costPolicy.preferFreeTools, true);
    assert.equal(cfg.revenuePolicy.mode, "funnel+saas");
    assert.equal(cfg.revenuePolicy.stripeLiveCharges, false);
    assert.ok(cfg.killSwitchPhrases.includes("tạm dừng"));
    assert.match(cfg.honestLabel, /NOT unbounded technological singularity/i);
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
});
