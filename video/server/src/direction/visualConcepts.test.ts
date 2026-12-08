import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { XAM_NHUNG_CO_TAM } from "../content/brands/xamNhungCoTam.js";
import {
  conceptsForText,
  foldVietnamese,
  isAlgorithmVisualBrief,
  LEXICON_SIZE,
} from "./visualConcepts.js";

const ctx = { topic: "", language: "vi", purpose: "explanation" as const };
const algoCtx = {
  topic: "",
  language: "vi",
  purpose: "explanation" as const,
  brandId: "xam-nhung-co-tam",
  nicheId: "sorting",
};
const keys = (text: string, c: Parameters<typeof conceptsForText>[1] = ctx) => conceptsForText(text, c).map((x) => x.key);

describe("visualConcepts", () => {
  it("has a lexicon of at least 120 concepts", () => {
    assert.ok(LEXICON_SIZE >= 120, `LEXICON_SIZE=${LEXICON_SIZE}`);
  });

  it("reads 'túi áo' as a jacket pocket and 'móc' as a hook, not a backpack", () => {
    const k = keys("Giải pháp nhanh: gắn một chiếc móc nhựa nhỏ vào bên trong túi áo, rồi treo chìa khóa vào.");
    assert.ok(k.includes("pocket") || k.includes("hook"), k.join(","));
    assert.ok(!k.includes("backpack"), k.join(","));
    assert.equal(keys("Bỏ đồ vào túi xách trước khi đi")[0], "backpack");
  });

  it("folds Vietnamese diacritics", () => {
    assert.equal(foldVietnamese("Chia Lương ĐẮT đỏ"), "chia luong dat do");
    assert.equal(foldVietnamese(""), "");
  });

  it("reads 'chia lương' as salary budgeting, never chia seeds", () => {
    const [c] = conceptsForText("Chia lương kiểu không hoàn hảo nhưng sống được", ctx);
    assert.equal(c.key, "salary_budget");
    assert.equal(c.source, "lexicon");
    assert.equal(c.literal, true);
    for (const neg of ["chia seed", "pudding", "berry", "bowl", "smoothie", "breakfast"]) assert.ok(c.negativeTerms.includes(neg), neg);
    assert.ok(c.queries.length >= 2 && c.queries.length <= 4);
    assert.match(c.queries[0], /envelope/);
  });

  it("applies the chia sense rule from nearby money words", () => {
    assert.equal(keys("Mình chia 50 phần trăm thu nhập ra trước")[0], "salary_budget");
    assert.equal(keys("Thêm hạt chia vào sữa chua")[0], "chia_seeds");
    assert.deepEqual(keys("Chia cho đứa bạn đang overthink hộ cái."), ["share_cta", "friends", "overthinking"]);
  });

  it("maps 'cafe mang đi' to takeaway coffee (longest match first)", () => {
    const out = conceptsForText("Tại sao cafe mang đi rẻ lại đắt hơn bạn nghĩ", ctx);
    assert.ok(out.some((c) => c.key === "takeaway_coffee"));
    assert.ok(!out.some((c) => c.key === "coffee_cup"), "cafe must not also match the generic cup");
    const take = out.find((c) => c.key === "takeaway_coffee")!;
    assert.match(take.queries[0], /hand holding takeaway coffee cup/);
    for (const neg of ["robot", "glass building", "mannequin"]) assert.ok(take.negativeTerms.includes(neg));
  });

  it("matches diacritic-free input", () => {
    assert.equal(keys("chia luong kieu khong hoan hao")[0], "salary_budget");
    assert.ok(keys("tai sao cafe mang di re lai dat hon").includes("takeaway_coffee"));
    assert.ok(keys("hay quen mang cuc sac").includes("charger"));
    assert.ok(keys("hay quen mang sac").includes("forgetting"));
  });

  it("does not confuse ambiguous unaccented syllables or 'vì' with 'ví'", () => {
    assert.ok(!keys("Nghe xàm nha vì mình lười").includes("wallet"));
    assert.ok(!keys("nghe xam nha").includes("home"));
    assert.ok(keys("Cái ví mỏng dần").includes("wallet"));
    assert.ok(!keys("Ví dụ nhỏ thôi").includes("wallet"));
  });

  it("orders concepts by position in the text", () => {
    assert.deepEqual(keys("Mở app ngân hàng rồi ghi chú lại hóa đơn"), ["banking_app", "notes", "receipt"]);
  });

  it("covers every brand niche sample topic with an algorithm lexicon concept", () => {
    assert.equal(isAlgorithmVisualBrief({ brandId: "xam-nhung-co-tam" }), true);
    for (const niche of XAM_NHUNG_CO_TAM.niches) {
      for (const topic of niche.sampleTopics) {
        const out = conceptsForText(topic, { ...algoCtx, nicheId: niche.id, topic });
        assert.equal(out[0].source, "lexicon", `${topic} → ${out[0]?.key}`);
        assert.match(
          `${out[0].subject} ${out[0].queries[0]}`,
          /algorithm|array|sort|search|stack|queue|hash|graph|gradient|recursion|complexity|diagram|big o|node|bars/i,
          topic
        );
        for (const q of out[0].queries) {
          assert.doesNotMatch(q, /facepalm|curious person|tilting head/i, `${topic}: ${q}`);
        }
      }
    }
  });

  it("keeps MathBits hooks on algorithm diagrams, not lifestyle faces", () => {
    const out = conceptsForText("Câu hỏi nhanh: bạn có đang làm sai Bubble", {
      ...algoCtx,
      topic: "Bubble Sort hoạt động thế nào",
      purpose: "hook",
    });
    assert.equal(out[0].key, "bubble_sort");
    assert.equal(out[0].source, "topic");
    assert.doesNotMatch(out[0].queries[0], /person|facepalm/i);
  });

  it("falls back to topic then symbolic concepts when nothing matches", () => {
    const withTopic = conceptsForText("Ừ thì đúng vậy đó", { topic: "Chia lương kiểu không hoàn hảo", language: "vi", purpose: "problem" });
    assert.equal(withTopic[0].key, "salary_budget");
    assert.equal(withTopic[0].source, "topic");
    assert.ok(withTopic[0].confidence <= 0.5);
    const sym = withTopic[withTopic.length - 1];
    assert.equal(sym.source, "symbolic_fallback");
    assert.equal(sym.subject, "frustrated person hand on forehead");

    const hook = conceptsForText("Ừ thì đúng vậy đó", { topic: "", language: "vi", purpose: "hook" });
    assert.equal(hook.length, 1);
    assert.equal(hook[0].source, "symbolic_fallback");
    assert.equal(hook[0].literal, false);
    assert.ok(hook[0].confidence <= 0.35);
    assert.equal(hook[0].subject, "surprised person looking at phone");
    const cta = conceptsForText("", { topic: "", language: "vi", purpose: "cta" });
    assert.equal(cta[0].subject, "hand tapping save button on phone");
  });

  it("is deterministic", () => {
    const a = conceptsForText("Save lại trước khi gọi ly cafe tiếp theo.", ctx);
    const b = conceptsForText("Save lại trước khi gọi ly cafe tiếp theo.", ctx);
    assert.deepEqual(a, b);
    assert.deepEqual(a.map((c) => c.key), ["save_cta", "coffee_cup"]);
  });
});
