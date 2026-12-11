/**
 * M8.11 — Dynamic JSON Self-Learner unit tests
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  extractLearnedRulesFromGrokFindings,
  learnFromGrokVisionQa,
  loadLearnedRules,
} from "./dynamicQaLearner.js";
import type { GrokVisionFinding, M811GrokVisionQaResult } from "./grokVisionQa.js";

function makeGrokResult(findings: GrokVisionFinding[]): M811GrokVisionQaResult {
  return {
    status: findings.length > 0 ? "WARN" : "PASSED",
    model: "grok-4.3",
    provider: "xai",
    framesReviewed: ["t_0s.jpg", "t_6s.jpg"],
    findings,
    highCount: findings.filter((f) => f.severity === "High").length,
    mediumCount: findings.filter((f) => f.severity === "Medium").length,
    lowCount: findings.filter((f) => f.severity === "Low").length,
    reviewerSummary: "Test Grok Vision QA summary",
    checkedAt: "2026-12-12T00:00:00.000Z",
  };
}

describe("M8.11 — dynamicQaLearner", () => {
  it("extracts 'kết tụ' and other quoted Vietnamese 2-word compounds from Grok subtitle findings", () => {
    const findings: GrokVisionFinding[] = [
      {
        severity: "Medium",
        category: "subtitle",
        location: "Cảnh 2 / 00:08",
        finding:
          "Từ ghép 'kết tụ' bị xé đôi qua 2 dòng cue, cùng với \"phát hiện\" và «tương tác» ở cuối câu.",
      },
      {
        severity: "Low",
        category: "subtitle",
        location: "Cảnh 3 / 00:14",
        finding: 'Phụ đề tách từ ghép "bức" | "xạ" sang hai cue liên tiếp.',
      },
    ];

    const extracted = extractLearnedRulesFromGrokFindings(findings);
    assert.ok(extracted.viCompoundPairs.includes("kết tụ"), "should extract 'kết tụ'");
    assert.ok(extracted.viCompoundPairs.includes("phát hiện"), "should extract \"phát hiện\"");
    assert.ok(extracted.viCompoundPairs.includes("tương tác"), "should extract «tương tác»");
    assert.ok(extracted.viCompoundPairs.includes("bức xạ"), 'should extract split pair "bức" | "xạ"');
    assert.deepEqual(extracted.labelTranslations, {});
  });

  it("persists and reloads rules from a temp JSON file without duplicates", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-learner-"));
    const storePath = path.join(tmpDir, "m811_learned_rules.json");

    try {
      // Missing file returns safe empty defaults
      const initial = loadLearnedRules(storePath);
      assert.equal(initial.version, 1);
      assert.deepEqual(initial.viCompoundPairs, []);
      assert.deepEqual(initial.labelTranslations, {});

      const findings: GrokVisionFinding[] = [
        {
          severity: "Medium",
          category: "subtitle",
          location: "Cảnh 1",
          finding: "Từ ghép 'kết tụ' bị ngắt dòng qua 2 cue phụ đề.",
        },
        {
          severity: "Medium",
          category: "diagram",
          location: "Cảnh 2 / t_6s.jpg",
          finding: "Sơ đồ vẫn giữ nhãn tiếng Anh 'Recombination' và \"Cosmic Microwave\" chưa dịch.",
        },
      ];

      const first = learnFromGrokVisionQa(makeGrokResult(findings), storePath);
      assert.equal(first.storePath, path.resolve(storePath));
      assert.deepEqual(first.addedCompounds, ["kết tụ"]);
      assert.deepEqual(first.addedLabels, ["Cosmic Microwave", "Recombination"]);

      const reloaded = loadLearnedRules(storePath);
      assert.equal(reloaded.version, 1);
      assert.ok(reloaded.updatedAt.length > 0);
      assert.deepEqual(reloaded.viCompoundPairs, ["kết tụ"]);
      assert.equal(reloaded.labelTranslations["Recombination"], "Tái kết hợp");
      assert.equal(reloaded.labelTranslations["Cosmic Microwave"], "Vi sóng vũ trụ");

      // Re-running with the same findings must not add duplicates
      const second = learnFromGrokVisionQa(makeGrokResult(findings), storePath);
      assert.deepEqual(second.addedCompounds, []);
      assert.deepEqual(second.addedLabels, []);

      const afterSecond = loadLearnedRules(storePath);
      assert.deepEqual(afterSecond.viCompoundPairs, ["kết tụ"]);
      assert.deepEqual(Object.keys(afterSecond.labelTranslations), ["Cosmic Microwave", "Recombination"]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("ignores proper nouns (WMAP, Planck, COBE, NASA) when extracting English labels", () => {
    const findings: GrokVisionFinding[] = [
      {
        severity: "Medium",
        category: "diagram",
        location: "Cảnh 2 / t_6s.jpg",
        finding:
          "Nhãn 'WMAP', 'Planck', \"COBE\", «NASA» và 'Recombination' xuất hiện cùng 'Quantum Foam' trên sơ đồ.",
      },
      {
        severity: "Low",
        category: "localization",
        location: "Cảnh 3 / t_12s.jpg",
        finding: "Chú thích dùng 'Einstein' và 'Dark Energy' trong giao diện tiếng Việt.",
      },
    ];

    const extracted = extractLearnedRulesFromGrokFindings(findings);
    const keys = Object.keys(extracted.labelTranslations);

    assert.ok(!keys.includes("WMAP"), "should ignore WMAP");
    assert.ok(!keys.includes("Planck"), "should ignore Planck");
    assert.ok(!keys.includes("COBE"), "should ignore COBE");
    assert.ok(!keys.includes("NASA"), "should ignore NASA");
    assert.ok(!keys.includes("Einstein"), "should ignore Einstein");

    assert.equal(extracted.labelTranslations["Recombination"], "Tái kết hợp");
    assert.equal(extracted.labelTranslations["Dark Energy"], "Năng lượng tối");
    assert.equal(extracted.labelTranslations["Quantum Foam"], "[TODO:vi] Quantum Foam");
  });

  it("returns safe empty defaults when the JSON store is corrupt", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-learner-corrupt-"));
    const storePath = path.join(tmpDir, "corrupt.json");
    try {
      fs.writeFileSync(storePath, "{ not valid json", "utf8");
      const loaded = loadLearnedRules(storePath);
      assert.equal(loaded.version, 1);
      assert.deepEqual(loaded.viCompoundPairs, []);
      assert.deepEqual(loaded.labelTranslations, {});
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
