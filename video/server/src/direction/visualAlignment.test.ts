import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { NarrationSegment, ShotAssetRef } from "./types.js";
import { conceptsForText } from "./visualConcepts.js";
import { ALIGNMENT_ACCEPT_THRESHOLD, alignmentTokens, detectMisalignment, scoreAssetRelevance, stemToken } from "./visualAlignment.js";

const ctx = { topic: "", language: "vi", purpose: "explanation" as const };
const budget = conceptsForText("Chia lương kiểu không hoàn hảo nhưng sống được", ctx)[0];
const takeaway = conceptsForText("Cafe mang đi mỗi ngày trông rẻ", ctx)[0];

type Asset = Pick<ShotAssetRef, "metadataText" | "query" | "provider" | "kind">;
const photo = (metadataText: string, query?: string): Asset => ({ metadataText, query, provider: "pexels", kind: "photo" });

describe("visualAlignment", () => {
  it("stems and canonicalises tokens", () => {
    assert.equal(stemToken("berries"), "berry");
    assert.equal(stemToken("counting"), "count");
    assert.equal(stemToken("envelopes"), stemToken("envelope"));
    assert.deepEqual(alignmentTokens("Woman with a mug of latte"), ["person", "cup", "coffee"]);
  });

  it("rejects the chia-seed photo for a salary-split line", () => {
    assert.equal(budget.key, "salary_budget");
    const bad = scoreAssetRelevance(budget, photo("Chia seed pudding with berries in a bowl", "chia budget"));
    assert.equal(bad.method, "lexical_metadata");
    assert.ok(bad.score <= 0.15, `score ${bad.score}`);
    assert.equal(bad.confidence, "low");
    assert.ok(bad.contradictions.includes("chia seed"));
    assert.ok(bad.contradictions.includes("bowl"));
  });

  it("rejects an animal photo for a person subject even when modifiers match", () => {
    const question = conceptsForText("Câu hỏi nhanh: bạn đang sai chỗ nào?", { ...ctx, purpose: "hook" as const })[0];
    const cat = scoreAssetRelevance(
      question,
      photo("cat, pet, feline, animal, curious, orange cat, head tilted", "curious person tilting head")
    );
    assert.ok(cat.score < ALIGNMENT_ACCEPT_THRESHOLD, `score ${cat.score}`);
    assert.match(cat.note ?? "", /names no person/);
    const human = scoreAssetRelevance(question, photo("curious young woman tilting head, question", "curious person tilting head"));
    assert.ok(human.score >= ALIGNMENT_ACCEPT_THRESHOLD, `score ${human.score}`);
  });

  it("rejects piano keys for house keys", () => {
    const keys = conceptsForText("Mất chìa khóa áo khoác? Treo chìa khóa vào móc.", ctx).find((c) => c.key === "keys");
    assert.ok(keys, "keys concept detected");
    const piano = scoreAssetRelevance(keys, photo("piano, keys, musical instrument, hand, man, musician"));
    assert.ok(piano.score <= 0.15, `score ${piano.score}`);
    assert.ok(piano.contradictions.includes("piano"));
    const door = scoreAssetRelevance(keys, photo("key, keychain, old, metal, door key, hand"));
    assert.ok(door.score >= ALIGNMENT_ACCEPT_THRESHOLD, `score ${door.score}`);
  });

  it("accepts cash-envelope budgeting metadata", () => {
    const good = scoreAssetRelevance(budget, photo("Woman counting cash money into budget envelopes"));
    assert.ok(good.score >= 0.6, `score ${good.score}`);
    assert.equal(good.confidence, "high");
    assert.deepEqual(good.contradictions, []);
    assert.ok(good.matchedTerms.includes("money"));
  });

  it("scores takeaway coffee high and stock noise low", () => {
    assert.equal(takeaway.key, "takeaway_coffee");
    const good = scoreAssetRelevance(takeaway, photo("Hand holding a takeaway coffee cup on the street"));
    assert.ok(good.score >= 0.6, `score ${good.score}`);
    assert.equal(good.confidence, "high");
    const robot = scoreAssetRelevance(takeaway, photo("Yellow humanoid robot posing", "takeaway coffee cup"));
    assert.ok(robot.score <= 0.15, `score ${robot.score}`);
    assert.notEqual(robot.confidence, "high");
    assert.ok(robot.contradictions.includes("robot"));
    const building = scoreAssetRelevance(takeaway, photo("Modern glass building against blue sky"));
    assert.ok(building.score < ALIGNMENT_ACCEPT_THRESHOLD);
    assert.ok(building.contradictions.includes("glass building"));
  });

  it("gives partial credit for a related but less specific photo", () => {
    const r = scoreAssetRelevance(takeaway, photo("A cup of coffee on a wooden table"));
    assert.ok(r.score > 0.25 && r.score < 0.6, `score ${r.score}`);
  });

  it("weights metadata hits above circular query echo", () => {
    const meta = scoreAssetRelevance(takeaway, photo("takeaway coffee cup", "cafe"));
    const echo = scoreAssetRelevance(takeaway, photo("person outdoors", "takeaway coffee cup"));
    assert.ok(meta.score > echo.score + 0.3);
  });

  it("handles empty metadata, placeholders and procedural visuals", () => {
    const q = scoreAssetRelevance(takeaway, { metadataText: "", query: "hand holding takeaway coffee cup street", provider: "pixabay", kind: "photo" });
    assert.equal(q.method, "query_only");
    assert.ok(q.score <= 0.5 && q.score > 0);
    assert.equal(q.confidence, "uncertain");
    for (const kind of ["svg", "solid_fallback"] as const) {
      const r = scoreAssetRelevance(takeaway, { metadataText: "coffee", provider: "local", kind });
      assert.equal(r.method, "none");
      assert.ok(r.score <= 0.1);
    }
    const p = scoreAssetRelevance(takeaway, { metadataText: "", provider: "local", kind: "procedural" });
    assert.equal(p.method, "procedural_by_construction");
    assert.equal(p.score, 0.5);
    assert.equal(p.confidence, "medium");
    assert.ok(p.note);
    const thin = scoreAssetRelevance(takeaway, photo("coffee"));
    assert.equal(thin.confidence, "uncertain");
    const junk = scoreAssetRelevance(takeaway, { metadataText: undefined as unknown as string, provider: "x", kind: "photo" });
    assert.ok(Number.isFinite(junk.score));
  });

  it("flags misaligned shots", () => {
    const seg = (id: string, text: string): NarrationSegment => ({
      segmentId: id, index: 0, text, startSec: 0, endSec: 2, timingFromTts: false, purpose: "explanation", concepts: [],
    });
    const segments = [seg("seg-1", "Chia lương kiểu không hoàn hảo"), seg("seg-2", "Cafe mang đi")];
    const flags = detectMisalignment(segments, [
      { shotId: "shot-1", segmentId: "seg-1", alignment: scoreAssetRelevance(budget, photo("Chia seed pudding with berries in a bowl")) },
      { shotId: "shot-2", segmentId: "seg-2", alignment: scoreAssetRelevance(takeaway, photo("Hand holding a takeaway coffee cup on the street")) },
      { shotId: "shot-3", segmentId: "seg-2", alignment: scoreAssetRelevance(takeaway, { metadataText: "", query: "x", provider: "p", kind: "photo" }) },
      { shotId: "shot-4", segmentId: "seg-2" },
    ]);
    const ids = flags.map((f) => f.shotId);
    assert.deepEqual(ids, ["shot-1", "shot-3", "shot-4"]);
    assert.match(flags[0].reason, /contradiction/);
  });
});
