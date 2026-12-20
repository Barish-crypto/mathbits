/**
 * Lane 8 content audit guards: viral hooks present, no mistranslated
 * anatomy / nonsense fragments, sneeze speed not overstated as fact.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CURATED_STEM_REGISTRY, findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { auditViralCuratedTopicRegistry, VIRAL_CURATED_TOPICS } from "./topicAndResearch.js";

describe("lane8 content audit", () => {
  it("viral pool registry integrity ok, every entry has hook", () => {
    const audit = auditViralCuratedTopicRegistry();
    assert.deepEqual(audit.failures, []);
    assert.equal(
      audit.counts.myth_vs_fact + audit.counts.quiz_reveal + audit.counts.surprising_number,
      VIRAL_CURATED_TOPICS.length
    );
  });

  it("no mistranslated anatomy or nonsense fragments in curated scripts", () => {
    const banned = ["Não thất", "Hạt nhiệt"];
    for (const spec of CURATED_STEM_REGISTRY) {
      const text = JSON.stringify(spec);
      for (const term of banned) {
        assert.ok(!text.includes(term), `${spec.id} chứa "${term}"`);
      }
    }
  });

  it("sneeze speed presented as measured range, not 160 km/h fact", () => {
    const spec = findCuratedStemSpec("Sneeze Speed 160 km/h Number");
    assert.ok(spec);
    assert.ok(!spec.hookNarration?.includes("160"), spec.hookNarration);
    assert.match(spec.keyFormula, /16–50 km\/h/);
    assert.match(JSON.stringify(spec.statPills), /Thân não/);
  });

  it("neutron teaspoon mass matches rho x V shown on screen", () => {
    const spec = findCuratedStemSpec("Neutron Star Teaspoon 110 Mt Number");
    assert.ok(spec);
    // 10^17 kg/m3 x 5 mL (5e-6 m3) = 5e11 kg = 500 million tonnes.
    assert.match(spec.hookNarration ?? "", /500 triệu tấn/);
    assert.match(JSON.stringify(spec.statPills), /500×10⁶ t/);
    assert.ok(!JSON.stringify(spec).includes("110 triệu tấn"));
  });

  it("chameleon camouflage not denied outright", () => {
    const spec = findCuratedStemSpec("Chameleon Camouflage Myth");
    assert.ok(spec);
    assert.match(JSON.stringify(spec.statPills), /Có thật/);
    assert.ok(!JSON.stringify(spec.statPills).includes('"Phụ"'));
  });

  it("sound in space not described as 0 dB", () => {
    const spec = findCuratedStemSpec("Sound in Space Quiz");
    assert.ok(spec);
    assert.ok(!JSON.stringify(spec).includes("0 dB"));
    assert.match(spec.keyFormula, /không có tiếng nổ/);
  });

  it("vacuum uses hammer consistently, ice sentences are clear", () => {
    const vacuum = findCuratedStemSpec("Vacuum Fall Feather vs Hammer Quiz");
    assert.ok(vacuum);
    assert.equal(vacuum.hookNarration, "Búa hay lông rơi trước?");
    assert.ok(!JSON.stringify(vacuum).toLowerCase().includes("bi sắt"));
    const ice = findCuratedStemSpec("Ice Floats Why Quiz");
    assert.ok(ice);
    const iceText = JSON.stringify(ice);
    assert.ok(!iceText.includes("Đặc hơn khi đông đặc rồi chìm"));
    assert.ok(!iceText.includes("xa nhau hơn trong băng"));
    assert.match(iceText, /mạng mở, chiếm nhiều chỗ hơn/);
  });
});
